import { MathUtils } from 'three';

export function setupAnnotationFocus(control, requestRender) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let transition;

    function cancel() {
        transition = null;
    }

    control.addEventListener('start', cancel);

    return {
        aimAt(point) {
            if (reducedMotion.matches) {
                cancel();
                control.target.copy(point);
            } else {
                transition = { from: control.target.clone(), to: point, started: performance.now() };
            }
            requestRender();
        },
        update(time) {
            if (!transition) return;
            const progress = MathUtils.smoothstep(time - transition.started, 0, 500);
            control.target.lerpVectors(transition.from, transition.to, progress);
            if (progress === 1) cancel();
            else requestRender();
        },
        cancel
    };
}
