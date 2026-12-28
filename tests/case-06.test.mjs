import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Vector3, Triangle } from '../vendor/three/three.module.js';
import { catalogGroups } from '../js/core/catalog.js';

const catalog = JSON.parse(await readFile(new URL('../js/data/models.json', import.meta.url), 'utf8'));
const stages = catalog.models.filter(model => model.caseId === '06');
const expected = {
    C: { bytes: 63758280, sha256: '2554ab057588c6a18ef33069586b76b8a29b2de9dd1330427c2ecf30951f6dac',
        titles: ['Injerto óseo de cresta ilíaca', 'Unión anterior del injerto', 'Unión posterior del injerto',
            'Placa de reconstrucción mandibular', 'Tornillos de fijación', 'Primer implante dental derecho',
            'Segundo implante dental derecho', 'Implante dental izquierdo'] },
    D: { bytes: 63139872, sha256: '2493a9c36d0163ade21d1487e41df0180ad9e2e6136e9e949ab0b069c49f7d65',
        titles: ['Injerto óseo mandibular', 'Placa de reconstrucción', 'Rehabilitación protésica posterior derecha',
            'Rehabilitación protésica posterior izquierda', 'Restablecimiento de la continuidad de la arcada dentaria'] }
};

test('el caso 06 ocupa una sola entrada del menú con C y D, sin duplicar etapas', () => {
    const groups = catalogGroups(catalog.models, catalog.categories);
    const entries = groups.flatMap(group => group.entries).filter(([model]) => model.caseId === '06');
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0].map(model => model.stage), ['C', 'D']);
    assert.equal(new Set(stages.map(model => model.path)).size, 2);
    for (const model of stages) {
        assert.ok(model.stageLabel.startsWith(model.stage + ' · '));
        assert.deepEqual(model.annotations.map(annotation => annotation.title), expected[model.stage].titles);
        assert.equal(new Set(model.annotations.map(annotation => annotation.id)).size, model.annotations.length);
    }
});

test('las descripciones y la procedencia conservan los intervalos y la referencia del caso publicado', () => {
    const c = stages.find(model => model.stage === 'C'), d = stages.find(model => model.stage === 'D');
    assert.equal(c.description, 'Ocho meses después de la reconstrucción mandibular mediante injerto de cresta ilíaca, se instalaron dos implantes dentales en la región reconstruida derecha y uno en el lado contralateral.');
    assert.equal(d.description, 'Tras siete meses de osteointegración de los implantes, se realizó la rehabilitación mediante prótesis implantosoportadas, favoreciendo la recuperación de la oclusión, la función masticatoria y la fonética.');
    assert.equal(catalog.cases['06'].reference.doi, '10.33448/rsd-v10i2.12435');
    assert.equal(catalog.cases['06'].reference.url, 'https://doi.org/10.33448/rsd-v10i2.12435');
    for (const model of stages) {
        assert.match(model.provenance.description, /Representación anatómica educativa/);
        assert.match(model.provenance.description, /No corresponde a una reconstrucción tomográfica original/);
        assert.equal(model.license, undefined);
    }
});

for (const model of stages) test(`etapa ${model.stage}: GLB idéntico al entregado y puntos sobre las superficies correctas`, async () => {
    const bytes = await readFile(new URL('../' + model.path, import.meta.url));
    assert.equal(bytes.length, expected[model.stage].bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected[model.stage].sha256);
    assert.equal(bytes.readUInt32LE(8), bytes.length);
    const length = bytes.readUInt32LE(12);
    const document = JSON.parse(bytes.toString('utf8', 20, 20 + length));
    const binary = bytes.subarray(28 + length);
    function values(index) {
        const accessor = document.accessors[index], view = document.bufferViews[accessor.bufferView];
        const Type = accessor.componentType === 5126 ? Float32Array : Uint32Array;
        return new Type(binary.buffer, binary.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
            accessor.count * (accessor.type === 'VEC3' ? 3 : 1));
    }
    const primitives = document.meshes.flatMap(mesh => mesh.primitives.map(primitive => ({
        positions: values(primitive.attributes.POSITION), indices: values(primitive.indices), material: primitive.material
    })));
    const triangle = new Triangle(), closest = new Vector3();
    for (const annotation of model.annotations) {
        assert.ok(annotation.position.every(Number.isFinite));
        assert.ok(annotation.description.trim());
        const point = new Vector3().fromArray(annotation.position);
        let distance = Infinity, material;
        for (const primitive of primitives) {
            const { positions, indices } = primitive;
            for (let i = 0; i < indices.length; i += 3) {
                const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
                if (annotation.position.some((value, axis) =>
                    value < Math.min(positions[a + axis], positions[b + axis], positions[c + axis]) - 0.000001 ||
                    value > Math.max(positions[a + axis], positions[b + axis], positions[c + axis]) + 0.000001)) continue;
                triangle.a.fromArray(positions, a); triangle.b.fromArray(positions, b); triangle.c.fromArray(positions, c);
                triangle.closestPointToPoint(point, closest);
                const candidate = point.distanceTo(closest);
                if (candidate < distance) { distance = candidate; material = primitive.material; }
            }
        }
        assert.ok(distance < 0.000001, `${annotation.title}: fuera de la superficie (${distance})`);
        if (model.stage === 'C' && annotation.id.includes('implante-dental')) {
            assert.equal(material, 4, `${annotation.title}: debe señalar una plataforma de titanio`);
        }
        if (model.stage === 'D' && annotation.id.startsWith('rehabilitacion-protesica-')) {
            assert.equal(material, 3, `${annotation.title}: debe señalar una corona protésica`);
        }
    }
});
