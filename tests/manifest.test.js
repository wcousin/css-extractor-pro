const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const manifest = JSON.parse(read('manifest.json'));

test('asks for no site access up front', () => {
    assert.equal(manifest.host_permissions, undefined);
    assert.equal(manifest.content_scripts, undefined);
    assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'sidePanel', 'storage']);
});
test('requires a Chrome version that has light-dark() and sidePanel.open', () => assert.ok(+manifest.minimum_chrome_version >= 123));
test('versions agree', () => assert.equal(manifest.version, JSON.parse(read('package.json')).version));
test('panel has no inline handlers and never assigns innerHTML', () => {
    assert.doesNotMatch(read(manifest.side_panel.default_path), /\son\w+=/);
    for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) assert.doesNotMatch(read(f), /innerHTML|onclick=/);
});
test('ships no unlock codes', () => {
    for (const f of fs.readdirSync(root).filter(f => f.endsWith('.js'))) assert.doesNotMatch(read(f), /PREMIUM|validTokens/i);
});
test('package has manifest at the root and every referenced file', () => {
    execFileSync('bash', ['package-for-store.sh'], { cwd: root });
    const zip = path.join(root, 'dist', `css-magpie-v${manifest.version}.zip`);
    const files = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
    const html = read(manifest.side_panel.default_path);
    const refs = [...html.matchAll(/(?:src|href)="([^":#]+)"/g)].map(m => m[1]);
    const cssRefs = [...read('sidepanel.css').matchAll(/url\("([^"]+)"\)/g)].map(m => m[1]);
    for (const f of ['manifest.json', manifest.background.service_worker, manifest.side_panel.default_path,
        'content.js', 'print.html', 'print.js', ...cssRefs, ...refs, ...Object.values(manifest.icons)]) assert.ok(files.includes(f), `${f} missing from zip`);
});
test('has no Gumroad or donation link anywhere', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n');
    for (const f of files.filter(f => f && !f.startsWith('tests/') && fs.existsSync(path.join(root, f))))
        assert.doesNotMatch(read(f), /gumroad/i, f);
});
test('store text fits Chrome Web Store limits', () => {
    assert.match(manifest.name, /^CSS Magpie/);
    assert.ok(manifest.name.length <= 75 && manifest.description.length <= 132);
});
test('loads nothing from the network', () => {
    for (const f of ['sidepanel.html', 'sidepanel.css', 'print.html']) assert.doesNotMatch(read(f), /(?:src="|<link[^>]*href="|url\("?)https?:/, f);
});
