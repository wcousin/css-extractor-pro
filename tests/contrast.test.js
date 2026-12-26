const test = require('node:test');
const assert = require('node:assert/strict');
const Color = require('../colorUtils.js');
const check = o => Color.readability({ size: 16, weight: 400, ...o });

test('measures black on white as 21 to 1', () => assert.equal(check({ color: '#000', backgrounds: ['#fff'] }).ratio, 21));
test('passes AA at 4.5 for body text', () => {
    assert.equal(check({ color: '#767676', backgrounds: ['#fff'] }).passes, true);
    assert.equal(check({ color: '#777777', backgrounds: ['#fff'] }).passes, false);
});
test('never rounds a failing ratio up to a pass', () =>
    assert.equal(check({ color: '#777777', backgrounds: ['#fff'] }).ratio, 4.47));
test('large text needs only 3 to 1', () => {
    assert.equal(check({ color: '#777', backgrounds: ['#fff'], size: 24 }).passes, true);
    assert.equal(check({ color: '#777', backgrounds: ['#fff'], size: 19, weight: 700 }).passes, true);
    assert.equal(check({ color: '#777', backgrounds: ['#fff'], size: 19, weight: 400 }).passes, false);
});
test('blends translucent layers down to the solid one', () =>
    assert.equal(check({ color: '#fff', backgrounds: ['rgba(0, 0, 0, 0.5)', '#ffffff'] }).background, '#808080'));
test('suggests the nearest passing shade', () => {
    const { suggestion } = check({ color: '#ff8800', backgrounds: ['#fff'] });
    assert.equal(check({ color: suggestion, backgrounds: ['#fff'] }).passes, true);
    const { r, g, b } = Color.parse(suggestion);
    assert.ok(r > g && g > b, `${suggestion} should still be orange`);
    assert.ok(check({ color: suggestion, backgrounds: ['#fff'] }).ratio < 5, 'no darker than needed');
});
test('lightens text on a dark background', () => {
    const { suggestion } = check({ color: '#444', backgrounds: ['#000'] });
    assert.ok(Color.parse(suggestion).r > 0x44);
});
test('has no suggestion when the text already passes', () =>
    assert.equal(check({ color: '#000', backgrounds: ['#fff'] }).suggestion, null));
