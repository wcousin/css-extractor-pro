const test = require('node:test');
const assert = require('node:assert/strict');
const Color = require('../colorUtils.js');

const style = (over = {}) => ({
    color: 'rgb(255, 0, 0)',
    'background-color': 'rgba(0, 0, 0, 0)',
    'background-image': 'none',
    'box-shadow': 'none',
    'text-shadow': 'none',
    'text-decoration-line': 'none',
    ...Object.fromEntries(['top', 'right', 'bottom', 'left'].flatMap(s => [
        [`border-${s}-width`, '0px'], [`border-${s}-style`, 'none'], [`border-${s}-color`, 'rgb(255, 0, 0)']
    ])),
    'outline-width': '3px',
    'outline-style': 'none',
    'outline-color': 'rgb(255, 0, 0)',
    ...over
});

test('converts rgb to hex', () => assert.equal(Color.toHex('rgb(200, 10, 10)'), '#c80a0a'));
test('keeps alpha as 8-digit hex', () => assert.equal(Color.toHex('rgba(0, 0, 0, 0.5)'), '#00000080'));
test('converts oklch, the Tailwind v4 default', () => assert.equal(Color.toHex('oklch(1 0 0)'), '#ffffff'));
test('converts saturated oklch within rounding', () => {
    const { r, g, b } = Color.parse('oklch(0.627955 0.257683 29.2339)');
    assert.ok(Math.abs(r - 255) <= 1 && g <= 1 && b <= 1, `${r},${g},${b}`);
});
test('converts oklab with alpha', () => assert.equal(Color.toHex('oklab(0 0 0 / 0.5)'), '#00000080'));
test('converts color(srgb)', () => assert.equal(Color.toHex('color(srgb 1 0 0)'), '#ff0000'));
test('returns null for non-colors', () => assert.equal(Color.toHex('linear'), null));

test('finds every gradient stop', () => assert.deepEqual(
    Color.findColors('linear-gradient(90deg, rgb(255, 0, 0) 0%, rgba(0, 255, 0, 0.5) 50%, oklch(1 0 0))'),
    ['rgb(255, 0, 0)', 'rgba(0, 255, 0, 0.5)', 'oklch(1 0 0)']));
test('ignores fragments inside url()', () => assert.deepEqual(Color.findColors('url("x.svg#fff")'), []));

test('counts text color once when there are no borders', () => assert.deepEqual(
    Color.fromStyle(style(), { hasText: true }), [{ hex: '#ff0000', type: 'text' }]));
test('skips inherited text color on elements without text', () => assert.deepEqual(
    Color.fromStyle(style(), { hasText: false }), []));
test('reports a visible border once, not once per side', () => {
    const borders = Object.fromEntries(['top', 'right', 'bottom', 'left'].flatMap(s => [
        [`border-${s}-width`, '1px'], [`border-${s}-style`, 'solid'], [`border-${s}-color`, 'rgb(0, 0, 255)']]));
    assert.deepEqual(Color.fromStyle(style(borders), { hasText: false }), [{ hex: '#0000ff', type: 'border' }]);
});
test('reports gradients as background', () => assert.deepEqual(
    Color.fromStyle(style({ 'background-image': 'linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))' }), {}),
    [{ hex: '#000000', type: 'background' }, { hex: '#ffffff', type: 'background' }]));
test('ignores fully transparent shadow layers', () => assert.deepEqual(
    Color.fromStyle(style({ 'box-shadow': 'rgba(0, 0, 0, 0) 0px 0px, rgb(1, 2, 3) 0px 1px' }), {}),
    [{ hex: '#010203', type: 'shadow' }]));
test('reads svg fill', () => assert.deepEqual(
    Color.fromStyle(style({ fill: 'rgb(0, 128, 0)', stroke: 'none' }), { isSvgShape: true }),
    [{ hex: '#008000', type: 'background' }]));

const palette = [
    { hex: '#ff0000', usage: 5, types: ['text'] },
    { hex: '#00000080', usage: 9, types: ['shadow'] },
    { hex: '#0000ff', usage: 1, types: ['border', 'text'] }
];
test('filters by any selected type', () => assert.deepEqual(
    Color.arrange(palette, { types: ['border', 'shadow'], sortBy: 'usage', desc: true }).map(c => c.hex),
    ['#00000080', '#0000ff']));
test('sorts by hue', () => assert.deepEqual(
    Color.arrange(palette, { types: [], sortBy: 'hue', desc: true }).map(c => c.hex)[0], '#0000ff'));
test('sorts by saturation', () => assert.equal(
    Color.arrange(palette, { types: [], sortBy: 'saturation', desc: false })[0].hex, '#00000080'));
test('sorts translucent colors by their real brightness', () => assert.deepEqual(
    Color.arrange([{ hex: '#000000', usage: 1 }, { hex: '#ffffff80', usage: 1 }], { types: [], sortBy: 'brightness', desc: true })[0].hex,
    '#ffffff80'));

test('exports translucent colors too', () => assert.equal(Color.exportAs(palette, 'plain-text'), '#ff0000, #00000080, #0000ff'));
test('exports css variables', () => assert.match(Color.exportAs(palette, 'css-variables'), /^:root \{\n  --color-1: #ff0000;/));
test('exports scss variables', () => assert.match(Color.exportAs(palette, 'scss-variables'), /^\$color-1: #ff0000;/));
test('exports valid json', () => assert.equal(JSON.parse(Color.exportAs(palette, 'json')).colors[1].hex, '#00000080'));
