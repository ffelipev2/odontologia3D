// Optional source details belong to the selected model, never to the whole catalog.
export function setupModelInfo(container, cases) {
    const clinical = document.createElement('section');
    clinical.className = 'model-source';
    clinical.hidden = true;
    container.append(clinical);
    const section = document.createElement('section');
    section.className = 'model-source';
    section.hidden = true;
    section.setAttribute('aria-labelledby', 'model-source-title');
    container.append(section);

    function paragraph(text) {
        const element = document.createElement('p');
        element.textContent = text;
        return element;
    }

    function externalLink(text, url) {
        const link = document.createElement('a');
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:') throw new Error('La referencia debe usar HTTPS.');
        link.href = parsed.href;
        link.textContent = text;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        return link;
    }

    return function showModelInfo(model) {
        clinical.replaceChildren();
        clinical.hidden = !model.clinicalDetails;
        if (model.clinicalDetails) {
            const structures = document.createElement('h3');
            structures.textContent = 'Estructuras de interés';
            const list = document.createElement('ul');
            for (const name of model.clinicalDetails.structures) {
                const item = document.createElement('li');
                item.textContent = name;
                list.append(item);
            }
            const objective = document.createElement('h3');
            objective.textContent = 'Objetivo educativo';
            clinical.append(structures, list, objective, paragraph(model.clinicalDetails.objective));
        }
        section.replaceChildren();
        const provenance = model.provenance;
        section.hidden = !provenance;
        if (!provenance) return;
        const heading = document.createElement('h3');
        heading.id = 'model-source-title';
        heading.textContent = 'Procedencia del modelo';
        section.append(heading, paragraph(provenance.description));
        const source = cases[model.caseId] ?? provenance;
        const reference = source.reference;
        if (!reference) return;
        const bibliography = document.createElement('h3');
        bibliography.textContent = 'Referencia bibliográfica';
        const publication = paragraph(reference.citation);
        const doi = document.createElement('p');
        doi.append(externalLink(`DOI: ${reference.doi}`, reference.url));
        const license = document.createElement('p');
        license.append('Licencia de la publicación: ',
            externalLink(reference.license, reference.licenseUrl), '.');
        section.append(bibliography, publication, doi);
        if (reference.publicationUrl) {
            const original = document.createElement('p');
            original.append(externalLink('Consultar publicación original', reference.publicationUrl));
            section.append(original);
        }
        if (reference.fullTextUrl) {
            const fullText = document.createElement('p');
            fullText.append(externalLink('Publicación completa', reference.fullTextUrl));
            section.append(fullText);
        }
        section.append(license, paragraph(source.licenseNote));
    };
}
