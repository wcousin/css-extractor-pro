const test = require('node:test');
const assert = require('node:assert/strict');
const CodeGen = require('../codegen.js');

const css = (styles, extra = {}, format = 'css') =>
    CodeGen.generate({ tagName: 'div', id: '', classes: ['box'], styles, ...extra }, format);
const sides = (prop, v, suffix = '') => Object.fromEntries(
    ['top', 'right', 'bottom', 'left'].map((s, i) => [`${prop}-${s}${suffix}`, v[i]]));

test('keeps align-items', () => assert.match(css({ display: 'flex', 'align-items': 'center' }), /align-items: center;/));
test('collapses padding and keeps horizontal values', () =>
    assert.match(css(sides('padding', ['10px', '40px', '10px', '40px'])), /padding: 0\.625rem 2\.5rem;/));
test('converts fractional pixels correctly', () =>
    assert.match(css(sides('padding', Array(4).fill('33.6px'))), /padding: 2\.1rem;/));
test('converts negative margins', () =>
    assert.match(css(sides('margin', ['-8px', '0px', '0px', '0px'])), /margin: -0\.5rem 0 0;/));
test('keeps large sizes exact', () => {
    const out = css({ width: '1300px', height: '700px' });
    assert.match(out, /width: 1300px;/);
    assert.match(out, /height: 700px;/);
});
test('drops only the invisible layers of a Tailwind shadow', () => assert.match(
    css({ 'box-shadow': 'rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.1) 0px 4px 6px -1px' }),
    /box-shadow: rgba\(0, 0, 0, 0\.1\) 0px 4px 6px -1px;/));
test('leaves font names with digits intact', () => assert.match(
    css({ 'font-family': '"Source Sans 3", sans-serif' }), /font-family: "Source Sans 3", sans-serif;/));
test('keeps 1px borders at 1px', () => assert.match(
    css({ ...sides('border', Array(4).fill('1px'), '-width'), ...sides('border', Array(4).fill('solid'), '-style'),
        ...sides('border', Array(4).fill('rgb(1, 2, 3)'), '-color') }), /border: 1px solid #010203;/));
test('writes a single-sided border', () => assert.match(
    css({ ...sides('border', ['0px', '0px', '2px', '0px'], '-width'), ...sides('border', ['none', 'none', 'solid', 'none'], '-style'),
        ...sides('border', Array(4).fill('rgb(1, 2, 3)'), '-color') }), /^\s+border-bottom: 2px solid #010203;$/m));
test('adds no hover rule or transition of its own', () => {
    const out = css({ 'background-color': 'rgb(1, 2, 3)', transition: 'all' });
    assert.doesNotMatch(out, /hover|transition/);
});
test('keeps a real transition', () => assert.match(css({ transition: 'opacity 0.2s' }), /transition: opacity 0\.2s;/));
test('omits browser defaults', () => assert.equal(
    css({ display: 'block', position: 'static', opacity: '1', color: 'rgb(0, 0, 0)', 'font-weight': '400' }), '.box {\n}'));
test('keeps display when it differs from the tag default', () =>
    assert.match(css({ display: 'block' }, { tagName: 'span' }), /display: block;/));
test('keeps offsets only on positioned elements', () => {
    assert.doesNotMatch(css({ position: 'static', top: '5px' }), /top/);
    assert.match(css({ position: 'absolute', top: '5px' }), /top: 5px;/);
});

test('never emits an invalid class selector', () =>
    assert.match(css({ display: 'flex' }, { classes: ['md:w-1/2', 'p-4', '<img/src=x>'] }), /^\.div \{/));
test('prefers a meaningful class over utilities', () =>
    assert.match(css({ display: 'flex' }, { classes: ['flex', 'p-4', 'pricing-card'] }), /^\.pricing-card \{/));
test('falls back to the id', () =>
    assert.match(css({ display: 'flex' }, { classes: [], id: 'hero' }), /^\.hero \{/));

const themed = { 'background-color': 'rgb(200, 10, 10)', ...sides('padding', ['10px', '40px', '10px', '40px']) };
test('scss variables are declared and used', () => {
    const out = css(themed, {}, 'scss');
    assert.match(out, /^\$box-background: #c80a0a;/);
    assert.match(out, /background-color: \$box-background;/);
    assert.match(out, /padding: 0\.625rem 2\.5rem;/);
});
test('less variables use @', () => {
    const out = css(themed, {}, 'less');
    assert.match(out, /^@box-background: #c80a0a;/);
    assert.match(out, /background-color: @box-background;/);
});

test('highlight tokens reproduce the code exactly', () => {
    for (const f of ['css', 'less', 'scss']) {
        const code = css({ ...themed, 'background-image': 'url("https://a.b/<x>.png")' }, {}, f);
        assert.equal(CodeGen.tokenize(code).map(t => t.text).join(''), code);
    }
});
test('highlight marks variables and properties', () => {
    const types = CodeGen.tokenize(css(themed, {}, 'scss')).map(t => t.type);
    for (const t of ['variable', 'selector', 'property', 'value']) assert.ok(types.includes(t), t);
});
test('does not mistake a prefixed component class for a utility', () =>
    assert.match(css({ display: 'flex' }, { classes: ['px-4', 'ui-button'] }), /^\.ui-button \{/));
test('keeps border radius', () => assert.match(css({ 'border-radius': '8px 4px' }), /border-radius: 8px 4px;/));
test('ignores the browser\'s own shorthand for invisible borders', () => assert.equal(
    css({ border: '0px none rgb(0, 0, 0)', 'border-top': '0px none rgb(0, 0, 0)', ...sides('border', Array(4).fill('0px'), '-width'),
        ...sides('border', Array(4).fill('none'), '-style') }), '.box {\n}'));
test('keeps list-style none on lists only', () => {
    assert.match(css({ 'list-style-type': 'none' }, { tagName: 'ul' }), /list-style: none;/);
    assert.doesNotMatch(css({ 'list-style-type': 'disc' }, { tagName: 'ul' }), /list-style/);
    assert.doesNotMatch(css({ 'list-style-type': 'none' }), /list-style/);
});
