// Keep the opening anchor for the lifetime of a selection. Camera movement must
// not make the reading panel chase the marker or alternate between edges.
export function createAnnotationCardPositioner() {
    let anchor;
    const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

    return {
        reset() { anchor = undefined; },
        place({ width, height, cardWidth, cardHeight, anchorX, anchorY, preferRight = false }) {
            anchor ??= {
                x: clamp(anchorX / Math.max(width, 1), 0, 1),
                y: clamp(anchorY / Math.max(height, 1), 0, 1),
                preferRight
            };
            const gap = 12;
            const right = Math.max(gap, width - cardWidth - gap);
            const bottom = Math.max(gap, height - cardHeight - gap);
            const top = Math.min(bottom, 58);
            const hasSideRoom = width >= Math.max(2 * (cardWidth + gap) + 110, height * 1.15);
            const x = hasSideRoom
                ? (anchor.preferRight ? right - 48 : anchor.x < 0.5 ? right : gap)
                : (width - cardWidth) / 2;
            const y = hasSideRoom
                ? anchor.y * height - cardHeight / 2
                : (anchor.y * height < (top + bottom + cardHeight) / 2 ? bottom : top);
            return { x: Math.round(clamp(x, gap, right)), y: Math.round(clamp(y, top, bottom)) };
        }
    };
}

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
