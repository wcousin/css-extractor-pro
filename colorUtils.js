/**
 * Color utility functions and data structures for the Color Palette Extractor
 * Handles color parsing, conversion, and analysis
 */

// Type definitions and interfaces
/**
 * @typedef {Object} RGB
 * @property {number} r - Red component (0-255)
 * @property {number} g - Green component (0-255)
 * @property {number} b - Blue component (0-255)
 * @property {number} [a] - Alpha component (0-1) for rgba
 */

/**
 * @typedef {Object} HSL
 * @property {number} h - Hue (0-360)
 * @property {number} s - Saturation (0-100)
 * @property {number} l - Lightness (0-100)
 * @property {number} [a] - Alpha component (0-1) for hsla
 */

/**
 * @typedef {Object} ColorSource
 * @property {string} property - CSS property name (e.g., "background-color", "color")
 * @property {number} count - Usage count for this property
 */

/**
 * @typedef {Object} ColorData
 * @property {string} hex - Hex color value (e.g., "#ff5733")
 * @property {RGB} rgb - RGB color values
 * @property {HSL} hsl - HSL color values
 * @property {number} usage - Total number of times this color appears
 * @property {number} elements - Number of elements using this color
 * @property {ColorSource[]} sources - CSS properties where this color was found
 * @property {number} brightness - Calculated brightness (0-255) for sorting
 * @property {number} contrast - Contrast ratio for text color selection
 * @property {boolean} isLight - Whether the color is considered light
 */

// Named colors mapping (CSS Level 3 named colors)
const NAMED_COLORS = {
    'aliceblue': '#f0f8ff',
    'antiquewhite': '#faebd7',
    'aqua': '#00ffff',
    'aquamarine': '#7fffd4',
    'azure': '#f0ffff',
    'beige': '#f5f5dc',
    'bisque': '#ffe4c4',
    'black': '#000000',
    'blanchedalmond': '#ffebcd',
    'blue': '#0000ff',
    'blueviolet': '#8a2be2',
    'brown': '#a52a2a',
    'burlywood': '#deb887',
    'cadetblue': '#5f9ea0',
    'chartreuse': '#7fff00',
    'chocolate': '#d2691e',
    'coral': '#ff7f50',
    'cornflowerblue': '#6495ed',
    'cornsilk': '#fff8dc',
    'crimson': '#dc143c',
    'cyan': '#00ffff',
    'darkblue': '#00008b',
    'darkcyan': '#008b8b',
    'darkgoldenrod': '#b8860b',
    'darkgray': '#a9a9a9',
    'darkgrey': '#a9a9a9',
    'darkgreen': '#006400',
    'darkkhaki': '#bdb76b',
    'darkmagenta': '#8b008b',
    'darkolivegreen': '#556b2f',
    'darkorange': '#ff8c00',
    'darkorchid': '#9932cc',
    'darkred': '#8b0000',
    'darksalmon': '#e9967a',
    'darkseagreen': '#8fbc8f',
    'darkslateblue': '#483d8b',
    'darkslategray': '#2f4f4f',
    'darkslategrey': '#2f4f4f',
    'darkturquoise': '#00ced1',
    'darkviolet': '#9400d3',
    'deeppink': '#ff1493',
    'deepskyblue': '#00bfff',
    'dimgray': '#696969',
    'dimgrey': '#696969',
    'dodgerblue': '#1e90ff',
    'firebrick': '#b22222',
    'floralwhite': '#fffaf0',
    'forestgreen': '#228b22',
    'fuchsia': '#ff00ff',
    'gainsboro': '#dcdcdc',
    'ghostwhite': '#f8f8ff',
    'gold': '#ffd700',
    'goldenrod': '#daa520',
    'gray': '#808080',
    'grey': '#808080',
    'green': '#008000',
    'greenyellow': '#adff2f',
    'honeydew': '#f0fff0',
    'hotpink': '#ff69b4',
    'indianred': '#cd5c5c',
    'indigo': '#4b0082',
    'ivory': '#fffff0',
    'khaki': '#f0e68c',
    'lavender': '#e6e6fa',
    'lavenderblush': '#fff0f5',
    'lawngreen': '#7cfc00',
    'lemonchiffon': '#fffacd',
    'lightblue': '#add8e6',
    'lightcoral': '#f08080',
    'lightcyan': '#e0ffff',
    'lightgoldenrodyellow': '#fafad2',
    'lightgray': '#d3d3d3',
    'lightgrey': '#d3d3d3',
    'lightgreen': '#90ee90',
    'lightpink': '#ffb6c1',
    'lightsalmon': '#ffa07a',
    'lightseagreen': '#20b2aa',
    'lightskyblue': '#87cefa',
    'lightslategray': '#778899',
    'lightslategrey': '#778899',
    'lightsteelblue': '#b0c4de',
    'lightyellow': '#ffffe0',
    'lime': '#00ff00',
    'limegreen': '#32cd32',
    'linen': '#faf0e6',
    'magenta': '#ff00ff',
    'maroon': '#800000',
    'mediumaquamarine': '#66cdaa',
    'mediumblue': '#0000cd',
    'mediumorchid': '#ba55d3',
    'mediumpurple': '#9370db',
    'mediumseagreen': '#3cb371',
    'mediumslateblue': '#7b68ee',
    'mediumspringgreen': '#00fa9a',
    'mediumturquoise': '#48d1cc',
    'mediumvioletred': '#c71585',
    'midnightblue': '#191970',
    'mintcream': '#f5fffa',
    'mistyrose': '#ffe4e1',
    'moccasin': '#ffe4b5',
    'navajowhite': '#ffdead',
    'navy': '#000080',
    'oldlace': '#fdf5e6',
    'olive': '#808000',
    'olivedrab': '#6b8e23',
    'orange': '#ffa500',
    'orangered': '#ff4500',
    'orchid': '#da70d6',
    'palegoldenrod': '#eee8aa',
    'palegreen': '#98fb98',
    'paleturquoise': '#afeeee',
    'palevioletred': '#db7093',
    'papayawhip': '#ffefd5',
    'peachpuff': '#ffdab9',
    'peru': '#cd853f',
    'pink': '#ffc0cb',
    'plum': '#dda0dd',
    'powderblue': '#b0e0e6',
    'purple': '#800080',
    'red': '#ff0000',
    'rosybrown': '#bc8f8f',
    'royalblue': '#4169e1',
    'saddlebrown': '#8b4513',
    'salmon': '#fa8072',
    'sandybrown': '#f4a460',
    'seagreen': '#2e8b57',
    'seashell': '#fff5ee',
    'sienna': '#a0522d',
    'silver': '#c0c0c0',
    'skyblue': '#87ceeb',
    'slateblue': '#6a5acd',
    'slategray': '#708090',
    'slategrey': '#708090',
    'snow': '#fffafa',
    'springgreen': '#00ff7f',
    'steelblue': '#4682b4',
    'tan': '#d2b48c',
    'teal': '#008080',
    'thistle': '#d8bfd8',
    'tomato': '#ff6347',
    'turquoise': '#40e0d0',
    'violet': '#ee82ee',
    'wheat': '#f5deb3',
    'white': '#ffffff',
    'whitesmoke': '#f5f5f5',
    'yellow': '#ffff00',
    'yellowgreen': '#9acd32',
    'transparent': 'rgba(0,0,0,0)'
};

/**
 * Color parsing utilities
 */
class ColorParser {
    /**
     * Parse a color string and return RGB values
     * @param {string} colorStr - Color string in any supported format
     * @returns {RGB|null} RGB object or null if parsing fails
     */
    static parseColor(colorStr) {
        if (!colorStr || typeof colorStr !== 'string') {
            return null;
        }

        const trimmed = colorStr.trim().toLowerCase();
        
        // Handle transparent
        if (trimmed === 'transparent') {
            return { r: 0, g: 0, b: 0, a: 0 };
        }

        // Try hex format
        const hexResult = this.parseHex(trimmed);
        if (hexResult) return hexResult;

        // Try rgb/rgba format
        const rgbResult = this.parseRgb(trimmed);
        if (rgbResult) return rgbResult;

        // Try hsl/hsla format
        const hslResult = this.parseHsl(trimmed);
        if (hslResult) return hslResult;

        // Try named colors
        const namedResult = this.parseNamedColor(trimmed);
        if (namedResult) return namedResult;

        return null;
    }

    /**
     * Parse hex color format (#fff, #ffffff, #ffff, #ffffffff)
     * @param {string} hex - Hex color string
     * @returns {RGB|null} RGB object or null if parsing fails
     */
    static parseHex(hex) {
        // Remove # if present
        hex = hex.replace('#', '');
        
        // Validate hex characters
        if (!/^[0-9a-f]+$/i.test(hex)) {
            return null;
        }

        let r, g, b, a = 1;

        if (hex.length === 3) {
            // #fff -> #ffffff
            r = parseInt(hex[0] + hex[0], 16);
            g = parseInt(hex[1] + hex[1], 16);
            b = parseInt(hex[2] + hex[2], 16);
        } else if (hex.length === 4) {
            // #ffff -> #ffffffff
            r = parseInt(hex[0] + hex[0], 16);
            g = parseInt(hex[1] + hex[1], 16);
            b = parseInt(hex[2] + hex[2], 16);
            a = parseInt(hex[3] + hex[3], 16) / 255;
        } else if (hex.length === 6) {
            // #ffffff
            r = parseInt(hex.substr(0, 2), 16);
            g = parseInt(hex.substr(2, 2), 16);
            b = parseInt(hex.substr(4, 2), 16);
        } else if (hex.length === 8) {
            // #ffffffff
            r = parseInt(hex.substr(0, 2), 16);
            g = parseInt(hex.substr(2, 2), 16);
            b = parseInt(hex.substr(4, 2), 16);
            a = parseInt(hex.substr(6, 2), 16) / 255;
        } else {
            return null;
        }

        if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a)) {
            return null;
        }

        const result = { r, g, b };
        if (a !== 1) {
            result.a = Math.round(a * 1000) / 1000; // Round to 3 decimal places
        }

        return result;
    }

    /**
     * Parse rgb/rgba color format
     * @param {string} rgb - RGB color string
     * @returns {RGB|null} RGB object or null if parsing fails
     */
    static parseRgb(rgb) {
        const rgbMatch = rgb.match(/rgba?\(\s*([^)]+)\s*\)/);
        if (!rgbMatch) return null;

        const values = rgbMatch[1].split(',').map(v => v.trim());
        if (values.length < 3 || values.length > 4) return null;

        const r = this.parseColorValue(values[0], 255);
        const g = this.parseColorValue(values[1], 255);
        const b = this.parseColorValue(values[2], 255);
        
        if (r === null || g === null || b === null) return null;

        const result = { r, g, b };
        
        if (values.length === 4) {
            const a = this.parseColorValue(values[3], 1);
            if (a === null) return null;
            if (a !== 1) {
                result.a = Math.round(a * 1000) / 1000; // Round to 3 decimal places
            }
        }

        return result;
    }

    /**
     * Parse hsl/hsla color format and convert to RGB
     * @param {string} hsl - HSL color string
     * @returns {RGB|null} RGB object or null if parsing fails
     */
    static parseHsl(hsl) {
        const hslMatch = hsl.match(/hsla?\(\s*([^)]+)\s*\)/);
        if (!hslMatch) return null;

        const values = hslMatch[1].split(',').map(v => v.trim());
        if (values.length < 3 || values.length > 4) return null;

        const h = parseFloat(values[0]);
        const s = this.parseColorValue(values[1], 100);
        const l = this.parseColorValue(values[2], 100);
        
        if (isNaN(h) || s === null || l === null) return null;

        let a = 1;
        if (values.length === 4) {
            a = this.parseColorValue(values[3], 1);
            if (a === null) return null;
        }

        // Convert HSL to RGB
        const rgb = ColorConverter.hslToRgb({ h: h % 360, s, l });
        
        const result = { r: rgb.r, g: rgb.g, b: rgb.b };
        if (a !== 1) {
            result.a = Math.round(a * 1000) / 1000; // Round to 3 decimal places
        }

        return result;
    }

    /**
     * Parse named color
     * @param {string} name - Color name
     * @returns {RGB|null} RGB object or null if parsing fails
     */
    static parseNamedColor(name) {
        const hex = NAMED_COLORS[name];
        if (!hex) return null;
        
        if (hex.startsWith('rgba')) {
            return this.parseRgb(hex);
        }
        
        return this.parseHex(hex);
    }

    /**
     * Parse a color value that can be a number or percentage
     * @param {string} value - Color value string
     * @param {number} max - Maximum value for this component
     * @returns {number|null} Parsed value or null if parsing fails
     */
    static parseColorValue(value, max) {
        if (value.endsWith('%')) {
            const percent = parseFloat(value);
            if (isNaN(percent)) return null;
            return Math.round((percent / 100) * max);
        } else {
            const num = parseFloat(value);
            if (isNaN(num)) return null;
            return max === 1 ? num : Math.round(num);
        }
    }
}
/**

 * Color conversion utilities
 */
class ColorConverter {
    /**
     * Convert RGB to hex format
     * @param {RGB} rgb - RGB color object
     * @returns {string} Hex color string
     */
    static rgbToHex(rgb) {
        const toHex = (n) => {
            const hex = Math.round(Math.max(0, Math.min(255, n))).toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };

        let hex = '#' + toHex(rgb.r) + toHex(rgb.g) + toHex(rgb.b);
        
        if (rgb.a !== undefined && rgb.a !== 1) {
            hex += toHex(rgb.a * 255);
        }
        
        return hex;
    }

    /**
     * Convert RGB to HSL
     * @param {RGB} rgb - RGB color object
     * @returns {HSL} HSL color object
     */
    static rgbToHsl(rgb) {
        const r = rgb.r / 255;
        const g = rgb.g / 255;
        const b = rgb.b / 255;

        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const diff = max - min;
        const sum = max + min;
        
        const l = sum / 2;
        
        let h = 0;
        let s = 0;
        
        if (diff !== 0) {
            s = l > 0.5 ? diff / (2 - sum) : diff / sum;
            
            switch (max) {
                case r:
                    h = ((g - b) / diff) + (g < b ? 6 : 0);
                    break;
                case g:
                    h = (b - r) / diff + 2;
                    break;
                case b:
                    h = (r - g) / diff + 4;
                    break;
            }
            h /= 6;
        }

        const result = {
            h: Math.round(h * 360),
            s: Math.round(s * 100),
            l: Math.round(l * 100)
        };

        if (rgb.a !== undefined && rgb.a !== 1) {
            result.a = rgb.a;
        }

        return result;
    }

    /**
     * Convert HSL to RGB
     * @param {HSL} hsl - HSL color object
     * @returns {RGB} RGB color object
     */
    static hslToRgb(hsl) {
        const h = hsl.h / 360;
        const s = hsl.s / 100;
        const l = hsl.l / 100;

        let r, g, b;

        if (s === 0) {
            r = g = b = l; // achromatic
        } else {
            const hue2rgb = (p, q, t) => {
                if (t < 0) t += 1;
                if (t > 1) t -= 1;
                if (t < 1/6) return p + (q - p) * 6 * t;
                if (t < 1/2) return q;
                if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
                return p;
            };

            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            
            r = hue2rgb(p, q, h + 1/3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1/3);
        }

        const result = {
            r: Math.round(r * 255),
            g: Math.round(g * 255),
            b: Math.round(b * 255)
        };

        if (hsl.a !== undefined && hsl.a !== 1) {
            result.a = hsl.a;
        }

        return result;
    }

    /**
     * Convert any color format to ColorData object
     * @param {string} colorStr - Color string in any supported format
     * @returns {ColorData|null} ColorData object or null if parsing fails
     */
    static toColorData(colorStr) {
        const rgb = ColorParser.parseColor(colorStr);
        if (!rgb) return null;

        const hex = this.rgbToHex(rgb);
        const hsl = this.rgbToHsl(rgb);
        const brightness = ColorAnalyzer.calculateBrightness(rgb);
        const contrast = ColorAnalyzer.calculateContrast(rgb);
        const isLight = ColorAnalyzer.isLightColor(rgb);

        return {
            hex,
            rgb,
            hsl,
            usage: 0,
            elements: 0,
            sources: [],
            brightness,
            contrast,
            isLight
        };
    }
}

/**
 * Color analysis and processing system
 * Handles usage statistics calculation, sorting, filtering, and aggregation
 */
class ColorAnalyzer {
    /**
     * Calculate brightness using relative luminance formula
     * @param {RGB} rgb - RGB color object
     * @returns {number} Brightness value (0-255)
     */
    static calculateBrightness(rgb) {
        // Using relative luminance formula (ITU-R BT.709)
        const r = rgb.r / 255;
        const g = rgb.g / 255;
        const b = rgb.b / 255;

        // Apply gamma correction
        const rLinear = r <= 0.03928 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
        const gLinear = g <= 0.03928 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4);
        const bLinear = b <= 0.03928 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4);

        // Calculate relative luminance
        const luminance = 0.2126 * rLinear + 0.7152 * gLinear + 0.0722 * bLinear;
        
        return Math.round(luminance * 255);
    }

    /**
     * Calculate contrast ratio between a color and white/black
     * Returns the higher contrast ratio for better text readability
     * @param {RGB} rgb - RGB color object
     * @returns {number} Contrast ratio (1-21)
     */
    static calculateContrast(rgb) {
        const luminance = this.calculateBrightness(rgb) / 255;
        
        // Contrast with white (luminance = 1)
        const contrastWithWhite = (1 + 0.05) / (luminance + 0.05);
        
        // Contrast with black (luminance = 0)
        const contrastWithBlack = (luminance + 0.05) / (0 + 0.05);
        
        // Return the higher contrast ratio
        return Math.max(contrastWithWhite, contrastWithBlack);
    }

    /**
     * Determine if a color is considered light
     * @param {RGB} rgb - RGB color object
     * @returns {boolean} True if the color is light
     */
    static isLightColor(rgb) {
        const brightness = this.calculateBrightness(rgb);
        return brightness > 127; // Threshold for light vs dark
    }

    /**
     * Calculate color difference using Delta E CIE76 approximation
     * @param {RGB} rgb1 - First RGB color
     * @param {RGB} rgb2 - Second RGB color
     * @returns {number} Color difference (0-100+)
     */
    static calculateColorDifference(rgb1, rgb2) {
        // Simple RGB distance calculation (approximation of Delta E)
        const rDiff = rgb1.r - rgb2.r;
        const gDiff = rgb1.g - rgb2.g;
        const bDiff = rgb1.b - rgb2.b;
        
        return Math.sqrt(rDiff * rDiff + gDiff * gDiff + bDiff * bDiff);
    }

    /**
     * Calculate comprehensive usage statistics for color data
     * @param {Map<string, Object>} colorMap - Map of colors with usage information
     * @returns {ColorData[]} Array of ColorData objects with calculated statistics
     */
    static calculateUsageStats(colorMap) {
        const colors = [];
        let totalUsage = 0;
        let totalElements = 0;

        // First pass: calculate totals
        for (const [colorKey, colorInfo] of colorMap) {
            totalUsage += colorInfo.usage;
            totalElements += colorInfo.elements;
        }

        // Second pass: create ColorData objects with statistics
        for (const [colorKey, colorInfo] of colorMap) {
            try {
                // Convert to ColorData format
                let colorData = ColorConverter.toColorData(colorInfo.color);
                if (!colorData) continue;

                // Add usage information
                colorData.usage = colorInfo.usage;
                colorData.elements = colorInfo.elements;
                colorData.sources = this.consolidateSources(colorInfo.sources);

                // Calculate usage statistics
                colorData.usagePercentage = Math.round((colorInfo.usage / totalUsage) * 100 * 10) / 10;
                colorData.elementPercentage = Math.round((colorInfo.elements / totalElements) * 100 * 10) / 10;
                colorData.averageUsagePerElement = Math.round((colorInfo.usage / colorInfo.elements) * 10) / 10;

                // Calculate dominance score (combination of usage and element coverage)
                colorData.dominanceScore = this.calculateDominanceScore(colorData, totalUsage, totalElements);

                colors.push(colorData);
            } catch (error) {
                console.warn('ColorAnalyzer: Error calculating stats for color:', colorInfo.color, error);
            }
        }

        return colors;
    }

    /**
     * Consolidate and merge duplicate sources
     * @param {ColorSource[]} sources - Array of color sources
     * @returns {ColorSource[]} Consolidated sources
     */
    static consolidateSources(sources) {
        const consolidated = new Map();

        for (const source of sources) {
            if (consolidated.has(source.property)) {
                consolidated.get(source.property).count += source.count;
            } else {
                consolidated.set(source.property, { ...source });
            }
        }

        return Array.from(consolidated.values()).sort((a, b) => b.count - a.count);
    }

    /**
     * Calculate dominance score for a color
     * @param {ColorData} colorData - Color data object
     * @param {number} totalUsage - Total usage across all colors
     * @param {number} totalElements - Total elements across all colors
     * @returns {number} Dominance score (0-100)
     */
    static calculateDominanceScore(colorData, totalUsage, totalElements) {
        const usageWeight = 0.6;
        const elementWeight = 0.4;
        
        const usageScore = (colorData.usage / totalUsage) * 100;
        const elementScore = (colorData.elements / totalElements) * 100;
        
        return Math.round((usageScore * usageWeight + elementScore * elementWeight) * 10) / 10;
    }

    /**
     * Advanced sorting algorithms for colors
     * @param {ColorData[]} colors - Array of ColorData objects
     * @param {string} sortBy - Sort criteria: 'usage', 'brightness', 'hue', 'saturation', 'dominance'
     * @param {string} order - Sort order: 'asc' or 'desc'
     * @returns {ColorData[]} Sorted array of colors
     */
    static sortColors(colors, sortBy = 'usage', order = 'desc') {
        const sorted = [...colors].sort((a, b) => {
            let comparison = 0;
            
            switch (sortBy) {
                case 'usage':
                    comparison = a.usage - b.usage;
                    // Secondary sort by elements for ties
                    if (comparison === 0) {
                        comparison = a.elements - b.elements;
                    }
                    break;
                case 'brightness':
                    comparison = a.brightness - b.brightness;
                    // Secondary sort by usage for ties
                    if (comparison === 0) {
                        comparison = a.usage - b.usage;
                    }
                    break;
                case 'hue':
                    comparison = a.hsl.h - b.hsl.h;
                    // Secondary sort by saturation for ties
                    if (comparison === 0) {
                        comparison = a.hsl.s - b.hsl.s;
                    }
                    break;
                case 'saturation':
                    comparison = a.hsl.s - b.hsl.s;
                    // Secondary sort by lightness for ties
                    if (comparison === 0) {
                        comparison = a.hsl.l - b.hsl.l;
                    }
                    break;
                case 'dominance':
                    comparison = (a.dominanceScore || 0) - (b.dominanceScore || 0);
                    break;
                default:
                    comparison = a.usage - b.usage;
            }
            
            return order === 'desc' ? -comparison : comparison;
        });
        
        return sorted;
    }

    /**
     * Advanced filtering logic for color types and usage thresholds
     * @param {ColorData[]} colors - Array of ColorData objects
     * @param {Object} filters - Filter criteria
     * @returns {ColorData[]} Filtered array of colors
     */
    static filterColors(colors, filters = {}) {
        return colors.filter(color => {
            // Filter by minimum usage count
            if (filters.minUsage && color.usage < filters.minUsage) {
                return false;
            }

            // Filter by minimum usage percentage
            if (filters.minUsagePercentage && (color.usagePercentage || 0) < filters.minUsagePercentage) {
                return false;
            }

            // Filter by minimum element count
            if (filters.minElements && color.elements < filters.minElements) {
                return false;
            }

            // Filter by dominance score
            if (filters.minDominanceScore && (color.dominanceScore || 0) < filters.minDominanceScore) {
                return false;
            }
            
            // Filter by color types (based on sources)
            if (filters.colorTypes && Object.keys(filters.colorTypes).length > 0) {
                const hasMatchingSource = color.sources.some(source => {
                    if (filters.colorTypes.background && 
                        (source.property.includes('background') || 
                         source.property.includes('fill'))) {
                        return true;
                    }
                    if (filters.colorTypes.text && source.property === 'color') {
                        return true;
                    }
                    if (filters.colorTypes.border && 
                        (source.property.includes('border') || 
                         source.property.includes('outline'))) {
                        return true;
                    }
                    if (filters.colorTypes.shadow && 
                        (source.property.includes('shadow'))) {
                        return true;
                    }
                    if (filters.colorTypes.gradient && 
                        source.property.includes('background-image')) {
                        return true;
                    }
                    return false;
                });
                
                if (!hasMatchingSource) {
                    return false;
                }
            }

            // Filter by brightness range
            if (filters.brightnessRange) {
                const { min = 0, max = 255 } = filters.brightnessRange;
                if (color.brightness < min || color.brightness > max) {
                    return false;
                }
            }

            // Filter by saturation range
            if (filters.saturationRange) {
                const { min = 0, max = 100 } = filters.saturationRange;
                if (color.hsl.s < min || color.hsl.s > max) {
                    return false;
                }
            }
            
            // Filter transparent colors
            if (filters.showTransparent === false && color.rgb.a !== undefined && color.rgb.a < 1) {
                return false;
            }

            // Filter by lightness (light/dark colors)
            if (filters.lightness === 'light' && !color.isLight) {
                return false;
            }
            if (filters.lightness === 'dark' && color.isLight) {
                return false;
            }
            
            return true;
        });
    }

    /**
     * Color aggregation and consolidation functionality
     * Groups similar colors and provides consolidated statistics
     * @param {ColorData[]} colors - Array of ColorData objects
     * @param {Object} options - Aggregation options
     * @returns {ColorData[]} Aggregated array of colors
     */
    static aggregateColors(colors, options = {}) {
        const {
            similarityThreshold = 15,
            consolidateGrays = true,
            consolidateTransparent = true,
            preserveExactMatches = true
        } = options;

        const aggregated = [];
        const processed = new Set();

        for (let i = 0; i < colors.length; i++) {
            if (processed.has(i)) continue;

            const baseColor = colors[i];
            const similarColors = [baseColor];
            processed.add(i);

            // Find similar colors
            for (let j = i + 1; j < colors.length; j++) {
                if (processed.has(j)) continue;

                const compareColor = colors[j];
                
                // Skip if preserving exact matches and colors are identical
                if (preserveExactMatches && baseColor.hex === compareColor.hex) {
                    continue;
                }

                const similarity = this.calculateColorSimilarity(baseColor, compareColor);
                
                if (similarity.shouldAggregate) {
                    similarColors.push(compareColor);
                    processed.add(j);
                }
            }

            // Create aggregated color data
            const aggregatedColor = this.createAggregatedColor(similarColors, options);
            aggregated.push(aggregatedColor);
        }

        // Handle special cases
        if (consolidateGrays) {
            return this.consolidateGrayColors(aggregated, options);
        }

        return aggregated.sort((a, b) => b.usage - a.usage);
    }

    /**
     * Calculate color similarity for aggregation
     * @param {ColorData} color1 - First color
     * @param {ColorData} color2 - Second color
     * @returns {Object} Similarity analysis result
     */
    static calculateColorSimilarity(color1, color2) {
        const rgbDistance = this.calculateColorDifference(color1.rgb, color2.rgb);
        const hueDistance = Math.abs(color1.hsl.h - color2.hsl.h);
        const saturationDistance = Math.abs(color1.hsl.s - color2.hsl.s);
        const lightnessDistance = Math.abs(color1.hsl.l - color2.hsl.l);

        // Adjust thresholds based on color characteristics
        let threshold = 15;
        
        // More lenient for grays (low saturation)
        if (color1.hsl.s < 10 && color2.hsl.s < 10) {
            threshold = 25;
        }
        
        // More strict for highly saturated colors
        if (color1.hsl.s > 80 || color2.hsl.s > 80) {
            threshold = 10;
        }

        const shouldAggregate = rgbDistance < threshold;

        return {
            shouldAggregate,
            rgbDistance,
            hueDistance,
            saturationDistance,
            lightnessDistance,
            threshold
        };
    }

    /**
     * Create aggregated color from similar colors
     * @param {ColorData[]} similarColors - Array of similar colors
     * @param {Object} options - Aggregation options
     * @returns {ColorData} Aggregated color data
     */
    static createAggregatedColor(similarColors, options = {}) {
        if (similarColors.length === 1) {
            return { ...similarColors[0] };
        }

        // Use the most dominant color as the base
        const baseColor = similarColors.reduce((prev, current) => 
            current.usage > prev.usage ? current : prev
        );

        // Aggregate statistics
        const totalUsage = similarColors.reduce((sum, color) => sum + color.usage, 0);
        const totalElements = similarColors.reduce((sum, color) => sum + color.elements, 0);
        const allSources = similarColors.flatMap(color => color.sources);

        // Create aggregated color
        const aggregated = { ...baseColor };
        aggregated.usage = totalUsage;
        aggregated.elements = totalElements;
        aggregated.sources = this.consolidateSources(allSources);
        
        // Update calculated fields
        aggregated.usagePercentage = baseColor.usagePercentage; // Will be recalculated later
        aggregated.elementPercentage = baseColor.elementPercentage; // Will be recalculated later
        aggregated.averageUsagePerElement = Math.round((totalUsage / totalElements) * 10) / 10;
        
        // Add aggregation metadata
        aggregated.isAggregated = true;
        aggregated.aggregatedCount = similarColors.length;
        aggregated.aggregatedColors = similarColors.map(c => c.hex);

        return aggregated;
    }

    /**
     * Consolidate gray colors into groups
     * @param {ColorData[]} colors - Array of colors
     * @param {Object} options - Consolidation options
     * @returns {ColorData[]} Colors with consolidated grays
     */
    static consolidateGrayColors(colors, options = {}) {
        const grayColors = [];
        const nonGrayColors = [];

        // Separate grays from other colors
        for (const color of colors) {
            if (color.hsl.s < 10) { // Low saturation = gray
                grayColors.push(color);
            } else {
                nonGrayColors.push(color);
            }
        }

        // Group grays by lightness ranges
        const grayGroups = this.groupGraysByLightness(grayColors);
        const consolidatedGrays = grayGroups.map(group => 
            this.createAggregatedColor(group, options)
        );

        return [...nonGrayColors, ...consolidatedGrays].sort((a, b) => b.usage - a.usage);
    }

    /**
     * Group gray colors by lightness ranges
     * @param {ColorData[]} grayColors - Array of gray colors
     * @returns {ColorData[][]} Array of gray color groups
     */
    static groupGraysByLightness(grayColors) {
        const groups = [];
        const ranges = [
            { min: 0, max: 20, name: 'very-dark' },
            { min: 20, max: 40, name: 'dark' },
            { min: 40, max: 60, name: 'medium' },
            { min: 60, max: 80, name: 'light' },
            { min: 80, max: 100, name: 'very-light' }
        ];

        for (const range of ranges) {
            const groupColors = grayColors.filter(color => 
                color.hsl.l >= range.min && color.hsl.l < range.max
            );
            
            if (groupColors.length > 0) {
                groups.push(groupColors);
            }
        }

        return groups;
    }

    /**
     * Deduplicate colors that are very similar (legacy method, enhanced)
     * @param {ColorData[]} colors - Array of ColorData objects
     * @param {number} threshold - Similarity threshold (default: 10)
     * @returns {ColorData[]} Deduplicated array of colors
     */
    static deduplicateColors(colors, threshold = 10) {
        return this.aggregateColors(colors, { 
            similarityThreshold: threshold,
            preserveExactMatches: false 
        });
    }

    /**
     * Get color palette insights and statistics
     * @param {ColorData[]} colors - Array of ColorData objects
     * @returns {Object} Palette insights
     */
    static getPaletteInsights(colors) {
        if (!colors || colors.length === 0) {
            return { totalColors: 0 };
        }

        // Sort by usage to ensure dominant color is correct
        const sortedColors = this.sortColors(colors, 'usage', 'desc');

        const insights = {
            totalColors: colors.length,
            totalUsage: colors.reduce((sum, color) => sum + color.usage, 0),
            totalElements: colors.reduce((sum, color) => sum + color.elements, 0),
            dominantColor: sortedColors[0], // Most used color
            colorDistribution: this.analyzeColorDistribution(colors),
            brightnessAnalysis: this.analyzeBrightness(colors),
            saturationAnalysis: this.analyzeSaturation(colors),
            sourceAnalysis: this.analyzeColorSources(colors)
        };

        return insights;
    }

    /**
     * Analyze color distribution by type
     * @param {ColorData[]} colors - Array of colors
     * @returns {Object} Distribution analysis
     */
    static analyzeColorDistribution(colors) {
        const distribution = {
            warm: 0,
            cool: 0,
            neutral: 0,
            grays: 0
        };

        for (const color of colors) {
            if (color.hsl.s < 10) {
                distribution.grays++;
            } else if (color.hsl.h >= 0 && color.hsl.h < 60 || color.hsl.h >= 300) {
                distribution.warm++;
            } else if (color.hsl.h >= 180 && color.hsl.h < 300) {
                distribution.cool++;
            } else {
                distribution.neutral++;
            }
        }

        return distribution;
    }

    /**
     * Analyze brightness distribution
     * @param {ColorData[]} colors - Array of colors
     * @returns {Object} Brightness analysis
     */
    static analyzeBrightness(colors) {
        const brightnesses = colors.map(c => c.brightness);
        return {
            average: Math.round(brightnesses.reduce((sum, b) => sum + b, 0) / brightnesses.length),
            min: Math.min(...brightnesses),
            max: Math.max(...brightnesses),
            lightColors: colors.filter(c => c.isLight).length,
            darkColors: colors.filter(c => !c.isLight).length
        };
    }

    /**
     * Analyze saturation distribution
     * @param {ColorData[]} colors - Array of colors
     * @returns {Object} Saturation analysis
     */
    static analyzeSaturation(colors) {
        const saturations = colors.map(c => c.hsl.s);
        return {
            average: Math.round(saturations.reduce((sum, s) => sum + s, 0) / saturations.length),
            min: Math.min(...saturations),
            max: Math.max(...saturations),
            highSaturation: colors.filter(c => c.hsl.s > 70).length,
            lowSaturation: colors.filter(c => c.hsl.s < 30).length
        };
    }

    /**
     * Analyze color sources distribution
     * @param {ColorData[]} colors - Array of colors
     * @returns {Object} Source analysis
     */
    static analyzeColorSources(colors) {
        const sourceStats = {};
        
        for (const color of colors) {
            for (const source of color.sources) {
                if (!sourceStats[source.property]) {
                    sourceStats[source.property] = { count: 0, usage: 0 };
                }
                sourceStats[source.property].count += source.count;
                sourceStats[source.property].usage += color.usage;
            }
        }

        return sourceStats;
    }
}

/**
 * Utility functions for color manipulation
 */
class ColorUtils {
    /**
     * Generate a readable text color (black or white) for a given background color
     * @param {RGB} backgroundColor - Background color RGB object
     * @returns {string} Text color ('#000000' or '#ffffff')
     */
    static getReadableTextColor(backgroundColor) {
        const isLight = ColorAnalyzer.isLightColor(backgroundColor);
        return isLight ? '#000000' : '#ffffff';
    }

    /**
     * Format color for display
     * @param {ColorData} colorData - ColorData object
     * @param {string} format - Format type: 'hex', 'rgb', 'hsl'
     * @returns {string} Formatted color string
     */
    static formatColor(colorData, format = 'hex') {
        switch (format) {
            case 'hex':
                return colorData.hex;
            case 'rgb':
                if (colorData.rgb.a !== undefined && colorData.rgb.a !== 1) {
                    return `rgba(${colorData.rgb.r}, ${colorData.rgb.g}, ${colorData.rgb.b}, ${colorData.rgb.a})`;
                }
                return `rgb(${colorData.rgb.r}, ${colorData.rgb.g}, ${colorData.rgb.b})`;
            case 'hsl':
                if (colorData.hsl.a !== undefined && colorData.hsl.a !== 1) {
                    return `hsla(${colorData.hsl.h}, ${colorData.hsl.s}%, ${colorData.hsl.l}%, ${colorData.hsl.a})`;
                }
                return `hsl(${colorData.hsl.h}, ${colorData.hsl.s}%, ${colorData.hsl.l}%)`;
            default:
                return colorData.hex;
        }
    }

    /**
     * Validate if a string is a valid color
     * @param {string} colorStr - Color string to validate
     * @returns {boolean} True if valid color
     */
    static isValidColor(colorStr) {
        return ColorParser.parseColor(colorStr) !== null;
    }

    /**
     * Get color name if it matches a named color
     * @param {string} hex - Hex color string
     * @returns {string|null} Color name or null if not found
     */
    static getColorName(hex) {
        const normalizedHex = hex.toLowerCase();
        for (const [name, value] of Object.entries(NAMED_COLORS)) {
            if (value.toLowerCase() === normalizedHex) {
                return name;
            }
        }
        return null;
    }
}

// Export classes and utilities
if (typeof module !== 'undefined' && module.exports) {
    // Node.js environment
    module.exports = {
        ColorParser,
        ColorConverter,
        ColorAnalyzer,
        ColorUtils,
        NAMED_COLORS
    };
} else {
    // Browser environment
    window.ColorParser = ColorParser;
    window.ColorConverter = ColorConverter;
    window.ColorAnalyzer = ColorAnalyzer;
    window.ColorUtils = ColorUtils;
    window.NAMED_COLORS = NAMED_COLORS;
}