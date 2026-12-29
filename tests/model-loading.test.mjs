import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModelRequests } from '../js/core/model-requests.js';
import { download } from '../js/core/download.js';

function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

function harness(overrides = {}) {
    const loads = [], disposed = [], events = [];
    let visible = 'previous';
    const requests = createModelRequests({
        load(model, options) {
            const task = { ...deferred(), model, options };
            loads.push(task);
            return task.promise;
        },
        prepare: async () => {},
        commit(object, model) { visible = model.id; },
        dispose: object => disposed.push(object),
        start: model => events.push(['start', model.id]),
        progress: value => events.push(['progress', value]),
        preparing: () => events.push(['preparing']),
        ready: model => events.push(['ready', model.id]),
        error: (cause, model) => events.push(['error', model.id]),
        idle: () => events.push(['idle']),
        ...overrides
    });
    return { requests, loads, disposed, events, get visible() { return visible; } };
}

test('una carga antigua que termina tarde no reemplaza la selección más reciente', async () => {
    const h = harness();
    const a = h.requests.request({ id: 'a' });
    const b = h.requests.request({ id: 'b' });
    assert.equal(h.loads[0].options.signal.aborted, true);
    h.loads[0].options.onProgress(95);
    h.loads[0].options.onPrepare();
    h.loads[1].options.onProgress(50);
    assert.equal(h.visible, 'previous');
    h.loads[1].resolve('object-b');
    await b;
    h.loads[0].resolve('object-a');
    await a;
    assert.equal(h.visible, 'b');
    assert.deepEqual(h.disposed, ['object-a']);
    assert.deepEqual(h.events.filter(([kind]) => kind === 'progress'), [['progress', 50]]);
    assert.deepEqual(h.events.filter(([kind]) => kind === 'preparing'), []);
    assert.deepEqual(h.events.filter(([kind]) => kind === 'idle'), [['idle']]);
});

test('cancelar durante la preparación desecha el recurso y conserva el anterior', async () => {
    const preparation = deferred(), entered = deferred();
    const h = harness({ prepare: () => { entered.resolve(); return preparation.promise; } });
    const result = h.requests.request({ id: 'a' });
    h.loads[0].resolve('object-a');
    await entered.promise;
    h.requests.cancel();
    preparation.resolve();
    await result;
    assert.equal(h.visible, 'previous');
    assert.deepEqual(h.disposed, ['object-a']);
    assert.equal(h.requests.busy, false);
    assert.deepEqual(h.events.filter(([kind]) => kind === 'error' || kind === 'ready'), []);
});

test('un fallo de descarga conserva el modelo y permite reintentar la misma selección', async () => {
    const h = harness();
    const model = { id: 'a' };
    const failed = h.requests.request(model);
    h.loads[0].reject(new Error('HTTP 503'));
    await failed;
    assert.equal(h.visible, 'previous');
    assert.equal(h.requests.busy, false);
    const retry = h.requests.request(model);
    h.loads[1].resolve('retry-object');
    await retry;
    assert.equal(h.visible, 'a');
    assert.deepEqual(h.events.filter(([kind]) => kind === 'error'), [['error', 'a']]);
});

test('un fallo al preparar o renderizar libera el candidato sin confirmar su ficha', async () => {
    for (const stage of ['prepare', 'commit']) {
        const h = harness({ [stage]: () => { throw new Error(stage); } });
        const result = h.requests.request({ id: 'a' });
        h.loads[0].resolve('bad-object');
        await result;
        assert.equal(h.visible, 'previous');
        assert.deepEqual(h.disposed, ['bad-object']);
        assert.deepEqual(h.events.filter(([kind]) => kind === 'ready'), []);
    }
});

test('seleccionar repetidamente el modelo pendiente no duplica su descarga', async () => {
    const h = harness(), model = { id: 'a' };
    const first = h.requests.request(model);
    assert.equal(h.requests.request(model), first);
    assert.equal(h.loads.length, 1);
    h.loads[0].resolve('object-a');
    await first;
});

test('una finalización antigua no desbloquea una nueva carga durante la transición', async () => {
    const fade = deferred(), entered = deferred();
    const h = harness({ ready: model => {
        if (model.id === 'a') { entered.resolve(); return fade.promise; }
    } });
    const a = h.requests.request({ id: 'a' });
    h.loads[0].resolve('object-a');
    await entered.promise;
    assert.equal(h.requests.busy, true);
    const b = h.requests.request({ id: 'b' });
    fade.resolve();
    await a;
    assert.equal(h.requests.busy, true);
    assert.deepEqual(h.disposed, []); // The committed object belongs to the scene.
    assert.deepEqual(h.events.filter(([kind]) => kind === 'idle'), []);
    h.loads[1].resolve('object-b');
    await b;
    assert.equal(h.visible, 'b');
    assert.equal(h.requests.busy, false);
});

test('un error tardío de una petición abortada no muestra un error de la selección nueva', async () => {
    const h = harness();
    const a = h.requests.request({ id: 'a' });
    const b = h.requests.request({ id: 'b' });
    h.loads[0].reject(new Error('late parser failure'));
    await a;
    assert.equal(h.requests.busy, true);
    assert.deepEqual(h.events.filter(([kind]) => kind === 'error'), []);
    h.loads[1].resolve('object-b');
    await b;
});

test('el porcentaje corresponde a los bytes recibidos, incluido el 100 % de descarga', async () => {
    const values = [];
    const fetcher = async () => new Response(new ReadableStream({ start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3, 4, 5, 6]));
        controller.enqueue(new Uint8Array([7, 8]));
        controller.close();
    } }), { headers: { 'Content-Length': '8' } });
    const buffer = await download(new URL('https://example.test/model.glb'), new AbortController().signal,
        value => values.push(value), fetcher);
    assert.deepEqual(values, [25, 75, 100]);
    assert.deepEqual([...new Uint8Array(buffer)], [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('si no se conoce el tamaño de la descarga se omite el porcentaje', async () => {
    for (const headers of [{}, { 'Content-Length': '1', 'Content-Encoding': 'gzip' }]) {
        const values = [];
        const buffer = await download(new URL('https://example.test/model.glb'), new AbortController().signal,
            value => values.push(value), async () => new Response(new Uint8Array([1, 2]), { headers }));
        assert.equal(buffer.byteLength, 2);
        assert.deepEqual(values, []);
    }
});

test('el encabezado GLB permite medir un flujo comprimido aunque llegue dividido', async () => {
    const body = new Uint8Array(40);
    const header = new DataView(body.buffer);
    header.setUint32(0, 0x46546c67, true);
    header.setUint32(4, 2, true);
    header.setUint32(8, body.byteLength, true);
    const values = [];
    const fetcher = async () => new Response(new ReadableStream({ start(controller) {
        controller.enqueue(body.subarray(0, 5));
        controller.enqueue(body.subarray(5, 20));
        controller.enqueue(body.subarray(20, 30));
        controller.enqueue(body.subarray(30));
        controller.close();
    } }), { headers: { 'Content-Encoding': 'gzip', 'Content-Length': '15' } });
    const buffer = await download(new URL('https://example.test/model.glb?v=1'), new AbortController().signal,
        value => values.push(value), fetcher);
    assert.deepEqual(values, [50, 75, 100]);
    assert.deepEqual(new Uint8Array(buffer), body);
});

test('si el flujo difiere de la longitud anunciada se retira el porcentaje sin mostrar 100 %', async () => {
    for (const size of [6, 10]) {
        const values = [];
        const fetcher = async () => new Response(new ReadableStream({ start(controller) {
            controller.enqueue(new Uint8Array(3));
            controller.enqueue(new Uint8Array(5));
            controller.close();
        } }), { headers: { 'Content-Length': String(size) } });
        const buffer = await download(new URL('https://example.test/model.glb'), new AbortController().signal,
            value => values.push(value), fetcher);
        assert.equal(buffer.byteLength, 8);
        assert.equal(values.at(-1), null);
        assert.ok(!values.includes(100));
    }
});

test('una respuesta HTTP fallida no se interpreta como un modelo', async () => {
    await assert.rejects(download(new URL('https://example.test/model.glb'), new AbortController().signal,
        () => {}, async () => new Response('', { status: 503 })), /HTTP 503/);
});
