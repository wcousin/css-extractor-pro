const test = require('node:test');
const assert = require('node:assert/strict');
const Snapshot = require('../snapshot.js');
const button = { background: '#c2410c', color: '#ffffff', radius: 999, count: 4, size: 16, weight: 600, family: 'Figtree' };
const raw = {
    siteName: 'Oddkettle Tea', pageBackground: '#ffffff',
    colors: [
        { hex: '#2b1b3d', usage: 90, types: ['text'] }, { hex: '#6b5a7d', usage: 9, types: ['text'] },
        { hex: '#cfe8dc', usage: 8, types: ['background'] }, { hex: '#c2410c', usage: 4, types: ['background'] },
        { hex: '#e3dbe9', usage: 7, types: ['border'] }, { hex: '#0000001a', usage: 50, types: ['shadow', 'background'] }],
    type: [
        { family: '"Figtree", sans-serif', size: 16, weight: 400, chars: 900 },
        { family: '"Figtree", sans-serif', size: 48, weight: 600, chars: 20 },
        ...[14, 15, 17, 18, 19, 20].map(size => ({ family: 'Inter', size, weight: 400, chars: 100 }))],
    buttons: [button, ...[1, 2, 3, 4, 5].map(n => ({ ...button, radius: n, count: 1 }))],
    spacing: { 16: 40, 8: 30, 24: 20, 3: 1 }, radii: { 8: 5, 999: 9 }
};
const s = Snapshot.summarize(raw);

test('gives each main color one role, and skips translucent ones', () => {
    const roles = Object.fromEntries(s.colors.map(c => [c.role, c.hex]));
    assert.equal(roles.Page, '#ffffff');
    assert.equal(roles.Text, '#2b1b3d');
    assert.equal(roles.Buttons, '#c2410c');
    assert.equal(roles.Panels, '#cfe8dc');
    assert.equal(roles.Borders, '#e3dbe9');
    assert.equal(new Set(s.colors.map(c => c.hex)).size, s.colors.length);
    assert.ok(s.colors.every(c => c.hex.length === 7) && s.colors.length <= 6);
});
test('names fonts plainly, most used first', () => {
    assert.deepEqual(s.fonts, ['Figtree', 'Inter']);
    assert.deepEqual(Snapshot.summarize({ ...raw, type: [{ family: '-apple-system, Arial', size: 16, weight: 400, chars: 1 }] }).fonts, ['System font']);
});
test('keeps the largest heading even when it has little text, sorted by size', () => {
    assert.equal(s.type[0].size, 48);
    assert.ok(s.type.length <= 6);
    assert.deepEqual(s.type.map(t => t.size), s.type.map(t => t.size).sort((a, b) => b - a));
});
test('keeps at most four buttons, most common first', () => {
    assert.equal(s.buttons.length, 4);
    assert.equal(s.buttons[0].count, 4);
});
test('lists common spacing in order', () => assert.deepEqual(s.spacing, [3, 8, 16, 24]));
test('writes Markdown with every section', () => {
    const md = Snapshot.toMarkdown(s);
    for (const t of ['# Oddkettle Tea', 'Buttons: #c2410c', 'Figtree', '48px', '8, 16, 24', 'Made with CSS Magpie']) assert.ok(md.includes(t), `${t}\n${md}`);
});
test('copes with an empty page', () => {
    const empty = Snapshot.summarize({ siteName: 'x', pageBackground: '#ffffff', colors: [], type: [], buttons: [], spacing: {}, radii: {} });
    assert.doesNotMatch(Snapshot.toMarkdown(empty), /undefined|## Buttons/);
});
test('leaves icon fonts out', () => {
    const icons = ['"Material Icons"', '"Font Awesome 6 Free"', '"Material Symbols Outlined"'].map(family => ({ family, size: 24, weight: 400, chars: 9999 }));
    const out = Snapshot.summarize({ ...raw, type: [...icons, ...raw.type] });
    assert.deepEqual(out.fonts, ['Figtree', 'Inter']);
    assert.ok(out.type.every(t => !/icon|awesome|symbols/i.test(t.font)));
});
