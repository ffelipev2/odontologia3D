function setViewerState(state) {
    document.documentElement.dataset.viewerState = state;
}

try {
    const context = document.getElementById('c').getContext('webgl2', { alpha: true, antialias: true });
    if (context) {
        const { init } = await import('./main.js?v=mobile-annotation-1');
        await init({ context, setViewerState });
    } else {
        setViewerState('fallback');
    }
} catch (error) {
    setViewerState('fallback');
    console.warn('Se muestra el catálogo estático del visor.', error);
}
