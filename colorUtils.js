// Color parsing, per-element color collection, sorting and export.
// Loaded in the page (content script), in the side panel, and by the tests.
(function (root) {
    'use strict';

    const COLOR_PATTERN = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/gi;
    const SIDES = ['top', 'right', 'bottom', 'left'];
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

    // Numbers and percentages; "none" counts as 0.
    function component(text, percentBase) {
        if (text === 'none') return 0;
        const n = parseFloat(text);
        return text.endsWith('%') ? (n / 100) * percentBase : n;
    }

    function fromOklab(L, a, b) {
        const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
        const gamma = c => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
        return [
            gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            gamma(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
        ];
    }

    // Lets the browser convert rarer color spaces (lab, lch, display-p3...).
    let canvas;
    function viaCanvas(value) {
        if (typeof document === 'undefined' || !CSS.supports('color', value)) return null;
        canvas ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
            .getContext('2d', { willReadFrequently: true });
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = value;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a: a / 255 };
    }

    function parse(value) {
        const text = String(value).trim().toLowerCase();
        const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1];
        if (hex) {
            const full = hex.length < 6 ? [...hex].map(c => c + c).join('') : hex;
            const [r, g, b, a = 255] = full.match(/../g).map(h => parseInt(h, 16));
            return { r, g, b, a: a / 255 };
        }
        const [, name, body] = /^([a-z]+)\(([^()]*)\)$/.exec(text) || [];
        if (!name) return null;
        const parts = body.split(/[\s,/]+/).filter(Boolean);
        const space = name === 'color' ? parts.shift() : name;
        const alpha = parts[3] === undefined ? 1 : clamp(component(parts[3], 1), 0, 1);
        let rgb;
        if (space === 'rgb' || space === 'rgba') {
            rgb = parts.slice(0, 3).map(p => component(p, 255));
        } else if (space === 'srgb') {
            rgb = parts.slice(0, 3).map(p => component(p, 1) * 255);
        } else if (space === 'oklab') {
            rgb = fromOklab(component(parts[0], 1), component(parts[1], 0.4), component(parts[2], 0.4));
        } else if (space === 'oklch') {
            const chroma = component(parts[1], 0.4);
            const hue = component(parts[2], 360) * Math.PI / 180;
            rgb = fromOklab(component(parts[0], 1), chroma * Math.cos(hue), chroma * Math.sin(hue));
        } else {
            return viaCanvas(text);
        }
        if (rgb.length < 3 || rgb.some(Number.isNaN)) return null;
        const [r, g, b] = rgb.map(c => clamp(Math.round(c), 0, 255));
        return { r, g, b, a: alpha };
    }

    function toHex(value) {
        const c = parse(value);
        if (!c) return null;
        const channels = [c.r, c.g, c.b];
        if (c.a < 1) channels.push(Math.round(c.a * 255));
        return '#' + channels.map(n => n.toString(16).padStart(2, '0')).join('');
    }

    function findColors(value) {
        return String(value).replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/gi, '').match(COLOR_PATTERN) || [];
    }

    // Colors an element actually paints, each reported once per type.
    // `style` maps kebab-case properties to computed values.
    function fromStyle(style, { hasText = false, isSvgShape = false } = {}) {
        const found = new Map();
        const add = (type, value) => {
            for (const color of findColors(value || '')) {
                if (!parse(color)?.a) continue;
                const hex = toHex(color);
                found.set(`${type} ${hex}`, { hex, type });
            }
        };
        const addLine = prefix => {
            if (parseFloat(style[`${prefix}-width`]) > 0 && !['none', 'hidden', undefined].includes(style[`${prefix}-style`])) {
                add('border', style[`${prefix}-color`]);
            }
        };

        if (hasText) {
            add('text', style.color);
            add('shadow', style['text-shadow']);
            if (style['text-decoration-line'] !== 'none') add('text', style['text-decoration-color']);
        }
        add('background', style['background-color']);
        add('background', style['background-image']);
        SIDES.forEach(side => addLine(`border-${side}`));
        addLine('outline');
        add('shadow', style['box-shadow']);
        if (isSvgShape) {
            add('background', style.fill);
            add('border', style.stroke);
        }
        return [...found.values()];
    }

    // ---- Contrast (WCAG 2) ----

    const mix = (top, bottom, amount) => Object.fromEntries(['r', 'g', 'b']
        .map(k => [k, Math.round(top[k] * amount + bottom[k] * (1 - amount))]).concat([['a', 1]]));
    const hexOf = ({ r, g, b }) => toHex(`rgb(${r}, ${g}, ${b})`);

    function luminance({ r, g, b }) {
        const [R, G, B] = [r, g, b].map(c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    }

    function contrast(a, b) {
        const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (light + 0.05) / (dark + 0.05);
    }

    // `backgrounds` runs from the layer directly behind the text down to a solid one.
    function readability({ color, backgrounds, size, weight }) {
        const background = backgrounds.map(parse).reduceRight((below, layer) => mix(layer, below, layer.a));
        const layer = parse(color);
        const text = mix(layer, background, layer.a);
        const needed = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
        const ratio = contrast(text, background);
        const passes = ratio >= needed;
        let suggestion = null;
        for (let step = 1; !passes && !suggestion && step <= 100; step++) {
            for (const target of [{ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }]) {
                const shade = mix(target, text, step / 100);
                if (!suggestion && contrast(shade, background) >= needed) suggestion = hexOf(shade);
            }
        }
        // Rounded down, so a near miss never reads as a pass.
        return { ratio: Math.floor(ratio * 100) / 100, needed, passes, suggestion, text: hexOf(text), background: hexOf(background) };
    }

    function hsl({ r, g, b }) {
        const [R, G, B] = [r / 255, g / 255, b / 255];
        const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
        const l = (max + min) / 2;
        if (!d) return { h: 0, s: 0, l };
        const h = max === R ? (G - B) / d : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
        return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(2 * l - 1)), l };
    }

    const brightness = ({ r, g, b }) => 0.299 * r + 0.587 * g + 0.114 * b;

    const SORT_KEYS = {
        usage: c => c.usage,
        brightness: c => brightness(parse(c.hex)),
        hue: c => hsl(parse(c.hex)).h,
        saturation: c => hsl(parse(c.hex)).s
    };

    // Empty `types` means no filtering.
    function arrange(colors, { types = [], sortBy = 'usage', desc = true } = {}) {
        const key = SORT_KEYS[sortBy];
        return colors
            .filter(c => !types.length || c.types.some(t => types.includes(t)))
            .sort((a, b) => (desc ? -1 : 1) * (key(a) - key(b)));
    }

    const EXPORTS = {
        'css-variables': colors => `:root {\n${colors.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}`,
        'scss-variables': colors => colors.map((c, i) => `$color-${i + 1}: ${c.hex};`).join('\n'),
        'plain-text': colors => colors.map(c => c.hex).join(', '),
        json: colors => JSON.stringify({ colors: colors.map(({ hex, usage, types }) => ({ hex, usage, types })) }, null, 2)
    };
    const exportAs = (colors, format) => EXPORTS[format](colors);

    const api = { parse, toHex, findColors, fromStyle, arrange, exportAs, readability };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.ColorUtils = api;
})(globalThis);
