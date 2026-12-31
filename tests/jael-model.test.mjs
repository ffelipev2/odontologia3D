import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { DoubleSide, Group, Mesh, MeshStandardMaterial, Triangle, Vector3 } from '../vendor/three/three.module.js';
import { setupModelVisualization } from '../js/core/model-visualization.js';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('js/data/models.json', root)));
const model = catalog.models.find(model => model.caseId === '07');

test('el GLB del caso 07 conserva los materiales, los nodos y los nueve anclajes inspeccionados', async () => {
    const asset = await readFile(new URL(model.path, root));
    assert.equal(asset.length, 48715408);
    assert.equal(createHash('sha256').update(asset).digest('hex'),
        '0d62d0547a25e563d03197e80f594a7d33bdce54fe84aafed82d08a654cc76da');
    const jsonLength = asset.readUInt32LE(12);
    const document = JSON.parse(asset.toString('utf8', 20, 20 + jsonLength));
    const start = 28 + jsonLength;
    assert.deepEqual(document.nodes.map(node => node.name), ['Craneo', 'Mandibula', 'Fragmento']);
    assert.equal(model.annotations.length, 9);
    const triangles = [29, 465961, 486665, 235, 9, 382335, 306947, 5, 19];
    function series(index, width) {
        const accessor = document.accessors[index];
        const view = document.bufferViews[accessor.bufferView];
        const Type = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[accessor.componentType];
        const offset = start + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
        return new Type(asset.buffer, asset.byteOffset + offset, accessor.count * width);
    }
    const point = new Vector3();
    const closest = new Vector3();
    const triangle = new Triangle();
    for (const [index, entry] of model.annotations.entries()) {
        const node = document.nodes.find(node => node.name === entry.object);
        const primitive = document.meshes[node.mesh].primitives[0];
        const indices = series(primitive.indices, 1);
        const vertices = series(primitive.attributes.POSITION, 3);
        const scale = new Vector3().fromArray(node.scale);
        for (const [corner, vertex] of [triangle.a, triangle.b, triangle.c].entries()) {
            const vertexIndex = indices[triangles[index] * 3 + corner];
            vertex.fromArray(vertices, vertexIndex * 3).multiply(scale);
        }
        point.fromArray(entry.position);
        triangle.closestPointToPoint(point, closest);
        assert.ok(closest.distanceTo(point) < 1e-7, entry.title);
    }
    assert.equal(model.annotations.find(entry => entry.id === 'linea-media').position[0], 0);
    assert.equal(catalog.cases['07'].reference.doi, '10.14428/nemesis.v24i1.66623');
});

test('la visualización combina controles y restaura los estados manuales al cerrar la anotación', () => {
    function button() {
        return Object.assign(new EventTarget(), { setAttribute(name, value) { this[name] = value; } });
    }
    const jaw = button();
    const fragment = button();
    const transparent = button();
    const controls = { '[data-part="jaw"]': jaw, '[data-part="fragment"]': fragment,
        '[data-part="transparent"]': transparent };
    const panel = {
        querySelector: selector => controls[selector],
        parentElement: { classList: { toggle() {} } }
    };
    const compact = Object.assign(new EventTarget(), { matches: true });
    const view = setupModelVisualization({ panel, requestRender() {}, compact, reducedMotion: { matches: true } });
    const skullMaterial = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.78 });
    const metalMaterial = new MeshStandardMaterial({ metalness: 0.68, roughness: 0.43 });
    const skull = Object.assign(new Mesh(undefined, skullMaterial), { name: 'Craneo' });
    const jawMesh = Object.assign(new Mesh(), { name: 'Mandibula' });
    const metalMesh = Object.assign(new Mesh(undefined, metalMaterial), { name: 'Fragmento' });
    const object = new Group().add(skull, jawMesh, metalMesh);

    view.setModel(object, model);
    assert.equal(panel.hidden, false);
    assert.equal(panel.open, false);
    assert.equal(skull.material, skullMaterial);
    assert.deepEqual([jaw['aria-pressed'], fragment['aria-pressed'], transparent['aria-pressed']], ['true','true','false']);

    view.showPoint({ jaw: false, transparent: true });
    assert.equal(jawMesh.visible, false);
    assert.notEqual(skull.material, skullMaterial);
    assert.equal(skull.material.opacity, 0.25);
    assert.equal(skull.material.depthWrite, false);
    assert.equal(metalMesh.material, metalMaterial);
    assert.equal(metalMaterial.opacity, 1);
    assert.equal(metalMaterial.metalness, 0.68);
    let disposed = false;
    skull.material.addEventListener('dispose', () => { disposed = true; });

    fragment.dispatchEvent(new Event('click'));
    view.closePoint();
    assert.equal(jawMesh.visible, true);
    assert.equal(metalMesh.visible, false);
    assert.equal(skull.material, skullMaterial);
    assert.equal(skullMaterial.side, DoubleSide);

    view.showPoint({ jaw: false });
    transparent.dispatchEvent(new Event('click'));
    view.closePoint();
    assert.equal(skull.material.opacity, 0.25);
    assert.equal(jawMesh.visible, true);
    assert.equal(metalMesh.visible, false);
    view.setModel(null);
    assert.equal(panel.hidden, true);
    assert.equal(skull.material, skullMaterial);
    assert.equal(disposed, true);
});
