import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setupViewerTools } from '../js/core/viewer-tools.js';

function fixture({ mobile = false, short = false, calibration = false } = {}) {
    const compact = Object.assign(new EventTarget(), { matches: mobile });
    const shortScreen = Object.assign(new EventTarget(), { matches: short });
    const visual = {}, annotations = {}, body = {};
    const summary = { focus() { panel.ownerDocument.activeElement = summary; } };
    const elements = { '#visualizationTools': visual, '#annotationTools': annotations,
        '.viewer-tools-body': body, summary };
    const panel = {
        ownerDocument: { activeElement: null },
        querySelector: selector => elements[selector],
        contains: element => element === body || element === summary,
        setAttribute(name, value) { this[name] = value; }
    };
    const tools = setupViewerTools({ panel, compact, shortScreen, calibration });
    return { tools, panel, compact, shortScreen, visual, annotations, body, summary };
}

test('el menú presenta solo las herramientas que admite cada modelo', () => {
    const { tools, panel, visual, annotations } = fixture();
    tools.setModel({ annotations: [{}] });
    assert.equal(panel.hidden, false);
    assert.equal(visual.hidden, true);
    assert.equal(annotations.hidden, false);
    tools.setModel({ visualization: {} });
    assert.equal(visual.hidden, false);
    assert.equal(annotations.hidden, true);
    tools.setModel({ boneTransparency: {}, annotations: [{}] });
    assert.equal(visual.hidden, false);
    assert.equal(annotations.hidden, false);
    tools.setModel({});
    assert.equal(panel.hidden, true);
});

test('el panel conserva el plegado al cambiar de modelo y se adapta al espacio de pantalla', () => {
    const { tools, panel, compact, shortScreen, body, summary } = fixture({ mobile: true });
    assert.equal(panel.open, true);
    panel.open = false;
    tools.setModel({ annotations: [{}] });
    assert.equal(panel.open, false);
    compact.matches = false;
    compact.dispatchEvent(new Event('change'));
    assert.equal(panel.open, true);
    panel.ownerDocument.activeElement = body;
    compact.matches = true;
    shortScreen.matches = true;
    compact.dispatchEvent(new Event('change'));
    assert.equal(panel.open, false);
    assert.equal(panel.ownerDocument.activeElement, summary);
});

test('la carga bloquea los controles y la calibración conserva el acceso al editor', () => {
    const { tools, panel, body, annotations } = fixture({ calibration: true });
    tools.setModel({});
    assert.equal(panel.hidden, false);
    assert.equal(annotations.hidden, false);
    tools.suspend(true);
    assert.equal(body.inert, true);
    assert.equal(panel['aria-busy'], 'true');
    tools.suspend(false);
    assert.equal(body.inert, false);
    tools.setModel(null);
    assert.equal(panel.hidden, true);
});
