import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Vector3, Triangle } from '../vendor/three/three.module.js';
import { MeshoptDecoder } from '../vendor/three/addons/libs/meshopt_decoder.module.js';

const data = JSON.parse(await readFile(new URL('../js/data/models.json', import.meta.url), 'utf8'));
const model = data.models.find(item => item.id === 'bilateral-comminuted-mandibular-fracture-ballistic');

test('el modelo balístico ocupa Traumatología y tiene cinco anotaciones con coordenadas propias', () => {
    assert.equal(model.name, 'Fractura mandibular conminuta bilateral por proyectil balístico');
    assert.equal(data.categories.find(item => item.id === 'traumatologia-maxilofacial').models.at(-1), model.id);
    assert.deepEqual(model.annotations.map(item => item.title), [
        'Fractura conminuta derecha', 'Fractura conminuta izquierda',
        'Rama mandibular derecha afectada', 'Fragmentos óseos desplazados', 'Segmento anterior mandibular'
    ]);
    assert.equal(new Set(model.annotations.map(item => item.id)).size, 5);
    const otherPositions = new Set(data.models.filter(item => item.id !== model.id)
        .flatMap(item => item.annotations ?? []).map(item => JSON.stringify(item.position)));
    for (const item of model.annotations) {
        assert.equal(item.position.length, 3);
        assert.ok(item.position.every(Number.isFinite));
        assert.ok(item.description.trim().length > 0);
        assert.ok(!otherPositions.has(JSON.stringify(item.position)));
    }
});

test('la procedencia distingue el modelo sintético de la TC y la licencia de la publicación', () => {
    assert.match(model.provenance.description, /inteligencia artificial/);
    assert.match(model.provenance.description, /No corresponde a una reconstrucción directa/);
    assert.match(model.provenance.description, /validación anatómica especializada/);
    assert.equal(model.provenance.reference.doi, '10.52600/2763-583X.bjcr.2025.5.1.bjcr30');
    assert.equal(model.provenance.reference.url, 'https://doi.org/' + model.provenance.reference.doi);
    assert.equal(model.provenance.reference.license, 'CC BY 4.0');
    assert.match(model.provenance.licenseNote, /No se atribuye automáticamente/);
    assert.equal(model.license, undefined);
});

test('el recurso es un GLB completo y todos los puntos quedan dentro de su geometría local', async () => {
    const url = new URL('../' + model.path, import.meta.url);
    const file = await open(url);
    try {
        const header = Buffer.alloc(20);
        await file.read(header, 0, header.length, 0);
        assert.equal(header.toString('ascii', 0, 4), 'glTF');
        assert.equal(header.readUInt32LE(4), 2);
        assert.equal(header.readUInt32LE(8), (await stat(url)).size);
        const json = Buffer.alloc(header.readUInt32LE(12));
        await file.read(json, 0, json.length, 20);
        const gltf = JSON.parse(json.toString('utf8'));
        const position = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
        for (const annotation of model.annotations) {
            annotation.position.forEach((value, axis) =>
                assert.ok(value >= position.min[axis] && value <= position.max[axis]));
        }
    } finally {
        await file.close();
    }
});

test('la versión web cumple el presupuesto y sus buffers y texturas coinciden con el informe', async () => {
    const metrics = JSON.parse(await readFile(new URL('../docs/ballistic-optimization.json', import.meta.url), 'utf8'));
    const asset = await readFile(new URL('../' + model.path, import.meta.url));
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    assert.equal(asset.length, metrics.optimizedBytes);
    assert.equal(hash(asset), metrics.optimizedSha256);
    assert.ok(asset.length < 10_000_000);
    assert.ok(asset.length < metrics.sourceBytes * 0.2);
    assert.ok(metrics.triangleCount <= 400_000);
    assert.ok(metrics.simplificationRelativeError <= 0.001);
    assert.equal(metrics.borderLocked, true);
    const jsonLength = asset.readUInt32LE(12);
    const gltf = JSON.parse(asset.toString('utf8', 20, 20 + jsonLength));
    const binary = asset.subarray(28 + jsonLength);
    assert.ok(gltf.extensionsRequired.includes('EXT_meshopt_compression'));
    await MeshoptDecoder.ready;
    const buffers = new Map();
    for (const expected of metrics.geometry) {
        const view = gltf.bufferViews[expected.view];
        const extension = view.extensions.EXT_meshopt_compression;
        const decoded = new Uint8Array(view.byteLength);
        MeshoptDecoder.decodeGltfBuffer(decoded, extension.count, extension.byteStride,
            binary.subarray(extension.byteOffset, extension.byteOffset + extension.byteLength),
            extension.mode, extension.filter);
        assert.equal(hash(decoded), expected.sha256);
        buffers.set(expected.semantic, decoded);
    }
    for (const expected of metrics.textures) {
        assert.equal(expected.width, 2048);
        assert.equal(expected.height, 2048);
        const view = gltf.bufferViews[expected.view];
        assert.equal(hash(binary.subarray(view.byteOffset, view.byteOffset + view.byteLength)), expected.sha256);
    }
    const primitive = gltf.meshes[0].primitives[0];
    assert.equal(gltf.accessors[primitive.attributes.POSITION].count, metrics.vertexCount);
    assert.equal(gltf.accessors[primitive.indices].count / 3, metrics.triangleCount);
    // Detect anchors buried by a future replacement of this GLB.
    const indices = new Uint32Array(buffers.get('indices').buffer);
    const positions = new Float32Array(buffers.get('POSITION').buffer);
    assert.ok(positions.every(Number.isFinite));
    assert.ok(indices.every(index => index < metrics.vertexCount));
    const triangle = new Triangle(), closest = new Vector3();
    for (const annotation of model.annotations) {
        const point = new Vector3().fromArray(annotation.position);
        let distance = Infinity;
        for (let i = 0; i < indices.length; i += 3) {
            triangle.a.fromArray(positions, indices[i] * 3);
            triangle.b.fromArray(positions, indices[i + 1] * 3);
            triangle.c.fromArray(positions, indices[i + 2] * 3);
            triangle.closestPointToPoint(point, closest);
            const candidate = point.distanceTo(closest);
            if (Number.isFinite(candidate)) distance = Math.min(distance, candidate);
        }
        assert.ok(distance < 0.000001, `${annotation.title}: anchor off surface (${distance})`);
    }
});
