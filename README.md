# CSS Extractor Pro - Chrome Extension

[![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)](https://github.com/your-repo/css-extractor-pro)
[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Available-green.svg)](https://chrome.google.com/webstore)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Extract clean CSS code from any webpage element & generate complete color palettes. Essential developer tool for CSS generation, color analysis & web inspector workflows.

## 🎨 Features

### CSS Code Extraction
- **Element Inspector**: Click any element to extract its CSS
- **Clean Code Output**: Get properly formatted, clean CSS code
- **Multiple Formats**: CSS, SCSS, and other format options
- **Copy to Clipboard**: One-click copying with visual feedback

### Color Palette Extractor ✨ NEW in v2.0
- **Complete Page Analysis**: Extract all colors from any webpage instantly
- **Smart Filtering**: Filter by color type (background, text, border, shadow)
- **Flexible Sorting**: Sort by usage, brightness, hue, or saturation
- **Multiple Export Formats**: CSS variables, JSON, plain text, SCSS variables
- **Usage Statistics**: See how often each color is used
- **Keyboard Shortcuts**: Quick copying with number keys (1-9)
- **Instant Loading**: Background preloading for immediate results

## 🚀 Installation

### From Chrome Web Store
1. Visit the [Chrome Web Store page](https://chrome.google.com/webstore)
2. Click "Add to Chrome"
3. Confirm installation

### Manual Installation (Development)
1. Clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked" and select the extension folder

## 📖 How to Use

### CSS Extraction
1. Open the extension (click the icon or use side panel)
2. Go to the "CSS Extractor" tab
3. Click "Start Inspector" to begin element selection
4. Click any element on the webpage
5. Copy the generated CSS code

### Color Palette Extraction
1. Open the extension and go to the "Color Palette" tab
2. Click "Extract Page Colors" - colors load instantly!
3. Use filters to show specific color types
4. Sort colors by usage, brightness, or hue
5. Click any color to copy it, or use keyboard shortcuts (1-9)
6. Export entire palette in various formats

## ⌨️ Keyboard Shortcuts

### Color Palette
- **1-9**: Copy color by number
- **Arrow Keys**: Navigate through colors
- **Enter**: Copy focused color
- **Ctrl+A**: Copy all colors

### General
- **Escape**: Close inspector mode
- **Tab**: Navigate through interface elements

## 🎯 Use Cases

### For Web Developers
- Extract CSS from existing websites for reference
- Generate color palettes from design inspirations
- Analyze color usage across websites
- Create consistent color schemes
- Debug CSS styling issues

### For Designers
- Extract color palettes from websites
- Analyze color harmony and usage
- Create design system color tokens
- Export colors for design tools
- Study color trends and patterns

### For Content Creators
- Match brand colors from websites
- Create consistent visual themes
- Extract colors for graphics and presentations
- Analyze competitor color schemes

## 🔧 Technical Details

### Supported Color Formats
- **Input**: Hex, RGB, RGBA, HSL, HSLA, Named colors
- **Output**: Hex, RGB, HSL, CSS variables, SCSS variables
- **Sources**: All CSS properties, gradients, shadows

### Performance
- **Large Pages**: Optimized for pages with 10,000+ elements
- **Memory Efficient**: Smart caching and cleanup
- **Fast Extraction**: Background preloading for instant results
- **Error Handling**: Graceful degradation for restricted content

### Browser Compatibility
- **Chrome**: Version 88+
- **Edge**: Chromium-based versions
- **Manifest V3**: Future-proof architecture

## 🛠️ Development

### Project Structure
```
css-extractor-pro/
├── manifest.json          # Extension manifest
├── popup.html             # Main UI
├── popup.js               # UI logic
├── styles.css             # UI styles
├── background.js          # Service worker
├── content.js             # Content script
├── colorUtils.js          # Color processing utilities
├── content.css            # Injected styles
├── icons/                 # Extension icons
├── tests/                 # Test files
└── docs/                  # Documentation
```

### Key Components
- **ColorScanner**: Extracts colors from DOM elements
- **ColorAnalyzer**: Processes and analyzes color data
- **ColorConverter**: Handles color format conversions
- **ColorUtils**: Utility functions for color operations

### Testing
The extension includes a comprehensive test suite:
- Unit tests for color parsing and conversion
- Integration tests for UI interactions
- Performance tests for large page handling
- Memory usage optimization tests

Run tests:
```bash
node runBasicTests.js        # Core functionality tests
node runAllTests.js          # Complete test suite
```

## 📊 Performance Metrics

### Color Extraction Speed
- **Small Pages** (<1K elements): <100ms
- **Medium Pages** (1K-5K elements): <500ms
- **Large Pages** (5K+ elements): <2s
- **Preloaded Results**: <1ms (instant)

### Memory Usage
- **Baseline**: ~2MB
- **Large Page Scan**: ~10-20MB peak
- **Cached Results**: ~1-5MB
- **Automatic Cleanup**: After scan completion

## 🔒 Privacy & Security

### Data Handling
- **No Data Collection**: Extension doesn't collect personal data
- **Local Processing**: All color extraction happens locally
- **No External Requests**: No data sent to external servers
- **Secure Storage**: Uses Chrome's secure storage APIs

### Permissions
- **activeTab**: Access current tab for color extraction
- **storage**: Cache results for better performance
- **scripting**: Inject content scripts for analysis
- **sidePanel**: Provide side panel interface

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

### Development Setup
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests: `node runAllTests.js`
5. Submit a pull request

### Reporting Issues
- Use [GitHub Issues](https://github.com/your-repo/css-extractor-pro/issues)
- Include browser version and steps to reproduce
- Provide example URLs when possible

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Chrome Extensions API documentation
- Color theory and analysis algorithms
- Open source color manipulation libraries
- Community feedback and testing

## 📞 Support

- **Documentation**: [User Guide](https://your-docs-site.com)
- **Issues**: [GitHub Issues](https://github.com/your-repo/css-extractor-pro/issues)
- **Email**: support@example.com

---

**Made with ❤️ for the web development community**