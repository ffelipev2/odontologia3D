export function setupViewerTools({ panel, compact, shortScreen, calibration = false }) {
    const visual = panel.querySelector('#visualizationTools');
    const annotations = panel.querySelector('#annotationTools');
    const body = panel.querySelector('.viewer-tools-body');
    const summary = panel.querySelector('summary');

    function layout() {
        const focused = panel.contains(panel.ownerDocument.activeElement);
        panel.open = !compact.matches || !shortScreen.matches;
        if (!panel.open && focused) summary.focus({ preventScroll: true });
    }

    compact.addEventListener('change', layout);
    shortScreen.addEventListener('change', layout);
    layout();

    return {
        setModel(model) {
            visual.hidden = !(model?.visualization || model?.boneTransparency);
            annotations.hidden = !(model?.annotations?.length || (model && calibration));
            panel.hidden = visual.hidden && annotations.hidden;
        },
        suspend(busy) {
            body.inert = busy;
            panel.setAttribute('aria-busy', String(busy));
        }
    };
}
