// Reuse the same card and its controls in both layouts.
export function setupAnnotationCard({ card, viewport, slot, media, requestRender }) {
    const desktopBefore = card.nextSibling;

    function sync() {
        slot.hidden = !media.matches || card.hidden;
    }

    function relocate() {
        const active = card.ownerDocument.activeElement;
        const restoreFocus = card.contains(active);
        if (media.matches) {
            if (card.parentElement !== slot) slot.append(card);
            card.style.removeProperty('transform');
            card.setAttribute('role', 'region');
            card.removeAttribute('aria-modal');
        } else {
            if (card.parentElement !== viewport) viewport.insertBefore(card, desktopBefore);
            card.setAttribute('role', 'dialog');
            card.setAttribute('aria-modal', 'false');
        }
        sync();
        if (restoreFocus) active.focus({ preventScroll: true });
        requestRender();
    }

    media.addEventListener('change', relocate);
    relocate();
    return { get mobile() { return media.matches; }, sync };
}
