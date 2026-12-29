import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { disposeObject } from './utils.js';
import { download } from './download.js?v=model-loading-2';

export async function loadModel(model, { signal, onProgress, onPrepare }) {
    const url = new URL(model.path, document.baseURI);
    const extension = url.pathname.split('.').pop().toLowerCase();
    const manager = new THREE.LoadingManager();
    let object;
    let materials;
    let pendingTextures;
    let textureError;
    manager.onError = path => { textureError ??= path; };
    try {
        if (extension === 'obj' && model.mtl) {
            const materialUrl = new URL(model.mtl, document.baseURI);
            const response = await fetch(materialUrl, { signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}: ${materialUrl.pathname}`);
            const mtl = await response.text();
            signal.throwIfAborted();
            manager.onStart = () => {
                pendingTextures = new Promise(resolve => { manager.onLoad = resolve; });
            };
            materials = new MTLLoader(manager).parse(mtl, new URL('.', materialUrl).href);
        }

        const data = await download(url, signal, onProgress);
        signal.throwIfAborted();
        onPrepare();
        await new Promise(resolve => requestAnimationFrame(resolve));
        signal.throwIfAborted();
        if (extension === 'glb' || extension === 'gltf') {
            const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
            const input = extension === 'glb' ? data : new TextDecoder().decode(data);
            object = (await loader.parseAsync(input, new URL('.', url).href)).scene;
        } else if (extension === 'obj') {
            const loader = new OBJLoader(manager);
            if (materials) loader.setMaterials(materials);
            object = loader.parse(new TextDecoder().decode(data));
            await pendingTextures;
            if (textureError) throw new Error(`No se pudo cargar la textura ${textureError}`);
        } else if (extension === 'stl') {
            object = new THREE.Mesh(new STLLoader(manager).parse(data),
                new THREE.MeshStandardMaterial({ color: 0xdededf, roughness: 0.78 }));
        } else {
            throw new Error(`Formato no compatible: ${extension}`);
        }

        signal.throwIfAborted();
        if (textureError) throw new Error(`No se pudo cargar la textura ${textureError}`);
        object.position.fromArray(model.position ?? [0, 0, 0]);
        object.rotation.set(...(model.rotation ?? [0, 0, 0]));
        object.scale.fromArray(model.scale ?? [1, 1, 1]);
        const bounds = new THREE.Box3().setFromObject(object);
        if (bounds.isEmpty() || !bounds.getSize(new THREE.Vector3()).toArray().every(Number.isFinite)) {
            throw new Error('El modelo no tiene geometría válida.');
        }
        return object;
    } catch (error) {
        if (object) disposeObject(object);
        throw error;
    }
}
