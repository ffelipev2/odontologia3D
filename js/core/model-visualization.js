import { setupBoneTransparency } from './bone-transparency.js?v=jael-1';

export function setupModelVisualization({ panel, requestRender, compact, reducedMotion, showJawView }) {
    const buttons = {
        jaw: panel.querySelector('[data-part="jaw"]'),
        fragment: panel.querySelector('[data-part="fragment"]'),
        transparent: panel.querySelector('[data-part="transparent"]')
    };
    let meshes;
    let manual;
    let transparent = false;
    const opacity = setupBoneTransparency({
        button: buttons.transparent,
        requestRender,
        reducedMotion,
        configuration: model => model?.visualization,
        preserveMaterials: true,
        onToggle(value) { transparent = manual.transparent = value; }
    });

    function setPart(key, visible) {
        meshes[key].visible = visible;
        buttons[key].setAttribute('aria-pressed', String(visible));
    }

    for (const key of ['jaw', 'fragment']) {
        buttons[key].addEventListener('click', () => {
            if (!meshes) return;
            setPart(key, manual[key] = !meshes[key].visible);
            if (key === 'jaw' && !manual.jaw) showJawView?.();
            requestRender();
        });
    }
    compact.addEventListener('change', () => {
        if (!panel.hidden) panel.open = !compact.matches;
    });

    function apply(view) {
        if (!meshes) return;
        setPart('jaw', view.jaw);
        setPart('fragment', view.fragment);
        if (transparent !== view.transparent) {
            transparent = view.transparent;
            opacity.setEnabled(transparent);
        }
        requestRender();
    }

    return {
        setModel(root, model) {
            meshes = undefined;
            const config = model?.visualization;
            if (config) {
                const jaw = root.getObjectByName(config.jaw);
                const fragment = root.getObjectByName(config.fragment);
                const bone = root.getObjectByName(config.bone);
                if (!jaw?.isMesh || !fragment?.isMesh || !bone?.isMesh ||
                    new Set([jaw, fragment, bone]).size !== 3) {
                    throw new Error('No se identificaron las tres mallas independientes del modelo.');
                }
                meshes = { jaw, fragment };
            }
            opacity.setModel(root, model);
            panel.parentElement.classList.toggle('viewer-toolbar-visualization', Boolean(meshes));
            panel.hidden = !meshes;
            panel.open = Boolean(meshes) && !compact.matches;
            transparent = false;
            manual = { jaw: true, fragment: true, transparent: false };
            if (meshes) apply(manual);
        },
        showPoint(view) { apply({ ...manual, ...view }); },
        closePoint() { apply(manual); },
        suspend(value) {
            panel.inert = value;
            buttons.jaw.disabled = value;
            buttons.fragment.disabled = value;
            opacity.suspend(value);
        },
        update: opacity.update
    };
}
