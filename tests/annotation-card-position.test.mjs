import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnnotationCardPositioner } from '../js/core/annotation-card.js';

const desktop = { width: 1184, height: 650, cardWidth: 272, cardHeight: 190,
    anchorX: 591.9, anchorY: 320 };

test('la tarjeta no cambia de lado ni sigue al marcador al girar el modelo', () => {
    const positioner = createAnnotationCardPositioner();
    const opening = positioner.place(desktop);
    assert.ok(opening.x > desktop.width / 2);
    for (const anchorX of [592.1, 591.9, 1183, 0, 592, 591.999]) {
        for (const anchorY of [0, 325, 650]) {
            assert.deepEqual(positioner.place({ ...desktop, anchorX, anchorY }), opening);
        }
    }
});

test('en un escritorio estrecho la ficha no alterna entre arriba y abajo', () => {
    const positioner = createAnnotationCardPositioner();
    const narrow = { ...desktop, width: 512, height: 800, anchorX: 256, anchorY: 200 };
    const opening = positioner.place(narrow);
    assert.equal(opening.x, 120);
    assert.equal(opening.y, 598);
    for (const anchorY of [800, 0, 500, 200]) {
        assert.deepEqual(positioner.place({ ...narrow, anchorY }), opening);
    }
});

test('los casos con visualización especial conservan el lateral y espacio para la cámara', () => {
    const positioner = createAnnotationCardPositioner();
    const opening = positioner.place({ ...desktop, anchorX: 1100, preferRight: true });
    assert.equal(opening.x, desktop.width - desktop.cardWidth - 12 - 48);
    assert.deepEqual(positioner.place({ ...desktop, anchorX: 10, anchorY: 0, preferRight: true }), opening);
});

test('una selección nueva puede elegir otra ubicación y no hereda la anterior', () => {
    const positioner = createAnnotationCardPositioner();
    const first = positioner.place(desktop);
    positioner.reset();
    const second = positioner.place({ ...desktop, anchorX: 1000, anchorY: 600 });
    assert.equal(second.x, 12);
    assert.notDeepEqual(first, second);
});

test('redimensionar el visor mantiene la tarjeta dentro de sus márgenes y vuelve a estabilizarla', () => {
    const positioner = createAnnotationCardPositioner();
    positioner.place(desktop);
    for (const [width, height] of [[512, 800], [1600, 650], [512, 240], [1184, 650]]) {
        const resized = { ...desktop, width, height };
        const position = positioner.place(resized);
        assert.ok(position.x >= 12 && position.x + resized.cardWidth <= width - 12);
        assert.ok(position.y >= 12 && position.y + resized.cardHeight <= height - 12);
        assert.deepEqual(positioner.place({ ...resized, anchorX: width, anchorY: height }), position);
    }
});
