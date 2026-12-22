// A loader may finish parsing after its download was aborted. Only the latest
// request may update the viewer; every uncommitted result must be disposed.
export function createModelRequests({ load, prepare, commit, dispose, start, progress,
    preparing, ready, error, idle }) {
    let active;

    function cancel() {
        if (!active) return;
        active.controller.abort();
        active = undefined;
        idle();
    }

    return {
        get busy() { return Boolean(active); },
        cancel,
        request(model) {
            if (active?.model.id === model.id) return active.promise;
            active?.controller.abort();
            const operation = { model, controller: new AbortController() };
            active = operation;
            const { signal } = operation.controller;
            const latest = () => active === operation && !signal.aborted;
            start(model);
            operation.promise = (async () => {
                let object;
                try {
                    object = await load(model, {
                        signal,
                        onProgress: value => { if (latest()) progress(value); },
                        onPrepare: () => { if (latest()) preparing(); }
                    });
                    if (!latest()) return;
                    await prepare(object, model, signal);
                    if (!latest()) return;
                    commit(object, model);
                    object = undefined; // Ownership transfers to the visible scene.
                    await ready(model, signal);
                } catch (cause) {
                    if (latest()) error(cause, model);
                } finally {
                    if (object) dispose(object);
                    if (active === operation) {
                        active = undefined;
                        idle();
                    }
                }
            })();
            return operation.promise;
        }
    };
}
