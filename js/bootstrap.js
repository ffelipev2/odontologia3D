const staticCatalog = document.getElementById('staticCatalog');
const viewer = ['workspace', 'viewerActions', 'viewerDock'].map(id => document.getElementById(id));

function setInteractive(ready) {
    document.body.classList.toggle('static-view', !ready);
    staticCatalog.hidden = ready;
    for (const element of viewer) element.hidden = !ready;
}

try {
    const context = document.getElementById('c').getContext('webgl2', { alpha: true, antialias: true });
    if (context) {
        const { init } = await import('./main.js');
        await init({ context, setInteractive });
    }
} catch (error) {
    setInteractive(false);
    console.warn('Se muestra el catálogo estático del visor.', error);
}
