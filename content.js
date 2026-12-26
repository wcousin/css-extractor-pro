// Runs in the page, only after the user clicks the toolbar icon there.
// The side panel injects it, calls scan(), and opens an "inspect" port to pick elements.
(() => {
    'use strict';
    if (globalThis.cssExtractor?.isAlive()) return;

    // The value as authored (auto, 50%, 1.5) where the browser exposes it, not the pixel result.
    const AS_AUTHORED = new Set(['width', 'height', 'min-width', 'min-height', 'max-width', 'max-height', 'line-height',
        ...CodeGen.SIDES, ...CodeGen.SIDES.flatMap(s => [`margin-${s}`, `padding-${s}`])]);
    const READ = [...CodeGen.properties, ...CodeGen.SIDES.flatMap(s =>
        [`margin-${s}`, `padding-${s}`, `border-${s}-width`, `border-${s}-style`, `border-${s}-color`])];
    const FORM_CONTROLS = 'input, textarea, select';
    const SVG_SHAPES = 'path, rect, circle, ellipse, line, polyline, polygon, text, tspan';
    const MAX_SCAN_MS = 10000;

    function describe(element) {
        const computed = getComputedStyle(element);
        const authored = element.computedStyleMap();
        const isSvg = element instanceof SVGElement;
        const styles = {};
        for (const prop of READ) {
            if (!isSvg && (prop === 'fill' || prop === 'stroke')) continue;
            styles[prop] = AS_AUTHORED.has(prop) && authored.get(prop)?.toString() || computed.getPropertyValue(prop);
        }
        return { tagName: element.localName, id: element.id, classes: [...element.classList], styles };
    }

    // ---- Copy for AI: the picked element with its children ----

    const MAX_ELEMENTS = 60;
    const MAX_DEPTH = 5;
    const SKIPPED = 'script, style, noscript, template, link, meta, iframe, object';
    // Their contents are form values or drawing code.
    const NO_CONTENTS = 'svg, input, textarea, select, canvas, video, audio';
    const isShown = e => e.checkVisibility({ checkVisibilityCSS: true }) || getComputedStyle(e).display === 'contents';

    function describeTree(root) {
        let budget = MAX_ELEMENTS;
        let truncated = false;
        const contentsOf = element => [...(element.shadowRoot || element).childNodes]
            .flatMap(n => (n.localName === 'slot' ? n.assignedNodes({ flatten: true }) : n));

        function visit(element, depth) {
            budget--;
            const node = { ...describe(element), role: element.getAttribute('role'), children: [] };
            if (element.matches(NO_CONTENTS) || element.isContentEditable) return node;
            for (const child of contentsOf(element)) {
                if (child.nodeType === Node.TEXT_NODE) {
                    if (child.data.trim()) node.children.push(child.data.slice(0, 500));
                } else if (child.nodeType === Node.ELEMENT_NODE && child !== shield?.host && !child.matches(SKIPPED) && isShown(child)) {
                    if (budget > 0 && depth < MAX_DEPTH) node.children.push(visit(child, depth + 1));
                    else truncated = true;
                }
            }
            return node;
        }

        const rect = root.getBoundingClientRect();
        return {
            ...visit(root, 1),
            width: Math.round(rect.width), height: Math.round(rect.height), viewport: innerWidth,
            truncated, readability: readability(root)
        };
    }

    // ---- Contrast ----

    const hasOwnText = element => [...element.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.data.trim());

    // What shows where nothing on the page paints: white, unless the site is being shown in dark mode.
    function isLightCanvas() {
        const scheme = getComputedStyle(document.documentElement).colorScheme;
        return !/dark/.test(scheme) || (/light/.test(scheme) && !matchMedia('(prefers-color-scheme: dark)').matches);
    }

    // Colors behind an element, nearest first, down to a solid one. Null when they can't be measured.
    function layersBehind(element) {
        const layers = [];
        for (let e = element; e; e = e.assignedSlot || e.parentElement || e.getRootNode().host) {
            const { backgroundImage, backgroundColor, opacity } = getComputedStyle(e);
            const color = ColorUtils.parse(backgroundColor);
            if (backgroundImage !== 'none' || opacity !== '1' || !color) return null;
            if (color.a) layers.push(backgroundColor);
            if (color.a === 1) return layers;
        }
        return isLightCanvas() ? [...layers, '#ffffff'] : null;
    }

    // Null without text; { unknown: true } when what is behind the text can't be measured.
    function readability(picked) {
        // A heading often holds its text in one inner span.
        let element = picked;
        while (!hasOwnText(element)) {
            const withText = [...element.children].filter(c => c.textContent.trim() && isShown(c));
            if (withText.length !== 1) return null;
            element = withText[0];
        }
        const backgrounds = layersBehind(element);
        if (!backgrounds) return { unknown: true };
        const { color, fontSize, fontWeight } = getComputedStyle(element);
        return ColorUtils.readability({ color, backgrounds, size: parseFloat(fontSize), weight: +fontWeight });
    }

    // ---- Page scan ----

    function* visibleElements(rootNode) {
        for (const element of rootNode.querySelectorAll('*')) {
            if (element.shadowRoot) yield* visibleElements(element.shadowRoot);
            if (element === shield?.host) continue;
            if (element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) yield element;
        }
    }

    const count = (counts, key) => { counts[key] = (counts[key] || 0) + 1; };
    const opaqueHex = value => (ColorUtils.parse(value)?.a ? ColorUtils.toHex(value) : null);

    function pageBackground() {
        for (const e of [document.body, document.documentElement]) {
            const color = e && getComputedStyle(e).backgroundColor;
            if (ColorUtils.parse(color)?.a === 1) return ColorUtils.toHex(color);
        }
        return isLightCanvas() ? '#ffffff' : null;
    }

    // Real buttons, and links styled to look like one.
    function buttonStyle(element, style) {
        if (!element.matches('button, [role="button"], input[type="submit"], input[type="button"], a')) return null;
        const background = opaqueHex(style.backgroundColor);
        const bordered = parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none';
        const { width, height } = element.getBoundingClientRect();
        const roomy = parseFloat(style.paddingLeft) >= 8 && width >= 48 && height >= 24 && height <= 80 && width <= 480;
        if (!roomy || !(background || bordered) || !(element.value || element.textContent).trim()) return null;
        const layers = element.parentElement && layersBehind(element.parentElement);
        return {
            behind: layers && ColorUtils.readability({ color: '#000', backgrounds: layers, size: 16, weight: 400 }).background,
            background, color: ColorUtils.toHex(style.color), border: bordered ? ColorUtils.toHex(style.borderTopColor) : null,
            radius: Math.min(999, Math.round(parseFloat(style.borderTopLeftRadius) || 0)),
            size: parseFloat(style.fontSize), weight: +style.fontWeight, family: style.fontFamily
        };
    }

    async function scan() {
        const colors = new Map();
        const type = new Map();
        const buttons = new Map();
        const spacing = {};
        const radii = {};
        const started = performance.now();
        let sliceStart = started;
        let partial = false;
        for (const element of visibleElements(document)) {
            const computed = getComputedStyle(element);
            const style = new Proxy({}, { get: (_, prop) => computed.getPropertyValue(prop) });
            const hasText = element.matches(FORM_CONTROLS) || hasOwnText(element);
            const used = ColorUtils.fromStyle(style, { hasText, isSvgShape: element.matches(SVG_SHAPES) });
            for (const { hex, type } of used) {
                const color = colors.get(hex) || { hex, types: new Set(), elements: new Set() };
                color.types.add(type);
                color.elements.add(element);
                colors.set(hex, color);
            }
            if (hasOwnText(element)) {
                const font = { family: computed.fontFamily, size: Math.round(parseFloat(computed.fontSize)), weight: +computed.fontWeight };
                const key = JSON.stringify(font);
                const chars = [...element.childNodes].reduce((n, c) => n + (c.nodeType === Node.TEXT_NODE ? c.data.trim().length : 0), 0);
                type.set(key, { ...font, chars: (type.get(key)?.chars || 0) + chars });
            }
            const button = buttonStyle(element, computed);
            if (button) {
                const key = JSON.stringify(button);
                buttons.set(key, { ...button, count: (buttons.get(key)?.count || 0) + 1 });
            }
            for (const prop of ['paddingTop', 'paddingLeft', 'marginBottom', 'rowGap', 'columnGap']) {
                const px = Math.round(parseFloat(computed[prop]));
                if (px > 0 && px <= 200) count(spacing, px);
            }
            const radius = Math.min(999, Math.round(parseFloat(computed.borderTopLeftRadius)));
            if (radius > 0 && !computed.borderTopLeftRadius.includes('%')) count(radii, radius);
            const now = performance.now();
            if (now - started > MAX_SCAN_MS) { partial = true; break; }
            if (now - sliceStart > 12) {
                await new Promise(resolve => setTimeout(resolve));
                sliceStart = performance.now();
            }
        }
        return {
            partial, spacing, radii, pageBackground: pageBackground(),
            siteName: document.querySelector('meta[property="og:site_name"]')?.content.trim().slice(0, 60)
                || location.hostname.replace(/^www\./, '') || 'This page',
            type: [...type.values()], buttons: [...buttons.values()],
            colors: [...colors.values()].map(c => ({ hex: c.hex, usage: c.elements.size, types: [...c.types] }))
        };
    }

    // While inspecting, a transparent shield covers the page. It keeps clicks from reaching the
    // site and stops :hover styles from leaking into the result.
    let shield = null;

    function elementAt(x, y) {
        let found = document.elementsFromPoint(x, y).find(e => e !== shield.host);
        while (found?.shadowRoot) {
            const inner = found.shadowRoot.elementFromPoint(x, y);
            if (!inner || inner === found) break;
            found = inner;
        }
        return found;
    }

    function scrollBelow(event) {
        event.preventDefault();
        const canScroll = (e, axis, size) => /auto|scroll/.test(getComputedStyle(e)[`overflow${axis}`])
            && e[`scroll${size}`] > e[`client${size}`];
        let target = elementAt(event.clientX, event.clientY);
        while (target && !canScroll(target, 'Y', 'Height') && !canScroll(target, 'X', 'Width')) target = target.parentElement;
        (target || document.scrollingElement).scrollBy(event.deltaX, event.deltaY);
    }

    function startInspecting(port) {
        stopInspecting();
        const host = document.createElement('div');
        host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; cursor: crosshair;';
        const box = document.createElement('div');
        box.style.cssText = 'position: fixed; display: none; box-sizing: border-box; pointer-events: none;'
            + 'border: 2px solid #1f5fd0; background: rgba(31, 95, 208, 0.18); border-radius: 2px;';
        const label = document.createElement('div');
        label.style.cssText = 'position: fixed; display: none; pointer-events: none; max-width: 320px; padding: 4px 8px;'
            + 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 4px;'
            + 'background: #10202e; color: #fff; font: 12px/1.4 system-ui, sans-serif;';
        host.attachShadow({ mode: 'closed' }).append(box, label);

        const highlight = event => {
            const element = elementAt(event.clientX, event.clientY);
            box.style.display = label.style.display = element ? 'block' : 'none';
            if (!element) return;
            const r = element.getBoundingClientRect();
            Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
            label.textContent = [element.localName, ...element.classList].join('.').slice(0, 80)
                + `  ${Math.round(r.width)} × ${Math.round(r.height)}`;
            label.style.left = `${Math.max(4, Math.min(r.left, innerWidth - 330))}px`;
            label.style.top = `${r.top > 30 ? r.top - 28 : Math.min(r.bottom + 4, innerHeight - 28)}px`;
        };
        const block = event => { event.preventDefault(); event.stopImmediatePropagation(); };
        host.addEventListener('mousemove', highlight);
        host.addEventListener('wheel', scrollBelow, { passive: false });
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick', 'contextmenu']) {
            host.addEventListener(type, block);
        }
        host.addEventListener('click', event => {
            block(event);
            const element = elementAt(event.clientX, event.clientY);
            if (element) port.postMessage({ type: 'selected', element: describeTree(element) });
        });
        const onKey = event => {
            if (event.key !== 'Escape') return;
            block(event);
            stopInspecting();
        };
        addEventListener('keydown', onKey, true);
        document.documentElement.append(host);
        shield = { host, onKey, port };
    }

    function stopInspecting() {
        if (!shield) return;
        const { host, onKey, port } = shield;
        shield = null;
        host.remove();
        removeEventListener('keydown', onKey, true);
        port.disconnect();
    }

    chrome.runtime.onConnect.addListener(port => {
        if (port.name !== 'inspect') return;
        startInspecting(port);
        // Also fires when the side panel closes.
        port.onDisconnect.addListener(() => { if (shield?.port === port) stopInspecting(); });
    });

    globalThis.cssExtractor = { scan, isAlive: () => Boolean(chrome.runtime?.id) };
})();
