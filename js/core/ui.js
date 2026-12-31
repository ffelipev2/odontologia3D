import { setupCatalog } from './catalog.js';
import { setupModelInfo } from './model-info.js?v=jael-1';

const stageLabels = {
    preoperatorio: 'Preoperatorio',
    postoperatorio: 'Postoperatorio'
};

export function setupUI({ initialModelId, groups, cases, requestModel, reset, zoom, calibration, toggleCoords,
    copyCoords, formatCalibration, adjustPose, resetPose }) {
    const byId = id => document.getElementById(id);
    const mobile = matchMedia('(max-width: 800px), (max-width: 1100px) and (max-height: 500px)');
    const workspace = byId('workspace');
    const sidebar = byId('sidebar');
    const menuToggle = byId('menuToggle');
    const info = byId('infoPanel');
    const showModelInfo = setupModelInfo(info, cases);
    const infoToggle = byId('infoToggle');
    const infoDock = byId('infoDock');
    const backdrop = byId('drawerBackdrop');
    const canvas = byId('c');
    const coords = byId('coordsPanel');
    const coordsToggle = byId('btn-toggle-coords');
    const loading = byId('loadingOverlay');
    const loadingTitle = byId('loader-title');
    const progress = byId('loader-progress');
    const error = byId('viewerError');
    const retry = byId('retry');
    const caseStages = byId('caseStages');
    const controls = ['btn-reset', 'zoomIn', 'zoomOut'].map(byId);
    const viewport = byId('viewport');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let loadingExit;
    let menuOpen = false;
    let infoOpen = false;
    let infoTrigger = infoToggle;
    let displayedModel;
    let displayedStages;

    function cancelLoading() {
        loadingExit?.cancel();
        loadingExit = undefined;
        loading.hidden = true;
    }

    function showCaseStages(stages, id) {
        if (stages !== displayedStages) {
            displayedStages = stages;
            caseStages.hidden = stages.length < 2;
            const buttons = caseStages.hidden ? [] : stages.map(model => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'control';
                button.value = model.id;
                button.textContent = model.stageLabel ?? stageLabels[model.stage] ?? model.stage;
                button.addEventListener('click', () => requestModel(model));
                return button;
            });
            caseStages.replaceChildren(...buttons);
        }
        for (const button of caseStages.children) {
            button.setAttribute('aria-pressed', String(button.value === id));
        }
    }

    function clearExport() {
        byId('coordsJson').hidden = true;
        byId('copyStatus').textContent = '';
    }

    function syncPanels() {
        sidebar.hidden = mobile.matches && !menuOpen;
        sidebar.classList.toggle('panel-open', menuOpen);
        info.hidden = !infoOpen;
        workspace.classList.toggle('info-open', infoOpen);
        menuToggle.setAttribute('aria-expanded', String(menuOpen && mobile.matches));
        infoToggle.setAttribute('aria-expanded', String(infoOpen));
        infoDock.setAttribute('aria-expanded', String(infoOpen));
        backdrop.hidden = !mobile.matches || !(menuOpen || infoOpen);
    }

    function togglePanel(panel, trigger) {
        if (panel === 'catalog') {
            menuOpen = !menuOpen;
            if (menuOpen) infoOpen = false;
            syncPanels();
            (menuOpen ? byId('closeMenu') : menuToggle).focus();
        } else {
            infoOpen = !infoOpen;
            if (infoOpen && trigger) infoTrigger = trigger;
            if (mobile.matches && infoOpen) menuOpen = false;
            syncPanels();
            const returnFocus = !mobile.matches && infoTrigger === infoDock ? infoToggle : infoTrigger;
            (infoOpen ? byId('closeInfo') : returnFocus).focus();
        }
    }

    function closeDrawer() {
        if (infoOpen) togglePanel('info');
        else if (mobile.matches && menuOpen) togglePanel('catalog');
        else if (!coords.hidden) closeCoordinates();
    }

    function closeCoordinates() {
        toggleCoords();
        (mobile.matches ? menuToggle : coordsToggle).focus();
    }

    const catalog = setupCatalog({
        container: byId('modelList'), groups, initialModelId,
        onSelect(model) {
            if (mobile.matches) {
                menuOpen = false;
                syncPanels();
                canvas.focus({ preventScroll: true });
            }
            requestModel(model);
        }
    });

    menuToggle.addEventListener('click', () => togglePanel('catalog'));
    byId('closeMenu').addEventListener('click', () => togglePanel('catalog'));
    infoToggle.addEventListener('click', () => togglePanel('info', infoToggle));
    infoDock.addEventListener('click', () => togglePanel('info', infoDock));
    byId('closeInfo').addEventListener('click', () => togglePanel('info'));
    backdrop.addEventListener('click', closeDrawer);
    mobile.addEventListener('change', () => {
        menuOpen = false;
        syncPanels();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') closeDrawer();
    });
    byId('btn-reset').addEventListener('click', reset);
    byId('zoomIn').addEventListener('click', () => zoom(0.82));
    byId('zoomOut').addEventListener('click', () => zoom(1 / 0.82));
    coordsToggle.hidden = !calibration;
    coordsToggle.addEventListener('click', () => {
        if (mobile.matches) {
            menuOpen = false;
            syncPanels();
        }
        toggleCoords();
        (coords.hidden ? canvas : byId('closeCoords')).focus();
    });
    byId('closeCoords').addEventListener('click', closeCoordinates);
    byId('coordAdjustments').addEventListener('click', event => {
        const action = event.target.closest('button[data-adjust]')?.dataset.adjust;
        if (action) adjustPose(action);
    });
    byId('resetPose').addEventListener('click', resetPose);
    byId('copyCoords').addEventListener('click', copyCoords);
    syncPanels();

    return {
        start(model) {
            cancelLoading();
            error.hidden = true;
            retry.onclick = null;
            loading.hidden = false;
            progress.hidden = true;
            progress.removeAttribute('aria-valuenow');
            loading.setAttribute('aria-label', `Cargando ${model.name}`);
            loadingTitle.textContent = 'Descargando modelo…';
        },
        progress(value) {
            if (!Number.isFinite(value)) {
                progress.hidden = true;
                progress.removeAttribute('aria-valuenow');
                return;
            }
            progress.hidden = false;
            progress.textContent = `${value} %`;
            progress.setAttribute('aria-valuenow', String(value));
        },
        preparing() {
            loadingTitle.textContent = 'Preparando modelo…';
            if (!progress.hidden) progress.textContent = '100 % descargado';
        },
        setBusy(busy) {
            viewport.setAttribute('aria-busy', String(busy));
            canvas.inert = busy;
            coords.inert = busy;
            controls.forEach(button => { button.disabled = busy || !displayedModel; });
        },
        cancelLoading,
        async finishLoading(signal) {
            if (signal.aborted) return;
            const animation = loading.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: reducedMotion.matches ? 0 : 200, easing: 'ease-out', fill: 'forwards'
            });
            loadingExit = animation;
            const cancel = () => animation.cancel();
            signal.addEventListener('abort', cancel, { once: true });
            try { await animation.finished; } catch { /* A newer selection cancels the fade. */ }
            finally { signal.removeEventListener('abort', cancel); }
            if (loadingExit === animation) {
                loadingExit = undefined;
                loading.hidden = true;
                animation.cancel();
            }
        },
        showModel(model) {
            error.hidden = true;
            if (displayedModel !== model.id) clearExport();
            displayedModel = model.id;
            byId('activeModel').textContent = model.name;
            const category = byId('modelCategory');
            category.textContent = model.category ?? '';
            category.hidden = !model.category;
            byId('orientation').hidden = false;
            const stage = model.stageLabel ?? stageLabels[model.stage];
            byId('modelTitle').textContent = stage ? `${model.name} · ${stage}` : model.name;
            byId('modelDescription').textContent = model.description ?? '';
            showModelInfo(model);
            showCaseStages(catalog.setActive(model.id), model.id);
        },
        showError(message, retryAction) {
            cancelLoading();
            error.hidden = false;
            byId('errorText').textContent = message;
            retry.onclick = retryAction;
        },
        showCoords(values) {
            coords.hidden = !values;
            coordsToggle.setAttribute('aria-expanded', String(Boolean(values)));
            coordsToggle.textContent = values ? 'Ocultar coordenadas' : 'Ver coordenadas';
            if (values) this.updateCoords(values);
            clearExport();
        },
        updateCoords(values) {
            const list = byId('coordValues');
            if (!list.childElementCount) {
                for (const key of Object.keys(values)) {
                    const term = document.createElement('dt');
                    term.textContent = key;
                    list.append(term, document.createElement('dd'));
                }
            }
            const entries = Object.values(values);
            let changed = false;
            [...list.querySelectorAll('dd')].forEach((item, index) => {
                const value = entries[index].join(' · ');
                if (item.textContent !== value) {
                    item.textContent = value;
                    changed = true;
                }
            });
            const output = byId('coordsJson');
            if (changed && !output.hidden) {
                output.value = formatCalibration(values);
                byId('copyStatus').textContent = 'JSON actualizado con la vista actual.';
            }
        }
    };
}
