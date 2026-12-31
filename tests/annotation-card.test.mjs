import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupAnnotationCard } from '../js/core/annotation-card.js';

function fixture(mobile) {
    function container() {
        return {
            children: [],
            insertBefore(node, before) {
                if (node.parentElement) {
                    const siblings = node.parentElement.children;
                    siblings.splice(siblings.indexOf(node), 1);
                }
                const index = before ? this.children.indexOf(before) : this.children.length;
                this.children.splice(index, 0, node);
                node.parentElement = this;
            },
            append(node) { this.insertBefore(node, null); }
        };
    }
    const viewport = container(), slot = container();
    const attributes = new Map([['role', 'dialog'], ['aria-modal', 'false']]);
    const focusedControl = { focus(options) { this.focusOptions = options; } };
    const anchor = {};
    const card = {
        hidden: true, nextSibling: anchor, ownerDocument: { activeElement: null },
        style: { transform: 'translate(20px, 30px)', removeProperty(key) { delete this[key]; } },
        contains(node) { return node === focusedControl; },
        setAttribute(key, value) { attributes.set(key, value); },
        removeAttribute(key) { attributes.delete(key); }
    };
    viewport.append(card);
    viewport.append(anchor);
    const media = Object.assign(new EventTarget(), { matches: mobile });
    const layout = setupAnnotationCard({ card, viewport, slot, media, requestRender() {} });
    return { layout, card, viewport, slot, media, attributes, anchor, focusedControl };
}

test('la ficha de escritorio conserva su ubicación y semántica de diálogo', () => {
    const { card, viewport, slot, attributes, layout } = fixture(false);
    assert.equal(card.parentElement, viewport);
    assert.equal(layout.mobile, false);
    assert.equal(attributes.get('role'), 'dialog');
    assert.equal(attributes.get('aria-modal'), 'false');
    assert.equal(card.style.transform, 'translate(20px, 30px)');
    assert.equal(slot.hidden, true);
});

test('en móvil la tarjeta vive fuera del visor y se oculta junto con la selección', () => {
    const { card, viewport, slot, attributes, layout } = fixture(true);
    assert.equal(card.parentElement, slot);
    assert.ok(!viewport.children.includes(card));
    assert.equal(attributes.get('role'), 'region');
    assert.equal(attributes.has('aria-modal'), false);
    assert.equal(card.style.transform, undefined);
    assert.equal(slot.hidden, true);
    card.hidden = false;
    layout.sync();
    assert.equal(slot.hidden, false);
    card.hidden = true;
    layout.sync();
    assert.equal(slot.hidden, true);
});

test('al ampliar la pantalla se recupera la misma tarjeta y el foco sin desplazar la página', () => {
    const { card, viewport, slot, media, attributes, anchor, focusedControl } = fixture(true);
    card.hidden = false;
    card.ownerDocument.activeElement = focusedControl;
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    assert.deepEqual(viewport.children, [card, anchor]);
    assert.equal(slot.hidden, true);
    assert.equal(attributes.get('role'), 'dialog');
    assert.deepEqual(focusedControl.focusOptions, { preventScroll: true });
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    assert.equal(card.parentElement, slot);
    assert.equal(slot.hidden, false);
});
