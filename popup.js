// DOM Elements
const statusCard = document.getElementById('statusCard');
const statusTitle = document.getElementById('statusTitle');
const statusDescription = document.getElementById('statusDescription');
const inspectToggle = document.getElementById('inspectToggle');
const formatBtns = document.querySelectorAll('.format-btn');
const codeSection = document.getElementById('codeSection');
const codePreview = document.getElementById('codePreview');
const copyBtn = document.getElementById('copyBtn');
const closeBtn = document.getElementById('closeBtn');

// State
let isInspecting = false;
let wasDeactivated = false;
let currentFormat = 'css';
let generatedCode = '';
let selectedElementData = null;
let currentTabId = null;
let isPremium = false;
let currentTab = 'css-extractor';
let extractedColors = [];
let isExtracting = false;
let colorPaletteState = {
    isExtracting: false,
    completed: false,
    failed: false,
    hasCache: false
};

// Color filtering and sorting state
let colorFilters = {
    activeTypes: new Set(['all']),
    sortBy: 'usage',
    sortOrder: 'desc' // 'asc' or 'desc'
};
let filteredColors = [];

// Close Button
closeBtn.addEventListener('click', async () => {
    try {
        // Stop inspection if active
        if (isInspecting) {
            await chrome.runtime.sendMessage({
                type: 'POPUP_STOP_INSPECTION'
            });
        }
        
        // Close the side panel
        window.close();
    } catch (error) {
        console.error('Error closing side panel:', error);
        // Fallback: just close the window
        window.close();
    }
});

// Toggle Inspect Mode
inspectToggle.addEventListener('change', async () => {
    // Show loading state
    setLoadingState(true, 'Toggling inspection mode...');
    
    try {
        // Clear deactivated state when user manually toggles
        if (wasDeactivated) {
            wasDeactivated = false;
            hideDeactivationNotification();
        }
        
        const response = await chrome.runtime.sendMessage({
            type: 'POPUP_TOGGLE_INSPECTION'
        });
        
        if (response.success) {
            isInspecting = response.isInspecting;
            updateInspectState();
        } else {
            showToast(response.error || 'Failed to toggle inspection mode', 'error');
            // Revert toggle state on error
            inspectToggle.checked = isInspecting;
        }
    } catch (error) {
        console.error('Toggle inspection error:', error);
        showToast('Failed to communicate with extension. Please refresh the page.', 'error');
        // Revert toggle state on error
        inspectToggle.checked = isInspecting;
    } finally {
        setLoadingState(false);
    }
});

function updateInspectState() {
    // Update toggle switch to match inspection state
    inspectToggle.checked = isInspecting;
    
    // Update toggle label text
    const toggleLabel = document.querySelector('.toggle-label');
    if (toggleLabel) {
        toggleLabel.textContent = isInspecting ? 'Stop Inspector' : 'Start Inspector';
    }
    
    if (isInspecting) {
        // Active state
        statusCard.classList.add('active');
        statusCard.classList.remove('deactivated');
        statusTitle.textContent = 'Inspect Mode Active';
        statusDescription.textContent = 'Click any element on the page to generate CSS';
        
        // Only hide code section if we don't have any selected element data
        if (!selectedElementData) {
            codeSection.classList.remove('show');
        }
    } else {
        // Inactive state
        statusCard.classList.remove('active', 'deactivated');
        statusTitle.textContent = 'Ready to Inspect';
        statusDescription.textContent = 'Click the toggle to start selecting elements';
        
        // Show code section if we have selected element data and we're in CSS extractor tab
        if (selectedElementData && currentTab === 'css-extractor') {
            setTimeout(() => {
                codeSection.classList.add('show');
            }, 300);
        }
    }
}

// Tab Navigation
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const tabId = btn.dataset.tab;
        switchTab(tabId);
    });
});

function switchTab(tabId) {
    // Validate tab ID
    if (!['css-extractor', 'color-palette'].includes(tabId)) {
        console.warn('Invalid tab ID:', tabId);
        return;
    }
    
    // Update active tab button
    tabBtns.forEach(btn => btn.classList.remove('active'));
    const targetBtn = document.querySelector(`[data-tab="${tabId}"]`);
    if (targetBtn) {
        targetBtn.classList.add('active');
    }
    
    // Update active tab content
    tabContents.forEach(content => content.classList.remove('active'));
    const targetContent = document.getElementById(`${tabId}-tab`);
    if (targetContent) {
        targetContent.classList.add('active');
    }
    
    // Update current tab state
    currentTab = tabId;
    
    // Handle tab-specific logic
    if (tabId === 'css-extractor') {
        // Show code section if we have selected element data
        if (selectedElementData && !isInspecting) {
            setTimeout(() => {
                codeSection.classList.add('show');
            }, 100);
        }
    } else if (tabId === 'color-palette') {
        // Hide code section when switching to color palette
        codeSection.classList.remove('show');
        
        // Load color palette state when switching to color palette tab
        loadColorPaletteState();
        
        // Show color results if we have extracted colors
        if (extractedColors.length > 0) {
            displayColorResults(extractedColors);
        }
    }
}

// Color Palette Extraction
const extractColorsBtn = document.getElementById('extractColorsBtn');
const extractionLoading = document.getElementById('extractionLoading');
const colorResults = document.getElementById('colorResults');
const colorControls = document.getElementById('colorControls');

// Filter and Sort Controls
const filterBtns = document.querySelectorAll('.filter-btn');
const sortSelect = document.getElementById('sortSelect');
const sortOrderBtn = document.getElementById('sortOrderBtn');
const resetFiltersBtn = document.getElementById('resetFiltersBtn');

// Ensure elements exist before adding event listeners
if (!extractColorsBtn || !extractionLoading || !colorResults) {
    console.error('Color palette UI elements not found');
}

if (extractColorsBtn) {
    extractColorsBtn.addEventListener('click', async () => {
    if (isExtracting) return;
    
    try {
        isExtracting = true;
        colorPaletteState.isExtracting = true;
        extractColorsBtn.disabled = true;
        extractionLoading.classList.add('show');
        colorResults.classList.remove('show');
        if (colorControls) colorControls.style.display = 'none';
        
        // Send message to extract colors
        console.log('Popup: Sending EXTRACT_COLOR_PALETTE message...');
        const response = await chrome.runtime.sendMessage({
            type: 'EXTRACT_COLOR_PALETTE'
        });
        
        console.log('Popup: Received response:', response);
        
        if (response && response.success) {
            extractedColors = response.colors || [];
            const isPreloaded = response.colorData?.fromCache || response.colorData?.preloaded;
            console.log(`Popup: Successfully extracted ${extractedColors.length} colors${isPreloaded ? ' (preloaded)' : ''}`);
            colorPaletteState.completed = true;
            colorPaletteState.failed = false;
            colorPaletteState.hasCache = true;
            displayColorResults(extractedColors);
            
            // Show a brief success message if using preloaded data
            if (isPreloaded && extractedColors.length > 0) {
                showToast(`⚡ ${extractedColors.length} colors loaded instantly!`, 'success');
            }
        } else {
            console.error('Popup: Color extraction failed:', response);
            colorPaletteState.failed = true;
            colorPaletteState.error = response?.error || 'Failed to extract colors';
            showColorExtractionError(response?.error || 'Failed to extract colors');
        }
    } catch (error) {
        console.error('Color extraction error:', error);
        colorPaletteState.failed = true;
        colorPaletteState.error = 'Failed to communicate with extension. Please refresh the page.';
        showColorExtractionError('Failed to communicate with extension. Please refresh the page.');
    } finally {
        isExtracting = false;
        colorPaletteState.isExtracting = false;
        if (extractColorsBtn) extractColorsBtn.disabled = false;
        if (extractionLoading) extractionLoading.classList.remove('show');
    }
    });
}

// Filter Controls Event Listeners
if (filterBtns) {
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const filterType = btn.dataset.filter;
            handleFilterChange(filterType, btn);
        });
    });
}

// Sort Controls Event Listeners
if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
        colorFilters.sortBy = e.target.value;
        applyFiltersAndSort();
    });
}

if (sortOrderBtn) {
    sortOrderBtn.addEventListener('click', () => {
        colorFilters.sortOrder = colorFilters.sortOrder === 'desc' ? 'asc' : 'desc';
        updateSortOrderButton();
        applyFiltersAndSort();
    });
}

// Reset Filters Event Listener
if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
        resetAllFilters();
    });
}

function displayColorResults(colors) {
    if (!colors || colors.length === 0) {
        showEmptyColorState();
        return;
    }
    
    // Initialize filtered colors and show controls
    filteredColors = [...colors];
    applyFiltersAndSort();
    
    // Show filter controls
    if (colorControls) {
        colorControls.style.display = 'block';
    }
    
    // Show keyboard shortcuts hint
    const keyboardHints = document.getElementById('colorKeyboardHints');
    if (keyboardHints) {
        keyboardHints.style.display = 'block';
    }
}

function renderColorGrid(colors) {
    if (!colors || colors.length === 0) {
        showEmptyColorState();
        return;
    }
    
    const resultsHtml = `
        <div class="color-results-header">
            <div class="color-count">${colors.length} color${colors.length !== 1 ? 's' : ''} ${colors.length !== extractedColors.length ? `(${extractedColors.length} total)` : 'found'}</div>
            <button class="copy-all-btn" id="copyAllColorsBtn">📋 Copy All</button>
        </div>
        <div class="color-grid">
            ${colors.map((color, index) => createColorSwatchHTML(color, index)).join('')}
        </div>
    `;
    
    colorResults.innerHTML = resultsHtml;
    colorResults.classList.add('show');
    
    // Add event listeners for color swatches
    setupColorSwatchListeners();
    
    // Add event listener for copy all button
    const copyAllBtn = document.getElementById('copyAllColorsBtn');
    if (copyAllBtn) {
        copyAllBtn.addEventListener('click', copyAllColors);
    }
}

function createColorSwatchHTML(color, index) {
    const isLight = isLightColor(color.hex);
    const contrastClass = isLight ? 'light-bg' : '';
    const keyboardNumber = index < 9 ? index + 1 : '';
    
    return `
        <div class="color-swatch" 
             data-color="${color.hex}"
             data-index="${index}"
             title="Click to copy ${color.hex}${keyboardNumber ? ` • Press ${keyboardNumber} to copy` : ''}"
             role="button"
             tabindex="0"
             aria-label="Color ${color.hex}, used ${color.usage} times${keyboardNumber ? `, press ${keyboardNumber} to copy` : ''}">
            <div class="color-swatch-inner" style="background-color: ${color.hex}">
                ${keyboardNumber ? `<div class="keyboard-number">${keyboardNumber}</div>` : ''}
            </div>
            <div class="color-info ${contrastClass}">
                <span class="color-hex">${color.hex}</span>
                <span class="color-usage">${color.usage} use${color.usage !== 1 ? 's' : ''}</span>
            </div>
        </div>
    `;
}

function isLightColor(hex) {
    // Convert hex to RGB
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    
    // Calculate relative luminance using WCAG formula
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    
    // Return true if light (luminance > 0.5)
    return luminance > 0.5;
}

function showEmptyColorState() {
    // Check if this is due to filtering or no colors extracted
    const isFiltered = extractedColors && extractedColors.length > 0 && 
                      (!colorFilters.activeTypes.has('all') || 
                       (filteredColors && filteredColors.length === 0));
    
    let emptyHtml;
    
    if (isFiltered) {
        emptyHtml = `
            <div class="empty-state">
                <div class="empty-state-icon">🔍</div>
                <div class="empty-state-title">No colors match filters</div>
                <div class="empty-state-description">
                    Try adjusting your filters or <button class="inline-reset-btn" onclick="resetAllFilters()">reset all filters</button> to see all colors.
                </div>
            </div>
        `;
    } else {
        emptyHtml = `
            <div class="empty-state">
                <div class="empty-state-icon">🎨</div>
                <div class="empty-state-title">No colors found</div>
                <div class="empty-state-description">
                    This page might not have any detectable colors, or they might be using images instead of CSS colors.
                </div>
            </div>
        `;
    }
    
    colorResults.innerHTML = emptyHtml;
    colorResults.classList.add('show');
    
    // Hide keyboard shortcuts hint only if no colors were extracted at all
    const keyboardHints = document.getElementById('colorKeyboardHints');
    if (keyboardHints && !isFiltered) {
        keyboardHints.style.display = 'none';
    }
}

function showColorExtractionError(message) {
    const errorHtml = `
        <div class="empty-state">
            <div class="empty-state-icon">⚠️</div>
            <div class="empty-state-title">Extraction Failed</div>
            <div class="empty-state-description">
                ${message}
            </div>
        </div>
    `;
    
    colorResults.innerHTML = errorHtml;
    colorResults.classList.add('show');
    
    // Hide keyboard shortcuts hint
    const keyboardHints = document.getElementById('colorKeyboardHints');
    if (keyboardHints) {
        keyboardHints.style.display = 'none';
    }
}

function setupColorSwatchListeners() {
    const swatches = document.querySelectorAll('.color-swatch');
    swatches.forEach(swatch => {
        // Click event
        swatch.addEventListener('click', async (e) => {
            e.preventDefault();
            const colorHex = swatch.dataset.color;
            await copyColorToClipboard(colorHex, swatch);
        });
        
        // Keyboard support
        swatch.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const colorHex = swatch.dataset.color;
                await copyColorToClipboard(colorHex, swatch);
            }
        });
        
        // Enhanced hover effects
        swatch.addEventListener('mouseenter', () => {
            swatch.style.zIndex = '20';
        });
        
        swatch.addEventListener('mouseleave', () => {
            swatch.style.zIndex = '';
        });
        
        // Focus management
        swatch.addEventListener('focus', () => {
            swatch.style.outline = '2px solid #667eea';
            swatch.style.outlineOffset = '2px';
        });
        
        swatch.addEventListener('blur', () => {
            swatch.style.outline = '';
            swatch.style.outlineOffset = '';
        });
    });
}

async function copyColorToClipboard(colorHex, swatchElement) {
    try {
        await navigator.clipboard.writeText(colorHex);
        
        // Enhanced visual feedback
        showColorCopySuccess(swatchElement, colorHex);
        
    } catch (error) {
        console.error('Failed to copy color:', error);
        // Fallback for older browsers
        try {
            const textArea = document.createElement('textarea');
            textArea.value = colorHex;
            textArea.style.position = 'fixed';
            textArea.style.left = '-999999px';
            textArea.style.top = '-999999px';
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            const successful = document.execCommand('copy');
            document.body.removeChild(textArea);
            
            if (successful) {
                showColorCopySuccess(swatchElement, colorHex);
            } else {
                showColorCopyError(swatchElement);
            }
        } catch (fallbackError) {
            console.error('Fallback copy failed:', fallbackError);
            showColorCopyError(swatchElement);
        }
    }
}

function showColorCopySuccess(swatchElement, colorHex) {
    // Add success animation class
    swatchElement.classList.add('copied');
    
    // Create temporary success indicator
    const successIndicator = document.createElement('div');
    successIndicator.className = 'copy-success-indicator';
    successIndicator.innerHTML = `
        <div class="success-icon">✓</div>
        <div class="success-text">Copied!</div>
    `;
    
    // Position the indicator
    const rect = swatchElement.getBoundingClientRect();
    successIndicator.style.cssText = `
        position: fixed;
        top: ${rect.top - 40}px;
        left: ${rect.left + rect.width / 2}px;
        transform: translateX(-50%);
        background: #48bb78;
        color: white;
        padding: 6px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        z-index: 1000;
        pointer-events: none;
        box-shadow: 0 4px 12px rgba(72, 187, 120, 0.3);
        animation: copyIndicatorShow 0.6s ease-out forwards;
    `;
    
    document.body.appendChild(successIndicator);
    
    // Remove indicator and animation class
    setTimeout(() => {
        swatchElement.classList.remove('copied');
        if (successIndicator.parentNode) {
            successIndicator.remove();
        }
    }, 1000);
    
    // Update border color temporarily
    const originalBorderColor = swatchElement.style.borderColor;
    swatchElement.style.borderColor = '#48bb78';
    
    setTimeout(() => {
        swatchElement.style.borderColor = originalBorderColor;
    }, 1500);
}

function showColorCopyError(swatchElement) {
    // Add error animation
    swatchElement.style.animation = 'copyError 0.5s ease-out';
    
    // Create error indicator
    const errorIndicator = document.createElement('div');
    errorIndicator.className = 'copy-error-indicator';
    errorIndicator.innerHTML = `
        <div class="error-icon">✗</div>
        <div class="error-text">Failed to copy</div>
    `;
    
    // Position the indicator
    const rect = swatchElement.getBoundingClientRect();
    errorIndicator.style.cssText = `
        position: fixed;
        top: ${rect.top - 40}px;
        left: ${rect.left + rect.width / 2}px;
        transform: translateX(-50%);
        background: #ef4444;
        color: white;
        padding: 6px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        z-index: 1000;
        pointer-events: none;
        box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3);
        animation: copyIndicatorShow 0.6s ease-out forwards;
    `;
    
    document.body.appendChild(errorIndicator);
    
    // Remove indicator and reset animation
    setTimeout(() => {
        swatchElement.style.animation = '';
        if (errorIndicator.parentNode) {
            errorIndicator.remove();
        }
    }, 1000);
}

function navigateColorSwatches(currentSwatch, direction) {
    const swatches = Array.from(document.querySelectorAll('.color-swatch'));
    const currentIndex = swatches.indexOf(currentSwatch);
    
    if (currentIndex === -1) return;
    
    let nextIndex;
    const gridColumns = getGridColumns();
    
    switch (direction) {
        case 'ArrowLeft':
            nextIndex = currentIndex > 0 ? currentIndex - 1 : swatches.length - 1;
            break;
        case 'ArrowRight':
            nextIndex = currentIndex < swatches.length - 1 ? currentIndex + 1 : 0;
            break;
        case 'ArrowUp':
            nextIndex = currentIndex - gridColumns;
            if (nextIndex < 0) {
                // Go to the last row, same column
                const column = currentIndex % gridColumns;
                const lastRowStart = Math.floor((swatches.length - 1) / gridColumns) * gridColumns;
                nextIndex = Math.min(lastRowStart + column, swatches.length - 1);
            }
            break;
        case 'ArrowDown':
            nextIndex = currentIndex + gridColumns;
            if (nextIndex >= swatches.length) {
                // Go to the first row, same column
                nextIndex = currentIndex % gridColumns;
            }
            break;
        default:
            return;
    }
    
    if (swatches[nextIndex]) {
        swatches[nextIndex].focus();
    }
}

function getGridColumns() {
    // Calculate the number of columns in the color grid based on current layout
    const colorGrid = document.querySelector('.color-grid');
    if (!colorGrid) return 4; // Default fallback
    
    const gridStyle = window.getComputedStyle(colorGrid);
    const gridTemplateColumns = gridStyle.gridTemplateColumns;
    
    // Count the number of columns by splitting the grid-template-columns value
    if (gridTemplateColumns && gridTemplateColumns !== 'none') {
        return gridTemplateColumns.split(' ').length;
    }
    
    // Fallback: estimate based on container width and swatch size
    const containerWidth = colorGrid.offsetWidth;
    const swatchWidth = 85; // Minimum swatch width from CSS
    const gap = 12; // Gap from CSS
    
    return Math.floor((containerWidth + gap) / (swatchWidth + gap)) || 4;
}

// Enhanced bulk color copying with multiple export formats
async function copyAllColors() {
    // Use filtered colors if available, otherwise use all extracted colors
    const colorsToUse = (filteredColors && filteredColors.length > 0) ? filteredColors : extractedColors;
    
    if (!colorsToUse || colorsToUse.length === 0) return;
    
    // Show format selection modal
    showCopyFormatModal();
}

function showCopyFormatModal() {
    const modal = getOrCreateCopyFormatModal();
    modal.classList.add('show');
}

function hideCopyFormatModal() {
    const modal = document.getElementById('copyFormatModal');
    if (modal) {
        modal.classList.remove('show');
    }
}

function getOrCreateCopyFormatModal() {
    let modal = document.getElementById('copyFormatModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'copyFormatModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>📋 Copy Color Palette</h3>
                    <button class="modal-close" id="copyFormatModalClose">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Choose your preferred export format:</p>
                    <div class="copy-format-options">
                        <button class="copy-format-btn" data-format="css-variables">
                            <div class="format-icon">🎨</div>
                            <div class="format-info">
                                <div class="format-title">CSS Variables</div>
                                <div class="format-description">:root { --color-1: #hex; }</div>
                            </div>
                        </button>
                        <button class="copy-format-btn" data-format="json">
                            <div class="format-icon">📄</div>
                            <div class="format-info">
                                <div class="format-title">JSON</div>
                                <div class="format-description">{"colors": [{"hex": "#hex", "usage": 5}]}</div>
                            </div>
                        </button>
                        <button class="copy-format-btn" data-format="plain-text">
                            <div class="format-icon">📝</div>
                            <div class="format-info">
                                <div class="format-title">Plain Text</div>
                                <div class="format-description">#hex1, #hex2, #hex3</div>
                            </div>
                        </button>
                        <button class="copy-format-btn" data-format="scss-variables">
                            <div class="format-icon">💎</div>
                            <div class="format-info">
                                <div class="format-title">SCSS Variables</div>
                                <div class="format-description">$color-1: #hex;</div>
                            </div>
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        
        // Add event listeners
        modal.addEventListener('click', (e) => {
            if (e.target.id === 'copyFormatModalClose' || e.target === modal) {
                hideCopyFormatModal();
            }
        });
        
        // Add format button listeners
        const formatBtns = modal.querySelectorAll('.copy-format-btn');
        formatBtns.forEach(btn => {
            btn.addEventListener('click', async () => {
                const format = btn.dataset.format;
                await performBulkCopy(format);
                hideCopyFormatModal();
            });
        });
    }
    return modal;
}

async function performBulkCopy(format) {
    // Use filtered colors if available, otherwise use all extracted colors
    const colorsToUse = (filteredColors && filteredColors.length > 0) ? filteredColors : extractedColors;
    
    // Validate input data
    if (!colorsToUse || colorsToUse.length === 0) {
        showBulkCopyError('No colors available to copy');
        return;
    }
    
    // Validate format
    const validFormats = ['css-variables', 'json', 'plain-text', 'scss-variables'];
    if (!validFormats.includes(format)) {
        showBulkCopyError('Invalid export format selected');
        return;
    }
    
    const copyAllBtn = document.getElementById('copyAllColorsBtn');
    const originalText = copyAllBtn ? copyAllBtn.textContent : '';
    
    try {
        // Show loading state
        if (copyAllBtn) {
            copyAllBtn.textContent = '⏳ Copying...';
            copyAllBtn.disabled = true;
        }
        
        const formattedContent = formatColorsForExport(colorsToUse, format);
        
        // Validate formatted content
        if (!formattedContent || formattedContent.trim().length === 0) {
            throw new Error('Failed to format colors for export');
        }
        
        await copyToClipboard(formattedContent);
        
        // Show success feedback
        showBulkCopySuccess(format);
        
        if (copyAllBtn) {
            copyAllBtn.textContent = '✅ Copied!';
            setTimeout(() => {
                copyAllBtn.textContent = originalText;
                copyAllBtn.disabled = false;
            }, 2000);
        }
        
    } catch (error) {
        console.error('Failed to copy all colors:', error);
        showBulkCopyError(error.message || 'Unknown error occurred');
        
        if (copyAllBtn) {
            copyAllBtn.textContent = originalText;
            copyAllBtn.disabled = false;
        }
    }
}

function formatColorsForExport(colors, format) {
    // Validate input
    if (!colors || !Array.isArray(colors) || colors.length === 0) {
        throw new Error('No valid colors provided for export');
    }
    
    // Filter out invalid colors
    const validColors = colors.filter(color => 
        color && 
        typeof color === 'object' && 
        color.hex && 
        typeof color.hex === 'string' && 
        color.hex.match(/^#[0-9A-Fa-f]{6}$/)
    );
    
    if (validColors.length === 0) {
        throw new Error('No valid hex colors found');
    }
    
    switch (format) {
        case 'css-variables':
            return formatAsCSSVariables(validColors);
        case 'json':
            return formatAsJSON(validColors);
        case 'plain-text':
            return formatAsPlainText(validColors);
        case 'scss-variables':
            return formatAsSCSSVariables(validColors);
        default:
            return formatAsCSSVariables(validColors);
    }
}

function formatAsCSSVariables(colors) {
    const cssVariables = colors.map((color, index) => {
        const usage = color.usage || 1;
        const usageComment = usage === 1 ? '1 time' : `${usage} times`;
        return `  --color-${index + 1}: ${color.hex}; /* Used ${usageComment} */`;
    }).join('\n');
    
    return `:root {\n${cssVariables}\n}`;
}

function formatAsJSON(colors) {
    const colorData = {
        colors: colors.map((color, index) => ({
            id: `color-${index + 1}`,
            hex: color.hex,
            rgb: color.rgb || hexToRgb(color.hex),
            usage: color.usage || 1,
            sources: color.sources || [],
            elements: color.elements || 0
        })),
        totalColors: colors.length,
        extractedAt: new Date().toISOString(),
        metadata: {
            format: 'color-palette-extractor',
            version: '1.0.0'
        }
    };
    
    return JSON.stringify(colorData, null, 2);
}

function formatAsPlainText(colors) {
    return colors.map(color => color.hex).join(', ');
}

function formatAsSCSSVariables(colors) {
    const scssVariables = colors.map((color, index) => {
        const usage = color.usage || 1;
        const usageComment = usage === 1 ? '1 time' : `${usage} times`;
        return `$color-${index + 1}: ${color.hex}; // Used ${usageComment}`;
    }).join('\n');
    
    return `// Color Palette Variables\n// Generated on ${new Date().toLocaleDateString()}\n\n${scssVariables}`;
}

function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
    } : null;
}

async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
    } catch (error) {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        textArea.style.left = '-999999px';
        textArea.style.top = '-999999px';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const successful = document.execCommand('copy');
        document.body.removeChild(textArea);
        
        if (!successful) {
            throw new Error('Fallback copy method failed');
        }
    }
}

function showBulkCopySuccess(format) {
    const formatNames = {
        'css-variables': 'CSS Variables',
        'json': 'JSON',
        'plain-text': 'Plain Text',
        'scss-variables': 'SCSS Variables'
    };
    
    const formatName = formatNames[format] || format;
    const colorsToUse = (filteredColors && filteredColors.length > 0) ? filteredColors : extractedColors;
    const colorCount = colorsToUse.length;
    const message = `${colorCount} color${colorCount !== 1 ? 's' : ''} copied as ${formatName}!`;
    
    showToast(message, 'success', 3000);
    
    // Add visual feedback to the copy all button if it exists
    const copyAllBtn = document.getElementById('copyAllColorsBtn');
    if (copyAllBtn) {
        const originalBorder = copyAllBtn.style.borderColor;
        copyAllBtn.style.borderColor = '#10b981';
        copyAllBtn.style.boxShadow = '0 0 0 2px rgba(16, 185, 129, 0.2)';
        
        setTimeout(() => {
            copyAllBtn.style.borderColor = originalBorder;
            copyAllBtn.style.boxShadow = '';
        }, 2000);
    }
}

function showBulkCopyError(message) {
    // Provide more specific error messages based on the error type
    let userMessage = 'Failed to copy colors';
    
    if (message.includes('clipboard')) {
        userMessage = 'Clipboard access denied. Please check browser permissions.';
    } else if (message.includes('Fallback')) {
        userMessage = 'Copy failed. Please try selecting and copying manually.';
    } else if (message.includes('permission')) {
        userMessage = 'Permission denied. Please allow clipboard access.';
    } else if (message) {
        userMessage = `Failed to copy colors: ${message}`;
    }
    
    showToast(userMessage, 'error', 5000); // Show error longer
}

// Color Filtering and Sorting Functions
function handleFilterChange(filterType, buttonElement) {
    if (filterType === 'all') {
        // If "All" is clicked, deactivate other filters
        colorFilters.activeTypes.clear();
        colorFilters.activeTypes.add('all');
        
        // Update button states
        filterBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.filter === 'all');
        });
    } else {
        // Remove "All" if a specific filter is selected
        colorFilters.activeTypes.delete('all');
        
        // Toggle the clicked filter
        if (colorFilters.activeTypes.has(filterType)) {
            colorFilters.activeTypes.delete(filterType);
        } else {
            colorFilters.activeTypes.add(filterType);
        }
        
        // If no specific filters are active, activate "All"
        if (colorFilters.activeTypes.size === 0) {
            colorFilters.activeTypes.add('all');
        }
        
        // Update button states
        filterBtns.forEach(btn => {
            const btnFilter = btn.dataset.filter;
            if (btnFilter === 'all') {
                btn.classList.toggle('active', colorFilters.activeTypes.has('all'));
            } else {
                btn.classList.toggle('active', colorFilters.activeTypes.has(btnFilter));
            }
        });
    }
    
    applyFiltersAndSort();
}

function applyFiltersAndSort() {
    if (!extractedColors || extractedColors.length === 0) {
        return;
    }
    
    // Apply filters
    let filtered = filterColors(extractedColors);
    
    // Apply sorting
    filtered = sortColors(filtered);
    
    // Update filtered colors state
    filteredColors = filtered;
    
    // Render the filtered and sorted results
    renderColorGrid(filtered);
}

function filterColors(colors) {
    // Validate input
    if (!colors || !Array.isArray(colors)) {
        return [];
    }
    
    if (colorFilters.activeTypes.has('all')) {
        return colors;
    }
    
    return colors.filter(color => {
        if (!color || typeof color !== 'object') {
            return false;
        }
        
        if (!color.sources || !Array.isArray(color.sources)) {
            // If no source information, include in all filters for backward compatibility
            return true;
        }
        
        // Check if color matches any of the active filter types
        return color.sources.some(source => {
            if (!source) return false;
            
            const property = (typeof source === 'object' ? source.property : source) || '';
            const propertyLower = property.toLowerCase();
            
            if (colorFilters.activeTypes.has('background')) {
                if (propertyLower.includes('background') || propertyLower.includes('gradient')) {
                    return true;
                }
            }
            
            if (colorFilters.activeTypes.has('text')) {
                if (propertyLower === 'color' || propertyLower.includes('text')) {
                    return true;
                }
            }
            
            if (colorFilters.activeTypes.has('border')) {
                if (propertyLower.includes('border') || propertyLower.includes('outline')) {
                    return true;
                }
            }
            
            if (colorFilters.activeTypes.has('shadow')) {
                if (propertyLower.includes('shadow')) {
                    return true;
                }
            }
            
            return false;
        });
    });
}

function sortColors(colors) {
    // Validate input
    if (!colors || !Array.isArray(colors)) {
        return [];
    }
    
    const sortedColors = [...colors];
    
    sortedColors.sort((a, b) => {
        // Validate color objects
        if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
            return 0;
        }
        
        let comparison = 0;
        
        try {
            switch (colorFilters.sortBy) {
                case 'usage':
                    comparison = (a.usage || 0) - (b.usage || 0);
                    break;
                    
                case 'brightness':
                    if (!a.hex || !b.hex) {
                        comparison = 0;
                        break;
                    }
                    const brightnessA = calculateBrightness(a.hex);
                    const brightnessB = calculateBrightness(b.hex);
                    comparison = brightnessA - brightnessB;
                    break;
                    
                case 'hue':
                    if (!a.hex || !b.hex) {
                        comparison = 0;
                        break;
                    }
                    const hueA = calculateHue(a.hex);
                    const hueB = calculateHue(b.hex);
                    comparison = hueA - hueB;
                    break;
                    
                default:
                    comparison = (a.usage || 0) - (b.usage || 0);
            }
        } catch (error) {
            console.warn('Error sorting colors:', error);
            comparison = 0;
        }
        
        // Apply sort order (desc = descending, asc = ascending)
        return colorFilters.sortOrder === 'desc' ? -comparison : comparison;
    });
    
    return sortedColors;
}

function calculateBrightness(hex) {
    // Validate hex color format
    if (!hex || typeof hex !== 'string' || !hex.match(/^#[0-9A-Fa-f]{6}$/)) {
        return 0;
    }
    
    try {
        // Convert hex to RGB
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        
        // Validate RGB values
        if (isNaN(r) || isNaN(g) || isNaN(b)) {
            return 0;
        }
        
        // Calculate relative luminance using WCAG formula
        return (0.299 * r + 0.587 * g + 0.114 * b);
    } catch (error) {
        console.warn('Error calculating brightness for hex:', hex, error);
        return 0;
    }
}

function calculateHue(hex) {
    // Validate hex color format
    if (!hex || typeof hex !== 'string' || !hex.match(/^#[0-9A-Fa-f]{6}$/)) {
        return 0;
    }
    
    try {
        // Convert hex to RGB
        const r = parseInt(hex.slice(1, 3), 16) / 255;
        const g = parseInt(hex.slice(3, 5), 16) / 255;
        const b = parseInt(hex.slice(5, 7), 16) / 255;
        
        // Validate RGB values
        if (isNaN(r) || isNaN(g) || isNaN(b)) {
            return 0;
        }
        
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        
        if (delta === 0) return 0; // Grayscale
        
        let hue = 0;
        
        if (max === r) {
            hue = ((g - b) / delta) % 6;
        } else if (max === g) {
            hue = (b - r) / delta + 2;
        } else {
            hue = (r - g) / delta + 4;
        }
        
        hue = Math.round(hue * 60);
        if (hue < 0) hue += 360;
        
        return hue;
    } catch (error) {
        console.warn('Error calculating hue for hex:', hex, error);
        return 0;
    }
}

function updateSortOrderButton() {
    if (sortOrderBtn) {
        const isDesc = colorFilters.sortOrder === 'desc';
        sortOrderBtn.classList.toggle('desc', isDesc);
        sortOrderBtn.title = isDesc ? 'Sort ascending' : 'Sort descending';
    }
}

function resetAllFilters() {
    // Reset filter state
    colorFilters.activeTypes.clear();
    colorFilters.activeTypes.add('all');
    colorFilters.sortBy = 'usage';
    colorFilters.sortOrder = 'desc';
    
    // Update UI elements
    if (filterBtns) {
        filterBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.filter === 'all');
        });
    }
    
    if (sortSelect) {
        sortSelect.value = 'usage';
    }
    
    updateSortOrderButton();
    
    // Reapply filters and sorting
    applyFiltersAndSort();
    
    // Show feedback
    showToast('Filters reset', 'info', 2000);
}

// Clear color palette cache
async function clearColorPaletteCache() {
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'CLEAR_COLOR_PALETTE_CACHE'
        });
        
        if (response && response.success) {
            // Reset local state
            extractedColors = [];
            colorPaletteState = {
                isExtracting: false,
                completed: false,
                failed: false,
                hasCache: false
            };
            
            // Clear UI
            if (colorResults) {
                colorResults.classList.remove('show');
            }
            if (colorControls) {
                colorControls.style.display = 'none';
            }
            
            console.log('Color palette cache cleared successfully');
        }
    } catch (error) {
        console.error('Failed to clear color palette cache:', error);
    }
}

// Format Selection
formatBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const format = btn.dataset.format;
        
        // Check if premium format
        if ((format === 'less' || format === 'sass') && !isPremium) {
            showPremiumModal();
            return;
        }
        
        // Update active state
        formatBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFormat = format;
        
        // Update code preview
        updateCodePreview(format);
    });
});

function updateCodePreview(format) {
    console.log('updateCodePreview called with format:', format, 'selectedElementData:', selectedElementData);
    
    if (!selectedElementData) {
        console.log('No selectedElementData, showing example code');
        // Show example code if no element selected
        const codeExamples = {
            css: `.component {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 0.5rem;
    padding: 1rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition: all 0.2s ease;
}`,
            less: `.component {
    @bg-color: #ffffff;
    @border-color: #e2e8f0;
    @border-radius: 0.5rem;
    @padding: 1rem;
    
    background: @bg-color;
    border: 1px solid @border-color;
    border-radius: @border-radius;
    padding: @padding;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition: all 0.2s ease;
}`,
            sass: `.component {
    $bg-color: #ffffff;
    $border-color: #e2e8f0;
    $border-radius: 0.5rem;
    $padding: 1rem;
    
    background: $bg-color;
    border: 1px solid $border-color;
    border-radius: $border-radius;
    padding: $padding;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
    transition: all 0.2s ease;
}`
        };
        
        const code = codeExamples[format] || codeExamples.css;
        displayHighlightedCode(code, format);
        return;
    }
    
    console.log('Generating code for element:', selectedElementData);
    // Generate code based on selected element
    generatedCode = generateCode(selectedElementData, format);
    console.log('Generated code:', generatedCode);
    displayHighlightedCode(generatedCode, format);
}

// Copy to Clipboard
copyBtn.addEventListener('click', async () => {
    // Show loading state
    const originalText = copyBtn.textContent;
    copyBtn.textContent = '⏳ Copying...';
    copyBtn.disabled = true;
    
    try {
        // Get the plain text content from the highlighted code
        const textToCopy = generatedCode || codePreview.textContent;
        await navigator.clipboard.writeText(textToCopy);
        
        copyBtn.textContent = '✅ Copied!';
        // showToast('Code copied to clipboard!', 'success');
        
        setTimeout(() => {
            copyBtn.textContent = originalText;
            copyBtn.disabled = false;
        }, 2000);
    } catch (err) {
        console.error('Failed to copy:', err);
        // Fallback for older browsers
        try {
            const textArea = document.createElement('textarea');
            textArea.value = generatedCode || codePreview.textContent;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            
            copyBtn.textContent = '✅ Copied!';
            // showToast('Code copied to clipboard!', 'success');
            
            setTimeout(() => {
                copyBtn.textContent = originalText;
                copyBtn.disabled = false;
            }, 2000);
        } catch (fallbackErr) {
            console.error('Fallback copy failed:', fallbackErr);
            copyBtn.textContent = originalText;
            copyBtn.disabled = false;
            // showToast('Failed to copy code. Please try again.', 'error');
        }
    }
});

// Premium Token Management
function showPremiumModal() {
    const modal = document.getElementById('premiumModal');
    modal.classList.add('show');
    document.getElementById('tokenInput').focus();
}

function hidePremiumModal() {
    const modal = document.getElementById('premiumModal');
    modal.classList.remove('show');
    document.getElementById('tokenInput').value = '';
}

async function activatePremiumToken() {
    const tokenInput = document.getElementById('tokenInput');
    const token = tokenInput.value.trim();
    
    if (!token) {
        // showToast('Please enter a premium token', 'error');
        tokenInput.focus();
        return;
    }
    
    // Show loading state
    const activateBtn = document.querySelector('.btn-primary');
    const originalText = activateBtn.textContent;
    activateBtn.textContent = 'Activating...';
    activateBtn.disabled = true;
    
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'ACTIVATE_PREMIUM_TOKEN',
            token: token
        });
        
        if (response.success) {
            isPremium = true;
            updatePremiumUI();
            hidePremiumModal();
            // showToast(response.message, 'success');
        } else {
            // showToast(response.message, 'error');
            tokenInput.focus();
        }
    } catch (error) {
        console.error('Error activating premium token:', error);
        // showToast('Failed to activate token. Please try again.', 'error');
    } finally {
        activateBtn.textContent = originalText;
        activateBtn.disabled = false;
    }
}

async function deactivatePremium() {
    if (!confirm('Are you sure you want to deactivate your premium subscription?')) {
        return;
    }
    
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'DEACTIVATE_PREMIUM'
        });
        
        if (response.success) {
            isPremium = false;
            updatePremiumUI();
            // showToast(response.message, 'success');
        } else {
            // showToast(response.message, 'error');
        }
    } catch (error) {
        console.error('Error deactivating premium:', error);
        // showToast('Failed to deactivate premium. Please try again.', 'error');
    }
}

function updatePremiumUI() {
    const upgradeBtn = document.querySelector('.upgrade-btn');
    const premiumStatus = document.getElementById('premiumStatus');
    const lessBtn = document.querySelector('[data-format="less"]');
    const sassBtn = document.querySelector('[data-format="sass"]');
    
    if (isPremium) {
        // Update header button
        upgradeBtn.innerHTML = 'Pro Activated';
        upgradeBtn.classList.add('premium-active');
        upgradeBtn.onclick = () => showPremiumStatus();
        
        // Show premium status
        if (premiumStatus) {
            premiumStatus.style.display = 'block';
        }
        
        // Enable premium format buttons
        if (lessBtn) {
            lessBtn.classList.remove('locked');
            lessBtn.querySelector('.premium-badge').style.display = 'none';
        }
        if (sassBtn) {
            sassBtn.classList.remove('locked');
            sassBtn.querySelector('.premium-badge').style.display = 'none';
        }
    } else {
        // Update header button
        upgradeBtn.innerHTML = '💎 Upgrade';
        upgradeBtn.classList.remove('premium-active');
        upgradeBtn.onclick = () => showPremiumModal();
        
        // Hide premium status
        if (premiumStatus) {
            premiumStatus.style.display = 'none';
        }
        
        // Lock premium format buttons
        if (lessBtn) {
            lessBtn.classList.add('locked');
            lessBtn.querySelector('.premium-badge').style.display = 'inline';
        }
        if (sassBtn) {
            sassBtn.classList.add('locked');
            sassBtn.querySelector('.premium-badge').style.display = 'inline';
        }
        
        // Switch to free format if currently on premium
        if (currentFormat === 'less' || currentFormat === 'sass') {
            currentFormat = 'css';
            formatBtns.forEach(b => b.classList.remove('active'));
            document.querySelector('[data-format="css"]').classList.add('active');
            updateCodePreview('css');
        }
    }
}

function showPremiumStatus() {
    const modal = document.getElementById('premiumStatusModal');
    modal.classList.add('show');
}

function hidePremiumStatus() {
    const modal = document.getElementById('premiumStatusModal');
    modal.classList.remove('show');
}

function showToast(message, type = 'info', duration = 3000) {
    // Remove ALL existing toasts to prevent overlapping
    const existingToasts = document.querySelectorAll('.toast');
    existingToasts.forEach(toast => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    });
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Create toast content with icon
    const icon = getToastIcon(type);
    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    });
    
    toast.innerHTML = `
        <span class="toast-message">${message}</span>
    `;
    toast.appendChild(closeBtn);
    
    document.body.appendChild(toast);
    
    // Trigger animation
    requestAnimationFrame(() => {
        toast.classList.add('show');
    });
    
    // Auto-remove toast
    const removeToast = () => {
        if (toast.parentNode) {
            toast.classList.remove('show');
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, 300);
        }
    };
    
    setTimeout(removeToast, duration);
    
    // Allow manual dismissal
    toast.addEventListener('click', removeToast);
    
    return toast;
}

function getToastIcon(type) {
    const icons = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };
    return icons[type] || icons.info;
}

// Enhanced keyboard shortcuts
document.addEventListener('keydown', async (e) => {
    // Handle modal escape
    if (e.key === 'Escape') {
        // Close modals first
        const openModal = document.querySelector('.modal.show');
        if (openModal) {
            openModal.classList.remove('show');
            return;
        }
        
        // Then handle inspection mode
        if (isInspecting) {
            try {
                await chrome.runtime.sendMessage({
                    type: 'POPUP_STOP_INSPECTION'
                });
                isInspecting = false;
                updateInspectState();
                // showToast('Inspection cancelled', 'info');
            } catch (error) {
                console.error('Stop inspection error:', error);
            }
        }
    }
    
    // Ctrl/Cmd + C to copy code
    if ((e.ctrlKey || e.metaKey) && e.key === 'c' && !e.target.matches('input, textarea')) {
        if (generatedCode && codeSection.classList.contains('show')) {
            e.preventDefault();
            copyBtn.click();
        }
    }
    
    // Color palette keyboard shortcuts (only when in color palette tab)
    if (currentTab === 'color-palette' && !e.target.matches('input, textarea')) {
        // Number keys (1-9) to copy individual colors
        if (e.key >= '1' && e.key <= '9') {
            const colorIndex = parseInt(e.key) - 1;
            if (extractedColors && extractedColors[colorIndex]) {
                e.preventDefault();
                const colorHex = extractedColors[colorIndex].hex;
                const swatchElement = document.querySelector(`[data-index="${colorIndex}"]`);
                if (swatchElement) {
                    await copyColorToClipboard(colorHex, swatchElement);
                }
            }
        }
        
        // Ctrl/Cmd + A to copy all colors
        if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
            if (extractedColors && extractedColors.length > 0) {
                e.preventDefault();
                await copyAllColors();
            }
        }
        
        // Arrow keys for color navigation
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            const focusedSwatch = document.activeElement;
            if (focusedSwatch && focusedSwatch.classList.contains('color-swatch')) {
                e.preventDefault();
                navigateColorSwatches(focusedSwatch, e.key);
            }
        }
        
        // Enter or Space to copy focused color
        if ((e.key === 'Enter' || e.key === ' ') && document.activeElement.classList.contains('color-swatch')) {
            e.preventDefault();
            const colorHex = document.activeElement.dataset.color;
            await copyColorToClipboard(colorHex, document.activeElement);
        }
    }
    
    // Number keys for format selection (only in CSS extractor tab)
    if (e.key >= '1' && e.key <= '3' && !e.target.matches('input, textarea') && currentTab === 'css-extractor') {
        const formatIndex = parseInt(e.key) - 1;
        const formatBtn = formatBtns[formatIndex];
        if (formatBtn && !formatBtn.classList.contains('locked')) {
            formatBtn.click();
        }
    }
    
    // Tab switching with T key
    if (e.key.toLowerCase() === 't' && !e.target.matches('input, textarea')) {
        const nextTab = currentTab === 'css-extractor' ? 'color-palette' : 'css-extractor';
        switchTab(nextTab);
    }
});

// Loading state management
function setLoadingState(isLoading, message = 'Loading...') {
    const loadingOverlay = getOrCreateLoadingOverlay();
    const loadingMessage = loadingOverlay.querySelector('.loading-message');
    
    if (isLoading) {
        loadingMessage.textContent = message;
        loadingOverlay.classList.add('show');
        document.body.classList.add('loading');
    } else {
        loadingOverlay.classList.remove('show');
        document.body.classList.remove('loading');
    }
}

function getOrCreateLoadingOverlay() {
    let overlay = document.getElementById('loading-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'loading-overlay';
        overlay.className = 'loading-overlay';
        overlay.innerHTML = `
            <div class="loading-content">
                <div class="loading-spinner"></div>
                <div class="loading-message">Loading...</div>
            </div>
        `;
        document.body.appendChild(overlay);
    }
    return overlay;
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    // Add fade-in animation
    document.body.classList.add('fade-in-up');
    
    // Show initial loading state
    setLoadingState(true, 'Initializing CSS Inspector...');
    
    try {
        // Initialize default tab
        switchTab('css-extractor');
        
        // Get current tab and load inspection state
        await loadCurrentState();
        
        // Listen for messages from background script
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            handleBackgroundMessage(message, sender, sendResponse);
        });
        
        // Add keyboard shortcut hints
        addKeyboardShortcutHints();
        
        // Add event listeners for modal buttons
        setupModalEventListeners();
        
        // Initialize color filter controls
        updateSortOrderButton();
        
    } catch (error) {
        console.error('Initialization error:', error);
        // showToast('Failed to initialize. Please refresh and try again.', 'error');
    } finally {
        setLoadingState(false);
    }
});

// Load current inspection state and element data
async function loadCurrentState() {
    try {
        // Get current tab
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        currentTabId = tabs[0]?.id;
        
        if (!currentTabId) return;
        
        // Check inspection state
        const stateResponse = await chrome.runtime.sendMessage({
            type: 'POPUP_GET_INSPECTION_STATE'
        });
        
        if (stateResponse) {
            isInspecting = stateResponse.isInspecting || false;
            updateInspectState();
        }
        
        // Load any existing element data
        await loadElementData();
        
        // Load premium status
        await loadPremiumStatus();
        
    } catch (error) {
        console.error('Failed to load current state:', error);
    }
}

// Load element data from storage
async function loadElementData() {
    if (!currentTabId) return;
    
    try {
        const key = `element_data_${currentTabId}`;
        const result = await chrome.storage.local.get([key]);
        
        if (result[key]) {
            const { data, timestamp } = result[key];
            // Only use data if it's less than 1 hour old
            if (Date.now() - timestamp < 3600000) {
                selectedElementData = data;
                updateCodePreview(currentFormat);
                
                if (!isInspecting) {
                    setTimeout(() => {
                        codeSection.classList.add('show');
                    }, 300);
                }
            }
        }
    } catch (error) {
        console.error('Failed to load element data:', error);
    }
}

// Handle messages from background script
function handleBackgroundMessage(message, sender, sendResponse) {
    console.log('Side panel received message:', message);
    
    switch (message.type) {
        case 'ELEMENT_SELECTED':
            console.log('Processing ELEMENT_SELECTED message');
            console.log('Message keys:', Object.keys(message));
            console.log('Message elementData:', message.elementData);
            console.log('Full message structure:', JSON.stringify(message, null, 2));
            if (!message.elementData) {
                console.error('No elementData in ELEMENT_SELECTED message:', message);
                console.error('Available properties:', Object.keys(message));
                // showToast('No element data received', 'error');
                return;
            }
            handleElementSelected(message.elementData);
            break;
        case 'INSPECTION_STOPPED':
            console.log('Processing INSPECTION_STOPPED message');
            handleInspectionStopped(message.reason);
            break;
        case 'COLOR_PALETTE_EXTRACTED':
            console.log('Processing COLOR_PALETTE_EXTRACTED message');
            handleColorPaletteExtracted(message.colors, message.error);
            break;
        case 'TAB_SWITCHED':
            console.log('Processing TAB_SWITCHED message');
            handleTabSwitched(message.newTabId, message.previousTabId);
            break;
        case 'SHOW_TOAST':
            console.log('Processing SHOW_TOAST message');
            if (message.message) {
                // showToast(message.message, message.toastType || 'info');
            }
            break;
        default:
            console.log('Unhandled message type:', message.type);
            break;
    }
}

// Handle color palette extraction results
function handleColorPaletteExtracted(colors, error) {
    isExtracting = false;
    colorPaletteState.isExtracting = false;
    extractColorsBtn.disabled = false;
    extractionLoading.classList.remove('show');
    
    if (error) {
        colorPaletteState.failed = true;
        colorPaletteState.error = error;
        showColorExtractionError(error);
        return;
    }
    
    if (colors && colors.length > 0) {
        extractedColors = colors;
        colorPaletteState.completed = true;
        colorPaletteState.failed = false;
        colorPaletteState.hasCache = true;
        displayColorResults(colors);
    } else {
        showEmptyColorState();
    }
}

// Handle tab switch events
function handleTabSwitched(newTabId, previousTabId) {
    console.log('Tab switched from', previousTabId, 'to', newTabId);
    
    // Reload color palette state for the new tab
    if (currentTab === 'color-palette') {
        loadColorPaletteState();
    }
    
    // Clear extracted colors if switching to a different tab
    if (previousTabId && previousTabId !== newTabId) {
        extractedColors = [];
        colorPaletteState = {
            isExtracting: false,
            completed: false,
            failed: false,
            hasCache: false
        };
        
        // Clear UI if in color palette tab
        if (currentTab === 'color-palette') {
            if (colorResults) {
                colorResults.classList.remove('show');
            }
            if (colorControls) {
                colorControls.style.display = 'none';
            }
        }
    }
}

// Handle element selection
function handleElementSelected(elementData) {
    console.log('handleElementSelected called with:', elementData);
    console.log('Type of elementData:', typeof elementData);
    
    // Validate elementData structure
    if (!elementData || typeof elementData !== 'object') {
        console.error('Invalid element data received:', elementData);
        // showToast('Invalid element data received', 'error');
        setLoadingState(false);
        return;
    }
    
    selectedElementData = elementData;
    // Keep inspection active for continuous selection
    // isInspecting = false;
    
    // Show loading state for code generation
    setLoadingState(true, 'Generating code...');
    
    try {
        // Update UI immediately - don't wait for loading state
        setLoadingState(false);
        updateInspectState();
        updateCodePreview(currentFormat);
        
        // Show success message with safe property access
        statusTitle.textContent = 'Element Selected';
        
        const tagName = elementData.tagName || 'element';
        const className = elementData.className ? '.' + elementData.className.split(' ')[0] : '';
        statusDescription.textContent = `Selected: ${tagName}${className}`;
        
        // Don't auto-reset the UI - keep showing the selected element
        // User can manually start inspection again if needed
        codeSection.classList.add('show');
    } catch (error) {
        console.error('Error handling element selection:', error);
        // showToast('Failed to process selected element', 'error');
    } finally {
        setLoadingState(false);
    }
}

// Handle inspection stopped
function handleInspectionStopped(reason) {
    isInspecting = false;
    updateInspectState();
    
    if (reason === 'escape_key') {
        statusDescription.textContent = 'Inspection cancelled';
        setTimeout(() => {
            if (!isInspecting) {
                statusDescription.textContent = 'Click the toggle to start selecting elements';
            }
        }, 2000);
    }
}

// Load premium status from storage
async function loadPremiumStatus() {
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'GET_PREMIUM_STATUS'
        });
        
        isPremium = response.isActive || false;
        updatePremiumUI();
    } catch (error) {
        console.error('Failed to load premium status:', error);
        isPremium = false;
        updatePremiumUI();
    }
}

// Add keyboard shortcut hints to the UI
function addKeyboardShortcutHints() {
    const footer = document.querySelector('.footer');
    if (footer) {
        footer.innerHTML = `
            Press <strong>Esc</strong> to exit • 
            <strong>T</strong> to switch tabs • 
            <strong>Ctrl+C</strong> to copy • 
            <a href="#" id="helpLink">Need help?</a>
        `;
        
        // Add help modal functionality
        document.getElementById('helpLink').addEventListener('click', (e) => {
            e.preventDefault();
            showHelpModal();
        });
    }
}

// Help modal
function showHelpModal() {
    const helpModal = getOrCreateHelpModal();
    helpModal.classList.add('show');
}

function getOrCreateHelpModal() {
    let modal = document.getElementById('helpModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'helpModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>CSS Extractor Help</h3>
                    <button class="modal-close" id="helpModalCloseX">&times;</button>
                </div>
                <div class="modal-body">
                    <div class="help-section">
                        <h4>Quick Start</h4>
                        <ol>
                            <li>Click the toggle switch to activate inspection mode</li>
                            <li>Hover over any element on the page to highlight it</li>
                            <li>Click on an element to select it and generate CSS</li>
                            <li>Choose your preferred output format (CSS, LESS, SASS)</li>
                            <li>Copy the generated code to your clipboard</li>
                        </ol>
                    </div>
                    
                    <div class="help-section">
                        <h4>Keyboard Shortcuts</h4>
                        <ul>
                            <li><strong>Esc</strong> - Exit inspection mode or close modals</li>
                            <li><strong>T</strong> - Switch between CSS Extractor and Color Palette tabs</li>
                            <li><strong>Ctrl/Cmd + C</strong> - Copy generated code or colors</li>
                            <li><strong>1-3</strong> - Switch between output formats (CSS tab only)</li>
                            <li><strong>Space/Enter</strong> - Toggle inspection (when button focused)</li>
                        </ul>
                    </div>
                    
                    <div class="help-section">
                        <h4>Premium Features</h4>
                        <ul>
                            <li><strong>Advanced Code Generation</strong> - Generate LESS and SASS</li>
                        </ul>
                    </div>
                    
                    <div class="help-section">
                        <h4>Troubleshooting</h4>
                        <ul>
                            <li>If inspection doesn't work, try refreshing the page</li>
                            <li>Some pages (like Chrome settings) cannot be inspected</li>
                            <li>Make sure you're on a regular website, not a Chrome internal page</li>
                        </ul>
                    </div>
                </div>
                <div class="modal-actions">
                    <button class="btn btn-primary" id="helpModalClose">Got it!</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    }
    return modal;
}

// Setup event listeners for modal buttons
function setupModalEventListeners() {
    // Premium Modal
    const premiumModalClose = document.getElementById('premiumModalClose');
    const premiumModalCancel = document.getElementById('premiumModalCancel');
    const premiumModalActivate = document.getElementById('premiumModalActivate');
    
    if (premiumModalClose) {
        premiumModalClose.addEventListener('click', hidePremiumModal);
    }
    if (premiumModalCancel) {
        premiumModalCancel.addEventListener('click', hidePremiumModal);
    }
    if (premiumModalActivate) {
        premiumModalActivate.addEventListener('click', activatePremiumToken);
    }
    
    // Premium Status Modal
    const premiumStatusModalClose = document.getElementById('premiumStatusModalClose');
    const premiumStatusClose = document.getElementById('premiumStatusClose');
    const premiumStatusDeactivate = document.getElementById('premiumStatusDeactivate');
    
    if (premiumStatusModalClose) {
        premiumStatusModalClose.addEventListener('click', hidePremiumStatus);
    }
    if (premiumStatusClose) {
        premiumStatusClose.addEventListener('click', hidePremiumStatus);
    }
    if (premiumStatusDeactivate) {
        premiumStatusDeactivate.addEventListener('click', deactivatePremium);
    }
    
    // Help Modal (dynamically created)
    document.addEventListener('click', (e) => {
        if (e.target && (e.target.id === 'helpModalClose' || e.target.id === 'helpModalCloseX')) {
            document.getElementById('helpModal').classList.remove('show');
        }
        
        // Copy Format Modal (dynamically created)
        if (e.target && e.target.id === 'copyFormatModalClose') {
            hideCopyFormatModal();
        }
    });
}

// Generate CSS/Less/Sass code from element data
function generateCode(elementData, format) {
    if (!elementData || !elementData.css) return '';
    
    switch (format) {
        case 'css':
            return generateCSS(elementData);
        case 'less':
            return generateLess(elementData);
        case 'sass':
            return generateSass(elementData);
        default:
            return generateCSS(elementData);
    }
}

// Generate clean, production-ready CSS code
function generateCSS(elementData) {
    const { css, selector, tagName, className } = elementData;
    
    // Filter and optimize properties for single element only
    const filteredCSS = filterRelevantCSSProperties(css);
    
    if (Object.keys(filteredCSS).length === 0) {
        return `/* No significant styles detected for this element */\n.component {\n    /* Add your styles here */\n}`;
    }
    
    // Generate semantic selector
    const semanticSelector = generateSemanticClassName({ tagName, className, selector });
    
    let cssCode = `${semanticSelector} {\n`;
    
    // Property order for clean, readable CSS
    const propertyOrder = [
        // Layout & Positioning
        'display', 'position', 'top', 'right', 'bottom', 'left', 'zIndex',
        'overflow', 'overflowX', 'overflowY',
        
        // Box Model
        'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
        'margin', 'padding',
        
        // Border
        'border', 'borderRadius',
        
        // Background
        'background', 'backgroundColor',
        
        // Typography
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'textAlign',
        
        // Visual Effects
        'boxShadow', 'opacity', 'transform', 'transition',
        
        // Flexbox
        'flexDirection', 'justifyContent', 'alignItems', 'gap',
        
        // Grid
        'gridTemplateColumns', 'gridTemplateRows', 'gap'
    ];
    
    // Add properties in logical order with px to rem conversion
    propertyOrder.forEach(prop => {
        if (filteredCSS[prop]) {
            const cssProperty = camelToKebab(prop);
            const value = convertPxToRem(filteredCSS[prop]);
            cssCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    // Add any remaining properties
    Object.keys(filteredCSS).forEach(prop => {
        if (!propertyOrder.includes(prop)) {
            const cssProperty = camelToKebab(prop);
            const value = convertPxToRem(filteredCSS[prop]);
            cssCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    cssCode += '}';
    
    // Add hover states for interactive elements
    const hoverCSS = generateHoverStates(filteredCSS, semanticSelector);
    if (hoverCSS) {
        cssCode += '\n\n' + hoverCSS;
    }
    
    return cssCode;
}

// Generate Less code with variables
function generateLess(elementData) {
    const { css, selector, tagName, className } = elementData;
    
    // Filter and optimize properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    if (Object.keys(filteredCSS).length === 0) {
        return `/* No significant styles detected for this element */\n.component {\n    /* Add your styles here */\n}`;
    }
    
    // Generate semantic selector
    const semanticSelector = generateSemanticClassName({ tagName, className, selector });
    
    // Extract variables from CSS properties
    const variables = extractLessVariables(filteredCSS);
    
    let lessCode = '';
    
    // Add variables at the top
    if (Object.keys(variables).length > 0) {
        lessCode += '// Variables\n';
        Object.entries(variables).forEach(([varName, value]) => {
            lessCode += `@${varName}: ${convertPxToRem(value)};\n`;
        });
        lessCode += '\n';
    }
    
    // Generate the main selector
    lessCode += `${semanticSelector} {\n`;
    
    // Property order for clean, readable Less
    const propertyOrder = [
        'display', 'position', 'top', 'right', 'bottom', 'left', 'zIndex',
        'overflow', 'overflowX', 'overflowY',
        'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
        'margin', 'padding',
        'border', 'borderRadius',
        'background', 'backgroundColor',
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'textAlign',
        'boxShadow', 'opacity', 'transform', 'transition',
        'flexDirection', 'justifyContent', 'alignItems', 'gap',
        'gridTemplateColumns', 'gridTemplateRows'
    ];
    
    // Add properties using variables where applicable
    propertyOrder.forEach(prop => {
        if (filteredCSS[prop]) {
            const cssProperty = camelToKebab(prop);
            const varName = getVariableName(prop);
            let value = variables[varName] ? `@${varName}` : convertPxToRem(filteredCSS[prop]);
            
            // Special handling for padding to ensure "0" is appended
            if (prop === 'padding' && variables['section-padding'] && !value.includes(' ')) {
                value = `@section-padding 0`;
            }
            
            lessCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    // Add any remaining properties
    Object.keys(filteredCSS).forEach(prop => {
        if (!propertyOrder.includes(prop)) {
            const cssProperty = camelToKebab(prop);
            const varName = getVariableName(prop);
            let value = variables[varName] ? `@${varName}` : convertPxToRem(filteredCSS[prop]);
            
            // Special handling for padding to ensure "0" is appended
            if (prop === 'padding' && variables['section-padding'] && !value.includes(' ')) {
                value = `@section-padding 0`;
            }
            
            lessCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    // Add hover state using Less nesting
    const interactiveElements = ['button', 'a', 'input'];
    const isInteractive = interactiveElements.some(el => tagName === el || semanticSelector.includes(el));
    
    if (isInteractive || filteredCSS.backgroundColor || filteredCSS.boxShadow) {
        lessCode += '\n    &:hover {\n';
        if (filteredCSS.backgroundColor) {
            lessCode += '        opacity: 0.9;\n';
        }
        lessCode += '        transform: translateY(-1px);\n';
        lessCode += '    }\n';
    }
    
    lessCode += '}';
    
    return lessCode;
}

// Generate Sass code with variables
function generateSass(elementData) {
    const { css, selector, tagName, className } = elementData;
    
    // Filter and optimize properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    if (Object.keys(filteredCSS).length === 0) {
        return `/* No significant styles detected for this element */\n.component {\n    /* Add your styles here */\n}`;
    }
    
    // Generate semantic selector
    const semanticSelector = generateSemanticClassName({ tagName, className, selector });
    
    // Extract variables from CSS properties
    const variables = extractSassVariables(filteredCSS);
    
    let sassCode = '';
    
    // Add variables at the top
    if (Object.keys(variables).length > 0) {
        sassCode += '// Variables\n';
        Object.entries(variables).forEach(([varName, value]) => {
            sassCode += `$${varName}: ${convertPxToRem(value)};\n`;
        });
        sassCode += '\n';
    }
    
    // Generate the main selector
    sassCode += `${semanticSelector} {\n`;
    
    // Property order for clean, readable Sass
    const propertyOrder = [
        'display', 'position', 'top', 'right', 'bottom', 'left', 'zIndex',
        'overflow', 'overflowX', 'overflowY',
        'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
        'margin', 'padding',
        'border', 'borderRadius',
        'background', 'backgroundColor',
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'textAlign',
        'boxShadow', 'opacity', 'transform', 'transition',
        'flexDirection', 'justifyContent', 'alignItems', 'gap',
        'gridTemplateColumns', 'gridTemplateRows'
    ];
    
    // Add properties using variables where applicable
    propertyOrder.forEach(prop => {
        if (filteredCSS[prop]) {
            const cssProperty = camelToKebab(prop);
            const varName = getVariableName(prop);
            let value = variables[varName] ? `$${varName}` : convertPxToRem(filteredCSS[prop]);
            
            // Special handling for padding to ensure "0" is appended
            if (prop === 'padding' && variables['section-padding'] && !value.includes(' ')) {
                value = `$section-padding 0`;
            }
            
            sassCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    // Add any remaining properties
    Object.keys(filteredCSS).forEach(prop => {
        if (!propertyOrder.includes(prop)) {
            const cssProperty = camelToKebab(prop);
            const varName = getVariableName(prop);
            let value = variables[varName] ? `$${varName}` : convertPxToRem(filteredCSS[prop]);
            
            // Special handling for padding to ensure "0" is appended
            if (prop === 'padding' && variables['section-padding'] && !value.includes(' ')) {
                value = `$section-padding 0`;
            }
            
            sassCode += `    ${cssProperty}: ${value};\n`;
        }
    });
    
    // Add hover state using Sass nesting
    const interactiveElements = ['button', 'a', 'input'];
    const isInteractive = interactiveElements.some(el => tagName === el || semanticSelector.includes(el));
    
    if (isInteractive || filteredCSS.backgroundColor || filteredCSS.boxShadow) {
        sassCode += '\n    &:hover {\n';
        if (filteredCSS.backgroundColor) {
            sassCode += '        opacity: 0.9;\n';
        }
        sassCode += '        transform: translateY(-1px);\n';
        sassCode += '    }\n';
    }
    
    // Add responsive breakpoints for hero sections
    if (semanticSelector.includes('hero') || semanticSelector.includes('section')) {
        sassCode += '\n    @media (max-width: 768px) {\n';
        if (filteredCSS.padding) {
            const mobilePadding = convertToMobilePadding(filteredCSS.padding);
            sassCode += `        padding: ${mobilePadding};\n`;
        }
        // Only add font-size if it's significantly different from desktop
        if (filteredCSS.fontSize) {
            const mobileFontSize = convertToMobileFontSize(filteredCSS.fontSize);
            if (mobileFontSize !== filteredCSS.fontSize) {
                sassCode += `        font-size: ${mobileFontSize};\n`;
            }
        }
        sassCode += '    }\n';
    }
    
    sassCode += '}';
    
    return sassCode;
}

// Helper function to convert px values to rem
function convertPxToRem(value, baseSize = 16) {
    if (typeof value !== 'string') return value;
    
    // Handle multiple values (e.g., "10px 20px")
    const parts = value.split(' ');
    const convertedParts = parts.map(part => {
        const pxMatch = part.match(/^(\d+(?:\.\d+)?)px$/);
        if (pxMatch) {
            const px = parseFloat(pxMatch[1]);
            const rem = px / baseSize;
            return rem === 1 ? '1rem' : `${rem.toFixed(3).replace(/\.?0+$/, '')}rem`;
        }
        return part;
    });
    
    return convertedParts.join(' ');
}

// Convert padding for mobile responsiveness
function convertToMobilePadding(padding) {
    if (!padding) return padding;
    
    // Convert large padding values to smaller mobile values
    return padding.replace(/(\d+(?:\.\d+)?)rem/g, (match, value) => {
        const num = parseFloat(value);
        // For hero sections, reduce large padding significantly for mobile
        const mobileValue = num >= 7 ? 4 : (num > 4 ? Math.max(2, num * 0.6) : num);
        return `${Math.round(mobileValue)}rem`;
    });
}

// Convert font size for mobile responsiveness
function convertToMobileFontSize(fontSize) {
    if (!fontSize) return fontSize;
    
    // Only reduce font size if it's significantly different from base
    return fontSize.replace(/(\d+(?:\.\d+)?)rem/g, (match, value) => {
        const num = parseFloat(value);
        // Only change if font size is notably different from 1rem
        if (Math.abs(num - 1) < 0.2) return match; // Don't change if close to 1rem
        const mobileValue = num > 1.2 ? Math.max(1, num * 0.9) : num;
        return `${mobileValue}rem`;
    });
}

// Extract variables for Less generation
function extractLessVariables(css) {
    const variables = {};
    
    // Extract semantic variables based on element context
    if (css.backgroundColor && css.backgroundColor !== 'transparent') {
        const colorName = getSemanticColorName(css.backgroundColor);
        variables[colorName] = css.backgroundColor;
    }
    
    if (css.color && css.color !== 'rgb(0, 0, 0)') {
        variables['text-color-light'] = css.color;
    }
    
    if (css.padding && css.padding !== '0px' && css.padding !== '0') {
        const paddingValue = css.padding.split(' ')[0];
        variables['section-padding'] = paddingValue;
    }
    
    if (css.fontFamily) {
        variables['font-primary'] = css.fontFamily;
    }
    
    if (css.fontSize && css.fontSize !== '16px' && css.fontSize !== '1rem') {
        variables['font-size-base'] = css.fontSize;
    }
    
    if (css.lineHeight && css.lineHeight !== 'normal') {
        variables['line-height-base'] = css.lineHeight;
    }
    
    if (css.borderRadius && css.borderRadius !== '0px' && css.borderRadius !== '0') {
        variables['border-radius'] = css.borderRadius;
    }
    
    return variables;
}

// Extract variables for Sass generation
function extractSassVariables(css) {
    const variables = {};
    
    // Extract semantic variables based on element context
    if (css.backgroundColor && css.backgroundColor !== 'transparent') {
        const colorName = getSemanticColorName(css.backgroundColor);
        variables[colorName] = css.backgroundColor;
    }
    
    if (css.color && css.color !== 'rgb(0, 0, 0)') {
        variables['text-color-light'] = css.color;
    }
    
    if (css.padding && css.padding !== '0px' && css.padding !== '0') {
        const paddingValue = css.padding.split(' ')[0];
        variables['section-padding'] = paddingValue;
    }
    
    if (css.fontFamily) {
        variables['font-primary'] = css.fontFamily;
    }
    
    if (css.fontSize && css.fontSize !== '16px' && css.fontSize !== '1rem') {
        variables['font-size-base'] = css.fontSize;
    }
    
    if (css.lineHeight && css.lineHeight !== 'normal') {
        variables['line-height-base'] = css.lineHeight;
    }
    
    if (css.borderRadius && css.borderRadius !== '0px' && css.borderRadius !== '0') {
        variables['border-radius'] = css.borderRadius;
    }
    
    return variables;
}

// Get variable name for a CSS property
function getVariableName(property) {
    const variableMap = {
        'backgroundColor': 'primary-blue',
        'color': 'text-color-light',
        'borderRadius': 'border-radius',
        'padding': 'section-padding',
        'margin': 'margin',
        'fontSize': 'font-size-base',
        'fontFamily': 'font-primary',
        'lineHeight': 'line-height-base'
    };
    
    return variableMap[property] || null;
}

// Get semantic color name based on color value
function getSemanticColorName(color) {
    // Convert common colors to semantic names
    if (color.includes('#002bff') || color.includes('rgb(0, 43, 255)')) {
        return 'primary-blue';
    }
    if (color.includes('#ffffff') || color.includes('rgb(255, 255, 255)')) {
        return 'white';
    }
    if (color.includes('#000000') || color.includes('rgb(0, 0, 0)')) {
        return 'black';
    }
    if (color.includes('red')) {
        return 'primary-red';
    }
    if (color.includes('green')) {
        return 'primary-green';
    }
    
    // Default to primary color
    return 'primary-color';
}

// Update syntax highlighting for new formats
function applySyntaxHighlighting(code, format) {
    switch (format) {
        case 'css':
            return highlightCSS(code);
        case 'less':
            return highlightLess(code);
        case 'sass':
            return highlightSass(code);
        default:
            return escapeHtml(code);
    }
}

// Highlight Less code with variables and nesting
function highlightLess(code) {
    return code
        .replace(/\/\/.*$/gm, '<span class="comment">$&</span>') // Line comments
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Block comments
        .replace(/@([a-zA-Z0-9_-]+)/g, '<span class="variable">@$1</span>') // Less variables
        .replace(/([.#][a-zA-Z0-9_-]+)/g, '<span class="selector">$1</span>') // Selectors
        .replace(/([a-zA-Z-]+)\s*:/g, '<span class="property">$1</span>:') // Properties
        .replace(/:\s*([^;\n}]+)/g, ': <span class="value">$1</span>') // Values
        .replace(/(#[0-9a-fA-F]{3,6})/g, '<span class="color">$1</span>') // Hex colors
        .replace(/(rgb\([^)]+\))/g, '<span class="color">$1</span>') // RGB colors
        .replace(/(rgba\([^)]+\))/g, '<span class="color">$1</span>') // RGBA colors
        .replace(/([0-9]+(?:\.[0-9]+)?)(px|em|rem|%|vh|vw|s|ms)/g, '<span class="number">$1</span><span class="unit">$2</span>') // Numbers and units
        .replace(/(&:hover|&:focus|&:active)/g, '<span class="pseudo">$1</span>'); // Pseudo selectors
}

// Highlight Sass code with variables and nesting
function highlightSass(code) {
    return code
        .replace(/\/\/.*$/gm, '<span class="comment">$&</span>') // Line comments
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Block comments
        .replace(/\$([a-zA-Z0-9_-]+)/g, '<span class="variable">$$1</span>') // Sass variables
        .replace(/([.#][a-zA-Z0-9_-]+)/g, '<span class="selector">$1</span>') // Selectors
        .replace(/([a-zA-Z-]+)\s*:/g, '<span class="property">$1</span>:') // Properties
        .replace(/:\s*([^;\n}]+)/g, ': <span class="value">$1</span>') // Values
        .replace(/(#[0-9a-fA-F]{3,6})/g, '<span class="color">$1</span>') // Hex colors
        .replace(/(rgb\([^)]+\))/g, '<span class="color">$1</span>') // RGB colors
        .replace(/(rgba\([^)]+\))/g, '<span class="color">$1</span>') // RGBA colors
        .replace(/([0-9]+(?:\.[0-9]+)?)(px|em|rem|%|vh|vw|s|ms)/g, '<span class="number">$1</span><span class="unit">$2</span>') // Numbers and units
        .replace(/(&:hover|&:focus|&:active)/g, '<span class="pseudo">$1</span>'); // Pseudo selectors
}

// Escape HTML for safe display
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Display code with syntax highlighting
function displayHighlightedCode(code, format) {
    const highlightedCode = applySyntaxHighlighting(code, format);
    codePreview.innerHTML = highlightedCode;
    
    // Add format indicator to code preview
    codePreview.setAttribute('data-format', format);
    
    // Add highlight animation
    codePreview.classList.add('highlight-update');
    setTimeout(() => {
        codePreview.classList.remove('highlight-update');
    }, 600);
}

// Highlight CSS code
function highlightCSS(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Comments
        .replace(/([.#][a-zA-Z0-9_-]+)/g, '<span class="selector">$1</span>') // Selectors
        .replace(/([a-zA-Z-]+)\s*:/g, '<span class="property">$1</span>:') // Properties
        .replace(/:\s*([^;\n}]+)/g, ': <span class="value">$1</span>') // Values
        .replace(/(#[0-9a-fA-F]{3,6})/g, '<span class="color">$1</span>') // Hex colors
        .replace(/(rgb\([^)]+\))/g, '<span class="color">$1</span>') // RGB colors
        .replace(/(rgba\([^)]+\))/g, '<span class="color">$1</span>') // RGBA colors
        .replace(/([0-9]+(?:\.[0-9]+)?)(px|em|rem|%|vh|vw|s|ms)/g, '<span class="number">$1</span><span class="unit">$2</span>') // Numbers and units
        .replace(/(&:hover|&:focus|&:active)/g, '<span class="pseudo">$1</span>'); // Pseudo selectors
}

// Convert camelCase to kebab-case
function camelToKebab(str) {
    return str.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase();
}

// Generate semantic class names with premium minified class replacement
function generateSemanticClassName(element) {
    const { tagName, className, id, textContent, selector } = element;
    
    // Use existing meaningful class names
    if (className) {
        const classes = className.split(' ').filter(cls => 
            cls && !cls.match(/^(css-|js-|wp-|elementor-|vc_)/) // Filter out framework classes
        );
        
        if (classes.length > 0) {
            // Premium feature: Replace minified/obfuscated class names with semantic ones
            if (isPremium) {
                const semanticClass = replaceMinifiedClassName(classes[0], element);
                if (semanticClass) {
                    return `.${semanticClass}`;
                }
            }
            
            // Use the most semantic class for free tier
            const semanticClass = classes.find(cls => 
                /^(hero|card|button|nav|header|footer|section|container|wrapper|content|main|sidebar|panel|component|feature|testimonial|cta|banner)/.test(cls)
            ) || classes[0];
            
            // Convert to more semantic name if needed
            if (semanticClass === 'section') {
                return '.hero-section';
            }
            
            return `.${semanticClass}`;
        }
    }
    
    // Use ID if available and semantic
    if (id && !id.match(/^(wp-|elementor-|vc_)/)) {
        return `#${id}`;
    }
    
    // Analyze content and context for better semantic naming
    const contextualName = getContextualClassName(tagName, textContent, selector);
    if (contextualName) {
        return `.${contextualName}`;
    }
    
    // Fallback to tag-based semantic names
    const tagMap = {
        'section': 'hero-section',
        'header': 'page-header', 
        'nav': 'navigation',
        'main': 'main-content',
        'aside': 'sidebar',
        'footer': 'page-footer',
        'article': 'content-article',
        'div': 'hero-section', // Default div to hero-section for better semantics
        'span': 'text-element',
        'p': 'paragraph',
        'h1': 'main-heading',
        'h2': 'section-heading',
        'h3': 'subsection-heading',
        'button': 'action-button',
        'a': 'link',
        'img': 'image',
        'form': 'contact-form',
        'input': 'form-input',
        'textarea': 'form-textarea'
    };
    
    return `.${tagMap[tagName] || 'component'}`;
}

// Premium feature: Replace minified/obfuscated class names with semantic ones
function replaceMinifiedClassName(className, element) {
    if (!className || !isPremium) return null;
    
    // Detect minified/obfuscated class patterns
    const isMinified = detectMinifiedClassName(className);
    if (!isMinified) return null;
    
    // Generate semantic name based on element context
    const semanticName = generateSemanticNameFromContext(element);
    return semanticName;
}

// Detect if a class name is minified/obfuscated
function detectMinifiedClassName(className) {
    // Common minified class patterns
    const minifiedPatterns = [
        /^[a-z]{1,2}\d+[a-z]*$/i,           // s6JM6d, a1b2c3, x9Y
        /^[A-Z]{1,3}[a-z0-9]{2,6}$/,        // AbC123, XyZ45a
        /^[a-z0-9]{6,12}$/,                 // abc123def, x1y2z3a4
        /^_[a-zA-Z0-9]{3,8}$/,              // _abc123, _XyZ45
        /^[a-z]+_[a-z0-9]+_[a-z0-9]+$/,     // css_abc_123
        /^[a-zA-Z]{1,3}[0-9]{2,6}[a-zA-Z]*$/, // s6JM6d, Ab123Cd
        /^[a-z]{2,4}-[a-z0-9]{2,6}$/,       // ab-123cd, xyz-45ef
        /^sc-[a-zA-Z0-9]{6,12}$/,           // styled-components: sc-abc123
        /^css-[a-zA-Z0-9]{6,12}$/,          // CSS modules: css-abc123
        /^[a-f0-9]{6,12}$/,                 // hash-based: abc123def456
    ];
    
    return minifiedPatterns.some(pattern => pattern.test(className));
}

// Generate semantic class name based on element context, role, and position
function generateSemanticNameFromContext(element) {
    const { tagName, textContent, css, selector } = element;
    
    // Analyze element role and styling to determine semantic name
    const role = analyzeElementRole(element);
    const position = analyzeElementPosition(element);
    const content = analyzeElementContent(element);
    
    // Priority order: content-based > role-based > position-based > tag-based
    if (content) return content;
    if (role) return role;
    if (position) return position;
    
    // Fallback to enhanced tag-based naming
    return getEnhancedTagBasedName(tagName, css);
}

// Analyze element role based on styling and attributes
function analyzeElementRole(element) {
    const { css, tagName, textContent } = element;
    
    // Navigation elements
    if (tagName === 'nav' || (css.display === 'flex' && css.justifyContent)) {
        return 'navigation-menu';
    }
    
    // Button-like elements
    if (tagName === 'button' || (css.cursor === 'pointer' && css.padding)) {
        if (textContent && textContent.toLowerCase().includes('submit')) return 'submit-button';
        if (textContent && textContent.toLowerCase().includes('cancel')) return 'cancel-button';
        if (css.backgroundColor && css.borderRadius) return 'action-button';
        return 'interactive-button';
    }
    
    // Card-like components
    if (css.boxShadow && css.borderRadius && css.padding) {
        return 'content-card';
    }
    
    // Panel/container elements
    if (css.backgroundColor && css.padding && (css.width || css.minWidth)) {
        return 'content-panel';
    }
    
    // Modal/overlay elements
    if (css.position === 'fixed' && css.zIndex && parseInt(css.zIndex) > 100) {
        return 'modal-overlay';
    }
    
    // Sidebar elements
    if ((css.position === 'fixed' || css.position === 'absolute') && 
        (css.left === '0px' || css.right === '0px') && css.height) {
        return 'sidebar-panel';
    }
    
    return null;
}

// Analyze element position and layout context
function analyzeElementPosition(element) {
    const { css, tagName } = element;
    
    // Header area
    if (css.position === 'fixed' && css.top === '0px' && css.width) {
        return 'header-bar';
    }
    
    // Footer area
    if (css.position === 'fixed' && css.bottom === '0px' && css.width) {
        return 'footer-bar';
    }
    
    // Full-width sections
    if (css.width === '100%' || css.width === '100vw') {
        if (css.minHeight === '100vh' || css.height === '100vh') {
            return 'hero-section';
        }
        return 'content-section';
    }
    
    // Centered content
    if (css.margin === 'auto' || css.marginLeft === 'auto') {
        return 'centered-content';
    }
    
    // Flex containers
    if (css.display === 'flex') {
        if (css.flexDirection === 'column') return 'vertical-container';
        if (css.justifyContent === 'space-between') return 'spread-container';
        if (css.justifyContent === 'center') return 'centered-container';
        return 'flex-container';
    }
    
    // Grid containers
    if (css.display === 'grid') {
        return 'grid-container';
    }
    
    return null;
}

// Analyze element content for semantic clues
function analyzeElementContent(element) {
    const { textContent, tagName } = element;
    
    if (!textContent) return null;
    
    const text = textContent.toLowerCase().trim();
    
    // Hero/banner content
    if (text.includes('welcome') || text.includes('hero') || text.includes('banner')) {
        return 'hero-section';
    }
    
    // About section
    if (text.includes('about') || text.includes('who we are') || text.includes('our story')) {
        return 'about-section';
    }
    
    // Services section
    if (text.includes('service') || text.includes('what we do') || text.includes('our work')) {
        return 'services-section';
    }
    
    // Contact section
    if (text.includes('contact') || text.includes('get in touch') || text.includes('reach out')) {
        return 'contact-section';
    }
    
    // Testimonials
    if (text.includes('testimonial') || text.includes('review') || text.includes('what clients say')) {
        return 'testimonials-section';
    }
    
    // Features section
    if (text.includes('feature') || text.includes('benefit') || text.includes('why choose')) {
        return 'features-section';
    }
    
    // Team section
    if (text.includes('team') || text.includes('our people') || text.includes('meet the')) {
        return 'team-section';
    }
    
    // Portfolio/gallery
    if (text.includes('portfolio') || text.includes('gallery') || text.includes('our work')) {
        return 'portfolio-section';
    }
    
    // Call-to-action
    if (text.includes('get started') || text.includes('sign up') || text.includes('learn more')) {
        return 'cta-section';
    }
    
    // Navigation items
    if (text.includes('home') || text.includes('about') || text.includes('contact')) {
        return 'nav-item';
    }
    
    return null;
}

// Enhanced tag-based naming with styling context
function getEnhancedTagBasedName(tagName, css) {
    const baseNames = {
        'div': 'content-wrapper',
        'section': 'content-section',
        'article': 'article-content',
        'aside': 'sidebar-content',
        'header': 'page-header',
        'footer': 'page-footer',
        'main': 'main-content',
        'nav': 'navigation-menu',
        'ul': 'list-container',
        'li': 'list-item',
        'p': 'text-paragraph',
        'span': 'text-element',
        'a': 'link-element',
        'button': 'action-button',
        'input': 'form-input',
        'form': 'form-container',
        'img': 'image-element',
        'h1': 'main-heading',
        'h2': 'section-heading',
        'h3': 'subsection-heading'
    };
    
    let baseName = baseNames[tagName] || 'component';
    
    // Enhance based on styling
    if (css.position === 'fixed') baseName = 'fixed-' + baseName;
    if (css.display === 'flex') baseName = 'flex-' + baseName;
    if (css.display === 'grid') baseName = 'grid-' + baseName;
    
    return baseName;
}

// Get contextual class name based on content and structure
function getContextualClassName(tagName, textContent, selector) {
    // Analyze text content for semantic clues
    if (textContent) {
        const text = textContent.toLowerCase();
        
        if (text.includes('hero') || text.includes('banner') || text.includes('welcome')) {
            return 'hero-section';
        }
        if (text.includes('about') || text.includes('who we are')) {
            return 'about-section';
        }
        if (text.includes('service') || text.includes('what we do')) {
            return 'services-section';
        }
        if (text.includes('contact') || text.includes('get in touch')) {
            return 'contact-section';
        }
        if (text.includes('testimonial') || text.includes('review')) {
            return 'testimonials-section';
        }
    }
    
    // Analyze selector for semantic clues
    if (selector) {
        if (selector.includes('hero') || selector.includes('banner')) {
            return 'hero-section';
        }
        if (selector.includes('card') || selector.includes('item')) {
            return 'card-component';
        }
    }
    
    return null;
}

// Generate enhanced hover states
function generateHoverStates(css, selector) {
    const interactiveElements = ['button', 'a', 'input', '[role="button"]'];
    const isInteractive = interactiveElements.some(el => selector.includes(el));
    
    if (!isInteractive && !css.backgroundColor && !css.boxShadow) return null;
    
    const hoverEffects = [];
    
    // Add appropriate hover effects based on element properties
    if (css.backgroundColor && css.backgroundColor !== 'transparent') {
        hoverEffects.push('opacity: 0.9');
    }
    
    // Always add transform for interactive elements
    hoverEffects.push('transform: translateY(-1px)');
    
    if (hoverEffects.length === 0) return null;
    
    const transition = css.transition ? '' : `${selector} {\n    transition: all 0.3s ease;\n}\n\n`;
    const hover = `${selector}:hover {\n${hoverEffects.map(effect => `    ${effect};`).join('\n')}\n}`;
    
    return transition + hover;
}

// Remove all remaining framework generation - this function will be deleted
function generateTailwindContainer(elementData, depth = 0) {
    const { css, tagName, textContent, children } = elementData;
    const indent = '  '.repeat(depth);
    
    // Filter relevant CSS properties first
    const filteredCSS = filterRelevantCSSProperties(css);
    const classes = [];
    
    // Convert CSS properties to Tailwind classes
    Object.keys(filteredCSS).forEach(prop => {
        const value = filteredCSS[prop];
        const tailwindClass = convertCSSToTailwind(prop, value);
        if (tailwindClass) {
            if (Array.isArray(tailwindClass)) {
                classes.push(...tailwindClass);
            } else {
                classes.push(tailwindClass);
            }
        }
    });
    
    // Remove duplicates and sort classes logically
    const uniqueClasses = [...new Set(classes)];
    const sortedClasses = sortTailwindClasses(uniqueClasses);
    
    const classString = sortedClasses.join(' ');
    
    let html = `${indent}<${tagName}${classString ? ` class="${classString}"` : ''}>`;
    
    // Add direct text content if exists (for mixed content elements)
    const directText = getDirectTextContent(textContent, children);
    if (directText) {
        html += `\n${indent}  ${directText}`;
    }
    
    // Process children
    if (children && children.length > 0) {
        children.forEach(child => {
            html += '\n';
            if (child.children && child.children.length > 0) {
                html += generateTailwindContainer(child, depth + 1);
            } else {
                html += `${indent}  ${generateTailwindSingle(child)}`;
            }
        });
        html += `\n${indent}`;
    }
    
    html += `</${tagName}>`;
    
    return html;
}

// Generate Bootstrap classes (full section with children)
function generateBootstrap(elementData) {
    if (elementData.isContainer && elementData.children) {
        return generateBootstrapFullSection(elementData);
    } else {
        return generateBootstrapFullSection(elementData);
    }
}

// Generate full Bootstrap section with semantic structure
function generateBootstrapFullSection(elementData) {
    const { css, tagName, textContent, children } = elementData;
    
    // Filter and optimize CSS properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    // Generate semantic container classes
    const containerClasses = generateBootstrapContainerClasses(filteredCSS);
    
    let html = `<section class="${containerClasses}">`;
    html += '\n  <div class="container">';
    
    const hasChildren = children && children.length > 0;
    
    if (hasChildren) {
        // Determine Bootstrap grid layout
        const rowClasses = generateBootstrapRowClasses(children.length);
        html += `\n    <div class="${rowClasses}">`;
        
        // Generate child columns
        children.forEach((child, index) => {
            const colClasses = generateBootstrapColClasses(children.length, index);
            const childClasses = generateBootstrapChildClasses(child.css);
            const childContent = child.textContent?.trim() || `Content ${index + 1}`;
            
            html += `\n      <div class="${colClasses}">`;
            if (childClasses) {
                html += `\n        <div class="${childClasses}">${childContent}</div>`;
            } else {
                html += `\n        ${childContent}`;
            }
            html += '\n      </div>';
        });
        
        html += '\n    </div>';
    } else {
        const content = textContent?.trim() || 'Your content here';
        html += `\n    <div class="text-center">${content}</div>`;
    }
    
    html += '\n  </div>';
    html += '\n</section>';
    
    return html;
}

// Generate Bootstrap container classes from CSS
function generateBootstrapContainerClasses(css) {
    const classes = [];
    
    // Background
    if (css.backgroundColor) {
        classes.push(convertBackgroundColorToBootstrap(css.backgroundColor) || 'bg-light');
    }
    
    // Text color
    if (css.color) {
        classes.push(convertTextColorToBootstrap(css.color) || 'text-dark');
    }
    
    // Padding
    if (css.padding || css.paddingTop || css.paddingBottom) {
        const padding = css.padding || css.paddingTop || css.paddingBottom;
        const px = parseInt(padding);
        if (px >= 64) classes.push('py-5');
        else if (px >= 32) classes.push('py-4');
        else classes.push('py-3');
    } else {
        classes.push('py-5'); // Default section padding
    }
    
    return classes.join(' ');
}

// Generate Bootstrap row classes
function generateBootstrapRowClasses(childCount) {
    const classes = ['row'];
    
    if (childCount === 2) {
        classes.push('align-items-center');
    } else if (childCount >= 3) {
        classes.push('g-4'); // Gap between columns
    }
    
    return classes.join(' ');
}

// Generate Bootstrap column classes
function generateBootstrapColClasses(totalChildren, index) {
    if (totalChildren === 1) return 'col-12';
    if (totalChildren === 2) return 'col-md-6';
    if (totalChildren === 3) return 'col-md-4';
    if (totalChildren === 4) return 'col-md-6 col-lg-3';
    return 'col-md-6 col-lg-4';
}

// Generate Bootstrap classes for child elements
function generateBootstrapChildClasses(css) {
    const classes = [];
    
    // Background
    if (css.backgroundColor && css.backgroundColor !== 'transparent') {
        classes.push('bg-white', 'rounded', 'p-4', 'shadow-sm');
    }
    
    // Text alignment
    if (css.textAlign) {
        const alignClass = convertCSSToBootstrap('textAlign', css.textAlign);
        if (alignClass) classes.push(alignClass);
    }
    
    // Font weight
    if (css.fontWeight && css.fontWeight !== '400') {
        const weightClass = convertCSSToBootstrap('fontWeight', css.fontWeight);
        if (weightClass) classes.push(weightClass);
    }
    
    return classes.join(' ');
}

// Convert background color to Bootstrap class
function convertBackgroundColorToBootstrap(color) {
    const colorMap = {
        'rgb(255, 255, 255)': 'bg-white',
        'rgb(0, 0, 0)': 'bg-dark',
        'rgb(248, 249, 250)': 'bg-light',
        'rgb(233, 236, 239)': 'bg-secondary',
        'rgb(220, 53, 69)': 'bg-danger',
        'rgb(25, 135, 84)': 'bg-success',
        'rgb(13, 110, 253)': 'bg-primary',
        'rgb(102, 16, 242)': 'bg-primary',
        'rgb(255, 193, 7)': 'bg-warning',
        'rgb(13, 202, 240)': 'bg-info'
    };
    
    const normalized = color.replace(/\s/g, '');
    return colorMap[normalized] || null;
}

// Convert text color to Bootstrap class
function convertTextColorToBootstrap(color) {
    const colorMap = {
        'rgb(255, 255, 255)': 'text-white',
        'rgb(0, 0, 0)': 'text-dark',
        'rgb(33, 37, 41)': 'text-dark',
        'rgb(108, 117, 125)': 'text-muted',
        'rgb(220, 53, 69)': 'text-danger',
        'rgb(25, 135, 84)': 'text-success',
        'rgb(13, 110, 253)': 'text-primary',
        'rgb(255, 193, 7)': 'text-warning',
        'rgb(13, 202, 240)': 'text-info'
    };
    
    const normalized = color.replace(/\s/g, '');
    return colorMap[normalized] || null;
}

function generateBootstrapContainer(elementData, depth = 0) {
    const { css, tagName, textContent, children } = elementData;
    const indent = '  '.repeat(depth);
    
    // Filter relevant CSS properties first
    const filteredCSS = filterRelevantCSSProperties(css);
    const classes = [];
    
    // Convert CSS properties to Bootstrap classes
    Object.keys(filteredCSS).forEach(prop => {
        const value = filteredCSS[prop];
        const bootstrapClass = convertCSSToBootstrap(prop, value);
        if (bootstrapClass) {
            if (Array.isArray(bootstrapClass)) {
                classes.push(...bootstrapClass);
            } else {
                classes.push(bootstrapClass);
            }
        }
    });
    
    // Remove duplicates and sort classes logically
    const uniqueClasses = [...new Set(classes)];
    const sortedClasses = sortBootstrapClasses(uniqueClasses);
    
    const classString = sortedClasses.join(' ');
    
    let html = `${indent}<${tagName}${classString ? ` class="${classString}"` : ''}>`;
    
    // Add direct text content if exists (for mixed content elements)
    const directText = getDirectTextContent(textContent, children);
    if (directText) {
        html += `\n${indent}  ${directText}`;
    }
    
    // Process children
    if (children && children.length > 0) {
        children.forEach(child => {
            html += '\n';
            if (child.children && child.children.length > 0) {
                html += generateBootstrapContainer(child, depth + 1);
            } else {
                html += `${indent}  ${generateBootstrapSingle(child)}`;
            }
        });
        html += `\n${indent}`;
    }
    
    html += `</${tagName}>`;
    
    return html;
}

// Helper function to get direct text content (excluding child element text)
function getDirectTextContent(textContent, children) {
    if (!textContent || !textContent.trim()) return '';
    
    // If no children, return the text content
    if (!children || children.length === 0) {
        return textContent.trim();
    }
    
    // For elements with children, try to extract only direct text nodes
    // This is a simplified approach - in practice, this would need more sophisticated parsing
    const childTexts = children.map(child => child.textContent || '').join('');
    const directText = textContent.replace(childTexts, '').trim();
    
    return directText.length > 0 ? directText : '';
}

// Generate React component code (single element only)
function generateReact(elementData) {
    return generateReactSingle(elementData);
}

function generateReactSingle(elementData) {
    const { css, tagName, className, selector } = elementData;
    
    // Filter and optimize CSS properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    if (Object.keys(filteredCSS).length === 0) {
        return generateBasicReactComponent(tagName, className);
    }
    
    // Generate semantic component name
    const componentName = generateReactComponentName(selector, className, tagName);
    
    // Generate clean styled-components CSS
    const styledCSS = generateStyledComponentsCSS(filteredCSS);
    
    // Generate the complete single-element component
    return `import React from 'react';
import styled from 'styled-components';

const Styled${componentName} = styled.${tagName}\`
${styledCSS}
\`;

export const ${componentName} = ({ children, ...props }) => {
  return (
    <Styled${componentName} {...props}>
      {children}
    </Styled${componentName}>
  );
};

export default ${componentName};`;
}

function generateReactContainer(elementData) {
    const { css, tagName, className, selector, children, textContent } = elementData;
    
    // Generate component name from selector or use default
    const componentName = generateReactComponentName(selector, className, tagName);
    
    // Filter relevant CSS properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    // Generate styled-components CSS for the container
    const containerStyledCSS = generateStyledComponentsCSS(filteredCSS);
    
    // Generate child components
    const childComponents = [];
    const childJSX = [];
    
    if (children && children.length > 0) {
        children.forEach((child, index) => {
            const childComponentName = generateReactComponentName(
                child.selector, 
                child.className, 
                child.tagName
            ) + (index > 0 ? index + 1 : '');
            
            if (child.children && child.children.length > 0) {
                // Recursive container
                const childComponent = generateReactContainer(child);
                childComponents.push(childComponent);
                childJSX.push(`      <${childComponentName} />`);
            } else {
                // Single child element
                const childFilteredCSS = filterRelevantCSSProperties(child.css);
                if (Object.keys(childFilteredCSS).length > 0) {
                    const childStyledCSS = generateStyledComponentsCSS(childFilteredCSS);
                    const childStyledComponent = `const Styled${childComponentName} = styled.${child.tagName}\`
${childStyledCSS}
\`;`;
                    childComponents.push(childStyledComponent);
                    
                    const content = child.textContent && child.textContent.trim() ? 
                        child.textContent.trim() : 'Content';
                    childJSX.push(`      <Styled${childComponentName}>${content}</Styled${childComponentName}>`);
                } else {
                    const content = child.textContent && child.textContent.trim() ? 
                        child.textContent.trim() : 'Content';
                    childJSX.push(`      <${child.tagName}>${content}</${child.tagName}>`);
                }
            }
        });
    }
    
    // Generate the complete component with children
    const imports = [
        "import React from 'react';",
        "import styled from 'styled-components';"
    ];
    
    const styledContainer = `const Styled${componentName} = styled.${tagName}\`
${containerStyledCSS}
\`;`;
    
    const directText = getDirectTextContent(textContent, children);
    const jsxContent = directText ? `\n      ${directText}` : '';
    
    const component = `export const ${componentName}: React.FC = () => {
  return (
    <Styled${componentName}>${jsxContent}
${childJSX.join('\n')}
    </Styled${componentName}>
  );
};

export default ${componentName};`;
    
    return [
        ...imports,
        '',
        styledContainer,
        '',
        ...childComponents,
        '',
        component
    ].join('\n');
}

// Generate Vue component code (single element only)
function generateVue(elementData) {
    return generateVueSingle(elementData);
}

function generateVueSingle(elementData) {
    const { css, tagName, className, selector } = elementData;
    
    // Filter and optimize CSS properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    if (Object.keys(filteredCSS).length === 0) {
        return generateBasicVueComponent(tagName, className);
    }
    
    // Generate semantic component name
    const componentName = generateVueComponentName(selector, className, tagName);
    
    // Generate clean scoped CSS
    const scopedCSS = generateVueScopedCSS(filteredCSS);
    
    // Generate the complete single-element Vue SFC
    return `<template>
  <${tagName} class="component">
    <slot />
  </${tagName}>
</template>

<script>
export default {
  name: '${componentName}'
}
</script>

<style scoped>
.component {
${scopedCSS}
}
</style>`;
}

function generateVueContainer(elementData) {
    const { css, tagName, className, selector, children, textContent } = elementData;
    
    // Generate component name from selector or use default
    const componentName = generateVueComponentName(selector, className, tagName);
    
    // Filter relevant CSS properties
    const filteredCSS = filterRelevantCSSProperties(css);
    
    // Generate scoped CSS for the container
    const containerScopedCSS = generateVueScopedCSS(filteredCSS);
    
    // Generate child template and styles
    const childStyles = [];
    const childTemplate = [];
    
    if (children && children.length > 0) {
        children.forEach((child, index) => {
            const childClass = `child-${index + 1}`;
            
            if (child.children && child.children.length > 0) {
                // Recursive container - generate as separate component
                const childComponent = generateVueContainer(child);
                // For now, inline the child template (could be extracted to separate components)
                const childFilteredCSS = filterRelevantCSSProperties(child.css);
                if (Object.keys(childFilteredCSS).length > 0) {
                    const childScopedCSS = generateVueScopedCSS(childFilteredCSS);
                    childStyles.push(`.${childClass} {\n${childScopedCSS}\n}`);
                }
                
                const childContent = generateVueChildTemplate(child, childClass, 1);
                childTemplate.push(childContent);
            } else {
                // Single child element
                const childFilteredCSS = filterRelevantCSSProperties(child.css);
                if (Object.keys(childFilteredCSS).length > 0) {
                    const childScopedCSS = generateVueScopedCSS(childFilteredCSS);
                    childStyles.push(`.${childClass} {\n${childScopedCSS}\n}`);
                }
                
                const content = child.textContent && child.textContent.trim() ? 
                    child.textContent.trim() : 'Content';
                childTemplate.push(`    <${child.tagName} class="${childClass}">${content}</${child.tagName}>`);
            }
        });
    }
    
    // Generate the complete Vue SFC with children
    const directText = getDirectTextContent(textContent, children);
    const templateContent = directText ? `\n    ${directText}` : '';
    
    const template = `<template>
  <${tagName} class="container">${templateContent}
${childTemplate.join('\n')}
  </${tagName}>
</template>`;
    
    const script = `<script>
export default {
  name: '${componentName}',
}
</script>`;
    
    const allStyles = [
        `.container {\n${containerScopedCSS}\n}`,
        ...childStyles
    ].join('\n\n');
    
    const style = `<style scoped>
${allStyles}
</style>`;
    
    return [template, script, style].join('\n\n');
}

function generateVueChildTemplate(child, className, depth = 0) {
    const indent = '  '.repeat(depth + 2);
    
    if (child.children && child.children.length > 0) {
        let template = `${indent}<${child.tagName} class="${className}">`;
        
        const directText = getDirectTextContent(child.textContent, child.children);
        if (directText) {
            template += `\n${indent}  ${directText}`;
        }
        
        child.children.forEach((grandchild, index) => {
            const grandchildClass = `${className}-child-${index + 1}`;
            template += '\n' + generateVueChildTemplate(grandchild, grandchildClass, depth + 1);
        });
        
        template += `\n${indent}</${child.tagName}>`;
        return template;
    } else {
        const content = child.textContent && child.textContent.trim() ? 
            child.textContent.trim() : 'Content';
        return `${indent}<${child.tagName} class="${className}">${content}</${child.tagName}>`;
    }
}

// Comprehensive CSS property filter for production-ready output
function filterRelevantCSSProperties(css) {
    const RELEVANT_PROPERTIES = [
        'display', 'position', 'top', 'right', 'bottom', 'left', 'zIndex',
        'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
        'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
        'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
        'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
        'borderWidth', 'borderStyle', 'borderColor', 'borderRadius',
        'background', 'backgroundColor', 'backgroundImage', 'backgroundSize',
        'backgroundPosition', 'backgroundRepeat',
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle',
        'lineHeight', 'textAlign', 'textDecoration', 'textTransform',
        'letterSpacing', 'wordSpacing',
        'boxShadow', 'textShadow', 'opacity', 'visibility',
        'transform', 'transformOrigin', 'transition', 'animation',
        'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'alignContent',
        'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'order',
        'gridTemplateColumns', 'gridTemplateRows', 'gridGap', 'gap',
        'gridColumn', 'gridRow', 'overflow', 'overflowX', 'overflowY'
    ];

    // Browser noise patterns to ignore
    const NOISE_PATTERNS = [
        /webkit/i, /moz/i, /ms/i, /o-/i,
        /user-select/i, /tap-highlight/i, /font-smoothing/i,
        /appearance/i, /overflow-style/i, /scrollbar/i
    ];

    // Default values that add no visual value
    const DEFAULT_VALUES = {
        'display': ['block', 'inline'],
        'position': ['static'],
        'margin': ['0px', '0'],
        'padding': ['0px', '0'],
        'border': ['none', '0px none', 'medium none', '0rem none'],
        'borderWidth': ['0px', '0', 'medium', '0rem'],
        'borderStyle': ['none'],
        'borderRadius': ['0px', '0', '0rem'],
        'borderColor': [], // Always filter out border-color if no visible border
        'backgroundColor': ['rgba(0, 0, 0, 0)', 'transparent'],
        'background': ['rgba(0, 0, 0, 0) none repeat scroll 0% 0% / auto padding-box border-box', 'none'],
        'color': ['rgb(0, 0, 0)', '#000000'],
        'fontSize': ['16px', '1rem'],
        'fontWeight': ['400', 'normal'],
        'lineHeight': ['normal'],
        'textAlign': ['start', 'left'],
        'textDecoration': ['none'],
        'opacity': ['1'],
        'visibility': ['visible'],
        'overflow': ['visible'],
        'boxShadow': ['none'],
        'transform': ['none'],
        'transition': ['none'],
        'flexDirection': ['row'],
        'gap': ['normal']
    };

    const filtered = {};
    
    Object.keys(css).forEach(prop => {
        const value = css[prop];
        
        // Skip properties not in our relevant list
        if (!RELEVANT_PROPERTIES.includes(prop)) return;
        
        // Skip browser-specific noise
        if (NOISE_PATTERNS.some(pattern => pattern.test(prop))) return;
        
        // Skip default values
        if (DEFAULT_VALUES[prop] && DEFAULT_VALUES[prop].includes(value)) return;
        
        // Always skip border-color - we only want visible borders
        if (prop === 'borderColor') {
            return; // Always skip border-color since we're filtering for clean CSS
        }
        
        // Skip border properties that indicate no border
        if (prop.startsWith('border') && (
            value === 'none' || 
            value === '0px none' || 
            value === '0rem none' ||
            value.includes('0px none') ||
            value.includes('0rem none')
        )) {
            return;
        }
        
        // Skip auto dimensions unless meaningful
        if ((prop.includes('width') || prop.includes('height')) && value === 'auto') {
            // Only include auto if it's explicitly overriding a constraint
            if (!css.maxWidth && !css.maxHeight && !css.minWidth && !css.minHeight) return;
        }
        
        // Skip zero spacing unless it's overriding inherited values
        if ((prop.includes('margin') || prop.includes('padding')) && (value === '0px' || value === '0')) {
            // Only include if it's likely overriding inherited spacing
            const hasSignificantSiblings = Object.keys(css).some(k => 
                k.includes(prop.replace(/Top|Right|Bottom|Left/, '')) && 
                css[k] !== '0px' && css[k] !== '0'
            );
            if (!hasSignificantSiblings) return;
        }
        
        // Clean up background shorthand noise
        if (prop === 'background' && value.includes('padding-box border-box')) {
            const cleanValue = value.replace(/\s*(none\s+)?repeat\s+scroll\s+0%\s+0%\s*\/\s*auto\s+padding-box\s+border-box/g, '').trim();
            if (cleanValue && cleanValue !== 'rgba(0, 0, 0, 0)' && cleanValue !== 'transparent') {
                filtered[prop] = cleanValue;
            }
            return;
        }
        
        // Include meaningful properties
        filtered[prop] = value;
    });
    
    return optimizeProperties(filtered);
}

// Comprehensive property optimizer for clean, production-ready CSS
function optimizeProperties(styles) {
    const optimized = {};
    
    // First pass: consolidate shorthand properties and remove redundancy
    const consolidated = consolidateShorthands(styles);
    
    // Second pass: optimize individual values
    Object.keys(consolidated).forEach(prop => {
        const value = consolidated[prop];
        optimized[prop] = optimizeCSSValue(prop, value);
    });
    
    // Third pass: convert units to relative where appropriate
    const converted = convertToRelativeUnits(optimized);
    
    // Fourth pass: remove redundant properties after consolidation
    return removeRedundantProperties(converted);
}

// Consolidate shorthand properties to remove redundancy
function consolidateShorthands(styles) {
    const consolidated = { ...styles };
    
    // Remove redundant background properties
    if (consolidated.background && consolidated.backgroundColor) {
        // If background is just a color, prefer backgroundColor
        if (consolidated.background === consolidated.backgroundColor) {
            delete consolidated.background;
        } else {
            delete consolidated.backgroundColor;
        }
    }
    
    // Consolidate margin properties
    const margins = {
        top: consolidated.marginTop,
        right: consolidated.marginRight,
        bottom: consolidated.marginBottom,
        left: consolidated.marginLeft
    };
    
    if (Object.values(margins).some(v => v && v !== '0px' && v !== '0')) {
        const marginShorthand = createShorthand(margins);
        if (marginShorthand) {
            consolidated.margin = marginShorthand;
            delete consolidated.marginTop;
            delete consolidated.marginRight;
            delete consolidated.marginBottom;
            delete consolidated.marginLeft;
        }
    }
    
    // Consolidate padding properties
    const paddings = {
        top: consolidated.paddingTop,
        right: consolidated.paddingRight,
        bottom: consolidated.paddingBottom,
        left: consolidated.paddingLeft
    };
    
    if (Object.values(paddings).some(v => v && v !== '0px' && v !== '0')) {
        const paddingShorthand = createShorthand(paddings);
        if (paddingShorthand) {
            consolidated.padding = paddingShorthand;
            delete consolidated.paddingTop;
            delete consolidated.paddingRight;
            delete consolidated.paddingBottom;
            delete consolidated.paddingLeft;
        }
    }
    
    return consolidated;
}

// Create CSS shorthand from individual values
function createShorthand(values) {
    const { top, right, bottom, left } = values;
    
    if (!top || !right || !bottom || !left) return null;
    
    // All sides equal
    if (top === right && right === bottom && bottom === left) {
        return top;
    }
    
    // Vertical and horizontal pairs
    if (top === bottom && left === right) {
        return `${top} ${right}`;
    }
    
    // Three values (top, horizontal, bottom)
    if (left === right) {
        return `${top} ${right} ${bottom}`;
    }
    
    // All different
    return `${top} ${right} ${bottom} ${left}`;
}

// Convert pixel values to relative units where appropriate
function convertToRelativeUnits(styles) {
    const converted = { ...styles };
    
    Object.keys(converted).forEach(prop => {
        const value = converted[prop];
        
        // Convert font sizes to rem
        if (prop === 'fontSize' && value.endsWith('px')) {
            const px = parseInt(value);
            if (px >= 12 && px <= 72) {
                converted[prop] = `${(px / 16).toFixed(2).replace('.00', '')}rem`;
            }
        }
        
        // Convert large padding/margin to rem
        if ((prop.includes('padding') || prop.includes('margin')) && value.includes('px')) {
            const px = parseInt(value);
            if (px >= 32) {
                converted[prop] = value.replace(/\d+px/g, (match) => {
                    const pixelValue = parseInt(match);
                    return `${(pixelValue / 16).toFixed(2).replace('.00', '')}rem`;
                });
            }
        }
        
        // Convert viewport-relative dimensions - use min-height instead of height for full viewport
        if ((prop === 'width' || prop === 'height') && value.endsWith('px')) {
            const px = parseInt(value);
            // Convert very large widths to viewport units
            if (prop === 'width' && px > 1200) {
                converted[prop] = '100vw';
            } else if (prop === 'height' && px > 600) {
                // Use min-height instead of height for better responsive behavior
                delete converted[prop];
                converted['minHeight'] = '100vh';
            }
        }
        
        // Convert 100vh height to min-height
        if (prop === 'height' && value === '100vh') {
            delete converted[prop];
            converted['minHeight'] = '100vh';
        }
    });
    
    return converted;
}

// Remove redundant properties after all optimizations
function removeRedundantProperties(styles) {
    const cleaned = { ...styles };
    
    // Remove unnecessary border properties
    if (cleaned.border === 'none' || cleaned.border === '0px none' || cleaned.border === '0rem none') {
        delete cleaned.border;
    }
    
    // Remove redundant width/height if using viewport units
    if (cleaned.width === '100vw') {
        delete cleaned.width; // Let it be full width naturally
    }
    
    // Fix incomplete transitions
    if (cleaned.transition === 'all') {
        cleaned.transition = 'all 0.3s ease';
    }
    
    // Remove font family quotes issues
    if (cleaned.fontFamily && cleaned.fontFamily.includes("''")) {
        cleaned.fontFamily = cleaned.fontFamily.replace(/''/g, "'");
    }
    
    return cleaned;
}

// Enhanced CSS value optimizer
function optimizeCSSValue(property, value) {
    if (!value) return value;
    
    let optimized = value;
    
    // Remove browser prefixes
    optimized = optimized.replace(/-webkit-|-moz-|-ms-|-o-/g, '');
    
    // Clean up background shorthand noise
    if (property.includes('background')) {
        optimized = cleanBackgroundValue(optimized);
    }
    
    // Simplify colors
    if (property.includes('color') || property.includes('Color')) {
        optimized = simplifyColor(optimized);
    }
    
    // Simplify shadows
    if (property.includes('Shadow')) {
        optimized = simplifyBoxShadow(optimized);
    }
    
    // Simplify font families
    if (property === 'fontFamily') {
        optimized = simplifyFontFamily(optimized);
    }
    
    // Simplify border values
    if (property.includes('border')) {
        optimized = simplifyBorder(optimized);
    }
    
    return optimized;
}

// Clean background property values
function cleanBackgroundValue(value) {
    // Remove verbose background shorthand noise
    return value
        .replace(/\s*none\s+repeat\s+scroll\s+0%?\s+0%?\s*(\/\s*auto)?\s+padding-box\s+border-box/g, '')
        .replace(/\s*repeat\s+scroll\s+0%?\s+0%?/g, '')
        .replace(/\s+padding-box\s+border-box/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

// Simplify border values
function simplifyBorder(value) {
    if (value === 'medium none' || value === '0px none') {
        return 'none';
    }
    
    // Simplify border shorthand
    return value
        .replace(/\s*medium\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Enhanced color simplification
function simplifyColor(color) {
    if (!color || color === 'transparent') return color;
    
    // Convert rgb to hex for better readability
    const rgbMatch = color.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
    if (rgbMatch) {
        const [, r, g, b] = rgbMatch.map(Number);
        
        // Convert to hex
        const hex = '#' + [r, g, b].map(x => {
            const hexValue = x.toString(16).padStart(2, '0');
            return hexValue;
        }).join('');
        
        // Check for shorthand hex (e.g., #ffffff -> #fff)
        if (hex.match(/^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/i)) {
            return '#' + hex[1] + hex[3] + hex[5];
        }
        
        return hex;
    }
    
    // Keep rgba for transparency, but clean up formatting
    const rgbaMatch = color.match(/rgba?\s*\(\s*([^)]+)\s*\)/);
    if (rgbaMatch) {
        const values = rgbaMatch[1].split(',').map(v => v.trim());
        if (values.length === 4) {
            const alpha = parseFloat(values[3]);
            // Convert to rgb if alpha is 1
            if (alpha === 1) {
                return `rgb(${values.slice(0, 3).join(', ')})`;
            }
            // Clean up rgba formatting
            return `rgba(${values.join(', ')})`;
        }
    }
    
    // Clean up existing hex values
    if (color.startsWith('#')) {
        const hex = color.toLowerCase();
        // Convert long hex to short if possible
        if (hex.length === 7 && hex.match(/^#([0-9a-f])\1([0-9a-f])\2([0-9a-f])\3$/)) {
            return '#' + hex[1] + hex[3] + hex[5];
        }
        return hex;
    }
    
    return color;
}

// Enhanced box-shadow simplification
function simplifyBoxShadow(shadow) {
    if (!shadow || shadow === 'none') return 'none';
    
    // Remove transparent shadows
    if (shadow.includes('rgba(0, 0, 0, 0)') || shadow.includes('transparent')) {
        return 'none';
    }
    
    // Clean up shadow formatting
    return shadow
        .replace(/\s+/g, ' ')
        .replace(/rgba\s*\(/g, 'rgba(')
        .replace(/rgb\s*\(/g, 'rgb(')
        .trim();
}

// Enhanced font-family simplification
function simplifyFontFamily(fontFamily) {
    if (!fontFamily) return fontFamily;
    
    // Clean up font stack
    let cleaned = fontFamily
        .replace(/"/g, "'")  // Normalize quotes
        .replace(/\s*,\s*/g, ', ')  // Clean spacing around commas
        .trim();
    
    // Remove quotes from single-word fonts
    cleaned = cleaned.replace(/'([a-zA-Z]+)'/g, '$1');
    
    // Keep quotes for multi-word fonts
    cleaned = cleaned.replace(/\b([A-Z][a-z]+ [A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b/g, "'$1'");
    
    return cleaned;
}

// Generate semantic class names
function generateSemanticClassName(element) {
    const { tagName, className, id, textContent } = element;
    
    // Use existing meaningful class names
    if (className) {
        const classes = className.split(' ').filter(cls => 
            cls && !cls.match(/^(css-|js-|wp-|elementor-|vc_)/) // Filter out framework classes
        );
        
        if (classes.length > 0) {
            // Use the most semantic class
            const semanticClass = classes.find(cls => 
                /^(hero|card|button|nav|header|footer|section|container|wrapper|content|main|sidebar|panel|component|feature|testimonial|cta|banner)/.test(cls)
            ) || classes[0];
            
            return `.${semanticClass}`;
        }
    }
    
    // Use ID if available and semantic
    if (id && !id.match(/^(wp-|elementor-|vc_)/)) {
        return `#${id}`;
    }
    
    // Generate semantic name based on content and context
    const contentWords = textContent ? textContent.toLowerCase().split(/\s+/).slice(0, 3) : [];
    const meaningfulWords = contentWords.filter(word => 
        word.length > 2 && !['the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use'].includes(word)
    );
    
    // Create semantic class name
    if (meaningfulWords.length > 0) {
        const baseName = meaningfulWords.join('-').replace(/[^a-z0-9-]/g, '');
        return `.${baseName}-${tagName}`;
    }
    
    // Fallback to tag-based semantic names
    const tagMap = {
        'section': 'hero-section',
        'header': 'page-header', 
        'nav': 'navigation',
        'main': 'main-content',
        'aside': 'sidebar',
        'footer': 'page-footer',
        'article': 'content-article',
        'div': 'container',
        'span': 'text-element',
        'p': 'paragraph',
        'h1': 'main-heading',
        'h2': 'section-heading',
        'h3': 'subsection-heading',
        'button': 'action-button',
        'a': 'link',
        'img': 'image',
        'form': 'contact-form',
        'input': 'form-input',
        'textarea': 'form-textarea'
    };
    
    return `.${tagMap[tagName] || 'element'}`;
}

// Generate enhanced hover states
function generateHoverStates(css, selector) {
    const interactiveElements = ['button', 'a', 'input', '[role="button"]'];
    const isInteractive = interactiveElements.some(el => selector.includes(el));
    
    if (!isInteractive && !css.backgroundColor && !css.boxShadow) return null;
    
    const hoverEffects = [];
    
    // Add appropriate hover effects based on element properties
    if (css.backgroundColor && css.backgroundColor !== 'transparent') {
        hoverEffects.push('opacity: 0.9');
    }
    
    if (css.boxShadow && css.boxShadow !== 'none') {
        hoverEffects.push('transform: translateY(-2px)');
        hoverEffects.push('box-shadow: 0 8px 25px rgba(0, 0, 0, 0.15)');
    } else if (css.backgroundColor) {
        hoverEffects.push('transform: translateY(-1px)');
    }
    
    if (css.borderColor || css.border) {
        hoverEffects.push('border-color: currentColor');
    }
    
    if (hoverEffects.length === 0) return null;
    
    const transition = css.transition ? '' : `${selector} {\n    transition: all 0.2s ease;\n}\n\n`;
    const hover = `${selector}:hover {\n${hoverEffects.map(effect => `    ${effect};`).join('\n')}\n}`;
    
    return transition + hover;
}

// Convert CSS property to Tailwind class
function convertCSSToTailwind(property, value) {
    const tailwindMaps = {
        // Display
        display: {
            'block': 'block',
            'inline': 'inline',
            'inline-block': 'inline-block',
            'flex': 'flex',
            'inline-flex': 'inline-flex',
            'grid': 'grid',
            'inline-grid': 'inline-grid',
            'none': 'hidden',
            'table': 'table',
            'table-cell': 'table-cell'
        },
        
        // Position
        position: {
            'static': 'static',
            'relative': 'relative',
            'absolute': 'absolute',
            'fixed': 'fixed',
            'sticky': 'sticky'
        },
        
        // Overflow
        overflow: {
            'visible': 'overflow-visible',
            'hidden': 'overflow-hidden',
            'scroll': 'overflow-scroll',
            'auto': 'overflow-auto'
        },
        
        // Text Align
        textAlign: {
            'left': 'text-left',
            'center': 'text-center',
            'right': 'text-right',
            'justify': 'text-justify'
        },
        
        // Font Weight
        fontWeight: {
            '100': 'font-thin',
            '200': 'font-extralight',
            '300': 'font-light',
            '400': 'font-normal',
            '500': 'font-medium',
            '600': 'font-semibold',
            '700': 'font-bold',
            '800': 'font-extrabold',
            '900': 'font-black'
        },
        
        // Flex Direction
        flexDirection: {
            'row': 'flex-row',
            'row-reverse': 'flex-row-reverse',
            'column': 'flex-col',
            'column-reverse': 'flex-col-reverse'
        },
        
        // Justify Content
        justifyContent: {
            'flex-start': 'justify-start',
            'center': 'justify-center',
            'flex-end': 'justify-end',
            'space-between': 'justify-between',
            'space-around': 'justify-around',
            'space-evenly': 'justify-evenly'
        },
        
        // Align Items
        alignItems: {
            'stretch': 'items-stretch',
            'flex-start': 'items-start',
            'center': 'items-center',
            'flex-end': 'items-end',
            'baseline': 'items-baseline'
        }
    };
    
    // Direct mapping
    if (tailwindMaps[property] && tailwindMaps[property][value]) {
        return tailwindMaps[property][value];
    }
    
    // Special handling for different property types
    switch (property) {
        case 'width':
        case 'height':
            return convertSizeToTailwind(property, value);
            
        case 'margin':
        case 'marginTop':
        case 'marginRight':
        case 'marginBottom':
        case 'marginLeft':
            return convertMarginToTailwind(property, value);
            
        case 'padding':
        case 'paddingTop':
        case 'paddingRight':
        case 'paddingBottom':
        case 'paddingLeft':
            return convertPaddingToTailwind(property, value);
            
        case 'backgroundColor':
            return convertBackgroundColorToTailwind(value);
            
        case 'color':
            return convertTextColorToTailwind(value);
            
        case 'fontSize':
            return convertFontSizeToTailwind(value);
            
        case 'borderRadius':
            return convertBorderRadiusToTailwind(value);
            
        case 'border':
        case 'borderWidth':
            return convertBorderToTailwind(property, value);
            
        case 'boxShadow':
            return convertBoxShadowToTailwind(value);
            
        case 'opacity':
            return convertOpacityToTailwind(value);
            
        default:
            return null;
    }
}

// Convert size values to Tailwind
function convertSizeToTailwind(property, value) {
    const prefix = property === 'width' ? 'w' : 'h';
    
    // Common size mappings
    const sizeMap = {
        'auto': `${prefix}-auto`,
        '100%': `${prefix}-full`,
        '50%': `${prefix}-1/2`,
        '33.333333%': `${prefix}-1/3`,
        '66.666667%': `${prefix}-2/3`,
        '25%': `${prefix}-1/4`,
        '75%': `${prefix}-3/4`,
        '20%': `${prefix}-1/5`,
        '40%': `${prefix}-2/5`,
        '60%': `${prefix}-3/5`,
        '80%': `${prefix}-4/5`,
        '100vw': `${prefix}-screen`,
        '100vh': `${prefix}-screen`
    };
    
    if (sizeMap[value]) return sizeMap[value];
    
    // Convert pixel values
    const pxValue = parseInt(value);
    if (value.endsWith('px') && !isNaN(pxValue)) {
        if (pxValue === 0) return `${prefix}-0`;
        if (pxValue <= 4) return `${prefix}-1`;
        if (pxValue <= 8) return `${prefix}-2`;
        if (pxValue <= 12) return `${prefix}-3`;
        if (pxValue <= 16) return `${prefix}-4`;
        if (pxValue <= 20) return `${prefix}-5`;
        if (pxValue <= 24) return `${prefix}-6`;
        if (pxValue <= 32) return `${prefix}-8`;
        if (pxValue <= 40) return `${prefix}-10`;
        if (pxValue <= 48) return `${prefix}-12`;
        if (pxValue <= 64) return `${prefix}-16`;
        if (pxValue <= 80) return `${prefix}-20`;
        if (pxValue <= 96) return `${prefix}-24`;
        return `${prefix}-auto`; // Fallback for large values
    }
    
    return null;
}

// Convert margin to Tailwind
function convertMarginToTailwind(property, value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    const sizeClass = convertPxToSpacing(pxValue);
    if (!sizeClass) return null;
    
    const directionMap = {
        'margin': 'm',
        'marginTop': 'mt',
        'marginRight': 'mr',
        'marginBottom': 'mb',
        'marginLeft': 'ml'
    };
    
    return `${directionMap[property]}-${sizeClass}`;
}

// Convert padding to Tailwind
function convertPaddingToTailwind(property, value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    const sizeClass = convertPxToSpacing(pxValue);
    if (!sizeClass) return null;
    
    const directionMap = {
        'padding': 'p',
        'paddingTop': 'pt',
        'paddingRight': 'pr',
        'paddingBottom': 'pb',
        'paddingLeft': 'pl'
    };
    
    return `${directionMap[property]}-${sizeClass}`;
}

// Convert px values to Tailwind spacing scale
function convertPxToSpacing(px) {
    if (px === 0) return '0';
    if (px <= 1) return 'px';
    if (px <= 2) return '0.5';
    if (px <= 4) return '1';
    if (px <= 6) return '1.5';
    if (px <= 8) return '2';
    if (px <= 10) return '2.5';
    if (px <= 12) return '3';
    if (px <= 14) return '3.5';
    if (px <= 16) return '4';
    if (px <= 20) return '5';
    if (px <= 24) return '6';
    if (px <= 28) return '7';
    if (px <= 32) return '8';
    if (px <= 36) return '9';
    if (px <= 40) return '10';
    if (px <= 44) return '11';
    if (px <= 48) return '12';
    if (px <= 56) return '14';
    if (px <= 64) return '16';
    if (px <= 80) return '20';
    if (px <= 96) return '24';
    return null; // Too large for standard spacing
}

// Convert background color to Tailwind
function convertBackgroundColorToTailwind(color) {
    const colorMap = {
        'rgb(255, 255, 255)': 'bg-white',
        '#ffffff': 'bg-white',
        'rgb(0, 0, 0)': 'bg-black',
        '#000000': 'bg-black',
        'rgb(239, 68, 68)': 'bg-red-500',
        'rgb(34, 197, 94)': 'bg-green-500',
        'rgb(59, 130, 246)': 'bg-blue-500',
        'rgb(168, 85, 247)': 'bg-purple-500',
        'rgb(249, 250, 251)': 'bg-gray-50',
        'rgb(243, 244, 246)': 'bg-gray-100',
        'rgb(229, 231, 235)': 'bg-gray-200',
        'rgb(209, 213, 219)': 'bg-gray-300'
    };
    
    return colorMap[color] || 'bg-gray-100';
}

// Convert text color to Tailwind
function convertTextColorToTailwind(color) {
    const colorMap = {
        'rgb(0, 0, 0)': 'text-black',
        '#000000': 'text-black',
        'rgb(255, 255, 255)': 'text-white',
        '#ffffff': 'text-white',
        'rgb(107, 114, 128)': 'text-gray-500',
        'rgb(75, 85, 99)': 'text-gray-600',
        'rgb(55, 65, 81)': 'text-gray-700',
        'rgb(31, 41, 55)': 'text-gray-800',
        'rgb(17, 24, 39)': 'text-gray-900'
    };
    
    return colorMap[color] || 'text-gray-900';
}

// Convert font size to Tailwind
function convertFontSizeToTailwind(fontSize) {
    const pxValue = parseInt(fontSize);
    if (!fontSize.endsWith('px') || isNaN(pxValue)) return null;
    
    const sizeMap = {
        12: 'text-xs',
        14: 'text-sm',
        16: 'text-base',
        18: 'text-lg',
        20: 'text-xl',
        24: 'text-2xl',
        30: 'text-3xl',
        36: 'text-4xl',
        48: 'text-5xl',
        60: 'text-6xl'
    };
    
    // Find closest match
    const sizes = Object.keys(sizeMap).map(Number).sort((a, b) => a - b);
    const closest = sizes.reduce((prev, curr) => 
        Math.abs(curr - pxValue) < Math.abs(prev - pxValue) ? curr : prev
    );
    
    return sizeMap[closest];
}

// Convert border radius to Tailwind
function convertBorderRadiusToTailwind(borderRadius) {
    const pxValue = parseInt(borderRadius);
    if (!borderRadius.endsWith('px') || isNaN(pxValue)) return null;
    
    if (pxValue === 0) return null;
    if (pxValue <= 2) return 'rounded-sm';
    if (pxValue <= 4) return 'rounded';
    if (pxValue <= 6) return 'rounded-md';
    if (pxValue <= 8) return 'rounded-lg';
    if (pxValue <= 12) return 'rounded-xl';
    if (pxValue <= 16) return 'rounded-2xl';
    if (pxValue <= 24) return 'rounded-3xl';
    return 'rounded-full';
}

// Convert border to Tailwind
function convertBorderToTailwind(property, value) {
    if (value === 'none' || value === '0px') return null;
    
    if (property === 'border') {
        // Parse border shorthand (e.g., "1px solid #e5e7eb")
        if (value.includes('1px')) return 'border';
        if (value.includes('2px')) return 'border-2';
        if (value.includes('4px')) return 'border-4';
        if (value.includes('8px')) return 'border-8';
        return 'border';
    }
    
    if (property === 'borderWidth') {
        const pxValue = parseInt(value);
        if (pxValue === 1) return 'border';
        if (pxValue === 2) return 'border-2';
        if (pxValue === 4) return 'border-4';
        if (pxValue === 8) return 'border-8';
        return 'border';
    }
    
    return null;
}

// Convert box shadow to Tailwind
function convertBoxShadowToTailwind(boxShadow) {
    if (boxShadow === 'none') return null;
    
    // Common shadow patterns
    if (boxShadow.includes('0 1px 2px')) return 'shadow-sm';
    if (boxShadow.includes('0 1px 3px')) return 'shadow';
    if (boxShadow.includes('0 4px 6px')) return 'shadow-md';
    if (boxShadow.includes('0 10px 15px')) return 'shadow-lg';
    if (boxShadow.includes('0 20px 25px')) return 'shadow-xl';
    if (boxShadow.includes('0 25px 50px')) return 'shadow-2xl';
    
    return 'shadow';
}

// Convert opacity to Tailwind
function convertOpacityToTailwind(opacity) {
    const value = parseFloat(opacity);
    if (value === 1) return null;
    if (value >= 0.95) return 'opacity-95';
    if (value >= 0.9) return 'opacity-90';
    if (value >= 0.75) return 'opacity-75';
    if (value >= 0.5) return 'opacity-50';
    if (value >= 0.25) return 'opacity-25';
    if (value >= 0.1) return 'opacity-10';
    return 'opacity-0';
}

// Sort Tailwind classes in logical order
function sortTailwindClasses(classes) {
    const order = [
        // Layout
        'block', 'inline', 'flex', 'grid', 'hidden',
        'static', 'relative', 'absolute', 'fixed', 'sticky',
        
        // Flexbox & Grid
        'flex-row', 'flex-col', 'justify-start', 'justify-center', 'justify-end',
        'items-start', 'items-center', 'items-end',
        
        // Spacing
        ...generateSpacingOrder('m'), ...generateSpacingOrder('p'),
        
        // Sizing
        ...generateSizingOrder('w'), ...generateSizingOrder('h'),
        
        // Typography
        'text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl',
        'font-thin', 'font-light', 'font-normal', 'font-medium', 'font-semibold', 'font-bold',
        'text-left', 'text-center', 'text-right',
        
        // Colors
        'text-black', 'text-white', 'text-gray-900', 'text-gray-800',
        'bg-white', 'bg-black', 'bg-gray-50', 'bg-gray-100',
        
        // Border
        'border', 'border-2', 'border-4',
        'rounded', 'rounded-sm', 'rounded-md', 'rounded-lg',
        
        // Effects
        'shadow', 'shadow-sm', 'shadow-md', 'shadow-lg',
        'opacity-0', 'opacity-25', 'opacity-50', 'opacity-75', 'opacity-100'
    ];
    
    return classes.sort((a, b) => {
        const indexA = order.indexOf(a);
        const indexB = order.indexOf(b);
        
        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        
        return indexA - indexB;
    });
}

// Generate spacing order arrays
function generateSpacingOrder(prefix) {
    const spacings = ['0', 'px', '0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '5', '6', '7', '8', '9', '10', '11', '12', '14', '16', '20', '24'];
    const directions = ['', 't', 'r', 'b', 'l', 'x', 'y'];
    
    const result = [];
    directions.forEach(dir => {
        spacings.forEach(size => {
            result.push(`${prefix}${dir}-${size}`);
        });
    });
    return result;
}

// Generate sizing order arrays
function generateSizingOrder(prefix) {
    return [
        `${prefix}-0`, `${prefix}-px`, `${prefix}-0.5`, `${prefix}-1`, `${prefix}-1.5`, `${prefix}-2`,
        `${prefix}-2.5`, `${prefix}-3`, `${prefix}-3.5`, `${prefix}-4`, `${prefix}-5`, `${prefix}-6`,
        `${prefix}-7`, `${prefix}-8`, `${prefix}-9`, `${prefix}-10`, `${prefix}-11`, `${prefix}-12`,
        `${prefix}-14`, `${prefix}-16`, `${prefix}-20`, `${prefix}-24`, `${prefix}-28`, `${prefix}-32`,
        `${prefix}-36`, `${prefix}-40`, `${prefix}-44`, `${prefix}-48`, `${prefix}-52`, `${prefix}-56`,
        `${prefix}-60`, `${prefix}-64`, `${prefix}-72`, `${prefix}-80`, `${prefix}-96`,
        `${prefix}-auto`, `${prefix}-1/2`, `${prefix}-1/3`, `${prefix}-2/3`, `${prefix}-1/4`,
        `${prefix}-2/4`, `${prefix}-3/4`, `${prefix}-1/5`, `${prefix}-2/5`, `${prefix}-3/5`,
        `${prefix}-4/5`, `${prefix}-1/6`, `${prefix}-2/6`, `${prefix}-3/6`, `${prefix}-4/6`,
        `${prefix}-5/6`, `${prefix}-full`, `${prefix}-screen`
    ];
}

// Convert CSS property to Bootstrap class
function convertCSSToBootstrap(property, value) {
    const bootstrapMaps = {
        // Display
        display: {
            'block': 'd-block',
            'inline': 'd-inline',
            'inline-block': 'd-inline-block',
            'flex': 'd-flex',
            'inline-flex': 'd-inline-flex',
            'grid': 'd-grid',
            'none': 'd-none'
        },
        
        // Position
        position: {
            'static': 'position-static',
            'relative': 'position-relative',
            'absolute': 'position-absolute',
            'fixed': 'position-fixed',
            'sticky': 'position-sticky'
        },
        
        // Flex direction
        flexDirection: {
            'row': 'flex-row',
            'row-reverse': 'flex-row-reverse',
            'column': 'flex-column',
            'column-reverse': 'flex-column-reverse'
        },
        
        // Justify content
        justifyContent: {
            'flex-start': 'justify-content-start',
            'flex-end': 'justify-content-end',
            'center': 'justify-content-center',
            'space-between': 'justify-content-between',
            'space-around': 'justify-content-around',
            'space-evenly': 'justify-content-evenly'
        },
        
        // Align items
        alignItems: {
            'flex-start': 'align-items-start',
            'flex-end': 'align-items-end',
            'center': 'align-items-center',
            'baseline': 'align-items-baseline',
            'stretch': 'align-items-stretch'
        },
        
        // Text align
        textAlign: {
            'left': 'text-start',
            'center': 'text-center',
            'right': 'text-end',
            'justify': 'text-justify'
        },
        
        // Font weight
        fontWeight: {
            '100': 'fw-light',
            '200': 'fw-light',
            '300': 'fw-light',
            '400': 'fw-normal',
            '500': 'fw-medium',
            '600': 'fw-semibold',
            '700': 'fw-bold',
            '800': 'fw-bold',
            '900': 'fw-bolder',
            'normal': 'fw-normal',
            'bold': 'fw-bold',
            'bolder': 'fw-bolder',
            'lighter': 'fw-light'
        },
        
        // Text decoration
        textDecoration: {
            'none': 'text-decoration-none',
            'underline': 'text-decoration-underline',
            'line-through': 'text-decoration-line-through'
        }
    };
    
    // Direct mapping
    if (bootstrapMaps[property] && bootstrapMaps[property][value]) {
        return bootstrapMaps[property][value];
    }
    
    // Special handling for different property types
    switch (property) {
        case 'margin':
        case 'marginTop':
        case 'marginRight':
        case 'marginBottom':
        case 'marginLeft':
            return convertMarginToBootstrap(property, value);
            
        case 'padding':
        case 'paddingTop':
        case 'paddingRight':
        case 'paddingBottom':
        case 'paddingLeft':
            return convertPaddingToBootstrap(property, value);
            
        case 'backgroundColor':
            return convertBackgroundColorToBootstrap(value);
            
        case 'color':
            return convertTextColorToBootstrap(value);
            
        case 'fontSize':
            return convertFontSizeToBootstrap(value);
            
        case 'borderRadius':
            return convertBorderRadiusToBootstrap(value);
            
        case 'border':
        case 'borderWidth':
            return convertBorderToBootstrap(property, value);
            
        case 'width':
        case 'height':
            return convertSizeToBootstrap(property, value);
            
        default:
            return null;
    }
}

// Convert margin to Bootstrap
function convertMarginToBootstrap(property, value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    const sizeClass = convertPxToBootstrapSpacing(pxValue);
    if (!sizeClass) return null;
    
    const directionMap = {
        margin: 'm',
        marginTop: 'mt',
        marginRight: 'me',
        marginBottom: 'mb',
        marginLeft: 'ms'
    };
    
    return `${directionMap[property]}-${sizeClass}`;
}

// Convert padding to Bootstrap
function convertPaddingToBootstrap(property, value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    const sizeClass = convertPxToBootstrapSpacing(pxValue);
    if (!sizeClass) return null;
    
    const directionMap = {
        padding: 'p',
        paddingTop: 'pt',
        paddingRight: 'pe',
        paddingBottom: 'pb',
        paddingLeft: 'ps'
    };
    
    return `${directionMap[property]}-${sizeClass}`;
}

// Convert px values to Bootstrap spacing scale
function convertPxToBootstrapSpacing(px) {
    if (px === 0) return '0';
    if (px <= 4) return '1';
    if (px <= 8) return '2';
    if (px <= 16) return '3';
    if (px <= 24) return '4';
    if (px <= 48) return '5';
    return null; // Too large for standard spacing
}

// Convert background color to Bootstrap
function convertBackgroundColorToBootstrap(color) {
    const colorMap = {
        'rgb(255, 255, 255)': 'bg-white',
        'rgb(0, 0, 0)': 'bg-dark',
        'rgb(248, 249, 250)': 'bg-light',
        'rgb(108, 117, 125)': 'bg-secondary',
        'rgb(13, 110, 253)': 'bg-primary',
        'rgb(25, 135, 84)': 'bg-success',
        'rgb(255, 193, 7)': 'bg-warning',
        'rgb(220, 53, 69)': 'bg-danger',
        'rgb(13, 202, 240)': 'bg-info'
    };
    
    return colorMap[color] || null;
}

// Convert text color to Bootstrap
function convertTextColorToBootstrap(color) {
    const colorMap = {
        'rgb(255, 255, 255)': 'text-white',
        'rgb(0, 0, 0)': 'text-dark',
        'rgb(108, 117, 125)': 'text-secondary',
        'rgb(13, 110, 253)': 'text-primary',
        'rgb(25, 135, 84)': 'text-success',
        'rgb(255, 193, 7)': 'text-warning',
        'rgb(220, 53, 69)': 'text-danger',
        'rgb(13, 202, 240)': 'text-info'
    };
    
    return colorMap[color] || null;
}

// Convert font size to Bootstrap
function convertFontSizeToBootstrap(value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    if (pxValue <= 12) return 'fs-6';
    if (pxValue <= 14) return 'fs-6';
    if (pxValue <= 16) return null; // Default size
    if (pxValue <= 18) return 'fs-5';
    if (pxValue <= 20) return 'fs-4';
    if (pxValue <= 24) return 'fs-3';
    if (pxValue <= 28) return 'fs-2';
    if (pxValue >= 32) return 'fs-1';
    
    return null;
}

// Convert border radius to Bootstrap
function convertBorderRadiusToBootstrap(value) {
    const pxValue = parseInt(value);
    if (!value.endsWith('px') || isNaN(pxValue)) return null;
    
    if (pxValue === 0) return 'rounded-0';
    if (pxValue <= 3) return 'rounded-1';
    if (pxValue <= 6) return 'rounded-2';
    if (pxValue <= 8) return 'rounded-3';
    if (pxValue >= 50) return 'rounded-pill';
    
    return 'rounded';
}

// Convert border to Bootstrap
function convertBorderToBootstrap(property, value) {
    if (value === 'none' || value === '0px') return 'border-0';
    
    const pxValue = parseInt(value);
    if (value.includes('1px')) return 'border';
    if (pxValue <= 2) return 'border';
    if (pxValue <= 3) return 'border-2';
    if (pxValue <= 4) return 'border-3';
    if (pxValue <= 5) return 'border-4';
    if (pxValue >= 6) return 'border-5';
    
    return 'border';
}

// Convert size to Bootstrap
function convertSizeToBootstrap(property, value) {
    if (value === 'auto') return property === 'width' ? 'w-auto' : 'h-auto';
    if (value === '100%') return property === 'width' ? 'w-100' : 'h-100';
    if (value === '75%') return property === 'width' ? 'w-75' : 'h-75';
    if (value === '50%') return property === 'width' ? 'w-50' : 'h-50';
    if (value === '25%') return property === 'width' ? 'w-25' : 'h-25';
    
    return null;
}

// Sort Bootstrap classes in logical order
function sortBootstrapClasses(classes) {
    const order = [
        // Layout
        'd-block', 'd-inline', 'd-inline-block', 'd-flex', 'd-inline-flex', 'd-grid', 'd-none',
        
        // Position
        'position-static', 'position-relative', 'position-absolute', 'position-fixed', 'position-sticky',
        
        // Flexbox
        'flex-row', 'flex-row-reverse', 'flex-column', 'flex-column-reverse',
        'justify-content-start', 'justify-content-end', 'justify-content-center', 
        'justify-content-between', 'justify-content-around', 'justify-content-evenly',
        'align-items-start', 'align-items-end', 'align-items-center', 
        'align-items-baseline', 'align-items-stretch',
        
        // Spacing (margin)
        'm-0', 'm-1', 'm-2', 'm-3', 'm-4', 'm-5',
        'mt-0', 'mt-1', 'mt-2', 'mt-3', 'mt-4', 'mt-5',
        'me-0', 'me-1', 'me-2', 'me-3', 'me-4', 'me-5',
        'mb-0', 'mb-1', 'mb-2', 'mb-3', 'mb-4', 'mb-5',
        'ms-0', 'ms-1', 'ms-2', 'ms-3', 'ms-4', 'ms-5',
        
        // Spacing (padding)
        'p-0', 'p-1', 'p-2', 'p-3', 'p-4', 'p-5',
        'pt-0', 'pt-1', 'pt-2', 'pt-3', 'pt-4', 'pt-5',
        'pe-0', 'pe-1', 'pe-2', 'pe-3', 'pe-4', 'pe-5',
        'pb-0', 'pb-1', 'pb-2', 'pb-3', 'pb-4', 'pb-5',
        'ps-0', 'ps-1', 'ps-2', 'ps-3', 'ps-4', 'ps-5',
        
        // Sizing
        'w-25', 'w-50', 'w-75', 'w-100', 'w-auto',
        'h-25', 'h-50', 'h-75', 'h-100', 'h-auto',
        
        // Typography
        'fs-1', 'fs-2', 'fs-3', 'fs-4', 'fs-5', 'fs-6',
        'fw-light', 'fw-normal', 'fw-medium', 'fw-semibold', 'fw-bold', 'fw-bolder',
        'text-start', 'text-center', 'text-end', 'text-justify',
        'text-decoration-none', 'text-decoration-underline', 'text-decoration-line-through',
        
        // Colors
        'text-primary', 'text-secondary', 'text-success', 'text-danger', 'text-warning', 'text-info', 'text-light', 'text-dark', 'text-white',
        'bg-primary', 'bg-secondary', 'bg-success', 'bg-danger', 'bg-warning', 'bg-info', 'bg-light', 'bg-dark', 'bg-white',
        
        // Borders
        'border-0', 'border', 'border-2', 'border-3', 'border-4', 'border-5',
        'rounded-0', 'rounded-1', 'rounded-2', 'rounded-3', 'rounded', 'rounded-pill'
    ];
    
    return classes.sort((a, b) => {
        const indexA = order.indexOf(a);
        const indexB = order.indexOf(b);
        
        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        
        return indexA - indexB;
    });
}

// Generate responsive example
function generateResponsiveExample(css, tagName, classes) {
    // Only generate responsive example if element has width/height constraints
    if (!css.width && !css.height && !css.maxWidth && !css.maxHeight) {
        return null;
    }
    
    const baseClasses = classes.join(' ');
    
    // Create responsive variants
    const responsiveClasses = [
        baseClasses,
        baseClasses.replace(/w-\S+/, 'md:w-1/2'),
        baseClasses.replace(/w-\S+/, 'lg:w-1/3')
    ].filter((cls, index, arr) => arr.indexOf(cls) === index);
    
    if (responsiveClasses.length > 1) {
        return `<!-- Responsive example -->
<${tagName} class="${responsiveClasses.join(' ')}">
    <!-- Responsive: full width on mobile, half on tablet, third on desktop -->
</${tagName}>`;
    }
    
    return null;
}

// Generate React component name from selector
function generateReactComponentName(selector, className, tagName) {
    // Try to extract meaningful name from selector
    if (selector && selector.includes('.')) {
        const classMatch = selector.match(/\.([a-zA-Z][a-zA-Z0-9-_]*)/);;
        if (classMatch) {
            return toPascalCase(classMatch[1]);
        }
    }
    
    if (className) {
        const firstClass = className.split(' ')[0];
        return toPascalCase(firstClass);
    }
    
    // Fallback to tag-based name
    const tagMap = {
        'div': 'Container',
        'span': 'Text',
        'p': 'Paragraph',
        'h1': 'Heading',
        'h2': 'Heading',
        'h3': 'Heading',
        'h4': 'Heading',
        'h5': 'Heading',
        'h6': 'Heading',
        'button': 'Button',
        'input': 'Input',
        'img': 'Image',
        'a': 'Link',
        'nav': 'Navigation',
        'header': 'Header',
        'footer': 'Footer',
        'main': 'Main',
        'section': 'Section',
        'article': 'Article'
    };
    
    return tagMap[tagName] || 'StyledComponent';
}

// Convert string to PascalCase
function toPascalCase(str) {
    return str
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, l => l.toUpperCase())
        .replace(/\s+/g, '');
}

// Generate styled-components CSS with proper formatting
function generateStyledComponentsCSS(css) {
    const propertyOrder = [
        // Layout & Positioning
        'display', 'position', 'top', 'right', 'bottom', 'left', 'zIndex',
        'float', 'clear', 'overflow', 'overflowX', 'overflowY',
        
        // Box Model
        'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
        'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
        'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
        
        // Border & Outline
        'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
        'borderWidth', 'borderStyle', 'borderColor', 'borderRadius',
        'outline', 'outlineWidth', 'outlineStyle', 'outlineColor',
        
        // Background
        'background', 'backgroundColor', 'backgroundImage', 'backgroundSize',
        'backgroundPosition', 'backgroundRepeat', 'backgroundAttachment',
        
        // Typography
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle',
        'lineHeight', 'textAlign', 'textDecoration', 'textTransform',
        'letterSpacing', 'wordSpacing',
        
        // Visual Effects
        'boxShadow', 'textShadow', 'opacity', 'visibility',
        'transform', 'transformOrigin', 'transition', 'animation',
        
        // Flexbox
        'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'alignContent',
        'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'order',
        
        // Grid
        'gridTemplateColumns', 'gridTemplateRows', 'gridGap', 'gridColumn', 'gridRow'
    ];
    
    const cssLines = [];
    
    // Add properties in logical order
    propertyOrder.forEach(prop => {
        if (css[prop]) {
            const cssProperty = camelToKebab(prop);
            const value = optimizeCSSValue(prop, css[prop]);
            cssLines.push(`  ${cssProperty}: ${value};`);
        }
    });
    
    // Add any remaining properties
    Object.keys(css).forEach(prop => {
        if (!propertyOrder.includes(prop)) {
            const cssProperty = camelToKebab(prop);
            const value = optimizeCSSValue(prop, css[prop]);
            cssLines.push(`  ${cssProperty}: ${value};`);
        }
    });
    
    // Add hover states if applicable
    const hoverCSS = generateReactHoverStates(css);
    if (hoverCSS) {
        cssLines.push('');
        cssLines.push('  &:hover {');
        cssLines.push(...hoverCSS.map(line => `  ${line}`));
        cssLines.push('  }');
    }
    
    return cssLines.join('\n');
}

// Generate hover states for React components
function generateReactHoverStates(css) {
    const hoverableProperties = ['backgroundColor', 'color', 'borderColor', 'opacity', 'transform'];
    const hasHoverableProps = hoverableProperties.some(prop => css[prop]);
    
    if (!hasHoverableProps) return null;
    
    const hoverLines = [];
    
    // Add subtle hover effects
    if (css.backgroundColor && css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        hoverLines.push('  opacity: 0.9;');
    }
    
    if (css.transform && css.transform !== 'none') {
        hoverLines.push('  transform: scale(1.02);');
    } else if (css.backgroundColor || css.boxShadow) {
        hoverLines.push('  transform: translateY(-1px);');
    }
    
    return hoverLines.length > 0 ? hoverLines : null;
}

// Generate React props interface
function generateReactPropsInterface(css) {
    const dynamicProps = [];
    
    // Identify properties that could be dynamic
    if (css.backgroundColor) {
        dynamicProps.push('variant?: "primary" | "secondary" | "outline";');
    }
    
    if (css.fontSize || css.fontWeight) {
        dynamicProps.push('size?: "sm" | "md" | "lg";');
    }
    
    if (css.width || css.padding) {
        dynamicProps.push('fullWidth?: boolean;');
    }
    
    return dynamicProps;
}

// Generate complete React component
function generateCompleteReactComponent({ componentName, tagName, styledCSS, propsInterface, hasProps }) {
    const imports = [
        "import React from 'react';",
        "import styled from 'styled-components';"
    ];
    
    let component = '';
    
    // Add TypeScript interface if props exist
    if (hasProps) {
        component += `\ninterface ${componentName}Props {\n`;
        component += propsInterface.map(prop => `  ${prop}`).join('\n');
        component += '\n  children?: React.ReactNode;\n';
        component += '}\n';
    }
    
    // Add styled component
    component += `\nconst Styled${componentName} = styled.${tagName}\`\n`;
    component += styledCSS;
    component += '\n\`;\n';
    
    // Add main component
    const propsType = hasProps ? `${componentName}Props` : '{ children?: React.ReactNode }';
    component += `\nexport const ${componentName}: React.FC<${propsType}> = ({ children, ...props }) => {\n`;
    component += `  return (\n`;
    component += `    <Styled${componentName} {...props}>\n`;
    component += `      {children}\n`;
    component += `    </Styled${componentName}>\n`;
    component += `  );\n`;
    component += `};\n`;
    
    // Add default export
    component += `\nexport default ${componentName};`;
    
    return imports.join('\n') + component;
}

// Generate basic React component for elements with no significant styles
function generateBasicReactComponent(tagName, className) {
    const componentName = generateReactComponentName(null, className, tagName);
    
    return `import React from 'react';\n\ninterface ${componentName}Props {\n  children?: React.ReactNode;\n  className?: string;\n}\n\nexport const ${componentName}: React.FC<${componentName}Props> = ({ children, className, ...props }) => {\n  return (\n    <${tagName} className={className} {...props}>\n      {children}\n    </${tagName}>\n  );\n};\n\nexport default ${componentName};`;
}

// Generate Vue component name from selector
function generateVueComponentName(selector, className, tagName) {
    // Try to extract meaningful name from selector
    if (selector && selector.includes('.')) {
        const classMatch = selector.match(/\.([a-zA-Z][a-zA-Z0-9-_]*)/);;
        if (classMatch) {
            return toPascalCase(classMatch[1]);
        }
    }
    
    if (className) {
        const firstClass = className.split(' ')[0];
        return toPascalCase(firstClass);
    }
    
    // Fallback to tag-based name
    const tagMap = {
        'div': 'Container',
        'span': 'Text',
        'p': 'Paragraph',
        'h1': 'Heading',
        'h2': 'Heading',
        'h3': 'Heading',
        'h4': 'Heading',
        'h5': 'Heading',
        'h6': 'Heading',
        'button': 'Button',
        'input': 'Input',
        'img': 'Image',
        'a': 'Link',
        'nav': 'Navigation',
        'header': 'Header',
        'footer': 'Footer',
        'main': 'Main',
        'section': 'Section',
        'article': 'Article'
    };
    
    return tagMap[tagName] || 'StyledComponent';
}

// Generate clean Vue scoped CSS
function generateVueScopedCSS(css) {
    const propertyOrder = [
        'display', 'position', 'width', 'height', 'margin', 'padding',
        'border', 'borderRadius', 'background', 'backgroundColor',
        'color', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'textAlign',
        'boxShadow', 'opacity', 'transform', 'transition',
        'flexDirection', 'justifyContent', 'alignItems', 'gap',
        'gridTemplateColumns', 'gridTemplateRows'
    ];
    
    const cssLines = [];
    
    // Add properties in logical order
    propertyOrder.forEach(prop => {
        if (css[prop]) {
            const cssProperty = camelToKebab(prop);
            const value = css[prop];
            cssLines.push(`  ${cssProperty}: ${value};`);
        }
    });
    
    // Add any remaining properties
    Object.keys(css).forEach(prop => {
        if (!propertyOrder.includes(prop)) {
            const cssProperty = camelToKebab(prop);
            const value = css[prop];
            cssLines.push(`  ${cssProperty}: ${value};`);
        }
    });
    
    // Add hover states if applicable
    const hoverCSS = generateVueHoverStates(css);
    if (hoverCSS) {
        cssLines.push('');
        cssLines.push('&:hover {');
        cssLines.push(...hoverCSS.map(line => `  ${line}`));
        cssLines.push('}');
    }
    
    // Add transition if not present but hover states exist
    if (hoverCSS && !css.transition) {
        cssLines.unshift('  transition: all 0.2s ease;');
    }
    
    return cssLines.join('\n');
}

// Generate hover states for Vue components
function generateVueHoverStates(css) {
    const hoverableProperties = ['backgroundColor', 'color', 'borderColor', 'opacity', 'transform'];
    const hasHoverableProps = hoverableProperties.some(prop => css[prop]);
    
    if (!hasHoverableProps) return null;
    
    const hoverLines = [];
    
    // Add subtle hover effects
    if (css.backgroundColor && css.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        hoverLines.push('  opacity: 0.9;');
    }
    
    if (css.transform && css.transform !== 'none') {
        hoverLines.push('  transform: scale(1.02);');
    } else if (css.backgroundColor || css.boxShadow) {
        hoverLines.push('  transform: translateY(-1px);');
    }
    
    return hoverLines.length > 0 ? hoverLines : null;
}

// Generate Vue props definition
function generateVuePropsDefinition(css) {
    const props = [];
    
    // Identify properties that could be dynamic
    if (css.backgroundColor) {
        props.push({
            name: 'variant',
            type: 'String',
            default: 'primary',
            validator: "(value) => ['primary', 'secondary', 'outline'].includes(value)"
        });
    }
    
    if (css.fontSize || css.fontWeight) {
        props.push({
            name: 'size',
            type: 'String',
            default: 'md',
            validator: "(value) => ['sm', 'md', 'lg'].includes(value)"
        });
    }
    
    if (css.width || css.padding) {
        props.push({
            name: 'fullWidth',
            type: 'Boolean',
            default: 'false'
        });
    }
    
    return props;
}

// Generate complete Vue component
function generateCompleteVueComponent({ componentName, tagName, scopedCSS, propsDefinition, hasProps }) {
    let component = '';
    
    // Template section
    component += '<template>\n';
    if (hasProps) {
        component += `  <${tagName} \n`;
        component += '    class="styled-component"\n';
        component += '    :class="computedClasses"\n';
        component += '  >\n';
        component += '    <slot />\n';
        component += `  </${tagName}>\n`;
    } else {
        component += `  <${tagName} class="styled-component">\n`;
        component += '    <slot />\n';
        component += `  </${tagName}>\n`;
    }
    component += '</template>\n\n';
    
    // Script section
    component += '<script>\n';
    component += 'export default {\n';
    component += `  name: '${componentName}',\n\n`;
    
    // Add props if they exist
    if (hasProps) {
        component += '  props: {\n';
        propsDefinition.forEach((prop, index) => {
            component += `    ${prop.name}: {\n`;
            component += `      type: ${prop.type},\n`;
            component += `      default: ${prop.default}`;
            if (prop.validator) {
                component += `,\n      validator: ${prop.validator}`;
            }
            component += '\n    }';
            if (index < propsDefinition.length - 1) component += ',';
            component += '\n';
        });
        component += '  },\n\n';
        
        // Add computed properties for dynamic classes
        component += '  computed: {\n';
        component += '    computedClasses() {\n';
        component += '      return {\n';
        if (propsDefinition.some(p => p.name === 'variant')) {
            component += '        [`variant-\${this.variant}`]: true,\n';
        }
        if (propsDefinition.some(p => p.name === 'size')) {
            component += '        [`size-\${this.size}`]: true,\n';
        }
        if (propsDefinition.some(p => p.name === 'fullWidth')) {
            component += '        "full-width": this.fullWidth\n';
        }
        component += '      };\n';
        component += '    }\n';
        component += '  }\n';
    }
    
    component += '};\n';
    component += '</script>\n\n';
    
    // Style section
    component += '<style scoped>\n';
    component += '.styled-component {\n';
    component += scopedCSS;
    component += '\n}\n';
    
    // Add variant styles if applicable
    if (hasProps && propsDefinition.some(p => p.name === 'variant')) {
        component += '\n/* Variant styles */\n';
        component += '.styled-component.variant-secondary {\n';
        component += '  background-color: #6b7280;\n';
        component += '}\n';
        component += '.styled-component.variant-outline {\n';
        component += '  background-color: transparent;\n';
        component += '  border: 2px solid currentColor;\n';
        component += '}\n';
    }
    
    // Add size styles if applicable
    if (hasProps && propsDefinition.some(p => p.name === 'size')) {
        component += '\n/* Size styles */\n';
        component += '.styled-component.size-sm {\n';
        component += '  font-size: 0.875rem;\n';
        component += '  padding: 0.5rem 0.75rem;\n';
        component += '}\n';
        component += '.styled-component.size-lg {\n';
        component += '  font-size: 1.125rem;\n';
        component += '  padding: 0.75rem 1.5rem;\n';
        component += '}\n';
    }
    
    // Add full width styles if applicable
    if (hasProps && propsDefinition.some(p => p.name === 'fullWidth')) {
        component += '\n/* Full width styles */\n';
        component += '.styled-component.full-width {\n';
        component += '  width: 100%;\n';
        component += '}\n';
    }
    
    component += '</style>';
    
    return component;
}

// Generate basic Vue component for elements with no significant styles
function generateBasicVueComponent(tagName, className) {
    const componentName = generateVueComponentName(null, className, tagName);
    
    return `<template>
  <${tagName} :class="className">
    <slot />
  </${tagName}>
</template>

<script>
export default {
  name: '${componentName}',
  
  props: {
    className: {
      type: String,
      default: ''
    }
  }
};
</script>

<style scoped>
/* Add your custom styles here */
</style>`;
}

// Display code with syntax highlighting
function displayHighlightedCode(code, format) {
    const highlightedCode = applySyntaxHighlighting(code, format);
    codePreview.innerHTML = highlightedCode;
    
    // Add format indicator to code preview
    codePreview.setAttribute('data-format', format);
    
    // Add highlight animation
    codePreview.classList.add('highlight-update');
    setTimeout(() => {
        codePreview.classList.remove('highlight-update');
    }, 600);
}

// This function was already updated earlier in the file

// Highlight CSS code
function highlightCSS(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Comments
        .replace(/([.#][a-zA-Z0-9_-]+)/g, '<span class="selector">$1</span>') // Selectors
        .replace(/([a-zA-Z-]+)\s*:/g, '<span class="property">$1</span>:') // Properties
        .replace(/:\s*([^;\n}]+)/g, ': <span class="value">$1</span>') // Values
        .replace(/(#[0-9a-fA-F]{3,6})/g, '<span class="color">$1</span>') // Hex colors
        .replace(/(rgb\([^)]+\))/g, '<span class="color">$1</span>') // RGB colors
        .replace(/(rgba\([^)]+\))/g, '<span class="color">$1</span>') // RGBA colors
        .replace(/([0-9]+(?:\.[0-9]+)?)(px|em|rem|%|vh|vw|s|ms)/g, '<span class="number">$1</span><span class="unit">$2</span>') // Numbers and units
        .replace(/(&:hover|&:focus|&:active)/g, '<span class="pseudo">$1</span>'); // Pseudo selectors
}

// Highlight HTML/Tailwind code
function highlightHTML(code) {
    return code
        .replace(/<!--[\s\S]*?-->/g, '<span class="comment">$&</span>') // Comments
        .replace(/<\/?([a-zA-Z0-9-]+)/g, '&lt;<span class="tag">$1</span>') // Tags
        .replace(/>/g, '&gt;')
        .replace(/([a-zA-Z-]+)="([^"]*)"/g, '<span class="attribute">$1</span>="<span class="string">$2</span>"') // Attributes
        .replace(/(class="[^"]*")/g, '<span class="class-attr">$1</span>'); // Class attributes
}

// Highlight JSX/React code
function highlightJSX(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Block comments
        .replace(/\/\/.*$/gm, '<span class="comment">$&</span>') // Line comments
        .replace(/\b(import|export|default|from|const|let|var|function|return|interface|type)\b/g, '<span class="keyword">$1</span>') // Keywords
        .replace(/\b(React|styled|FC)\b/g, '<span class="type">$1</span>') // Types
        .replace(/'([^']*)'/g, "'<span class='string'>$1</span>'") // Single quotes
        .replace(/"([^"]*)"/g, '"<span class="string">$1</span>"') // Double quotes
        .replace(/`([^`]*)`/g, '`<span class="template">$1</span>`') // Template literals
        .replace(/<\/?([a-zA-Z0-9]+)/g, '&lt;<span class="tag">$1</span>') // JSX tags
        .replace(/>/g, '&gt;')
        .replace(/{([^}]*)}/g, '{<span class="expression">$1</span>}'); // JSX expressions
}

// Highlight Vue SFC code
function highlightVue(code) {
    let highlighted = code;
    
    // Highlight template section
    highlighted = highlighted.replace(
        /(<template>)([\s\S]*?)(<\/template>)/g,
        (match, openTag, content, closeTag) => {
            const highlightedContent = highlightHTML(content);
            return `<span class="tag">${openTag}</span>${highlightedContent}<span class="tag">${closeTag}</span>`;
        }
    );
    
    // Highlight script section
    highlighted = highlighted.replace(
        /(<script>)([\s\S]*?)(<\/script>)/g,
        (match, openTag, content, closeTag) => {
            const highlightedContent = highlightJavaScript(content);
            return `<span class="tag">${openTag}</span>${highlightedContent}<span class="tag">${closeTag}</span>`;
        }
    );
    
    // Highlight style section
    highlighted = highlighted.replace(
        /(<style[^>]*>)([\s\S]*?)(<\/style>)/g,
        (match, openTag, content, closeTag) => {
            const highlightedContent = highlightCSS(content);
            return `<span class="tag">${openTag}</span>${highlightedContent}<span class="tag">${closeTag}</span>`;
        }
    );
    
    return highlighted;
}

// Highlight JavaScript code
function highlightJavaScript(code) {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '<span class="comment">$&</span>') // Block comments
        .replace(/\/\/.*$/gm, '<span class="comment">$&</span>') // Line comments
        .replace(/\b(import|export|default|from|const|let|var|function|return|interface|type)\b/g, '<span class="keyword">$1</span>') // Keywords
        .replace(/\b(String|Number|Boolean|Array|Object)\b/g, '<span class="type">$1</span>') // Types
        .replace(/'([^']*)'/g, "'<span class='string'>$1</span>'") // Single quotes
        .replace(/"([^"]*)"/g, '"<span class="string">$1</span>"') // Double quotes
        .replace(/`([^`]*)`/g, '`<span class="template">$1</span>`'); // Template literals
}

// Escape HTML characters
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Convert camelCase to kebab-case
function camelToKebab(str) {
    return str.replace(/([a-z0-9]|(?=[A-Z]))([A-Z])/g, '$1-$2').toLowerCase();
}

// Load deactivated state on popup open
async function loadDeactivatedState() {
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'GET_DEACTIVATED_STATE'
        });
        
        if (response) {
            wasDeactivated = response.wasDeactivated || false;
            if (wasDeactivated) {
                showDeactivationNotification();
            }
        }
    } catch (error) {
        console.error('Failed to load deactivated state:', error);
    }
}

// Load color palette state on popup open
async function loadColorPaletteState() {
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'GET_COLOR_PALETTE_STATE'
        });
        
        if (response && response.success) {
            colorPaletteState = response.state;
            
            // If we have cached colors and we're in color palette tab, load them
            if (response.hasCache && currentTab === 'color-palette') {
                const storedResponse = await chrome.runtime.sendMessage({
                    type: 'GET_STORED_COLOR_PALETTE'
                });
                
                if (storedResponse && storedResponse.success && storedResponse.colorData) {
                    extractedColors = storedResponse.colorData.colors || [];
                    if (extractedColors.length > 0) {
                        displayColorResults(extractedColors);
                        
                        // Update button to show preloaded data is available
                        if (extractColorsBtn) {
                            const isPreloaded = storedResponse.colorData.preloaded || response.state.preloaded;
                            if (isPreloaded) {
                                extractColorsBtn.innerHTML = `
                                    <span class="extract-btn-icon">⚡</span>
                                    <span class="extract-btn-text">Show Page Colors</span>
                                `;
                                extractColorsBtn.title = "Colors are preloaded and ready to display instantly";
                            }
                        }
                    }
                }
            }
            
            // Update UI based on state
            updateColorPaletteUI();
        }
    } catch (error) {
        console.error('Failed to load color palette state:', error);
    }
}

// Update color palette UI based on state
function updateColorPaletteUI() {
    if (!extractColorsBtn || !extractionLoading) return;
    
    if (colorPaletteState.isExtracting) {
        extractColorsBtn.disabled = true;
        extractionLoading.classList.add('show');
        isExtracting = true;
    } else {
        extractColorsBtn.disabled = false;
        extractionLoading.classList.remove('show');
        isExtracting = false;
        
        if (colorPaletteState.failed) {
            showColorExtractionError(colorPaletteState.error || 'Color extraction failed');
        }
    }
}

// Initialize popup state
async function initializePopup() {
    try {
        // Load inspection state
        const inspectionResponse = await chrome.runtime.sendMessage({
            type: 'POPUP_GET_INSPECTION_STATE'
        });
        
        if (inspectionResponse) {
            isInspecting = inspectionResponse.isInspecting || false;
        }
        
        // Load deactivated state
        await loadDeactivatedState();
        
        // Load color palette state
        await loadColorPaletteState();
        
        // Update UI
        updateInspectState();
        
        // Load premium status and other initialization
        await loadPremiumStatus();
        
        // Listen for deactivation messages
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            if (message.type === 'INSPECTION_DEACTIVATED') {
                wasDeactivated = true;
                isInspecting = false;
                updateInspectState();
                showDeactivationNotification();
            }
        });
        
    } catch (error) {
        console.error('Failed to initialize popup:', error);
    }
}

// Show/hide deactivation notification
function showDeactivationNotification() {
    // Remove existing notification
    hideDeactivationNotification();
    
    // Create notification element
    const notification = document.createElement('div');
    notification.id = 'deactivation-notification';
    notification.className = 'deactivation-notification';
    notification.innerHTML = `
        <div class="notification-content">
            <div class="notification-title">Inspector Deactivated</div>
            <div class="notification-message">CSS Inspector was deactivated when you switched tabs</div>
        </div>
        <button class="notification-close" onclick="hideDeactivationNotification()">×</button>
    `;
    
    // Insert after header
    const header = document.querySelector('.header');
    header.insertAdjacentElement('afterend', notification);
    
    // Auto-hide after 8 seconds
    setTimeout(() => {
        hideDeactivationNotification();
    }, 8000);
}

function hideDeactivationNotification() {
    const notification = document.getElementById('deactivation-notification');
    if (notification) {
        notification.remove();
    }
}

// Show error message
function showError(message) {
    statusTitle.textContent = 'Error';
    statusDescription.textContent = message;
    
    setTimeout(() => {
        if (!isInspecting) {
            statusTitle.textContent = 'Ready to Inspect';
            statusDescription.textContent = 'Click the toggle to start selecting elements';
        }
    }, 3000);
}

// Initialize popup when DOM is loaded
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePopup);
} else {
    initializePopup();
}
