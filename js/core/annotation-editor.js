export function setupAnnotationEditor(canvas, pick) {
    const panel = document.getElementById('annotationEditor');
    const output = document.getElementById('annotationJson');
    const copy = document.getElementById('annotationCopy');
    const status = document.getElementById('annotationCopyStatus');
    let press;

    canvas.addEventListener('pointerdown', event => {
        press = !panel.hidden && event.isPrimary && event.button === 0
            ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    });
    canvas.addEventListener('pointermove', event => {
        if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) {
            press = null;
        }
    });
    canvas.addEventListener('pointercancel', () => { press = null; });
    canvas.addEventListener('pointerup', event => {
        if (press?.id !== event.pointerId) return;
        const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6;
        press = null;
        if (moved) return;
        const point = pick(event.clientX, event.clientY);
        if (!point) {
            status.textContent = 'Toca una zona visible del modelo.';
            return;
        }
        const position = point.toArray().map(value => Number(value.toFixed(7)));
        output.value = JSON.stringify({ position });
        output.hidden = copy.hidden = false;
        status.textContent = 'Punto seleccionado.';
    });

    copy.addEventListener('click', async () => {
        const value = output.value;
        try {
            await navigator.clipboard.writeText(value);
            if (!panel.hidden && output.value === value) status.textContent = 'JSON copiado.';
        } catch {
            if (panel.hidden || output.value !== value) return;
            status.textContent = 'El JSON está seleccionado para copiarlo.';
            output.focus();
            output.select();
        }
    });

    return function show(active) {
        if (panel.hidden === !active) return;
        panel.hidden = !active;
        canvas.classList.toggle('annotation-picking', active);
        press = null;
        output.value = '';
        output.hidden = copy.hidden = true;
        status.textContent = '';
    };
}
