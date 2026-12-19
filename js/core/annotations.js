import { MathUtils, Raycaster, Vector2, Vector3 } from 'three';
import { acceleratedRaycast, MeshBVH } from '../../vendor/three-mesh-bvh/index.module.js';
import { setupAnnotationEditor } from './annotation-editor.js';

export function validAnnotations(entries) {
    return Array.isArray(entries) && entries.every(entry =>
        entry && ['id', 'title', 'description'].every(key =>
            typeof entry[key] === 'string' && entry[key].trim()) &&
        Array.isArray(entry.position) && entry.position.length === 3 && entry.position.every(Number.isFinite)) &&
        new Set(entries.map(entry => entry.id)).size === entries.length;
}

export function setupAnnotations({ canvas, viewport, camera, calibration, requestRender, focusPoint }) {
    const toggle = document.getElementById('annotationsToggle');
    const edit = document.getElementById('annotationEdit');
    const layer = document.getElementById('annotationMarkers');
    const card = document.getElementById('annotationCard');
    const title = document.getElementById('annotationTitle');
    const description = document.getElementById('annotationDescription');
    const close = document.getElementById('annotationClose');
    const raycaster = new Raycaster();
    raycaster.firstHitOnly = true;
    const ndc = new Vector2();
    const projected = new Vector3();
    const world = new Vector3();
    const forward = new Vector3();
    const preferences = new WeakMap();
    const showEditor = calibration ? setupAnnotationEditor(canvas, pick) : null;
    let object;
    let model;
    let surfaces;
    let markers = [];
    let selected;
    let epsilon;
    let editing = false;
    let suspended = false;

    function positionCard(marker, width, height) {
        const cardWidth = card.offsetWidth;
        const cardHeight = card.offsetHeight;
        const gap = 12;
        const bottom = Math.max(gap, height - cardHeight - gap);
        const top = Math.min(bottom, 58);
        const hasSideRoom = width >= Math.max(2 * (cardWidth + gap) + 110, height * 1.15);
        const x = hasSideRoom
            ? (marker.x < width / 2 ? width - cardWidth - gap : gap)
            : (width - cardWidth) / 2;
        const y = hasSideRoom
            ? MathUtils.clamp(marker.y - cardHeight / 2, top, bottom)
            : (marker.y < (top + bottom + cardHeight) / 2 ? bottom : top);
        card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    }

    function closeCard(restoreFocus = false) {
        if (!selected) return;
        const button = selected.button;
        selected = null;
        card.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (restoreFocus) (button.hidden ? toggle : button).focus({ preventScroll: true });
    }

    function openCard(marker) {
        if (selected === marker) {
            closeCard(true);
            return;
        }
        closeCard();
        selected = marker;
        title.textContent = marker.entry.title;
        description.textContent = marker.entry.description;
        card.hidden = false;
        marker.button.setAttribute('aria-expanded', 'true');
        positionCard(marker, viewport.clientWidth, viewport.clientHeight);
        close.focus({ preventScroll: true });
        if (model.focusAnnotations) focusPoint(object.localToWorld(marker.position.clone()));
    }

    function markerAtPointer(event, target) {
        if (event.detail === 0) return target;
        const { left, top } = layer.getBoundingClientRect();
        const x = event.clientX - left;
        const y = event.clientY - top;
        let closest = target;
        let distance = Math.hypot(x - target.x, y - target.y);
        // On small viewports the touch areas may overlap even when the dots are distinct.
        for (const marker of markers) {
            if (marker.button.hidden) continue;
            const candidateDistance = Math.hypot(x - marker.x, y - marker.y);
            if (candidateDistance < distance) {
                distance = candidateDistance;
                closest = marker;
            }
        }
        return closest;
    }

    function geometry() {
        if (surfaces) return surfaces;
        surfaces = [];
        object.traverseVisible(mesh => {
            if (!mesh.isMesh) return;
            // Preserve the mesh's drawing order and index buffer; only the raycast uses the BVH.
            mesh.geometry.boundsTree ??= new MeshBVH(mesh.geometry, { indirect: true });
            mesh.raycast = acceleratedRaycast;
            surfaces.push(mesh);
        });
        return surfaces;
    }

    function setRay(x, y, maxDistance = Infinity) {
        raycaster.setFromCamera(ndc.set(x, y), camera);
        const cosine = raycaster.ray.direction.dot(forward);
        raycaster.near = camera.near / cosine;
        raycaster.far = Math.min(camera.far / cosine, maxDistance);
    }

    function pick(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const x = (clientX - rect.left) / rect.width;
        const y = (clientY - rect.top) / rect.height;
        if (x < 0 || x > 1 || y < 0 || y > 1) return null;
        object.updateWorldMatrix(true, true);
        camera.getWorldDirection(forward);
        setRay(2 * x - 1, 1 - 2 * y);
        const hit = raycaster.intersectObjects(geometry(), false)[0];
        return hit ? object.worldToLocal(hit.point) : null;
    }

    function syncControls() {
        const enabled = preferences.get(model) ?? true;
        toggle.hidden = suspended || !markers.length;
        toggle.disabled = editing;
        toggle.setAttribute('aria-pressed', String(enabled));
        edit.hidden = suspended || !calibration || !object;
        edit.setAttribute('aria-pressed', String(editing));
        layer.hidden = toggle.hidden || !enabled || editing;
        if (layer.hidden) closeCard();
        showEditor?.(editing && !suspended);
    }

    toggle.addEventListener('click', () => {
        preferences.set(model, !(preferences.get(model) ?? true));
        syncControls();
        requestRender();
    });
    edit.addEventListener('click', () => {
        editing = !editing;
        syncControls();
        requestRender();
    });
    close.addEventListener('click', () => closeCard(true));
    card.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        closeCard(true);
    });

    return {
        setModel(root, configuration, radius = 1) {
            const focusedAnnotation = layer.contains(document.activeElement) || card.contains(document.activeElement);
            closeCard();
            object = root;
            model = configuration;
            epsilon = Math.max(radius * 0.0001, 1e-7);
            surfaces = null;
            editing = false;
            markers = (model?.annotations ?? []).map(entry => {
                const button = document.createElement('button');
                button.className = 'annotation-marker';
                button.type = 'button';
                button.hidden = true;
                button.title = entry.title;
                button.setAttribute('aria-label', entry.title);
                button.setAttribute('aria-controls', card.id);
                button.setAttribute('aria-expanded', 'false');
                const marker = { entry, button, position: new Vector3().fromArray(entry.position), x: 0, y: 0 };
                button.addEventListener('click', event => openCard(markerAtPointer(event, marker)));
                return marker;
            });
            layer.replaceChildren(...markers.map(marker => marker.button));
            syncControls();
            if (focusedAnnotation) canvas.focus({ preventScroll: true });
        },

        suspend(value) {
            suspended = value;
            editing = false;
            syncControls();
        },

        update() {
            if (layer.hidden) return;
            const width = viewport.clientWidth;
            const height = viewport.clientHeight;
            camera.getWorldDirection(forward);
            for (const marker of markers) {
                world.copy(marker.position).applyMatrix4(object.matrixWorld);
                projected.copy(world).project(camera);
                let visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1;
                if (visible) {
                    // Stop just short of the anchor to ignore numerical error at its own triangle.
                    setRay(projected.x, projected.y, camera.position.distanceTo(world) - epsilon);
                    visible = !raycaster.intersectObjects(geometry(), false).length;
                }
                marker.button.hidden = !visible;
                if (visible) {
                    marker.x = (projected.x + 1) * width / 2;
                    marker.y = (1 - projected.y) * height / 2;
                    marker.button.style.transform = `translate(${marker.x}px, ${marker.y}px) translate(-50%, -50%)`;
                } else if (selected === marker) {
                    closeCard(card.contains(document.activeElement));
                } else if (document.activeElement === marker.button) {
                    toggle.focus({ preventScroll: true });
                }
            }
            if (selected) positionCard(selected, width, height);
        }
    };
}
