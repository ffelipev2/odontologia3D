import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Vector3, Triangle } from '../vendor/three/three.module.js';
import { catalogGroups } from '../js/core/catalog.js';

const catalog = JSON.parse(await readFile(new URL('../js/data/models.json', import.meta.url), 'utf8'));
const integrity = JSON.parse(await readFile(new URL('../docs/case-06-integrity.json', import.meta.url), 'utf8'));
const stages = catalog.models.filter(model => model.caseId === '06');
const expectedAnnotations = {
    A: ['defecto-oseo-segmentario', 'extremo-oseo-anterior', 'extremo-oseo-posterior',
        'discontinuidad-mandibular', 'alteracion-arcada-dentaria'],
    B: ['injerto-oseo-cresta-iliaca', 'union-anterior-injerto', 'union-posterior-injerto',
        'placa-reconstruccion-mandibular', 'tornillos-fijacion', 'zona-edentula-derecha', 'zona-edentula-izquierda'],
    C: ['primer-implante-dental-derecho', 'segundo-implante-dental-derecho', 'implante-dental-izquierdo',
        'injerto-oseo-cresta-iliaca', 'placa-reconstruccion-mandibular'],
    D: ['rehabilitacion-protesica-posterior-derecha', 'rehabilitacion-protesica-posterior-izquierda',
        'injerto-oseo-mandibular', 'placa-reconstruccion', 'continuidad-arcada-dentaria']
};

// In these GLBs the metal and crowns share a material with other structures.
// These triangle indices identify the surfaces inspected in the supplied files.
const triangleByAnnotation = {
    C: {
        'primer-implante-dental-derecho': 495081,
        'segundo-implante-dental-derecho': 1617059,
        'implante-dental-izquierdo': 1048919
    },
    D: {
        'rehabilitacion-protesica-posterior-derecha': 168731,
        'rehabilitacion-protesica-posterior-izquierda': 1244265
    }
};

test('el caso 06 ocupa una sola entrada del menú con las cuatro etapas en orden', () => {
    const groups = catalogGroups(catalog.models, catalog.categories);
    const entries = groups.flatMap(group => group.entries).filter(([model]) => model.caseId === '06');
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0].map(model => model.stage), ['A', 'B', 'C', 'D']);
    assert.equal(new Set(stages.map(model => model.path)).size, 4);
    for (const model of stages) {
        assert.ok(model.stageLabel.startsWith(model.stage + ' · '));
        assert.deepEqual(model.annotations.map(annotation => annotation.id), expectedAnnotations[model.stage]);
        assert.deepEqual(model.scale, [100, 100, 100]);
        assert.deepEqual(model.rotation, [0, 0, 0]);
        assert.deepEqual(model.camera, stages[0].camera);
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
    const source = integrity.find(entry => entry.id === model.id);
    assert.equal(source.stage, model.stage);
    const asset = new URL('../' + model.path, import.meta.url);
    assert.equal(asset.pathname.split('/').at(-1), source.file);
    const bytes = await readFile(asset);
    assert.equal(bytes.length, source.sourceBytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256);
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
        const expectedTriangle = triangleByAnnotation[model.stage]?.[annotation.id];
        let distance = Infinity, inspectedSurfaceDistance = Infinity;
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
                distance = Math.min(distance, candidate);
                if (primitive.material === 0 && i / 3 === expectedTriangle) inspectedSurfaceDistance = candidate;
            }
        }
        assert.ok(distance < 0.000001, `${annotation.title}: fuera de la superficie (${distance})`);
        if (expectedTriangle !== undefined) {
            assert.ok(inspectedSurfaceDistance < 0.000001,
                `${annotation.title}: fuera de la plataforma o corona inspeccionada`);
        }
    }
});
