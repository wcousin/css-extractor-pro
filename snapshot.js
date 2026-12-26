// Summarizes a page scan into a one-page style guide, as data, Markdown or a picture.
(function (root) {
    'use strict';

    const CREDIT = 'Made with CSS Magpie';
    const isOpaque = hex => /^#[0-9a-f]{6}$/i.test(hex || '');

    function fontName(stack) {
        const name = stack.split(',')[0].trim().replace(/^["']|["']$/g, '');
        return /^(-apple-system|BlinkMacSystemFont|system-ui|ui-sans-serif|sans-serif)$/i.test(name) ? 'System font' : name;
    }

    function mainColors({ pageBackground, colors, buttons }) {
        const opaque = colors.filter(c => isOpaque(c.hex)).sort((a, b) => b.usage - a.usage);
        const ofType = type => opaque.filter(c => c.types.includes(type)).map(c => c.hex);
        const picked = [];
        const add = (role, candidates, limit = 1) => candidates
            .filter(hex => isOpaque(hex) && !picked.some(p => p.hex === hex))
            .slice(0, limit).forEach(hex => picked.push({ role, hex }));
        add('Page', [pageBackground]);
        add('Text', ofType('text'));
        add('Buttons', buttons.map(b => b.background));
        add('Panels', ofType('background'));
        add('Borders', ofType('border'));
        add('Accent', [...ofType('text'), ...ofType('background')]);
        return picked;
    }

    function mainType(type) {
        const byUse = [...type].sort((a, b) => b.chars - a.chars);
        const largest = [...type].sort((a, b) => b.size - a.size)[0];
        const kept = byUse.slice(0, 6);
        if (largest && !kept.includes(largest)) kept[kept.length - 1] = largest;
        return kept.sort((a, b) => b.size - a.size || b.weight - a.weight)
            .map(({ family, size, weight }) => ({ font: fontName(family), family, size, weight }));
    }

    const common = (counts, limit) => Object.entries(counts).sort((a, b) => b[1] - a[1])
        .slice(0, limit).map(([px]) => +px).sort((a, b) => a - b);

    function summarize(scan) {
        const raw = { ...scan, type: scan.type.filter(t => !/\bicons?\b|awesome|material symbols|glyph/i.test(fontName(t.family))) };
        const buttons = [...raw.buttons].sort((a, b) => b.count - a.count).slice(0, 4);
        const fonts = new Map();
        for (const t of raw.type) fonts.set(fontName(t.family), (fonts.get(fontName(t.family)) || 0) + t.chars);
        return {
            name: raw.siteName,
            colors: mainColors({ ...raw, buttons }),
            fonts: [...fonts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name),
            type: mainType(raw.type),
            buttons,
            spacing: common(raw.spacing, 6),
            radii: common(raw.radii, 4)
        };
    }

    const corner = px => (px >= 100 ? 'fully rounded' : `${px}px corners`);

    function toMarkdown(s) {
        const section = (title, lines) => (lines.length ? `## ${title}\n${lines.map(l => `- ${l}`).join('\n')}` : '');
        return [`# ${s.name}: design style`,
            section('Colors', s.colors.map(c => `${c.role}: ${c.hex}`)),
            section('Fonts', s.fonts),
            section('Type sizes', s.type.map(t => `${t.size}px, weight ${t.weight}, ${t.font}`)),
            section('Buttons', s.buttons.map(b => [b.background ? `background ${b.background}` : 'no background', `text ${b.color}`,
                b.border && `border ${b.border}`, corner(b.radius), `${b.size}px, weight ${b.weight}`].filter(Boolean).join(', '))),
            section('Spacing', s.spacing.length ? [`${s.spacing.join(', ')} (pixels)`] : []),
            section('Corners', s.radii.map(corner)),
            CREDIT
        ].filter(Boolean).join('\n\n');
    }

    // Draws the style guide at twice its size, so it stays sharp. `mark` is the bird, as an image.
    function draw(canvas, s, mark) {
        const W = 1080, M = 64, INK = '#10202e', SOFT = '#4b5d6b', LINE = '#d3dce3';
        const UI = '"Instrument Sans", system-ui, sans-serif';
        const rows = s.type.map(t => Math.min(t.size, 72) * 1.25 + 18);
        const typeHeight = rows.length ? rows.reduce((a, b) => a + b, 0) + 70 : 0;
        const detailsHeight = s.buttons.length || s.spacing.length ? 260 : 0;
        const swatchHeight = s.colors.length ? 300 : 0;
        const H = 150 + swatchHeight + typeHeight + detailsHeight + 120;
        canvas.width = W * 2;
        canvas.height = H * 2;
        const ctx = canvas.getContext('2d');
        ctx.scale(2, 2);
        ctx.textBaseline = 'alphabetic';

        const text = (value, x, y, { size = 18, weight = 400, color = INK, family = UI, width = W - x - M, align = 'left' } = {}) => {
            ctx.font = `${weight} ${size}px ${family}`;
            ctx.fillStyle = color;
            ctx.textAlign = align;
            let shown = value;
            while (shown.length > 1 && ctx.measureText(shown).width > width) shown = `${shown.slice(0, -2)}…`;
            ctx.fillText(shown, x, y);
        };
        const box = (x, y, w, h, radius, fill, stroke) => {
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, Math.min(radius, h / 2));
            if (fill) { ctx.fillStyle = fill; ctx.fill(); }
            if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
        };
        const onColor = hex => (root.ColorUtils.readability({ color: '#ffffff', backgrounds: [hex], size: 16, weight: 400 }).passes ? '#ffffff' : INK);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
        text(s.name, M, 100, { size: 64, weight: 700, family: `"Bricolage Grotesque", ${UI}` });

        let y = 150;
        const each = W / s.colors.length;
        s.colors.forEach((c, i) => {
            ctx.fillStyle = c.hex;
            ctx.fillRect(i * each, y, Math.ceil(each), swatchHeight);
            text(c.role, i * each + 20, y + swatchHeight - 46, { weight: 600, color: onColor(c.hex), width: each - 30 });
            text(c.hex, i * each + 20, y + swatchHeight - 20, { color: onColor(c.hex), width: each - 30 });
        });
        if (s.colors.length) { ctx.fillStyle = LINE; ctx.fillRect(0, y, W, 1); ctx.fillRect(0, y + swatchHeight - 1, W, 1); }
        y += swatchHeight;

        if (rows.length) {
            text(s.fonts.length > 1 ? `Fonts: ${s.fonts.join(', ')}` : `Font: ${s.fonts[0]}`, M, y + 52, { size: 22, weight: 600 });
            y += 70;
            s.type.forEach((t, i) => {
                y += rows[i];
                text(t.font, M, y, { size: Math.min(t.size, 72), weight: t.weight, family: t.family, width: 640 });
                text(`${t.size}px, weight ${t.weight}`, W - M, y, { color: SOFT, align: 'right', width: 260 });
            });
        }

        if (detailsHeight) {
            if (s.buttons.length) text('Buttons', M, y + 66, { size: 22, weight: 600 });
            s.buttons.forEach((b, i) => {
                const x = M + (i % 2) * 222, top = y + 86 + Math.floor(i / 2) * 82;
                // Shown on the color it sits on, so a white button on a dark page stays visible.
                box(x, top, 210, 72, 6, b.behind || '#ffffff', LINE);
                box(x + 20, top + 12, 170, 48, b.radius, b.background, b.border);
                text('Button', x + 105, top + 42, { weight: b.weight, color: b.color, family: b.family, align: 'center', width: 150 });
            });
            const left = W / 2 + 40;
            if (s.spacing.length) text('Spacing in pixels', left, y + 66, { size: 22, weight: 600 });
            let x = left;
            for (const px of s.spacing) {
                const side = Math.min(px, 64);
                box(x, y + 154 - side, side, side, 0, '#1f5fd0');
                text(String(px), x, y + 180, { size: 16, color: SOFT });
                x += Math.max(side, 28) + 16;
            }
        }

        ctx.fillStyle = INK;
        ctx.fillRect(0, H - 80, W, 80);
        if (mark) ctx.drawImage(mark, M, H - 64, 48, 48);
        text(CREDIT, M + 64, H - 33, { size: 20, color: '#ffffff' });
    }

    const api = { summarize, toMarkdown, draw };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Snapshot = api;
})(globalThis);
