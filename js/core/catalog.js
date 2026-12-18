// The catalog structure is data-driven; model objects remain the loader's source of truth.
export function catalogGroups(models, categories) {
    const byId = new Map(models.map(model => [model.id, model]));
    const assigned = new Set();
    const categoryIds = new Set();
    if (!Array.isArray(categories) || !categories.length) {
        throw new Error('El catálogo no tiene categorías definidas.');
    }
    const groups = categories.map(category => {
        if (!category || !['id', 'name'].every(key =>
            typeof category[key] === 'string' && category[key].trim()) ||
            !Array.isArray(category.models) || categoryIds.has(category.id)) {
            throw new Error('Las categorías del catálogo no son válidas.');
        }
        categoryIds.add(category.id);
        const entries = category.models.map(id => {
            if (!byId.has(id) || assigned.has(id)) {
                throw new Error(`Modelo inexistente o repetido en el catálogo: ${id}`);
            }
            assigned.add(id);
            return byId.get(id);
        }).filter(model => !model.hidden);
        return { id: category.id, name: category.name, models: entries };
    }).filter(group => group.models.length);
    if (models.some(model => !model.hidden && !assigned.has(model.id))) {
        throw new Error('Hay modelos visibles sin una categoría asignada.');
    }
    return groups;
}

export function setupCatalog({ container, groups, initialModelId, onSelect }) {
    const modelButtons = new Map();
    const groupStates = [];
    let activeGroup;

    function expand(state, expanded) {
        if (!expanded && state === activeGroup) return;
        state.toggle.setAttribute('aria-expanded', String(expanded));
        state.section.dataset.expanded = String(expanded);
        state.region.inert = !expanded;
        state.region.setAttribute('aria-hidden', String(!expanded));
    }

    const fragment = document.createDocumentFragment();
    groups.forEach((group, index) => {
        const section = document.createElement('section');
        section.className = 'catalog-group';
        section.dataset.category = group.id;
        const heading = document.createElement('h2');
        heading.className = 'catalog-heading';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'catalog-category-toggle';
        toggle.id = `catalog-category-${index}`;
        toggle.setAttribute('aria-controls', `catalog-models-${index}`);
        toggle.setAttribute('aria-disabled', 'false');
        const chevron = document.createElement('span');
        chevron.className = 'catalog-chevron';
        chevron.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = group.name;
        toggle.append(chevron, label);
        heading.append(toggle);

        const region = document.createElement('div');
        region.id = `catalog-models-${index}`;
        region.className = 'catalog-category-content';
        region.setAttribute('role', 'region');
        region.setAttribute('aria-labelledby', toggle.id);
        const clip = document.createElement('div');
        clip.className = 'catalog-category-clip';
        const list = document.createElement('div');
        list.className = 'catalog-models';
        const state = { section, toggle, region };
        groupStates.push(state);

        for (const model of group.models) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'model-button';
            button.dataset.model = model.id;
            const modelLabel = document.createElement('span');
            modelLabel.className = 'catalog-model-label';
            modelLabel.textContent = model.name;
            button.append(modelLabel);
            button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', () => onSelect(model));
            modelButtons.set(model.id, { button, state });
            list.append(button);
        }
        clip.append(list);
        region.append(clip);
        section.append(heading, region);
        fragment.append(section);
        toggle.addEventListener('click', () =>
            expand(state, toggle.getAttribute('aria-expanded') !== 'true'));
        expand(state, group.models.some(model => model.id === initialModelId));
    });
    container.replaceChildren(fragment);

    return {
        setActive(id) {
            const selected = modelButtons.get(id);
            if (!selected) return;
            activeGroup = selected.state;
            expand(activeGroup, true);
            for (const state of groupStates) {
                const active = state === activeGroup;
                state.toggle.setAttribute('aria-disabled', String(active));
                state.toggle.title = active ? 'La categoría del modelo activo permanece abierta' : '';
            }
            for (const [modelId, { button }] of modelButtons) {
                const active = modelId === id;
                button.setAttribute('aria-pressed', String(active));
                if (active) button.setAttribute('aria-current', 'true');
                else button.removeAttribute('aria-current');
            }
        }
    };
}
