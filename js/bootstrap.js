try {
    const { init } = await import('./main.js');
    await init();
} catch (error) {
    console.error('No se pudo iniciar el visor:', error);
    document.getElementById('loadingOverlay').hidden = true;
    document.getElementById('errorText').textContent =
        'No se pudo iniciar el visor. Verifica que WebGL esté disponible y que el sitio se haya cargado por completo.';
    document.getElementById('viewerError').hidden = false;
    document.getElementById('retry').onclick = () => location.reload();
}
