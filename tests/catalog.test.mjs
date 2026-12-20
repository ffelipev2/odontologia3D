import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalogGroups } from '../js/core/catalog.js';

const catalog = JSON.parse(await readFile(new URL('../js/data/models.json', import.meta.url), 'utf8'));

test('las cuatro categorías contienen exactamente los diez modelos visibles, en el orden solicitado', () => {
    const groups = catalogGroups(catalog.models, catalog.categories);
    assert.deepEqual(groups.map(group => [group.name, group.models.map(model => model.id)]), [
        ['Anatomía craneofacial', ['jaw3']],
        ['Anatomía dental', ['molar-longitudinal-section', 'tooth']],
        ['Traumatología maxilofacial', [
            'bilateral-comminuted-mandibular-fracture-ballistic',
            'panfacial-fracture-ballistic', 'perdida-osea-craneofacial-balistica',
            'fractura-orbitocigomatica-frontotemporal-balistica',
            'fractura-mandibular-conminuta-balistica-preoperatorio'
        ]],
        ['Implantología y cirugía', ['dental-implant-section', 'third-molar-horizontal']]
    ]);
    assert.equal(groups.flatMap(group => group.models).length, 10);
    assert.equal(groups[0].models[0], catalog.models[0]);
});

test('se puede ampliar el catálogo con datos, sin cambiar la interfaz', () => {
    const model = { id: 'future', name: 'Future model', path: './future.glb' };
    const groups = catalogGroups([...catalog.models, model], [
        ...catalog.categories, { id: 'future-category', name: 'Future category', models: ['future'] }
    ]);
    assert.equal(groups.at(-1).models[0], model);
});

test('los modelos ocultos y las categorías vacías no generan elementos de relleno', () => {
    const models = [{ id: 'visible' }, { id: 'hidden', hidden: true }];
    assert.deepEqual(catalogGroups(models, [
        { id: 'a', name: 'A', models: ['visible'] },
        { id: 'b', name: 'B', models: ['hidden'] },
        { id: 'c', name: 'C', models: [] }
    ]).map(group => group.id), ['a']);
});

test('rechaza referencias inexistentes, modelos repetidos o modelos visibles sin categoría', () => {
    const models = [{ id: 'one' }, { id: 'two' }];
    assert.throws(() => catalogGroups(models, [{ id: 'a', name: 'A', models: ['missing'] }]));
    assert.throws(() => catalogGroups(models, [
        { id: 'a', name: 'A', models: ['one', 'two'] },
        { id: 'b', name: 'B', models: ['one'] }
    ]));
    assert.throws(() => catalogGroups(models, [{ id: 'a', name: 'A', models: ['one'] }]));
});

test('rechaza categorías duplicadas o sin nombre', () => {
    assert.throws(() => catalogGroups([{ id: 'one' }], [
        { id: 'a', name: 'A', models: ['one'] }, { id: 'a', name: 'B', models: [] }
    ]));
    assert.throws(() => catalogGroups([{ id: 'one' }], [{ id: 'a', name: '', models: ['one'] }]));
});
