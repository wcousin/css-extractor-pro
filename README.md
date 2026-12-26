# CSS Magpie

<img src="icons/icon128.png" alt="" width="96" align="right">

Click anything on a website to copy its CSS, get its colors or hand it to your AI. Free, with no account. Formerly CSS Extractor Pro.

[Get it from the Chrome Web Store](https://chromewebstore.google.com/detail/ckfdeedfddockjadihfmimoinklmgfak)

![A picked button on a web page, with its CSS in the side panel](docs/screenshot.png)

## Features

- **CSS from any element:** click it and get CSS, SCSS or Less
- **Copy for AI:** a prompt with the element, everything inside it and its styles, for Claude, ChatGPT, Cursor and similar tools
- **Contrast check:** whether text is easy to read, and the nearest color that passes
- **Page colors:** text, background, gradient, border and shadow colors, with filters, sorting and export
- **Snapshot:** a page's colors, type, buttons and spacing on one sheet, as an image, PDF or text for AI
- **Private:** no page data leaves your browser, and it only reads a page after you click its icon. See [PRIVACY.md](PRIVACY.md).

## Use it

1. Click the toolbar icon on the page you want to inspect.
2. Choose **Pick an element** and click something, or open **Colors** or **Snapshot**.
3. After moving to another tab or site, click the icon again to allow access there.

| Key | Action |
|---|---|
| `Esc` | Stop picking |
| `T` | Go to the next tab |
| `1`–`9` | Copy one of the first nine colors |
| Arrow keys | Move between colors |

## Limits

- CSS, SCSS and Less cover the element you click. For AI also covers its children, up to 60 elements.
- `:hover`, `::before` and media query styles are not included.
- Snapshot samples appear in a site's font only if that font is installed on your computer.
- Content inside iframes, Chrome settings pages and the Chrome Web Store can't be inspected.

## Develop

Requires Chrome 123 or later, and Node 22 or later for the tests.

1. Open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and select this folder.
2. Run `npm test` for the tests.
3. Run `npm run package` to build the Web Store zip in `dist/`.

| File | Purpose |
|---|---|
| `background.js` | Opens the panel when the icon is clicked |
| `sidepanel.*` | The interface |
| `content.js` | Element picker and page scan, injected on request |
| `codegen.js` | Turns computed styles into code and AI prompts |
| `colorUtils.js` | Color parsing, contrast, sorting and export |
| `snapshot.js` | Summarizes and draws a Snapshot |
| `print.*` | Prints a Snapshot |

## License

[MIT](LICENSE)

The fonts in `fonts/` are under the SIL Open Font License.
