// Content script for CSS Inspector Chrome Extension
// Handles element inspection, highlighting, and CSS extraction

// Prevent multiple injections
if (typeof window.cssInspectorInjected === 'undefined') {
    window.cssInspectorInjected = true;

/**
 * ColorScanner class for extracting colors from DOM elements
 * Handles color scanning, parsing, and analysis functionality
 */
class ColorScanner {
    constructor() {
        this.colorMap = new Map(); // Map to store unique colors and their usage
        this.scannedElements = 0;
        this.totalElements = 0;
        this.scanStartTime = 0;
        this.scanTimeout = null;
        this.isAborted = false;
        this.performanceMetrics = {
            elementsPerSecond: 0,
            averageElementTime: 0,
            slowElements: 0,
            errors: 0,
            crossOriginErrors: 0,
            permissionErrors: 0
        };
        // Configuration for performance optimization
        this.config = {
            maxScanDuration: 10000, // 10 seconds max
            chunkSize: 50, // Reduced for better responsiveness
            chunkDelay: 2, // ms between chunks
            largePageThreshold: 1000, // elements
            slowElementThreshold: 5, // ms per element
            maxErrors: 50 // Stop if too many errors
        };
    }

    /**
     * Scan the entire page for colors with performance optimizations and timeout handling
     * @returns {Promise<ColorData[]>} Array of ColorData objects
     */
    async scanPage() {
        this.scanStartTime = performance.now();
        this.colorMap.clear();
        this.scannedElements = 0;
        this.isAborted = false;
        this.resetPerformanceMetrics();

        // Set up timeout handling
        this.scanTimeout = setTimeout(() => {
            this.isAborted = true;
            console.warn(`ColorScanner: Scan timeout after ${this.config.maxScanDuration}ms`);
        }, this.config.maxScanDuration);

        try {
            // Get all visible elements
            const elements = document.querySelectorAll('*');
            this.totalElements = elements.length;

            console.log(`ColorScanner: Starting scan of ${this.totalElements} elements`);
            
            if (this.totalElements === 0) {
                console.warn('ColorScanner: No elements found to scan');
                return [];
            }

            // Adjust chunk size for large pages
            const chunkSize = this.totalElements > this.config.largePageThreshold 
                ? Math.max(this.config.chunkSize, Math.floor(this.totalElements / 100))
                : this.config.chunkSize;

            console.log(`ColorScanner: Using chunk size ${chunkSize} for ${this.totalElements} elements`);

            // Process elements in chunks with enhanced error handling
            for (let i = 0; i < elements.length && !this.isAborted; i += chunkSize) {
                const chunkStartTime = performance.now();
                const chunk = Array.from(elements).slice(i, i + chunkSize);
                
                try {
                    await this.processElementChunk(chunk);
                } catch (chunkError) {
                    console.warn(`ColorScanner: Error processing chunk ${i}-${i + chunkSize}:`, chunkError);
                    this.performanceMetrics.errors++;
                    
                    // Stop if too many errors
                    if (this.performanceMetrics.errors > this.config.maxErrors) {
                        console.error(`ColorScanner: Too many errors (${this.performanceMetrics.errors}), aborting scan`);
                        break;
                    }
                }
                
                // Performance monitoring
                const chunkDuration = performance.now() - chunkStartTime;
                const elementsPerMs = chunk.length / chunkDuration;
                this.performanceMetrics.elementsPerSecond = elementsPerMs * 1000;
                
                // Dynamic delay based on performance
                const delay = chunkDuration > 50 ? this.config.chunkDelay * 2 : this.config.chunkDelay;
                
                // Allow UI to breathe between chunks
                if (delay > 0) {
                    await new Promise(resolve => setTimeout(resolve, delay));
                }

                // Check for timeout
                if (this.isAborted) {
                    console.warn('ColorScanner: Scan aborted due to timeout');
                    break;
                }

                // Progress logging for large pages
                if (this.totalElements > this.config.largePageThreshold && i % (chunkSize * 10) === 0) {
                    const progress = Math.round((i / this.totalElements) * 100);
                    console.log(`ColorScanner: Progress ${progress}% (${i}/${this.totalElements} elements)`);
                }
            }

            // Clear timeout
            if (this.scanTimeout) {
                clearTimeout(this.scanTimeout);
                this.scanTimeout = null;
            }

            // Convert color map to ColorData array
            const colors = this.analyzeColorUsage();
            
            console.log(`ColorScanner: Scan completed. ColorMap size: ${this.colorMap.size}, Final colors: ${colors.length}`);
            
            if (colors.length === 0) {
                console.warn('ColorScanner: No colors found. ColorMap contents:', Array.from(this.colorMap.keys()));
                console.warn('ColorScanner: Scanned elements:', this.scannedElements, 'Total elements:', this.totalElements);
            }
            
            // Calculate final performance metrics
            const scanDuration = performance.now() - this.scanStartTime;
            this.performanceMetrics.averageElementTime = scanDuration / this.scannedElements;
            
            // Log comprehensive scan results
            this.logScanResults(scanDuration, colors.length);

            return colors;
        } catch (error) {
            // Clear timeout on error
            if (this.scanTimeout) {
                clearTimeout(this.scanTimeout);
                this.scanTimeout = null;
            }
            
            console.error('ColorScanner: Scan failed:', error);
            this.performanceMetrics.errors++;
            
            // Return partial results if we have any
            if (this.colorMap.size > 0) {
                console.warn('ColorScanner: Returning partial results due to error');
                return this.analyzeColorUsage();
            }
            
            throw error;
        }
    }

    /**
     * Process a chunk of elements for color extraction with enhanced error handling
     * @param {Element[]} elements - Array of elements to process
     */
    async processElementChunk(elements) {
        for (const element of elements) {
            if (this.isAborted) {
                break;
            }

            const elementStartTime = performance.now();
            
            try {
                if (this.shouldSkipElement(element)) {
                    continue;
                }

                const colors = this.extractColorsFromElement(element);
                this.scannedElements++;

                // Add colors to the map with usage tracking
                for (const colorInfo of colors) {
                    this.addColorToMap(colorInfo.color, colorInfo.property, element);
                }
                
                // Debug logging for first few elements
                if (this.scannedElements <= 5 && colors.length > 0) {
                    console.log(`ColorScanner: Element ${this.scannedElements} (${element.tagName}) found ${colors.length} colors:`, colors.map(c => c.color));
                }

                // Track slow elements
                const elementDuration = performance.now() - elementStartTime;
                if (elementDuration > this.config.slowElementThreshold) {
                    this.performanceMetrics.slowElements++;
                }

            } catch (error) {
                this.handleElementError(error, element);
                // Continue processing other elements
            }
        }
    }

    /**
     * Extract colors from a single element's computed styles with enhanced error handling
     * @param {Element} element - DOM element to extract colors from
     * @returns {Array<{color: string, property: string}>} Array of color information
     */
    extractColorsFromElement(element) {
        const colors = [];
        
        try {
            const computedStyle = window.getComputedStyle(element);
            
            // Define CSS properties to scan for colors
            const colorProperties = [
                'color',
                'background-color',
                'border-color',
                'border-top-color',
                'border-right-color',
                'border-bottom-color',
                'border-left-color',
                'outline-color',
                'text-decoration-color',
                'column-rule-color'
            ];

            // Extract colors from standard properties with individual error handling
            for (const property of colorProperties) {
                try {
                    const value = computedStyle.getPropertyValue(property);
                    if (value && value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') {
                        const parsedColor = this.parseColorValue(value);
                        if (parsedColor) {
                            colors.push({ color: parsedColor, property });
                        }
                    }
                } catch (propertyError) {
                    // Skip this property if it causes an error
                    console.warn(`ColorScanner: Error reading ${property}:`, propertyError.message);
                }
            }

            // Extract colors from box-shadow with error handling
            try {
                const boxShadow = computedStyle.getPropertyValue('box-shadow');
                if (boxShadow && boxShadow !== 'none') {
                    const shadowColors = this.extractShadowColors(boxShadow);
                    shadowColors.forEach(color => {
                        colors.push({ color, property: 'box-shadow' });
                    });
                }
            } catch (shadowError) {
                console.warn('ColorScanner: Error extracting box-shadow colors:', shadowError.message);
            }

            // Extract colors from text-shadow with error handling
            try {
                const textShadow = computedStyle.getPropertyValue('text-shadow');
                if (textShadow && textShadow !== 'none') {
                    const shadowColors = this.extractShadowColors(textShadow);
                    shadowColors.forEach(color => {
                        colors.push({ color, property: 'text-shadow' });
                    });
                }
            } catch (shadowError) {
                console.warn('ColorScanner: Error extracting text-shadow colors:', shadowError.message);
            }

            // Extract colors from background-image (gradients) with error handling
            try {
                const backgroundImage = computedStyle.getPropertyValue('background-image');
                if (backgroundImage && backgroundImage !== 'none') {
                    const gradientColors = this.extractGradientColors(backgroundImage);
                    gradientColors.forEach(color => {
                        colors.push({ color, property: 'background-image' });
                    });
                }
            } catch (gradientError) {
                console.warn('ColorScanner: Error extracting gradient colors:', gradientError.message);
            }

        } catch (error) {
            // Handle cross-origin and permission errors specifically
            if (error.message && (error.message.includes('cross-origin') || 
                                 error.message.includes('permission') ||
                                 error.message.includes('access'))) {
                // Throw cross-origin errors to be handled by the caller
                throw new Error(`cross-origin: ${error.message}`);
            } else {
                console.warn('ColorScanner: Error extracting colors from element:', error);
            }
        }

        return colors;
    }

    /**
     * Parse a CSS color value and normalize it
     * @param {string} cssValue - CSS color value
     * @returns {string|null} Normalized color string or null if invalid
     */
    parseColorValue(cssValue) {
        if (!cssValue || typeof cssValue !== 'string') {
            return null;
        }

        const trimmed = cssValue.trim();
        
        // Skip transparent and invalid values
        if (trimmed === 'transparent' || 
            trimmed === 'rgba(0, 0, 0, 0)' || 
            trimmed === 'initial' || 
            trimmed === 'inherit' || 
            trimmed === 'unset') {
            return null;
        }

        // Use ColorParser from colorUtils.js if available
        if (typeof ColorParser !== 'undefined') {
            const rgb = ColorParser.parseColor(trimmed);
            if (rgb) {
                // Convert back to a normalized format (hex)
                if (typeof ColorConverter !== 'undefined') {
                    return ColorConverter.rgbToHex(rgb);
                }
            }
        }

        // Fallback: return the original value if ColorParser is not available
        return trimmed;
    }

    /**
     * Extract colors from box-shadow or text-shadow values
     * @param {string} shadowValue - CSS shadow value
     * @returns {string[]} Array of color strings
     */
    extractShadowColors(shadowValue) {
        const colors = [];
        
        try {
            // Split multiple shadows by comma (but not commas inside color functions)
            const shadows = this.splitShadowValues(shadowValue);
            
            for (const shadow of shadows) {
                // Look for color values in the shadow
                const colorMatches = shadow.match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|[a-z]+)/gi);
                
                if (colorMatches) {
                    for (const match of colorMatches) {
                        const parsedColor = this.parseColorValue(match);
                        if (parsedColor) {
                            colors.push(parsedColor);
                        }
                    }
                }
            }
        } catch (error) {
            console.warn('ColorScanner: Error extracting shadow colors:', error);
        }

        return colors;
    }

    /**
     * Extract colors from gradient background-image values
     * @param {string} backgroundImage - CSS background-image value
     * @returns {string[]} Array of color strings
     */
    extractGradientColors(backgroundImage) {
        const colors = [];
        
        try {
            // Look for gradient functions
            const gradientMatches = backgroundImage.match(/(linear-gradient|radial-gradient|conic-gradient|repeating-linear-gradient|repeating-radial-gradient)\([^)]+\)/gi);
            
            if (gradientMatches) {
                for (const gradient of gradientMatches) {
                    // Extract colors from gradient stops
                    const colorMatches = gradient.match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\)|[a-z]+)(?:\s+[\d.]+%?)?/gi);
                    
                    if (colorMatches) {
                        for (const match of colorMatches) {
                            // Remove percentage and position values
                            const colorPart = match.replace(/\s+[\d.]+%?.*$/, '').trim();
                            const parsedColor = this.parseColorValue(colorPart);
                            if (parsedColor) {
                                colors.push(parsedColor);
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.warn('ColorScanner: Error extracting gradient colors:', error);
        }

        return colors;
    }

    /**
     * Split shadow values by comma, respecting function parentheses
     * @param {string} shadowValue - CSS shadow value
     * @returns {string[]} Array of individual shadow strings
     */
    splitShadowValues(shadowValue) {
        const shadows = [];
        let current = '';
        let parenDepth = 0;
        
        for (let i = 0; i < shadowValue.length; i++) {
            const char = shadowValue[i];
            
            if (char === '(') {
                parenDepth++;
            } else if (char === ')') {
                parenDepth--;
            } else if (char === ',' && parenDepth === 0) {
                shadows.push(current.trim());
                current = '';
                continue;
            }
            
            current += char;
        }
        
        if (current.trim()) {
            shadows.push(current.trim());
        }
        
        return shadows;
    }

    /**
     * Add a color to the color map with usage tracking
     * @param {string} color - Normalized color string
     * @param {string} property - CSS property name
     * @param {Element} element - DOM element where color was found
     */
    addColorToMap(color, property, element) {
        if (!color) return;

        const colorKey = color.toLowerCase();
        
        if (this.colorMap.has(colorKey)) {
            const colorData = this.colorMap.get(colorKey);
            colorData.usage++;
            colorData.elements++;
            
            // Update source tracking
            const existingSource = colorData.sources.find(s => s.property === property);
            if (existingSource) {
                existingSource.count++;
            } else {
                colorData.sources.push({ property, count: 1 });
            }
        } else {
            // Create new color entry
            this.colorMap.set(colorKey, {
                color: color,
                usage: 1,
                elements: 1,
                sources: [{ property, count: 1 }]
            });
        }
    }

    /**
     * Analyze color usage and convert to ColorData objects
     * Uses enhanced ColorAnalyzer for comprehensive statistics and processing
     * @returns {ColorData[]} Array of ColorData objects with full analysis
     */
    analyzeColorUsage() {
        try {
            // Use enhanced ColorAnalyzer for comprehensive statistics calculation
            if (typeof ColorAnalyzer !== 'undefined') {
                const colors = ColorAnalyzer.calculateUsageStats(this.colorMap);
                
                // Apply default sorting by usage with secondary sorting
                return ColorAnalyzer.sortColors(colors, 'usage', 'desc');
            } else {
                // Fallback to basic analysis if ColorAnalyzer is not available
                return this.basicColorAnalysis();
            }
        } catch (error) {
            console.warn('ColorScanner: Error in color analysis, falling back to basic analysis:', error);
            return this.basicColorAnalysis();
        }
    }

    /**
     * Basic color analysis fallback method
     * @returns {ColorData[]} Array of basic ColorData objects
     */
    basicColorAnalysis() {
        const colors = [];
        
        for (const [colorKey, colorInfo] of this.colorMap) {
            try {
                // Convert to ColorData format using ColorConverter if available
                let colorData;
                
                if (typeof ColorConverter !== 'undefined') {
                    colorData = ColorConverter.toColorData(colorInfo.color);
                    if (!colorData) continue;
                } else {
                    // Fallback if ColorConverter is not available
                    colorData = {
                        hex: colorInfo.color,
                        rgb: { r: 0, g: 0, b: 0 },
                        hsl: { h: 0, s: 0, l: 0 },
                        brightness: 0,
                        contrast: 1,
                        isLight: false
                    };
                }

                // Add usage information
                colorData.usage = colorInfo.usage;
                colorData.elements = colorInfo.elements;
                colorData.sources = colorInfo.sources;

                colors.push(colorData);
            } catch (error) {
                console.warn('ColorScanner: Error analyzing color:', colorInfo.color, error);
            }
        }

        // Sort by usage (most used first) and then by brightness
        return colors.sort((a, b) => {
            if (a.usage !== b.usage) {
                return b.usage - a.usage;
            }
            return a.brightness - b.brightness;
        });
    }

    /**
     * Check if an element should be skipped during scanning with enhanced error handling
     * @param {Element} element - DOM element to check
     * @returns {boolean} True if element should be skipped
     */
    shouldSkipElement(element) {
        if (!element || !element.tagName) {
            return true;
        }

        const tagName = element.tagName.toLowerCase();
        
        // Skip non-visual elements
        if (['script', 'style', 'noscript', 'meta', 'link', 'title', 'head'].includes(tagName)) {
            return true;
        }

        // Skip our own overlay and inspector elements
        if (element.id === 'css-inspector-overlay' || 
            element.classList?.contains('css-inspector-ignore') ||
            element.classList?.contains('css-inspector-overlay')) {
            return true;
        }

        // Skip cross-origin iframes early to avoid permission errors
        if (tagName === 'iframe') {
            try {
                const src = element.src;
                if (src && !this.isSameOrigin(src)) {
                    return true;
                }
            } catch (error) {
                // If we can't check the src, skip it
                return true;
            }
        }

        try {
            // Skip elements that are not visible
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) {
                return true;
            }

            // Skip elements that are hidden
            const computedStyle = window.getComputedStyle(element);
            if (computedStyle.display === 'none' || 
                computedStyle.visibility === 'hidden' ||
                computedStyle.opacity === '0') {
                return true;
            }
        } catch (error) {
            // Handle cross-origin and permission errors gracefully
            if (error.message && (error.message.includes('cross-origin') || 
                                 error.message.includes('permission') ||
                                 error.message.includes('access'))) {
                // Skip cross-origin elements silently
                return true;
            }
            
            // For other errors, skip the element but log for debugging
            console.warn('ColorScanner: Error checking element visibility, skipping:', error.message);
            return true;
        }

        return false;
    }

    /**
     * Check if a URL is same-origin to avoid cross-origin issues
     * @param {string} url - URL to check
     * @returns {boolean} True if same origin
     */
    isSameOrigin(url) {
        try {
            const urlObj = new URL(url, window.location.href);
            return urlObj.origin === window.location.origin;
        } catch (error) {
            // If URL parsing fails, assume different origin
            return false;
        }
    }

    /**
     * Handle errors during element processing with categorization
     * @param {Error} error - The error that occurred
     * @param {Element} element - The element being processed when error occurred
     */
    handleElementError(error, element) {
        this.performanceMetrics.errors++;
        
        // Categorize errors for better debugging
        if (error.message && error.message.includes('cross-origin')) {
            this.performanceMetrics.crossOriginErrors++;
            console.warn('ColorScanner: Cross-origin access error (expected for some iframes)');
        } else if (error.message && (error.message.includes('permission') || error.message.includes('access'))) {
            this.performanceMetrics.permissionErrors++;
            console.warn('ColorScanner: Permission error accessing element styles');
        } else {
            console.warn('ColorScanner: Error processing element:', {
                error: error.message,
                tagName: element?.tagName,
                className: element?.className,
                id: element?.id
            });
        }
        
        // Stop processing if too many errors
        if (this.performanceMetrics.errors > this.config.maxErrors) {
            console.error(`ColorScanner: Error threshold exceeded (${this.performanceMetrics.errors}), marking for abort`);
            this.isAborted = true;
        }
    }

    /**
     * Reset performance metrics for a new scan
     */
    resetPerformanceMetrics() {
        this.performanceMetrics = {
            elementsPerSecond: 0,
            averageElementTime: 0,
            slowElements: 0,
            errors: 0,
            crossOriginErrors: 0,
            permissionErrors: 0
        };
    }

    /**
     * Log comprehensive scan results with performance metrics
     * @param {number} scanDuration - Total scan duration in ms
     * @param {number} colorCount - Number of unique colors found
     */
    logScanResults(scanDuration, colorCount) {
        const stats = {
            duration: `${scanDuration.toFixed(2)}ms`,
            totalElements: this.totalElements,
            scannedElements: this.scannedElements,
            uniqueColors: colorCount,
            elementsPerSecond: Math.round(this.scannedElements / (scanDuration / 1000)),
            averageElementTime: `${this.performanceMetrics.averageElementTime.toFixed(3)}ms`,
            slowElements: this.performanceMetrics.slowElements,
            errors: this.performanceMetrics.errors,
            crossOriginErrors: this.performanceMetrics.crossOriginErrors,
            permissionErrors: this.performanceMetrics.permissionErrors,
            completionRate: `${Math.round((this.scannedElements / this.totalElements) * 100)}%`
        };

        console.log('ColorScanner: Scan completed with stats:', stats);

        // Log warnings for performance issues
        if (scanDuration > 5000) {
            console.warn(`ColorScanner: Slow scan detected (${scanDuration.toFixed(2)}ms for ${this.totalElements} elements)`);
        }
        
        if (this.performanceMetrics.slowElements > this.totalElements * 0.1) {
            console.warn(`ColorScanner: Many slow elements detected (${this.performanceMetrics.slowElements}/${this.totalElements})`);
        }
        
        if (this.performanceMetrics.errors > 0) {
            console.warn(`ColorScanner: Errors encountered during scan: ${this.performanceMetrics.errors} total, ${this.performanceMetrics.crossOriginErrors} cross-origin, ${this.performanceMetrics.permissionErrors} permission`);
        }

        // Report to background script for monitoring
        this.reportPerformanceMetrics(stats);
    }

    /**
     * Report performance metrics to background script
     * @param {Object} stats - Performance statistics
     */
    reportPerformanceMetrics(stats) {
        try {
            chrome.runtime.sendMessage({
                type: 'COLOR_SCAN_PERFORMANCE',
                stats: stats,
                url: window.location.href,
                timestamp: Date.now()
            }).catch(error => {
                // Background script might not be available, which is fine
                console.log('Could not report performance metrics:', error.message);
            });
        } catch (error) {
            // Ignore reporting errors
        }
    }

    /**
     * Get comprehensive scan statistics including performance metrics
     * @returns {Object} Detailed scan statistics
     */
    getScanStats() {
        return {
            // Basic stats
            totalElements: this.totalElements,
            scannedElements: this.scannedElements,
            uniqueColors: this.colorMap.size,
            scanDuration: this.scanStartTime ? performance.now() - this.scanStartTime : 0,
            
            // Performance metrics
            elementsPerSecond: this.performanceMetrics.elementsPerSecond,
            averageElementTime: this.performanceMetrics.averageElementTime,
            slowElements: this.performanceMetrics.slowElements,
            
            // Error metrics
            errors: this.performanceMetrics.errors,
            crossOriginErrors: this.performanceMetrics.crossOriginErrors,
            permissionErrors: this.performanceMetrics.permissionErrors,
            
            // Status
            isAborted: this.isAborted,
            completionRate: this.totalElements > 0 ? (this.scannedElements / this.totalElements) * 100 : 0
        };
    }

    /**
     * Abort the current scan operation
     */
    abortScan() {
        this.isAborted = true;
        if (this.scanTimeout) {
            clearTimeout(this.scanTimeout);
            this.scanTimeout = null;
        }
        console.log('ColorScanner: Scan aborted by user request');
    }
}

class CSSInspector {
    constructor() {
        this.isInspecting = false;
        this.highlightedElement = null;
        this.overlay = null;
        this.originalCursor = null;
        this.isInitialized = false;
        this.errorCount = 0;
        this.maxErrors = 5;
        this.colorScanner = new ColorScanner();
        this.preloadedColors = null;
        this.preloadInProgress = false;
        this.preloadCompleted = false;
        this.preloadRetryAttempted = false;
        this.boundHandlers = {
            mouseover: this.handleMouseOver.bind(this),
            mouseout: this.handleMouseOut.bind(this),
            click: this.handleClick.bind(this),
            keydown: this.handleKeyDown.bind(this)
        };
        
        this.init();
    }

    init() {
        try {
            // Check if we're in a valid environment
            if (!document || !document.body) {
                console.warn('CSS Inspector: Document not ready, retrying...');
                setTimeout(() => this.init(), 100);
                return;
            }

            // Listen for messages from popup/background
            chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
                this.handleMessage(message, sender, sendResponse);
                return true; // Keep message channel open
            });

            // Create overlay element for highlighting
            this.createOverlay();
            this.isInitialized = true;
            console.log('CSS Inspector content script initialized');
            
            // Preload color palette for instant access
            this.preloadColorPalette();
        } catch (error) {
            console.error('CSS Inspector: Initialization failed:', error);
            this.handleError('Failed to initialize CSS Inspector', error);
        }
    }

    createOverlay() {
        try {
            // Remove existing overlay if it exists
            const existingOverlay = document.getElementById('css-inspector-overlay');
            if (existingOverlay) {
                existingOverlay.remove();
            }

            this.overlay = document.createElement('div');
            this.overlay.id = 'css-inspector-overlay';
            this.overlay.style.cssText = `
                position: absolute;
                pointer-events: none;
                z-index: 999999;
                background: rgba(59, 130, 246, 0.3);
                border: 2px solid #3b82f6;
                border-radius: 4px;
                box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.5);
                display: none;
                transition: all 0.1s ease;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            `;
            
            // Ensure document.body exists before appending
            if (document.body) {
                document.body.appendChild(this.overlay);
            } else {
                document.addEventListener('DOMContentLoaded', () => {
                    if (document.body && this.overlay) {
                        document.body.appendChild(this.overlay);
                    }
                });
            }
        } catch (error) {
            console.error('CSS Inspector: Failed to create overlay:', error);
            this.handleError('Failed to create highlight overlay', error);
        }
    }

    handleMessage(message, sender, sendResponse) {
        try {
            if (!this.isInitialized) {
                sendResponse({ success: false, error: 'CSS Inspector not initialized' });
                return;
            }

            switch (message.type) {
                case 'TOGGLE_INSPECTION':
                    this.toggleInspection();
                    sendResponse({ success: true, isInspecting: this.isInspecting });
                    break;
                case 'GET_INSPECTION_STATE':
                    sendResponse({ success: true, isInspecting: this.isInspecting });
                    break;
                case 'STOP_INSPECTION':
                    this.stopInspection();
                    sendResponse({ success: true });
                    break;
                case 'EXTRACT_COLOR_PALETTE':
                    this.extractColorPalette(sendResponse);
                    break;
                case 'ANALYZE_COLOR_PALETTE':
                    this.analyzeColorPalette(message.colors, message.options, sendResponse);
                    break;
                case 'HEALTH_CHECK':
                    sendResponse({ 
                        success: true, 
                        initialized: this.isInitialized, 
                        errorCount: this.errorCount,
                        colorScannerReady: !!this.colorScanner,
                        documentReady: !!(document && document.body)
                    });
                    break;
                default:
                    sendResponse({ success: false, error: 'Unknown message type' });
            }
        } catch (error) {
            console.error('CSS Inspector: Message handling error:', error);
            sendResponse({ success: false, error: error.message });
            this.handleError('Message handling failed', error);
        }
    }

    toggleInspection() {
        if (this.isInspecting) {
            this.stopInspection();
        } else {
            this.startInspection();
        }
    }

    startInspection() {
        try {
            if (!this.isInitialized || !document.body) {
                throw new Error('CSS Inspector not properly initialized');
            }

            this.isInspecting = true;
            this.originalCursor = document.body.style.cursor;
            document.body.style.cursor = 'crosshair';
            
            // Add event listeners with error handling
            document.addEventListener('mouseover', this.boundHandlers.mouseover, true);
            document.addEventListener('mouseout', this.boundHandlers.mouseout, true);
            document.addEventListener('click', this.boundHandlers.click, true);
            document.addEventListener('keydown', this.boundHandlers.keydown, true);
            
            // Add visual feedback
            document.body.classList.add('css-inspector-active');
            
            console.log('CSS Inspector: Inspection mode started');
        } catch (error) {
            console.error('CSS Inspector: Failed to start inspection:', error);
            this.handleError('Failed to start inspection mode', error);
            this.isInspecting = false;
        }
    }

    stopInspection() {
        try {
            this.isInspecting = false;
            
            // Restore cursor safely
            if (document.body) {
                document.body.style.cursor = this.originalCursor || '';
                document.body.classList.remove('css-inspector-active');
            }
            
            // Remove event listeners safely
            try {
                document.removeEventListener('mouseover', this.boundHandlers.mouseover, true);
                document.removeEventListener('mouseout', this.boundHandlers.mouseout, true);
                document.removeEventListener('click', this.boundHandlers.click, true);
                document.removeEventListener('keydown', this.boundHandlers.keydown, true);
            } catch (listenerError) {
                console.warn('CSS Inspector: Error removing event listeners:', listenerError);
            }
            
            // Hide overlay
            this.hideOverlay();
            this.highlightedElement = null;
            
            console.log('CSS Inspector: Inspection mode stopped');
        } catch (error) {
            console.error('CSS Inspector: Error stopping inspection:', error);
            this.handleError('Failed to stop inspection cleanly', error);
        }
    }

    handleMouseOver(event) {
        if (!this.isInspecting) return;
        
        try {
            event.preventDefault();
            event.stopPropagation();
            
            const element = event.target;
            
            // Skip invalid elements
            if (!element || element === this.overlay || element === document.body || 
                element === document.documentElement || element.tagName === 'HTML') {
                return;
            }
            
            // Skip elements that might cause issues
            if (element.id === 'css-inspector-overlay' || 
                element.classList?.contains('css-inspector-ignore')) {
                return;
            }
            
            this.highlightElement(element);
        } catch (error) {
            console.warn('CSS Inspector: Mouse over error:', error);
            // Don't call handleError for mouse events to avoid spam
        }
    }

    handleMouseOut(event) {
        if (!this.isInspecting) return;
        // Keep overlay visible during inspection
    }

    handleClick(event) {
        if (!this.isInspecting) return;
        
        try {
            event.preventDefault();
            event.stopPropagation();
            
            const element = event.target;
            
            // Skip invalid elements
            if (!element || element === this.overlay || 
                element.id === 'css-inspector-overlay') {
                return;
            }
            
            this.selectElement(element);
        } catch (error) {
            console.error('CSS Inspector: Click handling error:', error);
            this.handleError('Failed to select element', error);
        }
    }

    handleKeyDown(event) {
        if (!this.isInspecting) return;
        
        if (event.key === 'Escape') {
            event.preventDefault();
            this.stopInspection();
            // Notify popup that inspection was stopped
            chrome.runtime.sendMessage({
                type: 'INSPECTION_STOPPED',
                reason: 'escape_key'
            });
        }
    }

    highlightElement(element) {
        try {
            if (!element || !this.overlay) return;
            
            this.highlightedElement = element;
            const rect = element.getBoundingClientRect();
            
            // Check if element is visible
            if (rect.width === 0 && rect.height === 0) {
                this.hideOverlay();
                return;
            }
            
            const scrollX = window.pageXOffset || document.documentElement.scrollLeft || 0;
            const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
            
            // Update overlay position with bounds checking
            this.overlay.style.display = 'block';
            this.overlay.style.left = Math.max(0, rect.left + scrollX) + 'px';
            this.overlay.style.top = Math.max(0, rect.top + scrollY) + 'px';
            this.overlay.style.width = Math.max(0, rect.width) + 'px';
            this.overlay.style.height = Math.max(0, rect.height) + 'px';
            
            // Add element info tooltip
            this.updateTooltip(element, rect);
        } catch (error) {
            console.warn('CSS Inspector: Highlight error:', error);
            this.hideOverlay();
        }
    }

    hideOverlay() {
        this.overlay.style.display = 'none';
    }

    selectElement(element) {
        try {
            console.log('CSS Inspector: Element selected', element);
            
            // Extract element data with error handling
            const elementData = this.extractElementData(element);
            
            if (!elementData) {
                throw new Error('Failed to extract element data');
            }
            
            // Store data directly and notify popup
            console.log('CSS Inspector: Storing element data directly:', elementData);
            this.storeElementDataDirect(elementData);
            
            // Keep inspection active for continuous element selection
            // Don't stop inspection mode automatically
        } catch (error) {
            console.error('CSS Inspector: Element selection error:', error);
            this.handleError('Failed to select element', error);
            this.stopInspection();
        }
    }

    // Direct storage approach to bypass inactive service worker
    async storeElementDataDirect(elementData) {
        try {
            // Use current URL as key since we can't access tabs API from content script
            const urlKey = window.location.href;
            const storageKey = `element_data_${btoa(urlKey).substring(0, 20)}`;
            
            // Store element data directly
            await chrome.storage.local.set({
                [storageKey]: {
                    data: elementData,
                    timestamp: Date.now(),
                    url: urlKey
                }
            });

            // Notify popup directly
            chrome.runtime.sendMessage({
                type: 'ELEMENT_SELECTED',
                elementData: elementData,
                url: urlKey
            }).catch(error => {
                console.log('Popup not available for direct notification:', error);
            });

            console.log('CSS Inspector: Element data stored and popup notified');
        } catch (error) {
            console.error('CSS Inspector: Failed to store element data:', error);
        }
    }

    extractElementData(element) {
        // Focus on single element only - no child extraction
        const elementData = this.extractSingleElementData(element);
        
        // Remove container logic - always extract single element
        elementData.isContainer = false;
        
        return elementData;
    }

    extractSingleElementData(element) {
        const computedStyle = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        
        // Get relevant CSS properties
        const cssProperties = {
            // Layout
            display: computedStyle.display,
            position: computedStyle.position,
            width: computedStyle.width,
            height: computedStyle.height,
            
            // Box model
            margin: computedStyle.margin,
            marginTop: computedStyle.marginTop,
            marginRight: computedStyle.marginRight,
            marginBottom: computedStyle.marginBottom,
            marginLeft: computedStyle.marginLeft,
            padding: computedStyle.padding,
            paddingTop: computedStyle.paddingTop,
            paddingRight: computedStyle.paddingRight,
            paddingBottom: computedStyle.paddingBottom,
            paddingLeft: computedStyle.paddingLeft,
            
            // Border
            border: computedStyle.border,
            borderWidth: computedStyle.borderWidth,
            borderStyle: computedStyle.borderStyle,
            borderColor: computedStyle.borderColor,
            borderRadius: computedStyle.borderRadius,
            
            // Background
            background: computedStyle.background,
            backgroundColor: computedStyle.backgroundColor,
            backgroundImage: computedStyle.backgroundImage,
            
            // Typography
            color: computedStyle.color,
            fontSize: computedStyle.fontSize,
            fontFamily: computedStyle.fontFamily,
            fontWeight: computedStyle.fontWeight,
            lineHeight: computedStyle.lineHeight,
            textAlign: computedStyle.textAlign,
            
            // Effects
            boxShadow: computedStyle.boxShadow,
            opacity: computedStyle.opacity,
            transform: computedStyle.transform,
            transition: computedStyle.transition,
            
            // Flexbox
            flexDirection: computedStyle.flexDirection,
            justifyContent: computedStyle.justifyContent,
            alignItems: computedStyle.alignItems,
            gap: computedStyle.gap,
            
            // Grid
            gridTemplateColumns: computedStyle.gridTemplateColumns,
            gridTemplateRows: computedStyle.gridTemplateRows,
            gridGap: computedStyle.gridGap
        };
        
        // Filter out default/empty values
        const relevantCSS = {};
        for (const [prop, value] of Object.entries(cssProperties)) {
            if (value && value !== 'none' && value !== 'auto' && value !== 'normal' && 
                value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent' && 
                !value.includes('initial') && !value.includes('inherit')) {
                relevantCSS[prop] = value;
            }
        }
        
        return {
            tagName: element.tagName.toLowerCase(),
            className: element.className,
            id: element.id,
            textContent: element.textContent?.trim().substring(0, 100) || '',
            css: relevantCSS,
            dimensions: {
                width: rect.width,
                height: rect.height
            },
            selector: this.generateSelector(element)
        };
    }

    // Removed container detection and child extraction functions
    // Extension now focuses on single element extraction only

    shouldSkipElement(element) {
        // Skip elements that are not relevant for code generation
        const tagName = element.tagName.toLowerCase();
        
        // Skip script, style, and other non-visual elements
        if (['script', 'style', 'noscript', 'meta', 'link', 'title'].includes(tagName)) {
            return true;
        }
        
        // Skip elements with no visible content
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            return true;
        }
        
        // Skip elements that are hidden
        const computedStyle = window.getComputedStyle(element);
        if (computedStyle.display === 'none' || computedStyle.visibility === 'hidden') {
            return true;
        }
        
        // Skip empty elements with no meaningful content or styling
        const hasContent = element.textContent?.trim().length > 0;
        const hasChildren = element.children.length > 0;
        const hasRelevantClasses = element.className && element.className.trim().length > 0;
        const hasId = element.id && element.id.trim().length > 0;
        
        if (!hasContent && !hasChildren && !hasRelevantClasses && !hasId) {
            return true;
        }
        
        return false;
    }

    generateSelector(element) {
        try {
            // Generate a unique CSS selector for the element
            if (element.id) {
                return `#${element.id}`;
            }
            
            if (element.className) {
                const classes = element.className.trim().split(/\s+/).join('.');
                return `.${classes}`;
            }
            
            // Fallback to tag name with nth-child if needed
            const tagName = element.tagName.toLowerCase();
            const parent = element.parentElement;
            
            if (!parent) return tagName;
            
            const siblings = Array.from(parent.children).filter(child => 
                child.tagName.toLowerCase() === tagName
            );
            
            if (siblings.length === 1) {
                return tagName;
            }
            
            const index = siblings.indexOf(element) + 1;
            return `${tagName}:nth-child(${index})`;
        } catch (error) {
            console.warn('CSS Inspector: Selector generation error:', error);
            return element.tagName?.toLowerCase() || 'unknown';
        }
    }

    // Error handling and recovery methods
    handleError(message, error) {
        this.errorCount++;
        console.error(`CSS Inspector Error: ${message}`, error);
        
        // Stop inspection if too many errors
        if (this.errorCount >= this.maxErrors) {
            console.error('CSS Inspector: Too many errors, stopping inspection');
            this.stopInspection();
            this.notifyError('CSS Inspector encountered multiple errors and was disabled. Please refresh the page.');
        }
        
        // Send error to background script for logging
        try {
            chrome.runtime.sendMessage({
                type: 'ERROR_REPORT',
                message: message,
                error: error.message,
                stack: error.stack,
                url: window.location.href
            });
        } catch (sendError) {
            console.warn('Failed to send error report:', sendError);
        }
    }

    notifyError(message) {
        try {
            chrome.runtime.sendMessage({
                type: 'SHOW_ERROR',
                message: message
            });
        } catch (error) {
            console.warn('Failed to notify error:', error);
        }
    }

    // Message sending with retry logic
    async sendMessageWithRetry(message, maxRetries = 3) {
        for (let i = 0; i < maxRetries; i++) {
            try {
                const response = await chrome.runtime.sendMessage(message);
                console.log('CSS Inspector: Message sent successfully, response:', response);
                return response;
            } catch (error) {
                console.warn(`CSS Inspector: Message send attempt ${i + 1} failed:`, error);
                if (i === maxRetries - 1) {
                    this.handleError('Failed to send message after retries', error);
                }
                // Wait before retry
                await new Promise(resolve => setTimeout(resolve, 100 * (i + 1)));
            }
        }
    }

    // Tooltip for element info
    updateTooltip(element, rect) {
        try {
            if (!this.overlay) return;
            
            const tagName = element.tagName.toLowerCase();
            
            // Handle className safely - it might be a string or DOMTokenList
            let className = '';
            if (element.className) {
                if (typeof element.className === 'string') {
                    className = element.className.split(' ')[0];
                } else if (element.className.toString) {
                    // Handle DOMTokenList or other objects with toString
                    className = element.className.toString().split(' ')[0];
                }
                if (className) {
                    className = `.${className}`;
                }
            }
            
            const id = element.id ? `#${element.id}` : '';
            const selector = `${tagName}${id}${className}`;
            
            // Add tooltip as overlay attribute for CSS styling
            this.overlay.setAttribute('data-tooltip', selector);
        } catch (error) {
            console.warn('CSS Inspector: Tooltip update error:', error);
        }
    }

    // Performance optimization: debounced highlight
    debounceHighlight(element, delay = 16) {
        if (this.highlightTimeout) {
            clearTimeout(this.highlightTimeout);
        }
        
        this.highlightTimeout = setTimeout(() => {
            this.highlightElement(element);
        }, delay);
    }

    /**
     * Extract color palette from the current page with enhanced error handling and timeout support
     * @param {Function} sendResponse - Response callback function
     */
    async extractColorPalette(sendResponse) {
        const extractionStartTime = performance.now();
        
        try {
            console.log('CSS Inspector: Starting color palette extraction');
            
            // Check if we have preloaded data available
            if (this.preloadCompleted && this.preloadedColors && 
                this.preloadedColors.url === window.location.href) {
                console.log('CSS Inspector: Using preloaded color palette data');
                
                const paletteData = {
                    ...this.preloadedColors,
                    extractionDuration: performance.now() - extractionStartTime,
                    fromCache: true
                };
                
                // Send response with preloaded data
                sendResponse({
                    success: true,
                    colors: this.preloadedColors.colors,
                    stats: this.preloadedColors.stats,
                    insights: this.preloadedColors.insights,
                    message: `Found ${this.preloadedColors.colors.length} colors (preloaded)`,
                    colorData: paletteData,
                    performance: {
                        extractionDuration: paletteData.extractionDuration,
                        elementsPerSecond: this.preloadedColors.stats.elementsPerSecond,
                        completionRate: this.preloadedColors.stats.completionRate
                    }
                });
                
                console.log(`CSS Inspector: Preloaded color palette returned in ${paletteData.extractionDuration.toFixed(2)}ms`);
                return;
            }
            
            console.log('CSS Inspector: No preloaded data available, performing fresh extraction');
            
            // Check if page is suitable for color extraction
            if (!document.body) {
                throw new Error('Page not ready for color extraction - document.body not available');
            }
            
            // Additional readiness checks
            if (document.readyState === 'loading') {
                console.log('CSS Inspector: Document still loading, waiting...');
                await new Promise(resolve => {
                    if (document.readyState === 'loading') {
                        document.addEventListener('DOMContentLoaded', resolve, { once: true });
                        // Fallback timeout
                        setTimeout(resolve, 2000);
                    } else {
                        resolve();
                    }
                });
            }
            
            // Ensure ColorScanner is available
            if (!this.colorScanner) {
                throw new Error('ColorScanner not initialized');
            }
            
            // Ensure styles are fully computed and ready
            await this.waitForStylesReady();
            
            // Perform color scanning with timeout handling
            const colors = await this.colorScanner.scanPage();
            const stats = this.colorScanner.getScanStats();
            
            // Validate results
            if (!Array.isArray(colors)) {
                throw new Error('Invalid color data returned from scanner');
            }
            
            // Get palette insights if available
            let insights = {};
            try {
                if (typeof ColorAnalyzer !== 'undefined') {
                    insights = ColorAnalyzer.getPaletteInsights(colors);
                }
            } catch (insightError) {
                console.warn('CSS Inspector: Could not generate palette insights:', insightError);
            }
            
            const paletteData = {
                colors,
                stats,
                insights,
                url: window.location.href,
                timestamp: Date.now(),
                extractionDuration: performance.now() - extractionStartTime
            };
            
            // Store color palette data with error handling
            try {
                await this.storeColorPaletteData(paletteData);
            } catch (storageError) {
                console.warn('CSS Inspector: Could not store color palette data:', storageError);
                // Continue without storage - not critical
            }

            // Prepare success response
            const successMessage = stats.isAborted 
                ? `Partial extraction: Found ${colors.length} unique colors from ${stats.scannedElements}/${stats.totalElements} elements (${stats.completionRate.toFixed(1)}% complete)`
                : `Found ${colors.length} unique colors from ${stats.scannedElements} elements`;

            // Send response with comprehensive data
            sendResponse({
                success: true,
                colors: colors,
                stats: stats,
                insights: insights,
                message: successMessage,
                colorData: paletteData,
                performance: {
                    extractionDuration: paletteData.extractionDuration,
                    elementsPerSecond: stats.elementsPerSecond,
                    completionRate: stats.completionRate
                }
            });

            // Notify background script with error handling
            try {
                chrome.runtime.sendMessage({
                    type: 'COLOR_PALETTE_EXTRACTED',
                    data: paletteData
                }).catch(error => {
                    console.log('Background script not available for color palette notification:', error);
                });
            } catch (messageError) {
                console.warn('CSS Inspector: Could not notify background script:', messageError);
            }

            console.log(`CSS Inspector: Color palette extraction completed in ${paletteData.extractionDuration.toFixed(2)}ms`);

        } catch (error) {
            console.error('CSS Inspector: Color palette extraction failed:', error);
            
            // Categorize error for better user feedback
            let userMessage = 'Failed to extract color palette';
            let errorCategory = 'unknown';
            
            if (error.message.includes('timeout') || error.message.includes('aborted')) {
                userMessage = 'Color extraction timed out. The page might be too large or complex.';
                errorCategory = 'timeout';
            } else if (error.message.includes('cross-origin') || error.message.includes('permission')) {
                userMessage = 'Some colors could not be extracted due to security restrictions.';
                errorCategory = 'permission';
            } else if (error.message.includes('not ready')) {
                userMessage = 'Page is not ready for color extraction. Please wait for the page to load completely.';
                errorCategory = 'not_ready';
            }
            
            // Send error response
            sendResponse({
                success: false,
                error: error.message,
                errorCategory: errorCategory,
                message: userMessage,
                partialResults: this.colorScanner.colorMap.size > 0 ? {
                    colors: this.colorScanner.analyzeColorUsage(),
                    stats: this.colorScanner.getScanStats()
                } : null
            });
            
            // Report error for monitoring
            this.handleError('Color palette extraction failed', error);
        }
    }



    /**
     * Analyze and process color palette with advanced filtering and sorting
     * @param {ColorData[]} colors - Array of color data
     * @param {Object} options - Analysis options (filters, sorting, aggregation)
     * @param {Function} sendResponse - Response callback function
     */
    analyzeColorPalette(colors, options = {}, sendResponse) {
        try {
            if (!colors || !Array.isArray(colors)) {
                throw new Error('Invalid colors data provided');
            }

            if (typeof ColorAnalyzer === 'undefined') {
                throw new Error('ColorAnalyzer not available');
            }

            let processedColors = [...colors];

            // Apply aggregation if requested
            if (options.aggregate) {
                processedColors = ColorAnalyzer.aggregateColors(processedColors, options.aggregateOptions);
            }

            // Apply filtering
            if (options.filters) {
                processedColors = ColorAnalyzer.filterColors(processedColors, options.filters);
            }

            // Apply sorting
            if (options.sortBy) {
                processedColors = ColorAnalyzer.sortColors(
                    processedColors, 
                    options.sortBy, 
                    options.sortOrder || 'desc'
                );
            }

            // Get updated insights
            const insights = ColorAnalyzer.getPaletteInsights(processedColors);

            const result = {
                success: true,
                colors: processedColors,
                insights: insights,
                appliedOptions: options,
                timestamp: Date.now()
            };

            console.log(`CSS Inspector: Color palette analyzed - ${processedColors.length} colors after processing`);
            sendResponse(result);
        } catch (error) {
            console.error('CSS Inspector: Color palette analysis failed:', error);
            sendResponse({ 
                success: false, 
                error: error.message,
                colors: colors || []
            });
            this.handleError('Color palette analysis failed', error);
        }
    }

    /**
     * Preload color palette in the background for instant access
     */
    async preloadColorPalette() {
        if (this.preloadInProgress || this.preloadCompleted) {
            return;
        }
        
        this.preloadInProgress = true;
        console.log('CSS Inspector: Starting color palette preload...');
        
        try {
            // Wait a bit for the page to settle
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Ensure styles are ready
            await this.waitForStylesReady();
            
            // Perform the color scan
            const colors = await this.colorScanner.scanPage();
            const stats = this.colorScanner.getScanStats();
            
            // Get palette insights
            let insights = {};
            try {
                if (typeof ColorAnalyzer !== 'undefined') {
                    insights = ColorAnalyzer.getPaletteInsights(colors);
                }
            } catch (insightError) {
                console.warn('CSS Inspector: Could not generate palette insights during preload:', insightError);
            }
            
            // Store preloaded data
            this.preloadedColors = {
                colors,
                stats,
                insights,
                url: window.location.href,
                timestamp: Date.now(),
                preloaded: true
            };
            
            this.preloadCompleted = true;
            this.preloadInProgress = false;
            
            console.log(`CSS Inspector: Color palette preloaded successfully - ${colors.length} colors found`);
            
            // Notify background script that preload is complete
            try {
                chrome.runtime.sendMessage({
                    type: 'COLOR_PALETTE_PRELOADED',
                    data: this.preloadedColors
                }).catch(error => {
                    console.log('Background script not available for preload notification:', error);
                });
            } catch (messageError) {
                console.warn('CSS Inspector: Could not notify background script of preload:', messageError);
            }
            
        } catch (error) {
            console.warn('CSS Inspector: Color palette preload failed:', error);
            this.preloadInProgress = false;
            // Don't set preloadCompleted to true on failure, allow retry
            
            // Retry preload after a delay if this was the first attempt
            if (!this.preloadRetryAttempted) {
                this.preloadRetryAttempted = true;
                console.log('CSS Inspector: Scheduling preload retry in 3 seconds...');
                setTimeout(() => {
                    this.preloadColorPalette();
                }, 3000);
            }
        }
    }

    /**
     * Wait for styles to be fully computed and ready for extraction
     * @returns {Promise<void>}
     */
    async waitForStylesReady() {
        // Wait for document to be fully loaded
        if (document.readyState !== 'complete') {
            await new Promise(resolve => {
                if (document.readyState === 'complete') {
                    resolve();
                } else {
                    window.addEventListener('load', resolve, { once: true });
                    // Fallback timeout
                    setTimeout(resolve, 3000);
                }
            });
        }
        
        // Additional delay to ensure all stylesheets are processed
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Test if we can get computed styles from a known element
        try {
            const testElement = document.body || document.documentElement;
            if (testElement) {
                const testStyle = window.getComputedStyle(testElement);
                const testColor = testStyle.getPropertyValue('color');
                console.log('CSS Inspector: Styles ready, test color:', testColor);
            }
        } catch (error) {
            console.warn('CSS Inspector: Style readiness test failed:', error);
            // Continue anyway after a longer delay
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }

    /**
     * Store color palette data in chrome.storage.local
     * @param {Object} paletteData - Color palette data to store
     */
    async storeColorPaletteData(paletteData) {
        try {
            const urlKey = window.location.href;
            let storageKey;
            
            try {
                storageKey = `color_palette_${btoa(urlKey).substring(0, 20)}`;
            } catch (btoaError) {
                // Fallback for URLs that can't be base64 encoded
                storageKey = `color_palette_${urlKey.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20)}`;
                console.warn('Content: btoa failed, using fallback storage key:', btoaError);
            }
            
            console.log('Content: Attempting to store color palette data:', storageKey, paletteData);
            
            await chrome.storage.local.set({
                [storageKey]: {
                    data: paletteData,
                    timestamp: Date.now(),
                    url: urlKey
                }
            });

            console.log('Content: Color palette data stored successfully');
        } catch (error) {
            console.error('Content: Failed to store color palette data:', error);
            throw error;
        }
    }

    handleError(message, error) {
        this.errorCount++;
        console.error(`CSS Inspector Error (${this.errorCount}/${this.maxErrors}):`, message, error);
        
        if (this.errorCount >= this.maxErrors) {
            console.error('CSS Inspector: Too many errors, disabling functionality');
            this.stopInspection();
        }
    }

    // Cleanup method for memory leak prevention
    cleanup() {
        try {
            this.stopInspection();
            
            if (this.overlay && this.overlay.parentNode) {
                this.overlay.parentNode.removeChild(this.overlay);
            }
            
            if (this.highlightTimeout) {
                clearTimeout(this.highlightTimeout);
            }
            
            // Clear references
            this.overlay = null;
            this.highlightedElement = null;
            this.boundHandlers = null;
            this.colorScanner = null;
            
            console.log('CSS Inspector: Cleanup completed');
        } catch (error) {
            console.error('CSS Inspector: Cleanup error:', error);
        }
    }
}

// Initialize the CSS Inspector with error handling
let cssInspector;
try {
    cssInspector = new CSSInspector();
    
    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        if (cssInspector) {
            cssInspector.cleanup();
        }
    });
} catch (error) {
    console.error('CSS Inspector: Failed to initialize:', error);
}

} // End of injection guard
