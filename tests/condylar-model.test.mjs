import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Group, Mesh, MeshStandardMaterial, DoubleSide, Triangle, Vector3 } from '../vendor/three/three.module.js';
import { setupBoneTransparency } from '../js/core/bone-transparency.js';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('js/data/models.json', root)));
const model = catalog.models.find(model => model.caseId === '06');
const report = JSON.parse(await readFile(new URL('docs/condylar-model.json', root)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('el caso 06 tiene una sola etapa, siete puntos propios y licencia solo de la publicación', () => {
    assert.equal(catalog.models.filter(model => model.caseId === '06').length, 1);
    assert.equal(model.stage, undefined);
    assert.equal(model.annotations.length, 7);
    assert.equal(new Set(model.annotations.map(entry => entry.id)).size, 7);
    assert.deepEqual(model.annotations.filter(entry => entry.revealBone).map(entry => entry.id),
        ['fragmento-metalico-retenido', 'fosa-infratemporal']);
    assert.equal(catalog.models.filter(model => model.boneTransparency).length, 1);
    assert.equal(catalog.cases['06'].reference.doi, '10.5624/isd.2018.48.4.295');
    assert.equal(catalog.cases['06'].reference.license, 'CC BY-NC 3.0');
    assert.equal(model.license, undefined);
});

test('el GLB conserva todos los bytes originales y cada anclaje toca su malla en el lado izquierdo', async () => {
    const asset = await readFile(new URL(model.path, root));
    assert.equal(asset.length, report.bytes);
    assert.equal(hash(asset), report.sha256);
    assert.equal(asset.toString('ascii', 0, 4), 'glTF');
    assert.equal(asset.readUInt32LE(8), asset.length);
    const jsonLength = asset.readUInt32LE(12);
    const gltf = JSON.parse(asset.toString('utf8', 20, 20 + jsonLength));
    const binary = asset.subarray(28 + jsonLength);
    assert.deepEqual(gltf.nodes.map(node => node.name), ['Hueso', 'Fragmento']);
    assert.equal(gltf.images, undefined);
    const accessor = id => {
        const a = gltf.accessors[id], view = gltf.bufferViews[a.bufferView];
        const count = a.count * (a.type === 'VEC3' ? 3 : 1);
        const bytes = binary.subarray((view.byteOffset ?? 0) + (a.byteOffset ?? 0));
        const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
        return new Type(bytes.buffer, bytes.byteOffset, count);
    };
    for (const entry of model.annotations) {
        // Patient left is +X. The region/fossa anchor is on its actual bony boundary.
        assert.ok(entry.position[0] > 0);
        const mesh = gltf.meshes[entry.id === 'fragmento-metalico-retenido' ? 1 : 0];
        const primitive = mesh.primitives[0];
        const positions = accessor(primitive.attributes.POSITION), indices = accessor(primitive.indices);
        const triangle = new Triangle(), nearest = new Vector3();
        for (const coordinates of [entry.position, entry.alternatePosition].filter(Boolean)) {
            const point = new Vector3().fromArray(coordinates);
            let distance = Infinity;
            for (let i = 0; i < indices.length; i += 3) {
                triangle.a.fromArray(positions, indices[i] * 3);
                triangle.b.fromArray(positions, indices[i + 1] * 3);
                triangle.c.fromArray(positions, indices[i + 2] * 3);
                triangle.closestPointToPoint(point, nearest);
                distance = Math.min(distance, nearest.distanceTo(point));
            }
            assert.ok(distance < 1e-6, `${entry.title}: distancia a superficie ${distance}`);
        }
    }
});

test('las cuatro etapas anteriores permanecen respaldadas fuera del catálogo', async () => {
    for (const backup of report.backups) {
        assert.equal(hash(await readFile(new URL(backup.path, root))), backup.sha256);
        assert.ok(!catalog.models.some(model => model.path.includes(backup.path.split('/').at(-1))));
    }
});

function fixture(reduce = false) {
    const button = new EventTarget();
    const attributes = new Map();
    button.setAttribute = (key, value) => attributes.set(key, value);
    const scene = new Group();
    const bone = new Mesh(undefined, new MeshStandardMaterial({ side: DoubleSide, roughness: 0.78 }));
    bone.name = 'Hueso';
    const metal = new Mesh(undefined, new MeshStandardMaterial({ metalness: 0.68, roughness: 0.43 }));
    metal.name = 'Fragmento';
    scene.add(bone, metal);
    const controller = setupBoneTransparency({ button, requestRender() {}, reducedMotion: { matches: reduce } });
    controller.setModel(scene, model);
    return { button, attributes, scene, bone, metal, controller };
}

test('la transición es gradual, reversible y conserva el acero opaco con profundidad activa', () => {
    const { controller, bone, metal, attributes } = fixture();
    const start = performance.now();
    controller.setEnabled(true);
    controller.update(start + 210);
    assert.ok(bone.material.opacity < 1 && bone.material.opacity > 0.2);
    assert.equal(bone.material.transparent, true);
    assert.equal(bone.material.depthWrite, false);
    assert.equal(bone.material.depthTest, true);
    assert.ok(bone.renderOrder > metal.renderOrder);
    assert.equal(metal.material.opacity, 1);
    assert.equal(metal.material.transparent, false);
    assert.equal(metal.material.depthWrite, true);
    assert.equal(metal.material.depthTest, true);
    controller.setEnabled(false);
    controller.update(performance.now() + 500);
    assert.equal(bone.material.opacity, 1);
    assert.equal(bone.material.transparent, false);
    assert.equal(bone.material.depthWrite, true);
    assert.equal(bone.material.side, DoubleSide);
    assert.equal(attributes.get('aria-pressed'), 'false');
});

test('cambiar de modelo durante la transición cancela su efecto y regresar empieza opaco', () => {
    const { controller, scene, bone, button } = fixture();
    controller.setEnabled(true);
    controller.update(performance.now() + 200);
    controller.setModel(new Group(), { id: 'otro' });
    controller.update(performance.now() + 500);
    assert.equal(bone.material.opacity, 1);
    assert.equal(button.hidden, true);
    assert.equal(scene.userData.boneTransparency, undefined);
    controller.setModel(scene, model);
    assert.equal(bone.material.opacity, 1);
    assert.equal(button.hidden, false);
    controller.suspend(true);
    assert.equal(button.disabled, true);
});

test('reducir movimiento aplica inmediatamente el 20 % sin alterar la geometría', () => {
    const { controller, bone, metal } = fixture(true);
    const boneGeometry = bone.geometry, metalGeometry = metal.geometry;
    controller.setEnabled(true);
    assert.equal(bone.material.opacity, 0.2);
    assert.equal(bone.geometry, boneGeometry);
    assert.equal(metal.geometry, metalGeometry);
    controller.setEnabled(false);
    assert.equal(bone.material.opacity, 1);
});
