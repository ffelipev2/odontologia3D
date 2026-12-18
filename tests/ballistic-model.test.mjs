import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';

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
