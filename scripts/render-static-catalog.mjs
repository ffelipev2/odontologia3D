import { access, readFile, writeFile } from 'node:fs/promises';
import { catalogGroups } from '../js/core/catalog.js';

const root = new URL('../', import.meta.url);
const index = new URL('index.html', root);
const catalog = JSON.parse(await readFile(new URL('js/data/models.json', root), 'utf8'));
const groups = catalogGroups(catalog.models, catalog.categories);
const escape = value => String(value).replace(/[&<>"']/g,
    character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const fallbackId = model => `ficha-${model.id}`;
const imagePath = model => `img/previews/${model.id}.jpg`;

function label(model) {
    const number = model.caseId ? `Caso ${model.caseId} · ` : '';
    const stage = model.stageLabel ? ` · ${model.stageLabel}` :
        model.stage ? ` · ${model.stage[0].toUpperCase()}${model.stage.slice(1)}` : '';
    return `${number}${model.name}${stage}`;
}

function article(model, first) {
    const source = catalog.cases?.[model.caseId] ?? model.provenance;
    const reference = source?.reference;
    const [width, height] = model.caseId === '01' ? [1200, 630] : [720, 540];
    const id = escape(fallbackId(model));
    const lines = [
        `            <article id="${id}" aria-labelledby="${id}-titulo">`,
        `                <h3 id="${id}-titulo">${escape(label(model))}</h3>`,
        `                <img src="${escape(imagePath(model))}" alt="${escape(model.name)}" width="${width}" height="${height}"${first ? '' : ' loading="lazy"'} decoding="async">`,
        `                <p>${escape(model.description)}</p>`
    ];
    if (model.clinicalDetails) {
        lines.push(
            '                <h4>Estructuras de interés</h4>',
            '                <ul>',
            ...model.clinicalDetails.structures.map(name => `                    <li>${escape(name)}</li>`),
            '                </ul>',
            '                <h4>Objetivo educativo</h4>',
            `                <p>${escape(model.clinicalDetails.objective)}</p>`
        );
    }
    if (model.provenance?.description) lines.push(`                <p>${escape(model.provenance.description)}</p>`);
    if (reference) {
        lines.push(
            `                <p><cite>${escape(reference.citation)}</cite> <a href="${escape(reference.url)}">DOI: ${escape(reference.doi)}</a></p>`
        );
        if (reference.publicationUrl) lines.push(
            `                <p><a href="${escape(reference.publicationUrl)}" target="_blank" rel="noopener noreferrer">Consultar publicación original</a></p>`
        );
        if (reference.fullTextUrl) lines.push(
            `                <p><a href="${escape(reference.fullTextUrl)}">Publicación completa</a></p>`
        );
        lines.push(
            `                <p>Licencia de la publicación: <a href="${escape(reference.licenseUrl)}">${escape(reference.license)}</a>.</p>`,
            `                <p>${escape(source.licenseNote)}</p>`
        );
    }
    if (model.annotations?.length) lines.push(
        '                <details>',
        '                    <summary>Anotaciones</summary>',
        '                    <dl>',
        ...model.annotations.flatMap(({ title, description }) => [
            `                        <dt>${escape(title)}</dt>`,
            `                        <dd>${escape(description)}</dd>`
        ]),
        '                    </dl>',
        '                </details>'
    );
    return [...lines, '                <p><a href="#staticModelMenu">Cambiar modelo</a></p>', '            </article>'];
}

const firstModel = groups[0].entries[0][0];
const models = groups.flatMap(group => group.entries.flat());
await Promise.all(models.map(model => access(new URL(imagePath(model), root))));
const html = [
    '    <!-- BEGIN STATIC CATALOG -->',
    '    <main id="staticCatalog" class="static-catalog" aria-labelledby="staticTitle">',
    '        <h1 id="staticTitle">Visor Anatómico 3D de Odontología</h1>',
    '        <div class="static-actions">',
    '            <details id="staticModelMenu">',
    '                <summary class="control">Cambiar modelo</summary>',
    '                <nav aria-label="Seleccionar una ficha de modelo">',
    '                    <ul>',
    ...models.map(model =>
        `                        <li><a href="#${escape(fallbackId(model))}">${escape(label(model))}</a></li>`),
    '                    </ul>',
    '                </nav>',
    '            </details>',
    '            <a class="control" href="./">Reintentar visor 3D</a>',
    '        </div>',
    ...groups.flatMap(group => [
        `        <section aria-labelledby="fichas-${escape(group.id)}">`,
        `            <h2 id="fichas-${escape(group.id)}">${escape(group.name)}</h2>`,
        ...group.entries.flat().flatMap(model => article(model, model === firstModel)),
        '        </section>'
    ]),
    '    </main>',
    '    <!-- END STATIC CATALOG -->'
];

const before = await readFile(index, 'utf8');
const newline = before.includes('\r\n') ? '\r\n' : '\n';
const region = /^    <!-- BEGIN STATIC CATALOG -->[\s\S]*?^    <!-- END STATIC CATALOG -->/m;
if (!region.test(before)) throw new Error('No se encontró el bloque del catálogo estático en index.html.');
const after = before.replace(region, () => html.join(newline));
if (process.argv.includes('--check')) {
    if (before !== after) throw new Error('El catálogo estático está desactualizado.');
} else if (before !== after) {
    await writeFile(index, after);
}
