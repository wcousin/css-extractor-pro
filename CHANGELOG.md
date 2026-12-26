# Changelog

All notable changes to CSS Magpie, formerly CSS Extractor Pro, will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.0.0] - Unreleased

### Added
- Copy for AI: a prompt with the element, its children and their styles.
- Contrast check, with the nearest color that passes.
- Snapshot: a page's colors, type, buttons and spacing on one sheet.

### Changed
- New name and look: CSS Extractor Pro is now CSS Magpie.
- Everything is free. The premium codes, locked formats and purchase link are gone.
- The extension reads a page only after you click its icon there. It no longer runs on every site.
- Data saved by earlier versions is deleted on update.
- New side panel with dark mode that fits any panel width.
- Requires Chrome 123 or later.

### Fixed
- `align-items` and Tailwind shadows were missing from the output.
- SCSS and Less lost horizontal padding and declared variables they never used.
- Fractional sizes, some font names and Tailwind class names produced invalid CSS.
- Large sizes were replaced with viewport units, and hover effects and transitions were invented.
- SVG elements could not be selected.
- Gradient and `oklch()` colors were not found, and translucent colors were left out of exports.
- Text colors were counted up to nine times and listed as borders.
- Palette results could be replaced by "No colors found" or carried over from another tab.
- Number keys copied the wrong color after sorting or filtering.
- The store package had its icons in the wrong folder.

## [2.0.0] - 2024-12-19

### 🎨 Major New Feature: Color Palette Extractor

#### Added
- **Complete Color Palette Extraction**: New tab for extracting all colors from any webpage
- **Instant Color Loading**: Automatic background preloading for immediate color display
- **Advanced Color Analysis**: Comprehensive color usage statistics and insights
- **Smart Color Filtering**: Filter by color type (background, text, border, shadow)
- **Flexible Color Sorting**: Sort by usage, brightness, hue, or saturation
- **Multiple Export Formats**: CSS variables, JSON, plain text, and SCSS variables
- **Keyboard Shortcuts**: Quick color copying with number keys (1-9)
- **Color Navigation**: Arrow key navigation through color grid
- **Usage Statistics**: Detailed color usage counts and element tracking
- **Performance Optimization**: Efficient scanning of large pages with chunked processing

#### Enhanced User Experience
- **One-Click Operation**: Extract entire page color palette with single click
- **Visual Feedback**: Lightning bolt icon indicates preloaded colors
- **Instant Success Messages**: Toast notifications for quick actions
- **Responsive Design**: Optimized color grid layout for various screen sizes
- **Accessibility**: Full keyboard navigation and screen reader support
- **Error Handling**: Graceful degradation with helpful error messages

#### Technical Improvements
- **Background Preloading**: Automatic color extraction on page load
- **Smart Caching**: Intelligent color data caching with URL validation
- **Memory Optimization**: Efficient color storage and processing
- **Cross-Origin Handling**: Robust error handling for restricted content
- **Performance Monitoring**: Detailed scan statistics and timing metrics
- **Retry Mechanisms**: Automatic retry for failed operations

#### Color Analysis Features
- **Color Consolidation**: Automatic grouping of similar colors
- **Usage Frequency**: Track how often each color appears
- **Source Tracking**: Identify which CSS properties use each color
- **Brightness Analysis**: Light/dark color classification
- **Palette Insights**: Comprehensive color distribution analysis
- **Color Similarity**: Advanced color matching algorithms

#### Developer Tools
- **Comprehensive Testing**: Full test suite with 100+ test cases
- **Performance Benchmarks**: Large page handling verification
- **Memory Usage Testing**: Efficient resource utilization
- **Error Categorization**: Detailed error tracking and reporting
- **Debug Logging**: Extensive logging for troubleshooting

### 🔧 Technical Enhancements

#### Content Script Improvements
- Enhanced ColorScanner class with chunked processing
- Robust element filtering and cross-origin error handling
- Advanced color parsing for all CSS properties
- Gradient and shadow color extraction
- Performance metrics and monitoring

#### Background Script Updates
- Improved message routing and error handling
- Enhanced content script injection with verification
- Smart tab ID resolution for popup messages
- Comprehensive color palette state management
- Automatic cache cleanup and optimization

#### UI/UX Improvements
- New color palette tab with modern design
- Enhanced filter and sort controls
- Improved loading states and animations
- Better error messaging and user guidance
- Responsive layout optimizations

### 🐛 Bug Fixes
- Fixed double-click requirement for color extraction
- Resolved content script injection timing issues
- Fixed storage errors preventing response sending
- Improved cross-origin iframe handling
- Enhanced error recovery mechanisms

### 🚀 Performance Improvements
- Reduced color extraction time from 3-5s to <1s
- Implemented background preloading for instant results
- Optimized memory usage for large pages
- Enhanced chunked processing for better responsiveness
- Improved error handling without blocking operations

### 📚 Documentation
- Comprehensive test implementation summary
- Detailed feature specifications and requirements
- Complete API documentation for color utilities
- Performance benchmarking results
- User guide for new color palette features

---

## [1.1.2] - Previous Version

### Features
- CSS code extraction from webpage elements
- Element inspection and highlighting
- Multiple CSS format outputs
- Copy to clipboard functionality
- Side panel interface
