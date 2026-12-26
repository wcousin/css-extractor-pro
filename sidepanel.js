'use strict';

const REVIEW_AFTER = 5; // successful copies
const $ = id => document.getElementById(id);
const PAGE_FILES = ['colorUtils.js', 'codegen.js', 'content.js'];
const NO_ACCESS = 'To use CSS Magpie on this page, click its icon in the Chrome toolbar. '
    + 'Chrome settings and Web Store pages can\'t be inspected.';

const state = {
    tabId: null,
    port: null,        // open while picking elements
    element: null,
    format: 'css',
    colors: [],
    snapshot: null,
    types: [],
    desc: true
};

// ---- Page access ----

// Injects the page script. False when Chrome hasn't granted access to the tab.
async function preparePage(tabId) {
    try {
        await chrome.scripting.executeScript({ target: { tabId }, files: PAGE_FILES });
        return true;
    } catch {
        return false;
    }
}

async function showAccess(tabId = state.tabId) {
    const allowed = await preparePage(tabId);
    if (tabId !== state.tabId) return allowed;
    $('notice').hidden = allowed;
    $('notice').textContent = allowed ? '' : NO_ACCESS;
    return allowed;
}

function useTab(tabId) {
    state.port?.disconnect();
    setPort(null);
    state.tabId = tabId;
    setScan(null);
    return showAccess();
}

// ---- Picking elements ----

function setPort(port) {
    state.port = port;
    $('inspect').setAttribute('aria-pressed', String(Boolean(port)));
    $('inspect').textContent = port ? 'Stop picking' : 'Pick an element';
}

async function toggleInspect() {
    if (state.port) {
        state.port.disconnect();
        return setPort(null);
    }
    const { tabId } = state;
    if (!await showAccess() || tabId !== state.tabId || state.port) return;
    const port = chrome.tabs.connect(tabId, { name: 'inspect', frameId: 0 });
    setPort(port);
    port.onMessage.addListener(({ element }) => {
        state.element = element;
        renderCode();
    });
    port.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        if (state.port === port) setPort(null);
    });
}

function renderCode() {
    for (const button of $('formats').children) {
        button.setAttribute('aria-pressed', String(button.dataset.format === state.format));
    }
    const { element, format } = state;
    if (!element) return;
    const code = CodeGen.generate(element, format);
    const tokens = format === 'ai' ? [{ type: 'plain', text: code }] : CodeGen.tokenize(code);
    $('code').replaceChildren(...tokens.map(({ type, text }) => {
        const span = document.createElement('span');
        span.className = type;
        span.textContent = text;
        return span;
    }));
    $('code').classList.toggle('wrap', format === 'ai');
    $('picked-name').textContent = [element.tagName, CodeGen.ruleName(element)].filter((n, i, all) => all.indexOf(n) === i).join('.');
    $('picked-size').textContent = `${element.width} by ${element.height} pixels`;
    $('copy-code').textContent = format === 'ai' ? 'Copy for AI' : `Copy ${{ css: 'CSS', scss: 'SCSS', less: 'Less' }[format]}`;
    for (const id of ['picked', 'code', 'copy-code']) $(id).hidden = false;
    $('code-empty').hidden = true;
    renderContrast(element.readability);
}

function renderContrast(result) {
    $('contrast').hidden = !result;
    $('contrast-fix').hidden = !result?.suggestion;
    if (!result) return;
    $('contrast-sample').hidden = Boolean(result.unknown);
    if (result.unknown) {
        $('contrast-text').textContent = 'Can\'t check contrast here: there\'s an image, gradient or see-through layer behind the text.';
        return;
    }
    $('contrast-sample').style.color = result.text;
    $('contrast-sample').style.background = result.background;
    $('contrast-text').textContent = result.passes
        ? `Easy to read. Contrast is ${result.ratio} to 1, which passes AA.`
        : `Hard to read. Contrast is ${result.ratio} to 1, and AA needs ${result.needed}.`;
    $('contrast-fix').textContent = `Copy passing color ${result.suggestion}`;
    $('contrast-fix').dataset.hex = result.suggestion || '';
}

// ---- Colors ----

const visibleColors = () => ColorUtils.arrange(state.colors, {
    types: state.types, sortBy: $('sort').value, desc: state.desc
});

function setColors(colors) {
    state.colors = colors;
    $('palette').hidden = !colors.length;
    $('colors-empty').hidden = Boolean(colors.length);
    renderColors();
}

const magpie = new Image();
magpie.src = 'icons/magpie.svg';

// One scan fills both the Colors and Snapshot tabs.
function setScan(result) {
    state.snapshot = result && Snapshot.summarize(result);
    setColors(result?.colors || []);
    $('snapshot').hidden = !state.snapshot;
    $('snapshot-empty').hidden = Boolean(state.snapshot);
    if (!state.snapshot) return;
    Snapshot.draw($('snapshot-picture'), state.snapshot, magpie);
    $('snapshot-picture').setAttribute('aria-label', Snapshot.toMarkdown(state.snapshot));
}

function setScanning(on) {
    $('scan').disabled = $('snap').disabled = on;
    $('scan').textContent = on ? 'Scanning…' : 'Get page colors';
    $('snap').textContent = on ? 'Scanning…' : 'Take a Snapshot';
}

async function scanPage() {
    const { tabId } = state;
    setScanning(true);
    try {
        if (!await showAccess()) return;
        const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId }, func: () => globalThis.cssExtractor.scan()
        });
        if (tabId !== state.tabId) return;
        await Promise.all([magpie.decode(), document.fonts.load('700 64px "Bricolage Grotesque"'), document.fonts.load('600 22px "Instrument Sans"')]);
        setScan(result);
        if (!result.colors.length) toast('No colors found on this page');
        else if (result.partial) toast('Very large page: showing what was found in the first 10 seconds');
    } catch {
        toast('The scan was interrupted. Please try again.');
    } finally {
        setScanning(false);
    }
}

function swatch({ hex, usage }, index) {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.dataset.hex = hex;
    button.title = `Copy ${hex}`;
    button.style.setProperty('--color', hex);
    const name = document.createElement('span');
    name.textContent = hex;
    const count = document.createElement('small');
    count.textContent = `${index < 9 ? `${index + 1} · ` : ''}${usage} ${usage === 1 ? 'element' : 'elements'}`;
    button.append(name, count);
    return button;
}

function renderColors() {
    const colors = visibleColors();
    $('grid').replaceChildren(...colors.map(swatch));
    $('count').textContent = colors.length === state.colors.length
        ? `${colors.length} colors` : `${colors.length} of ${state.colors.length} colors`;
    $('direction').textContent = state.desc ? '↓ High to low' : '↑ Low to high';
    $('export').disabled = !colors.length;
    for (const button of $('types').children) {
        const { type } = button.dataset;
        button.setAttribute('aria-pressed', String(type ? state.types.includes(type) : !state.types.length));
    }
}

// ---- Shared UI ----

let toastTimer;
function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2500);
}

async function copy(text, message) {
    try {
        await navigator.clipboard.writeText(text);
        toast(message);
        countCopy();
    } catch {
        toast('Couldn\'t copy. Click inside this panel and try again.');
    }
}

// Asks for a review once, ever, after a few successful copies.
async function countCopy() {
    const { copies = 0, reviewAsked } = await chrome.storage.local.get(['copies', 'reviewAsked']);
    if (reviewAsked) return;
    const ask = copies + 1 >= REVIEW_AFTER;
    await chrome.storage.local.set(ask ? { reviewAsked: true } : { copies: copies + 1 });
    if (!ask) return;
    await chrome.storage.local.remove('copies');
    $('review').hidden = false;
}

const VIEWS = ['code', 'colors', 'snapshot'];

function showView(name) {
    for (const view of VIEWS) {
        $(`view-${view}`).hidden = view !== name;
        $(`tab-${view}`).setAttribute('aria-selected', String(view === name));
    }
}

function moveFocus(key) {
    const swatches = [...$('grid').children];
    const index = swatches.indexOf(document.activeElement);
    if (index < 0) return false;
    const columns = getComputedStyle($('grid')).gridTemplateColumns.split(' ').length;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[key];
    swatches[index + step]?.focus();
    return true;
}

$('inspect').addEventListener('click', toggleInspect);
$('scan').addEventListener('click', scanPage);
$('snap').addEventListener('click', scanPage);
$('tab-code').addEventListener('click', () => showView('code'));
$('tab-colors').addEventListener('click', () => showView('colors'));
$('tab-snapshot').addEventListener('click', () => showView('snapshot'));
$('copy-code').addEventListener('click', () => copy($('code').textContent, state.format === 'ai' ? 'Prompt copied. Paste it into your AI tool.' : 'Code copied'));
$('contrast-fix').addEventListener('click', ({ target }) => copy(target.dataset.hex, `${target.dataset.hex} copied`));
$('sort').addEventListener('change', renderColors);
$('direction').addEventListener('click', () => { state.desc = !state.desc; renderColors(); });
$('formats').addEventListener('click', ({ target }) => {
    if (!target.dataset.format) return;
    state.format = target.dataset.format;
    chrome.storage.local.set({ format: state.format });
    renderCode();
});
$('types').addEventListener('click', ({ target }) => {
    const { type } = target.dataset;
    if (type === undefined) return;
    if (!type) state.types = [];
    else if (state.types.includes(type)) state.types = state.types.filter(t => t !== type);
    else state.types = [...state.types, type];
    renderColors();
});
$('export').addEventListener('change', ({ target }) => {
    const colors = visibleColors();
    if (target.value) copy(ColorUtils.exportAs(colors, target.value), `${colors.length} colors copied`);
    target.value = '';
});
$('grid').addEventListener('click', ({ target }) => {
    const hex = target.closest('.swatch')?.dataset.hex;
    if (hex) copy(hex, `${hex} copied`);
});

$('snapshot-copy').addEventListener('click', () => copy(Snapshot.toMarkdown(state.snapshot), 'Style copied. Paste it into your AI tool.'));
const snapshotImage = () => new Promise(resolve => $('snapshot-picture').toBlob(blob => resolve(URL.createObjectURL(blob))));
$('snapshot-save').addEventListener('click', async () => {
    const link = document.createElement('a');
    link.href = await snapshotImage();
    link.download = `${state.snapshot.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'page'}-snapshot.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
});
// A side panel can't be relied on to print, so a small window does it.
$('snapshot-print').addEventListener('click', async () => {
    chrome.windows.create({ url: `print.html#${await snapshotImage()}`, type: 'popup', width: 720, height: 860 });
});
$('review-close').addEventListener('click', () => { $('review').hidden = true; });
$('review-link').addEventListener('click', () => { $('review').hidden = true; });
$('renamed-close').addEventListener('click', () => {
    $('renamed').hidden = true;
    chrome.storage.local.remove('showRenameNotice');
});

document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.matches('select')) return;
    if (event.key === 'Escape' && state.port) toggleInspect();
    else if (event.key.toLowerCase() === 't') showView(VIEWS[(VIEWS.findIndex(v => !$(`view-${v}`).hidden) + 1) % VIEWS.length]);
    else if (!$('view-colors').hidden) {
        if (/^[1-9]$/.test(event.key)) $('grid').children[event.key - 1]?.click();
        else if (event.key.startsWith('Arrow') && moveFocus(event.key)) event.preventDefault();
    }
});

// ---- Following the active tab ----

async function start() {
    const { format, showRenameNotice } = await chrome.storage.local.get(['format', 'showRenameNotice']);
    $('renamed').hidden = !showRenameNotice;
    if (['css', 'scss', 'less', 'ai'].includes(format)) state.format = format;
    renderCode();

    const { id: windowId } = await chrome.windows.getCurrent();
    chrome.tabs.onActivated.addListener(info => { if (info.windowId === windowId) useTab(info.tabId); });
    chrome.tabs.onUpdated.addListener((tabId, { status }) => {
        if (tabId !== state.tabId) return;
        if (status === 'loading') setScan(null);
        if (status === 'complete') showAccess();
    });
    chrome.runtime.onMessage.addListener(({ type, tabId }) => {
        if (type === 'access-granted' && tabId === state.tabId) showAccess();
    });
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (tab) await useTab(tab.id);
}

start();
