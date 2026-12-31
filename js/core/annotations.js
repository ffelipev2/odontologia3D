import { MathUtils, Raycaster, Vector2, Vector3 } from 'three';
import { acceleratedRaycast, MeshBVH } from '../../vendor/three-mesh-bvh/index.module.js';
import { setupAnnotationEditor } from './annotation-editor.js';

const validPosition = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

const mobileMarkerSize = 44;
const markerOffsets = [
    [0, 0], [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
    [-2, 0], [2, 0], [0, -2], [0, 2],
    [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2],
    [-2, -2], [2, -2], [-2, 2], [2, 2]
];

function spreadMarker(marker, placed, controls, width, height) {
    const half = mobileMarkerSize / 2;
    const insetX = Math.min(half + 2, width / 2);
    const insetY = Math.min(half + 2, height / 2);
    const anchorX = marker.x;
    const anchorY = marker.y;
    for (const [dx, dy] of markerOffsets) {
        const x = MathUtils.clamp(anchorX + dx * mobileMarkerSize, insetX, width - insetX);
        const y = MathUtils.clamp(anchorY + dy * mobileMarkerSize, insetY, height - insetY);
        if (placed.some(other => Math.abs(x - other.x) < mobileMarkerSize &&
            Math.abs(y - other.y) < mobileMarkerSize)) continue;
        if (controls.some(([left, top, right, bottom]) =>
            x + half > left && x - half < right && y + half > top && y - half < bottom)) continue;
        marker.x = x;
        marker.y = y;
        break;
    }
    const dx = marker.x - anchorX;
    const dy = marker.y - anchorY;
    const distance = Math.hypot(dx, dy);
    marker.guide.hidden = distance < 2;
    if (!marker.guide.hidden) {
        marker.guide.style.width = distance + 'px';
        marker.guide.style.transform = 'translate(' + anchorX + 'px, ' + anchorY + 'px) rotate(' +
            Math.atan2(dy, dx) + 'rad)';
    }
}

export function prepareAnnotationGeometry(root, includeHidden = false) {
    const surfaces = [];
    const traverse = includeHidden ? 'traverse' : 'traverseVisible';
    root[traverse](mesh => {
        if (!mesh.isMesh) return;
        // The indirect BVH leaves the drawing order and index buffer intact.
        mesh.geometry.boundsTree ??= new MeshBVH(mesh.geometry, { indirect: true });
        mesh.raycast = acceleratedRaycast;
        surfaces.push(mesh);
    });
    return surfaces;
}

export function validAnnotations(entries) {
    return Array.isArray(entries) && entries.every(entry =>
        entry && ['id', 'title', 'description'].every(key =>
            typeof entry[key] === 'string' && entry[key].trim()) &&
        validPosition(entry.position) &&
        (entry.alternatePosition === undefined || validPosition(entry.alternatePosition))) &&
        new Set(entries.map(entry => entry.id)).size === entries.length;
}

export function setupAnnotations({ canvas, viewport, camera, calibration, requestRender, focusPoint, selectPoint, closePoint }) {
    const toggle = document.getElementById('annotationsToggle');
    const edit = document.getElementById('annotationEdit');
    const layer = document.getElementById('annotationMarkers');
    const card = document.getElementById('annotationCard');
    const title = document.getElementById('annotationTitle');
    const description = document.getElementById('annotationDescription');
    const close = document.getElementById('annotationClose');
    const pointSelect = document.createElement('select');
    pointSelect.className = 'control annotation-select';
    pointSelect.setAttribute('aria-label', 'Explorar puntos del caso');
    pointSelect.hidden = true;
    const annotationControls = toggle.parentElement;
    const modelAnnotationControls = document.getElementById('modelAnnotationControls');
    annotationControls.append(pointSelect);
    const cameraControls = viewport.querySelector('.zoom-controls');
    const compact = matchMedia('(max-width: 800px), (max-width: 1100px) and (max-height: 500px)');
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
            ? (model?.boneTransparency ? width - cardWidth - gap - 48
                : marker.x < width / 2 ? width - cardWidth - gap : gap)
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
        pointSelect.value = '';
        card.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (model?.visualization) closePoint();
        if (restoreFocus) (button.hidden ? toggle : button).focus({ preventScroll: true });
    }

    function openCard(marker, fromList = false) {
        if (selected === marker && !fromList) {
            closeCard(true);
            return;
        }
        closeCard();
        selected = marker;
        pointSelect.value = marker.entry.id;
        title.textContent = marker.entry.title;
        description.textContent = marker.entry.description;
        card.hidden = false;
        marker.button.setAttribute('aria-expanded', 'true');
        positionCard(marker, viewport.clientWidth, viewport.clientHeight);
        close.focus({ preventScroll: true });
        const point = object.localToWorld((marker.visiblePosition ?? marker.positions[0]).clone());
        if (model.boneTransparency || model.visualization) selectPoint(point, marker.entry);
        else if (model.focusAnnotations) focusPoint(point);
        requestRender();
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
        surfaces ??= prepareAnnotationGeometry(object, Boolean(model.visualization));
        return model.visualization ? surfaces.filter(mesh => mesh.visible) : surfaces;
    }

    function setRay(x, y, maxDistance = Infinity) {
        raycaster.setFromCamera(ndc.set(x, y), camera);
        const cosine = raycaster.ray.direction.dot(forward);
        raycaster.near = camera.near / cosine;
        raycaster.far = Math.min(camera.far / cosine, maxDistance);
    }

    function visiblePosition(positions, entry) {
        for (const position of positions) {
            world.copy(position).applyMatrix4(object.matrixWorld);
            projected.copy(world).project(camera);
            const inFrame = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1;
            if (!inFrame) continue;
            // Stop just short of the anchor so its own triangle does not hide it.
            setRay(projected.x, projected.y, camera.position.distanceTo(world) - epsilon);
            const hits = raycaster.intersectObjects(geometry(), false);
            const reveal = entry.revealBone && object.userData.boneTransparency;
            const bone = (model.visualization ?? model.boneTransparency)?.bone;
            const blocked = hits.some(hit => !(reveal && hit.object.name === bone));
            if (!blocked) return position;
        }
        return null;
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
        pointSelect.hidden = !(model?.boneTransparency || model?.visualization) || layer.hidden;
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
    pointSelect.addEventListener('change', () => {
        const marker = markers.find(marker => marker.entry.id === pointSelect.value);
        if (marker && marker.part?.visible !== false) openCard(marker, true);
    });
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
            if (model?.visualization) {
                modelAnnotationControls.append(annotationControls);
            } else if (annotationControls.parentElement !== viewport) {
                viewport.insertBefore(annotationControls, layer);
            }
            epsilon = Math.max(radius * 0.0001, 1e-7);
            surfaces = null;
            editing = false;
            const detailedMarkers = Boolean(model?.boneTransparency || model?.visualization);
            layer.classList.toggle('annotation-markers-numbered', detailedMarkers);
            markers = (model?.annotations ?? []).map((entry, index) => {
                const button = document.createElement('button');
                button.className = 'annotation-marker';
                button.type = 'button';
                button.hidden = true;
                button.title = entry.title;
                button.setAttribute('aria-label', entry.title);
                button.setAttribute('aria-controls', card.id);
                button.setAttribute('aria-expanded', 'false');
                const positions = [entry.position, entry.alternatePosition].filter(Boolean)
                    .map(values => new Vector3().fromArray(values));
                let guide;
                if (detailedMarkers) {
                    button.dataset.number = String(index + 1).padStart(2, '0');
                    guide = document.createElement('span');
                    guide.className = 'annotation-guide';
                    guide.setAttribute('aria-hidden', 'true');
                    guide.hidden = true;
                }
                const part = entry.object && root.getObjectByName(entry.object);
                const optionLabel = model.visualization ? button.dataset.number + '. ' + entry.title : entry.title;
                const option = new Option(optionLabel, entry.id);
                const marker = { entry, button, guide, part, option, positions, visiblePosition: null, x: 0, y: 0 };
                button.addEventListener('click', event => openCard(markerAtPointer(event, marker)));
                return marker;
            });
            layer.replaceChildren(...markers.flatMap(({ guide, button }) => guide ? [guide, button] : [button]));
            pointSelect.replaceChildren(new Option('Explorar puntos del caso', ''),
                ...markers.map(marker => marker.option));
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
                const available = marker.part?.visible !== false;
                if (marker.part) marker.option.hidden = marker.option.disabled = !available;
                if (!available && selected === marker) closeCard();
                marker.visiblePosition = available ? visiblePosition(marker.positions, marker.entry) : null;
                marker.button.hidden = !marker.visiblePosition;
                if (marker.guide) marker.guide.hidden = true;
                if (marker.visiblePosition) {
                    marker.x = (projected.x + 1) * width / 2;
                    marker.y = (1 - projected.y) * height / 2;
                } else if (selected === marker && !model.boneTransparency && !model.visualization) {
                    closeCard(card.contains(document.activeElement));
                } else if (document.activeElement === marker.button) {
                    toggle.focus({ preventScroll: true });
                }
            }
            if (model.boneTransparency || model.visualization) {
                const placed = [];
                const ordered = [...markers].sort((a, b) => Number(b === selected) - Number(a === selected));
                const docked = annotationControls.parentElement !== viewport;
                const inViewport = docked ? [cameraControls] : [annotationControls, cameraControls];
                const controls = compact.matches ? inViewport.map(control => {
                    const { offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight } = control;
                    return [left, top, left + offsetWidth, top + offsetHeight];
                }) : null;
                for (const marker of ordered) {
                    if (marker.button.hidden) continue;
                    if (controls) spreadMarker(marker, placed, controls, width, height);
                    else marker.button.hidden = placed.some(other => Math.hypot(marker.x - other.x, marker.y - other.y) < 24);
                    if (!marker.button.hidden) placed.push(marker);
                    else if (document.activeElement === marker.button) toggle.focus({ preventScroll: true });
                }
            }
            for (const marker of markers) {
                if (!marker.button.hidden) marker.button.style.transform = `translate(${marker.x}px, ${marker.y}px) translate(-50%, -50%)`;
            }
            if (selected) positionCard(selected, width, height);
        }
    };
}
