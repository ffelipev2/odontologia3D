import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadModel } from './core/loader.js?v=model-loading-2';
import { orientationGuide } from './core/orientation.js';
import { cameraBounds, fitDistance } from './core/framing.js';
import { setupUI } from './core/ui.js?v=jael-1';
import { catalogGroups } from './core/catalog.js';
import { disposeObject } from './core/utils.js';
import { setupAnnotations, validAnnotations, prepareAnnotationGeometry } from './core/annotations.js?v=mobile-annotation-1';
import { setupAnnotationFocus } from './core/annotation-focus.js?v=condilar-1';
import { setupBoneTransparency } from './core/bone-transparency.js?v=jael-1';
import { setupModelVisualization } from './core/model-visualization.js?v=tools-1';
import { setupViewerTools } from './core/viewer-tools.js?v=tools-1';
import { createModelRequests } from './core/model-requests.js';

const poseAdjustments = {
    a: ['x', -0.2], d: ['x', 0.2],
    f: ['y', -0.2], r: ['y', 0.2],
    w: ['z', -0.2], s: ['z', 0.2],
    q: ['rotation', -0.05], e: ['rotation', 0.05]
};

async function readCatalog() {
    const response = await fetch('./js/data/models.json?v=jael-1', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Catálogo no disponible: HTTP ${response.status}`);
    const { models, categories, cases = {} } = await response.json();
    if (!Array.isArray(models) || !models.length || !models.every(model =>
        model && ['id', 'name', 'path'].every(key => typeof model[key] === 'string' && model[key].trim()) &&
        (model.hidden === undefined || typeof model.hidden === 'boolean') &&
        (model.annotations === undefined || validAnnotations(model.annotations)) &&
        ['scale', 'position', 'rotation', 'camera', 'target'].every(key =>
            model[key] == null || (Array.isArray(model[key]) && model[key].length === 3 &&
                model[key].every(Number.isFinite)))) ||
        new Set(models.map(model => model.id)).size !== models.length) {
        throw new Error('El catálogo de modelos no es válido.');
    }
    const groups = catalogGroups(models, categories);
    if (!groups.length) throw new Error('El catálogo no tiene modelos visibles.');
    return { groups, cases };
}

export async function init({ context, setViewerState }) {
    const calibration = new URLSearchParams(location.search).get('calibracion') === '1';
    const canvas = document.getElementById('c');
    const viewport = document.getElementById('viewport');
    if (calibration) document.title = 'Calibración · Visor Anatómico 3D';

    const { groups, cases } = await readCatalog();
    const initialModel = groups[0].entries[0][0];
    const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearAlpha(0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.01, 5000);
    camera.position.set(1, 0.4, 2);
    const control = new OrbitControls(camera, canvas);
    const drawOrientation = orientationGuide(document.getElementById('orientation'));
    control.enableDamping = true;
    const key = new THREE.DirectionalLight(0xfff7ed, 2.1);
    key.position.set(3, 5, 6);
    const fill = new THREE.DirectionalLight(0xc4d7ff, 1.05);
    fill.position.set(-5, 0, -3);
    scene.add(new THREE.HemisphereLight(0xe3ecff, 0x6d7890, 1.65), key, fill);

    let current;
    let frame = 0;
    let contextLost = false;
    let coordsVisible = false;
    let fittedDistance = 1;
    const modelViews = new Map();

    const annotationFocus = setupAnnotationFocus(control, requestRender);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const viewerTools = setupViewerTools({
        panel: document.getElementById('viewerTools'), calibration,
        compact: matchMedia('(max-width: 800px), (max-width: 1100px) and (max-height: 500px)'),
        shortScreen: matchMedia('(max-height: 700px)')
    });
    const visualization = setupModelVisualization({
        panel: document.getElementById('modelVisualization'), requestRender, reducedMotion,
        showJawView() {
            const view = current.model.visualization.palateView;
            if (!view) return;
            const point = current.object.localToWorld(new THREE.Vector3().fromArray(view.target));
            aimAtModelPoint(point, view.direction, view.distance);
        }
    });
    const boneTransparency = setupBoneTransparency({
        button: document.getElementById('boneTransparencyToggle'), requestRender,
        reducedMotion
    });
    const annotations = setupAnnotations({ canvas, viewport, camera, calibration, requestRender,
        focusPoint: annotationFocus.aimAt,
        closePoint: visualization.closePoint,
        selectPoint(point, entry) {
            if (current.model.visualization) visualization.showPoint(entry.visualization);
            else boneTransparency.setEnabled(Boolean(entry.revealBone));
            aimAtModelPoint(point, entry.viewDirection ?? current.model.annotationView, entry.viewDistance ?? 0.6);
        }
    });
    const ui = setupUI({ initialModelId: initialModel.id, groups, cases, requestModel, reset, zoom, calibration, toggleCoords,
        copyCoords, formatCalibration, adjustPose, resetPose });
    const requests = createModelRequests({
        load: loadModel,
        prepare: prepareModel,
        commit: replaceModel,
        dispose: disposeObject,
        start(model) {
            annotationFocus.cancel();
            if (control.enabled) {
                const damping = control.enableDamping;
                control.enableDamping = false;
                control.update();
                control.enableDamping = damping;
            }
            setInteractionBusy(true);
            ui.start(model);
        },
        progress: value => ui.progress(value),
        preparing: () => ui.preparing(),
        async ready(model, signal) {
            setViewerState('ready');
            await ui.finishLoading(signal);
        },
        error(error, model) {
            console.error(`No se pudo cargar ${model.id}:`, error);
            setViewerState('ready');
            ui.showError(`No se pudo cargar ${model.name}. Puedes reintentar o elegir otro modelo.`,
                () => requestModel(model));
        },
        idle() { setInteractionBusy(false); }
    });

    const observeSize = new ResizeObserver(syncViewport);
    observeSize.observe(viewport);
    control.addEventListener('change', requestRender);
    window.addEventListener('resize', syncViewport);
    canvas.addEventListener('keydown', handleKeys);
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        contextLost = true;
        annotationFocus.cancel();
        annotations.suspend(true);
        visualization.suspend(true);
        requests.cancel();
        ui.cancelLoading();
        setViewerState('fallback');
    });
    canvas.addEventListener('webglcontextrestored', () => {
        contextLost = false;
        setInteractionBusy(false);
        setViewerState('loading');
        syncViewport();
        if (current) {
            ui.showModel(current.model);
            setViewerState('ready');
        } else requestModel(initialModel);
        requestRender();
    });

    syncViewport();
    await requestModel(initialModel);

    function requestRender() {
        if (frame || contextLost) return;
        frame = requestAnimationFrame(time => {
            frame = 0;
            annotationFocus.update(time);
            boneTransparency.update(time);
            visualization.update(time);
            if (!requests.busy) control.update();
            renderer.render(scene, camera);
            annotations.update();
            if (current) drawOrientation(camera);
            if (coordsVisible && current) ui.updateCoords(coordinateValues());
        });
    }

    function aimAtModelPoint(point, localDirection, distance) {
        const direction = new THREE.Vector3().fromArray(localDirection).transformDirection(current.object.matrixWorld);
        annotationFocus.aimAt(point, { direction, distance: fittedDistance * distance });
    }

    function viewportScale() {
        const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
        const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);
        return 1 / Math.sin(Math.min(vertical, horizontal));
    }

    function defaultDistance() {
        return fitDistance(current.cameraBounds, THREE.MathUtils.degToRad(camera.fov), camera.aspect);
    }

    function updateLimits(radius, distance) {
        control.minDistance = Math.max(radius * 0.08, 0.001);
        control.maxDistance = Math.max(distance, fittedDistance) * 8;
        camera.near = Math.max(radius * 0.001, 0.0001);
        camera.far = control.maxDistance + radius * 8;
        camera.updateProjectionMatrix();
    }

    function syncViewport() {
        const width = viewport.clientWidth;
        const height = viewport.clientHeight;
        if (width < 1 || height < 1) return;
        annotationFocus.cancel();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 800 ? 1.5 : 2));
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        if (current) {
            const distance = defaultDistance();
            const offset = camera.position.clone().sub(control.target);
            if (current.model.framing !== 'manual') offset.multiplyScalar(distance / fittedDistance);
            fittedDistance = distance;
            camera.position.copy(control.target).add(offset);
            updateLimits(current.sphere.radius, offset.length());
        } else {
            camera.updateProjectionMatrix();
        }
        requestRender();
    }

    function reset() {
        if (!current || requests.busy) return;
        frameModel();
    }

    function frameModel(saved, comparisonView) {
        annotationFocus.cancel();
        // OrbitControls applies pending damping deltas on update. Consume them before placing the camera.
        const damping = control.enableDamping;
        control.enableDamping = false;
        control.update();
        control.enableDamping = damping;
        const { model, object } = current;
        current.sphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
        current.sphere.radius = Math.max(current.sphere.radius, 0.001);
        const sphere = current.sphere;
        const position = new THREE.Vector3().fromArray(model.camera ?? [1, 0.4, 2]);
        const target = new THREE.Vector3().fromArray(model.target ?? [0, 0, 0]);
        const direction = position.clone().sub(target);
        const manual = model.framing === 'manual' && model.camera && model.target && direction.lengthSq() >= 1e-10;
        if (direction.lengthSq() < 1e-10) direction.set(1, 0.4, 2);
        direction.normalize();
        current.cameraBounds = cameraBounds(object, sphere.center, direction, camera.up);
        fittedDistance = defaultDistance();
        if (comparisonView) {
            control.target.copy(sphere.center).addScaledVector(comparisonView.targetOffset, sphere.radius);
            camera.position.copy(control.target).addScaledVector(comparisonView.cameraOffset, fittedDistance);
        } else if (saved) {
            const zoomScale = model.framing === 'manual' ? 1 : viewportScale() / saved.viewportScale;
            control.target.copy(saved.target);
            camera.position.copy(saved.target).addScaledVector(saved.offset, zoomScale);
        } else if (manual) {
            camera.position.copy(position);
            control.target.copy(target);
        } else {
            control.target.copy(sphere.center);
            camera.position.copy(sphere.center).addScaledVector(direction, fittedDistance);
        }
        updateLimits(sphere.radius, camera.position.distanceTo(control.target));
        control.update();
        requestRender();
    }

    function setInteractionBusy(busy) {
        const blocked = busy || contextLost;
        control.enabled = !blocked;
        annotations.suspend(blocked);
        boneTransparency.suspend(blocked);
        visualization.suspend(blocked);
        viewerTools.suspend(blocked);
        ui.setBusy(blocked);
        requestRender();
    }

    function requestModel(model) {
        if (contextLost) return;
        if (current?.model.id === model.id) {
            requests.cancel();
            ui.cancelLoading();
            ui.showModel(current.model);
            return;
        }
        return requests.request(model);
    }

    async function prepareModel(object, model, signal) {
        const saved = modelViews.get(model.id);
        if (saved) {
            object.position.copy(saved.position);
            object.rotation.copy(saved.rotation);
        }
        // Let the loading layer paint before synchronous GPU/BVH preparation.
        await new Promise(resolve => requestAnimationFrame(resolve));
        signal.throwIfAborted();
        await renderer.compileAsync(object, camera, scene);
        signal.throwIfAborted();
        const textures = new Set();
        object.traverse(node => {
            for (const material of [node.material].flat()) {
                if (!material) continue;
                for (const value of Object.values(material)) {
                    if (value?.isTexture) textures.add(value);
                }
            }
        });
        for (const texture of textures) renderer.initTexture(texture);
        await new Promise(resolve => requestAnimationFrame(resolve));
        signal.throwIfAborted();
        if (model.annotations?.length) prepareAnnotationGeometry(object);
    }

    function replaceModel(object, model) {
        const previous = current;
        const saved = modelViews.get(model.id);
        const previousView = previous && {
            position: previous.object.position.clone(),
            rotation: previous.object.rotation.clone(),
            target: control.target.clone(),
            offset: camera.position.clone().sub(control.target),
            viewportScale: viewportScale()
        };
        const comparisonView = model.caseId && previous?.model.caseId === model.caseId ? {
            cameraOffset: camera.position.clone().sub(control.target).divideScalar(fittedDistance),
            targetOffset: control.target.clone().sub(previous.sphere.center).divideScalar(previous.sphere.radius)
        } : null;
        const cameraPosition = camera.position.clone();
        const cameraTarget = control.target.clone();
        const previousDistance = fittedDistance;
        scene.add(object);
        if (previous) previous.object.visible = false;
        try {
            current = { model, object, sphere: null };
            frameModel(saved, comparisonView);
            boneTransparency.setModel(object, model);
            visualization.setModel(object, model);
            annotations.setModel(object, model, current.sphere.radius);
            viewerTools.setModel(model);
            // Retain the previous scene until the replacement has rendered once.
            renderer.render(scene, camera);
            ui.showModel(model);
        } catch (error) {
            object.removeFromParent();
            current = previous;
            fittedDistance = previousDistance;
            camera.position.copy(cameraPosition);
            control.target.copy(cameraTarget);
            if (previous) {
                previous.object.visible = true;
                updateLimits(previous.sphere.radius, camera.position.distanceTo(control.target));
                boneTransparency.setModel(previous.object, previous.model);
                visualization.setModel(previous.object, previous.model);
                annotations.setModel(previous.object, previous.model, previous.sphere.radius);
                viewerTools.setModel(previous.model);
                ui.showModel(previous.model);
            } else {
                boneTransparency.setModel(null);
                visualization.setModel(null);
                annotations.setModel(null);
                viewerTools.setModel(null);
            }
            requestRender();
            throw error;
        }
        if (previous) {
            modelViews.set(previous.model.id, previousView);
            previous.object.removeFromParent();
            disposeObject(previous.object);
        }
        requestRender();
    }

    function zoom(factor) {
        if (!current || requests.busy) return;
        annotationFocus.cancel();
        const distance = camera.position.clone().sub(control.target);
        distance.setLength(THREE.MathUtils.clamp(distance.length() * factor,
            control.minDistance, control.maxDistance));
        camera.position.copy(control.target).add(distance);
        control.update();
        requestRender();
    }

    const rounded = values => values.map(value => Number(value.toFixed(6)));

    function coordinateValues() {
        const { object } = current;
        const { x, y, z } = object.rotation;
        return {
            Posición: rounded(object.position.toArray()),
            Rotación: rounded([x, y, z]),
            Cámara: rounded(camera.position.toArray()),
            Objetivo: rounded(control.target.toArray())
        };
    }

    function toggleCoords() {
        coordsVisible = !coordsVisible && Boolean(current);
        ui.showCoords(coordsVisible ? coordinateValues() : null);
    }

    function adjustPose(key) {
        if (requests.busy || !coordsVisible || !current || !Object.hasOwn(poseAdjustments, key)) return false;
        annotationFocus.cancel();
        const [field, change] = poseAdjustments[key];
        if (field === 'rotation') current.object.rotation.y += change;
        else current.object.position[field] += change;
        requestRender();
        return true;
    }

    function resetPose() {
        if (requests.busy || !coordsVisible || !current) return;
        current.object.position.fromArray(current.model.position ?? [0, 0, 0]);
        current.object.rotation.set(...(current.model.rotation ?? [0, 0, 0]));
        reset();
    }

    function formatCalibration(values) {
        return JSON.stringify({
            id: current.model.id,
            position: values.Posición,
            rotation: values.Rotación,
            scale: rounded(current.object.scale.toArray()),
            camera: values.Cámara,
            target: values.Objetivo,
            framing: 'manual'
        }, null, 2);
    }

    async function copyCoords() {
        if (!current) return;
        const values = coordinateValues();
        ui.updateCoords(values);
        const raw = formatCalibration(values);
        const status = document.getElementById('copyStatus');
        const output = document.getElementById('coordsJson');
        output.value = raw;
        output.hidden = false;
        try {
            await navigator.clipboard.writeText(raw);
            if (!output.hidden && output.value === raw) status.textContent = 'Coordenadas copiadas.';
        } catch {
            if (!output.hidden && output.value === raw) {
                status.textContent = 'Selecciona el JSON para copiarlo.';
                output.focus();
                output.select();
            }
        }
    }

    function handleKeys(event) {
        if (requests.busy || !current || event.ctrlKey || event.altKey || event.metaKey) return;
        const angles = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] };
        if (Object.hasOwn(angles, event.key)) {
            annotationFocus.cancel();
            const displacement = camera.position.clone().sub(control.target);
            const spherical = new THREE.Spherical().setFromVector3(displacement);
            const [theta, phi] = angles[event.key];
            spherical.theta += theta;
            spherical.phi += phi;
            camera.position.copy(control.target).add(displacement.setFromSpherical(spherical.makeSafe()));
            control.update();
        } else if (event.key === '+' || event.key === '=') {
            zoom(0.82);
        } else if (event.key === '-') {
            zoom(1 / 0.82);
        } else if (event.key === 'Home') {
            reset();
        } else if (!adjustPose(event.key.toLowerCase())) {
            return;
        }
        event.preventDefault();
        requestRender();
    }
}
