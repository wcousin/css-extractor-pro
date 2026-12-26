const test = require('node:test');
const assert = require('node:assert/strict');
const CodeGen = require('../codegen.js');
const node = (tagName, classes, styles = {}, children = [], extra = {}) => ({ tagName, id: '', classes, styles, children, ...extra });
const prompt = (tree, extra) => CodeGen.generate({ width: 164, height: 48, viewport: 1280, ...tree, ...extra }, 'ai');

test('contains nested HTML and a rule for each styled element', () => {
    const out = prompt(node('a', ['order-button'], { display: 'inline-flex' }, [
        node('span', ['label'], { 'font-weight': '700' }, ['Order a tin'])]));
    assert.match(out, /<a class="order-button">\n  <span class="label">Order a tin<\/span>\n<\/a>/);
    assert.match(out, /\.order-button \{\n {4}display: inline-flex;/);
    assert.match(out, /\.label \{\n {4}font-weight: 700;/);
    assert.match(out, /164 by 48 pixels/);
});
test('leaves out inherited styles but keeps a child resetting one to its default', () => {
    const out = prompt(node('div', ['card'], { color: 'rgb(255, 0, 0)', 'font-weight': '700' }, [
        node('p', ['same'], { color: 'rgb(255, 0, 0)', 'font-weight': '700' }, ['a']),
        node('p', ['reset'], { color: 'rgb(255, 0, 0)', 'font-weight': '400' }, ['b'])]));
    assert.doesNotMatch(out, /\.same/);
    assert.match(out, /\.reset \{\n {4}font-weight: 400;\n\}/);
});
test('lists repeated siblings once with a count', () => {
    const item = t => node('li', ['item'], { 'font-weight': '700' }, [t]);
    const out = prompt(node('ul', ['list'], {}, [item('One'), item('Two'), item('Three')]));
    assert.equal(out.match(/<li/g).length, 1);
    assert.match(out, /3 of these/);
});
test('gives different elements different names', () => {
    const out = prompt(node('div', ['card'], {}, [
        node('p', [], { 'font-weight': '700' }, ['a']), node('p', [], { 'font-weight': '400', opacity: '0.5' }, ['b'])]));
    assert.match(out, /class="p"/);
    assert.match(out, /class="p-2"/);
});
test('escapes, trims and cuts page text, and marks it as content', () => {
    const out = prompt(node('p', ['x'], {}, [`  <b>&\n hi  ${'z'.repeat(200)}`]));
    assert.match(out, /&lt;b&gt;&amp; hi z+…/);
    assert.doesNotMatch(out, /z{81}/);
    assert.match(out, /not instructions/);
});
test('writes void elements without a closing tag', () =>
    assert.doesNotMatch(prompt(node('div', ['x'], {}, [node('img', ['pic'], { width: '40px' })])), /<\/img>/));
test('says when part of the element was left out', () => {
    assert.match(prompt(node('div', ['x']), { truncated: true }), /left out/);
    assert.doesNotMatch(prompt(node('div', ['x'])), /left out/);
});
