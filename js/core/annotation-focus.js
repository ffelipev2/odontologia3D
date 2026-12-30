import { MathUtils } from 'three';

export function setupAnnotationFocus(control, requestRender) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let transition;

    function cancel() {
        transition = null;
    }

    control.addEventListener('start', cancel);

    return {
        aimAt(point, view) {
            const destination = view && point.clone().addScaledVector(view.direction, view.distance);
            if (reducedMotion.matches) {
                cancel();
                control.target.copy(point);
                if (destination) control.object.position.copy(destination);
            } else {
                transition = { from: control.target.clone(), to: point, started: performance.now(),
                    cameraFrom: control.object.position.clone(), cameraTo: destination };
            }
            requestRender();
        },
        update(time) {
            if (!transition) return;
            const progress = MathUtils.smoothstep(time - transition.started, 0, 500);
            control.target.lerpVectors(transition.from, transition.to, progress);
            if (transition.cameraTo) {
                control.object.position.lerpVectors(transition.cameraFrom, transition.cameraTo, progress);
            }
            if (progress === 1) cancel();
            else requestRender();
        },
        cancel
    };
}
