// Background script for CSS Inspector Chrome extension
// Handles extension lifecycle and message routing

class BackgroundService {
    constructor() {
        this.inspectionState = new Map(); // Track inspection state per tab
        this.deactivatedState = new Map(); // Track deactivated inspection state per tab
        this.lastActiveTab = null; // Track the last active tab
        this.errorLogs = new Map(); // Track errors per tab
        this.performanceMetrics = new Map(); // Track performance metrics
        this.colorPaletteState = new Map(); // Track color palette extraction state per tab
        this.colorPaletteCache = new Map(); // Cache color palette data per tab
        this.validTokens = [
            'FF-PREMIUM-A1B2C3',
            'FF-PREMIUM-D4E5F6', 
            'FF-PREMIUM-G7H8I9',
            'FF-PREMIUM-J0K1L2',
            'FF-PREMIUM-M3N4O5'
        ];
        this.init();
    }

    async init() {
        console.log('CSS Inspector background service initialized');
        
        // Keep service worker alive
        this.keepAlive();
        
        // Initialize lastActiveTab with current active tab
        try {
            const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (activeTab) {
                this.lastActiveTab = activeTab.id;
                console.log('Initialized lastActiveTab:', this.lastActiveTab);
            }
        } catch (error) {
            console.log('Could not initialize lastActiveTab:', error);
        }
        
        // Handle extension installation
        chrome.runtime.onInstalled.addListener(() => {
            console.log('CSS Inspector extension installed');
        });

        // Test message reception immediately
        setTimeout(() => {
            console.log('Background script is active and ready for messages');
        }, 1000);

        // Handle messages between popup and content script
        chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
            console.log('=== CHROME RUNTIME MESSAGE LISTENER TRIGGERED ===');
            console.log('Raw message:', message);
            console.log('Raw sender:', sender);
            this.handleMessage(message, sender, sendResponse);
            return true; // Keep message channel open for async responses
        });

        // Handle extension icon click to open side panel
        chrome.action.onClicked.addListener(async (tab) => {
            try {
                await chrome.sidePanel.open({ tabId: tab.id });
            } catch (error) {
                console.error('Failed to open side panel:', error);
            }
        });

        // Handle tab updates - reset inspection state when page loads
        chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
            // Handle page refresh/navigation start - deactivate inspection immediately when loading begins
            if (changeInfo.status === 'loading') {
                const wasInspecting = this.inspectionState.get(tabId);
                if (wasInspecting) {
                    console.log('Page refresh/navigation detected, deactivating inspection on tab:', tabId);
                    this.handlePageRefresh(tabId, tab?.url);
                }
            }
            
            // Clean up deactivated state when page load completes (but preserve inspection state)
            if (changeInfo.status === 'complete') {
                this.deactivatedState.delete(tabId);
                console.log('Tab load complete, cleaned deactivated state:', tabId);
            }
            
            // Handle navigation - deactivate inspection when URL changes
            if (changeInfo.url) {
                this.handleNavigation(tabId, changeInfo.url);
            }
        });

        // Handle tab activation - auto-disable inspection when switching tabs
        chrome.tabs.onActivated.addListener(async (activeInfo) => {
            await this.handleTabSwitch(activeInfo.tabId);
        });

        // Clean up when tabs are closed
        chrome.tabs.onRemoved.addListener((tabId) => {
            this.inspectionState.delete(tabId);
            this.deactivatedState.delete(tabId);
            if (this.lastActiveTab === tabId) {
                this.lastActiveTab = null;
            }
            // Clean up color palette data and state
            this.cleanupColorPaletteData(tabId);
            this.colorPaletteState.delete(tabId);
            this.colorPaletteCache.delete(tabId);
            // Clean up performance metrics
            this.performanceMetrics.delete(tabId);
        });
    }

    async handleMessage(message, sender, sendResponse) {
        let tabId = sender.tab?.id;
        const startTime = Date.now();
        
        console.log('=== BACKGROUND SCRIPT MESSAGE RECEIVED ===');
        console.log('Message:', message);
        console.log('Message type:', message.type);
        console.log('Sender:', sender);
        console.log('Tab ID:', tabId);
        
        try {
            // Validate message structure
            if (!message || !message.type) {
                throw new Error('Invalid message format');
            }

            // For popup messages and other popup-originated messages that need tab ID, get the active tab ID
            const popupMessagesNeedingTabId = [
                'EXTRACT_COLOR_PALETTE',
                'CLEAR_COLOR_PALETTE_CACHE', 
                'GET_COLOR_PALETTE_STATE',
                'GET_STORED_COLOR_PALETTE',
                'GET_DEACTIVATED_STATE'
            ];
            
            if ((message.type.startsWith('POPUP_') || popupMessagesNeedingTabId.includes(message.type)) && !tabId) {
                try {
                    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
                    tabId = activeTab?.id;
                    console.log('Got active tab for popup message:', activeTab ? `ID: ${tabId}, URL: ${activeTab.url}` : 'none');
                    
                    if (!tabId) {
                        throw new Error('No active tab found');
                    }
                } catch (error) {
                    console.error('Failed to get active tab:', error);
                    sendResponse({ success: false, error: 'Could not access current tab. Please ensure you have a valid webpage open.' });
                    return;
                }
            }

            switch (message.type) {
                case 'POPUP_TOGGLE_INSPECTION':
                    await this.handleToggleInspection(tabId, sendResponse);
                    break;
                
                case 'POPUP_GET_INSPECTION_STATE':
                    this.handleGetInspectionState(tabId, sendResponse);
                    break;
                
                case 'POPUP_STOP_INSPECTION':
                    await this.handleStopInspection(tabId, sendResponse);
                    break;
                
                case 'ELEMENT_SELECTED':
                    console.log('Background received ELEMENT_SELECTED:', message);
                    console.log('message.data:', message.data);
                    console.log('message.elementData:', message.elementData);
                    console.log('Calling handleElementSelected with:', message.elementData || message.data);
                    this.handleElementSelected(message.elementData || message.data, tabId, sendResponse);
                    break;
                
                case 'INSPECTION_STOPPED':
                    this.handleInspectionStopped(tabId, message.reason, sendResponse);
                    break;
                
                case 'VALIDATE_PREMIUM_TOKEN':
                    this.handleValidatePremiumToken(message.token, sendResponse);
                    break;
                
                case 'GET_PREMIUM_STATUS':
                    this.handleGetPremiumStatus(sendResponse);
                    break;
                
                case 'ACTIVATE_PREMIUM_TOKEN':
                    this.handleActivatePremiumToken(message.token, sendResponse);
                    break;
                
                case 'DEACTIVATE_PREMIUM':
                    this.handleDeactivatePremium(sendResponse);
                    break;
                
                case 'ERROR_REPORT':
                    this.handleErrorReport(message, tabId, sendResponse);
                    break;
                
                case 'SHOW_ERROR':
                    this.handleShowError(message.message, sendResponse);
                    break;
                
                case 'HEALTH_CHECK':
                    this.handleHealthCheck(tabId, sendResponse);
                    break;
                
                case 'GET_DEACTIVATED_STATE':
                    this.handleGetDeactivatedState(tabId, sendResponse);
                    break;
                
                case 'EXTRACT_COLOR_PALETTE':
                    await this.handleExtractColorPalette(tabId, sendResponse);
                    break;
                
                case 'COLOR_PALETTE_EXTRACTED':
                    this.handleColorPaletteExtracted(message.data, tabId, sendResponse);
                    break;
                
                case 'GET_STORED_COLOR_PALETTE':
                    await this.handleGetStoredColorPalette(tabId, sendResponse);
                    break;
                
                case 'COLOR_SCAN_PERFORMANCE':
                    this.handleColorScanPerformance(message.stats, message.url, tabId, sendResponse);
                    break;
                
                case 'GET_COLOR_PALETTE_STATE':
                    this.handleGetColorPaletteState(tabId, sendResponse);
                    break;
                
                case 'CLEAR_COLOR_PALETTE_CACHE':
                    this.handleClearColorPaletteCache(tabId, sendResponse);
                    break;
                
                case 'COLOR_PALETTE_PRELOADED':
                    this.handleColorPalettePreloaded(message.data, tabId, sendResponse);
                    break;
                
                default:
                    console.log('Unknown message type:', message.type);
                    sendResponse({ success: false, error: 'Unknown message type' });
            }
            
            // Track performance
            this.trackPerformance(message.type, Date.now() - startTime);
            
        } catch (error) {
            console.error('Error handling message:', error);
            this.logError(tabId, 'Message handling error', error);
            sendResponse({ success: false, error: error.message });
        }
    }

    async handleToggleInspection(tabId, sendResponse) {
        try {
            if (!tabId || tabId < 0) {
                throw new Error('No active tab found. Please ensure you have a valid webpage open.');
            }

            // Check if tab is accessible
            let tab;
            try {
                tab = await chrome.tabs.get(tabId);
            } catch (error) {
                throw new Error('Cannot access the current tab. Please refresh and try again.');
            }

            if (!tab) {
                throw new Error('Tab not found. Please refresh the page and try again.');
            }

            // Check for unsupported page types
            if (tab.url.startsWith('chrome://') || 
                tab.url.startsWith('chrome-extension://') || 
                tab.url.startsWith('edge://') ||
                tab.url.startsWith('about:') ||
                tab.url === 'chrome://newtab/' ||
                !tab.url.startsWith('http')) {
                throw new Error('Cannot inspect this page type');
            }

            // Ensure content script is injected
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['content.js']
                });
            } catch (injectionError) {
                // Content script might already be injected, continue
                console.log('Content script injection note:', injectionError.message);
            }

            // Send message to content script to toggle inspection
            const response = await this.sendMessageWithTimeout(tabId, {
                type: 'TOGGLE_INSPECTION'
            }, 5000);
            
            if (!response || !response.success) {
                throw new Error(response?.error || 'Content script communication failed');
            }
            
            // Update state
            this.inspectionState.set(tabId, response.isInspecting);
            
            sendResponse({
                success: true,
                isInspecting: response.isInspecting
            });
        } catch (error) {
            console.error('Failed to toggle inspection:', error);
            this.logError(tabId, 'Toggle inspection failed', error);
            
            let errorMessage = 'Failed to communicate with page. Please navigate to a regular website.';
            if (error.message.includes('Cannot inspect this page type')) {
                errorMessage = 'Cannot inspect Chrome internal pages. Please navigate to a regular website.';
            } else if (error.message.includes('Could not establish connection')) {
                errorMessage = 'Please refresh the page and try again.';
            } else if (error.message.includes('No active tab found')) {
                errorMessage = error.message;
            } else if (error.message.includes('Cannot access the current tab')) {
                errorMessage = error.message;
            } else if (error.message.includes('Tab not found')) {
                errorMessage = error.message;
            }
            
            sendResponse({
                success: false,
                error: errorMessage
            });
        }
    }

    handleGetInspectionState(tabId, sendResponse) {
        const isInspecting = this.inspectionState.get(tabId) || false;
        sendResponse({ isInspecting });
    }

    async handleStopInspection(tabId, sendResponse) {
        try {
            if (!tabId) {
                throw new Error('Invalid tab ID');
            }

            await this.sendMessageWithTimeout(tabId, {
                type: 'STOP_INSPECTION'
            }, 3000);
            
            this.inspectionState.set(tabId, false);
            sendResponse({ success: true });
        } catch (error) {
            console.error('Failed to stop inspection:', error);
            this.logError(tabId, 'Stop inspection failed', error);
            
            // Force update state even if communication failed
            this.inspectionState.set(tabId, false);
            sendResponse({ success: false, error: 'Inspection stopped (with errors)' });
        }
    }

    handleElementSelected(elementData, tabId, sendResponse) {
        console.log('handleElementSelected called with:', elementData);
        console.log('elementData type:', typeof elementData);
        console.log('elementData valid:', !!(elementData && typeof elementData === 'object'));
        
        // Validate elementData before processing
        if (!elementData || typeof elementData !== 'object') {
            console.error('Invalid element data received in background:', elementData);
            if (sendResponse) {
                sendResponse({ success: false, error: 'Invalid element data' });
            }
            return;
        }
        
        // Keep inspection state active for continuous selection
        // Don't set to false - let user manually stop inspection
        
        // Store the selected element data for side panel retrieval
        this.storeElementData(tabId, elementData);
        
        // Notify side panel if it's listening
        console.log('Background sending to side panel:', { elementData: elementData, tabId: tabId });
        this.notifySidePanel('ELEMENT_SELECTED', { elementData: elementData, tabId: tabId });
        
        // Open side panel to show the generated code
        this.openSidePanel();
        
        if (sendResponse) {
            sendResponse({ success: true });
        }
    }

    handleInspectionStopped(tabId, reason, sendResponse) {
        console.log('Inspection stopped:', tabId, reason);
        
        this.inspectionState.set(tabId, false);
        
        // Notify side panel
        this.notifySidePanel('INSPECTION_STOPPED', { reason, tabId });
        
        if (sendResponse) {
            sendResponse({ success: true });
        }
    }

    storeElementData(tabId, elementData) {
        // Store in chrome.storage.local for side panel retrieval
        const key = `element_data_${tabId}`;
        chrome.storage.local.set({
            [key]: {
                data: elementData,
                timestamp: Date.now()
            }
        });
    }

    async notifySidePanel(type, data) {
        try {
            // Try to send message to side panel if it's open
            const message = {
                type: type,
                ...data
            };
            console.log('Background sending to side panel:', message);
            console.log('Message structure check - elementData exists:', !!message.elementData);
            
            // Send to all extension contexts (side panel will receive it)
            chrome.runtime.sendMessage(message).catch(error => {
                console.log('Side panel not available for notification:', type, error);
            });
        } catch (error) {
            // Side panel might not be open, which is fine
            console.log('Side panel not available for notification:', type, error);
        }
    }

    // Premium token validation methods
    handleValidatePremiumToken(token, sendResponse) {
        const isValid = this.validTokens.includes(token);
        sendResponse({ isValid });
    }

    async handleGetPremiumStatus(sendResponse) {
        try {
            const result = await chrome.storage.local.get(['premiumToken', 'premiumActive']);
            const isActive = result.premiumActive && this.validTokens.includes(result.premiumToken);
            
            sendResponse({
                isActive,
                token: isActive ? result.premiumToken : null
            });
        } catch (error) {
            console.error('Error getting premium status:', error);
            sendResponse({ isActive: false, token: null });
        }
    }

    async handleActivatePremiumToken(token, sendResponse) {
        try {
            const isValid = this.validTokens.includes(token);
            
            if (isValid) {
                await chrome.storage.local.set({
                    premiumToken: token,
                    premiumActive: true,
                    premiumActivatedAt: Date.now()
                });
                
                sendResponse({ 
                    success: true, 
                    message: 'Premium token activated successfully!' 
                });
            } else {
                sendResponse({ 
                    success: false, 
                    message: 'Invalid premium token. Please check your token and try again.' 
                });
            }
        } catch (error) {
            console.error('Error activating premium token:', error);
            sendResponse({ 
                success: false, 
                message: 'Failed to activate premium token. Please try again.' 
            });
        }
    }

    async handleDeactivatePremium(sendResponse) {
        try {
            await chrome.storage.local.remove(['premiumToken', 'premiumActive', 'premiumActivatedAt']);
            sendResponse({ 
                success: true, 
                message: 'Premium subscription deactivated.' 
            });
        } catch (error) {
            console.error('Error deactivating premium:', error);
            sendResponse({ 
                success: false, 
                message: 'Failed to deactivate premium. Please try again.' 
            });
        }
    }

    // New helper methods for error handling and performance
    handleErrorReport(message, tabId, sendResponse) {
        try {
            const errorData = {
                message: message.message,
                error: message.error,
                stack: message.stack,
                url: message.url,
                timestamp: Date.now()
            };
            
            this.logError(tabId, message.message, errorData);
            sendResponse({ success: true });
        } catch (error) {
            console.error('Failed to handle error report:', error);
            sendResponse({ success: false });
        }
    }

    handleShowError(errorMessage, sendResponse) {
        try {
            // Try to notify popup about error
            chrome.runtime.sendMessage({
                type: 'SHOW_TOAST',
                message: errorMessage,
                toastType: 'error'
            }).catch(() => {
                // Popup might not be open
                console.log('Error notification sent (popup may not be open)');
            });
            
            sendResponse({ success: true });
        } catch (error) {
            console.error('Failed to show error:', error);
            sendResponse({ success: false });
        }
    }

    async handleHealthCheck(tabId, sendResponse) {
        try {
            const response = await this.sendMessageWithTimeout(tabId, {
                type: 'HEALTH_CHECK'
            }, 2000);
            
            const colorPaletteState = this.colorPaletteState.get(tabId) || {};
            const hasColorCache = this.colorPaletteCache.has(tabId);
            
            sendResponse({
                success: true,
                contentScript: response,
                backgroundService: {
                    inspectionState: this.inspectionState.get(tabId) || false,
                    errorCount: this.errorLogs.get(tabId)?.length || 0,
                    colorPaletteState: {
                        isExtracting: colorPaletteState.isExtracting || false,
                        completed: colorPaletteState.completed || false,
                        failed: colorPaletteState.failed || false,
                        hasCache: hasColorCache,
                        colorCount: colorPaletteState.colorCount || 0
                    }
                }
            });
        } catch (error) {
            const colorPaletteState = this.colorPaletteState.get(tabId) || {};
            const hasColorCache = this.colorPaletteCache.has(tabId);
            
            sendResponse({
                success: false,
                error: 'Content script not responding',
                backgroundService: {
                    inspectionState: this.inspectionState.get(tabId) || false,
                    errorCount: this.errorLogs.get(tabId)?.length || 0,
                    colorPaletteState: {
                        isExtracting: colorPaletteState.isExtracting || false,
                        completed: colorPaletteState.completed || false,
                        failed: colorPaletteState.failed || false,
                        hasCache: hasColorCache,
                        colorCount: colorPaletteState.colorCount || 0
                    }
                }
            });
        }
    }

    // Message sending with timeout
    async sendMessageWithTimeout(tabId, message, timeout = 5000) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                reject(new Error('Message timeout'));
            }, timeout);

            chrome.tabs.sendMessage(tabId, message, (response) => {
                clearTimeout(timer);
                if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                } else {
                    resolve(response || {});
                }
            });
        });
    }

    // Error logging
    logError(tabId, message, error) {
        if (!this.errorLogs.has(tabId)) {
            this.errorLogs.set(tabId, []);
        }
        
        const errorLog = {
            message,
            error: error.message || error,
            stack: error.stack,
            timestamp: Date.now()
        };
        
        const logs = this.errorLogs.get(tabId);
        logs.push(errorLog);
        
        // Keep only last 10 errors per tab
        if (logs.length > 10) {
            logs.shift();
        }
        
        console.error(`Tab ${tabId}: ${message}`, error);
    }

    // Performance tracking
    trackPerformance(messageType, duration) {
        if (!this.performanceMetrics.has(messageType)) {
            this.performanceMetrics.set(messageType, []);
        }
        
        const metrics = this.performanceMetrics.get(messageType);
        metrics.push(duration);
        
        // Keep only last 100 measurements
        if (metrics.length > 100) {
            metrics.shift();
        }
        
        // Log slow operations
        if (duration > 1000) {
            console.warn(`Slow operation: ${messageType} took ${duration}ms`);
        }
    }

    // Utility method to get active tab
    async getActiveTab() {
        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            return tabs[0];
        } catch (error) {
            console.error('Failed to get active tab:', error);
            return null;
        }
    }

    // Open side panel to show results
    async openSidePanel() {
        try {
            const activeTab = await this.getActiveTab();
            if (activeTab) {
                await chrome.sidePanel.open({ tabId: activeTab.id });
                console.log('Side panel opened after element selection');
            }
        } catch (error) {
            console.log('Could not open side panel:', error.message);
            // This is expected in some cases and not critical
        }
    }

    // Keep service worker alive to prevent it from going inactive
    keepAlive() {
        // Set up a periodic ping to keep the service worker active
        setInterval(() => {
            console.log('Service worker keep-alive ping');
        }, 20000); // Ping every 20 seconds
        
        // Also keep alive on message activity
        chrome.runtime.onMessage.addListener(() => {
            // This listener helps keep the service worker active
        });
    }

    // New methods for tab switching behavior
    async handleTabSwitch(newTabId) {
        try {
            console.log('Tab switch detected - from:', this.lastActiveTab, 'to:', newTabId);
            
            // If we have a previous active tab with active inspection, deactivate it
            if (this.lastActiveTab && this.lastActiveTab !== newTabId) {
                const wasInspecting = this.inspectionState.get(this.lastActiveTab);
                console.log('Previous tab inspection state:', wasInspecting);
                
                if (wasInspecting) {
                    console.log('Auto-deactivating inspection on tab switch from', this.lastActiveTab, 'to', newTabId);
                    
                    // Stop inspection on the previous tab
                    try {
                        await this.sendMessageWithTimeout(this.lastActiveTab, {
                            type: 'STOP_INSPECTION'
                        }, 2000);
                    } catch (error) {
                        console.log('Could not stop inspection on previous tab:', error.message);
                    }
                    
                    // Mark as completely deactivated
                    this.inspectionState.set(this.lastActiveTab, false);
                    this.deactivatedState.set(this.lastActiveTab, true);
                    
                    // Show deactivation notification in side panel
                    this.showDeactivationNotification('tab switch');
                }

                // Handle color palette state persistence across tab switches
                const colorPaletteState = this.colorPaletteState.get(this.lastActiveTab);
                if (colorPaletteState && colorPaletteState.isExtracting) {
                    console.log('Color extraction in progress on previous tab, preserving state');
                    // Keep the extraction state but mark it as background
                    this.colorPaletteState.set(this.lastActiveTab, {
                        ...colorPaletteState,
                        backgroundExtraction: true
                    });
                }
            }
            
            // Update lastActiveTab
            this.lastActiveTab = newTabId;
            console.log('Updated lastActiveTab to:', this.lastActiveTab);

            // Notify side panel about tab switch for color palette state updates
            this.notifySidePanel('TAB_SWITCHED', { 
                newTabId: newTabId, 
                previousTabId: this.lastActiveTab !== newTabId ? this.lastActiveTab : null 
            });
        } catch (error) {
            console.error('Error handling tab switch:', error);
        }
    }

    // Handle page refresh events
    async handlePageRefresh(tabId, url) {
        try {
            console.log('Auto-deactivating inspection due to page refresh on tab', tabId, 'url:', url);
            
            // Stop inspection on the refreshing tab
            try {
                await this.sendMessageWithTimeout(tabId, {
                    type: 'STOP_INSPECTION'
                }, 1000); // Shorter timeout for refresh since page is reloading
            } catch (error) {
                console.log('Could not stop inspection on refreshing tab (expected during refresh):', error.message);
            }
            
            // Mark as completely deactivated
            this.inspectionState.set(tabId, false);
            this.deactivatedState.set(tabId, true);

            // Clear color palette cache and state on page refresh
            console.log('Clearing color palette cache due to page refresh on tab', tabId);
            this.colorPaletteCache.delete(tabId);
            this.colorPaletteState.delete(tabId);
            
            // Show deactivation notification in side panel
            this.showDeactivationNotification('page refresh');
        } catch (error) {
            console.error('Error handling page refresh:', error);
        }
    }

    // Handle navigation events
    async handleNavigation(tabId, newUrl) {
        try {
            const wasInspecting = this.inspectionState.get(tabId);
            
            if (wasInspecting) {
                console.log('Auto-deactivating inspection due to navigation on tab', tabId, 'to', newUrl);
                
                // Stop inspection on the navigating tab
                try {
                    await this.sendMessageWithTimeout(tabId, {
                        type: 'STOP_INSPECTION'
                    }, 2000);
                } catch (error) {
                    console.log('Could not stop inspection on navigating tab:', error.message);
                }
                
                // Mark as completely deactivated
                this.inspectionState.set(tabId, false);
                this.deactivatedState.set(tabId, true);
                
                // Show deactivation notification in side panel
                this.showDeactivationNotification('navigation');
            }

            // Handle color palette cache invalidation on navigation
            const cachedData = this.colorPaletteCache.get(tabId);
            if (cachedData && cachedData.url !== newUrl) {
                console.log('Clearing color palette cache due to navigation from', cachedData.url, 'to', newUrl);
                this.colorPaletteCache.delete(tabId);
                this.colorPaletteState.delete(tabId);
            }
        } catch (error) {
            console.error('Error handling navigation:', error);
        }
    }

    showDeactivationNotification(reason = 'tab switch') {
        try {
            let message;
            switch (reason) {
                case 'page refresh':
                    message = 'CSS Inspector was deactivated due to page refresh';
                    break;
                case 'navigation':
                    message = 'CSS Inspector was deactivated due to page navigation';
                    break;
                case 'tab switch':
                default:
                    message = 'CSS Inspector was deactivated due to tab switch';
                    break;
            }
            
            // Send notification to side panel
            this.notifySidePanel('INSPECTION_DEACTIVATED', {
                message: message
            });
        } catch (error) {
            console.log('Could not show deactivation notification:', error.message);
        }
    }

    handleGetDeactivatedState(tabId, sendResponse) {
        const wasDeactivated = this.deactivatedState.get(tabId) || false;
        sendResponse({ wasDeactivated });
    }

    /**
     * Handle color scan performance metrics reporting
     * @param {Object} stats - Performance statistics from color scanner
     * @param {string} url - URL where scan was performed
     * @param {number} tabId - Tab ID
     * @param {Function} sendResponse - Response callback
     */
    handleColorScanPerformance(stats, url, tabId, sendResponse) {
        try {
            // Store performance metrics for monitoring
            if (!this.performanceMetrics.has(tabId)) {
                this.performanceMetrics.set(tabId, []);
            }
            
            const tabMetrics = this.performanceMetrics.get(tabId);
            const performanceEntry = {
                ...stats,
                url: url,
                timestamp: Date.now()
            };
            
            tabMetrics.push(performanceEntry);
            
            // Keep only last 10 performance entries per tab
            if (tabMetrics.length > 10) {
                tabMetrics.shift();
            }
            
            // Log performance warnings
            this.analyzePerformanceMetrics(performanceEntry, tabId);
            
            if (sendResponse) {
                sendResponse({ success: true });
            }
        } catch (error) {
            console.error('Error handling color scan performance:', error);
            if (sendResponse) {
                sendResponse({ success: false, error: error.message });
            }
        }
    }

    /**
     * Analyze performance metrics and log warnings for issues
     * @param {Object} metrics - Performance metrics
     * @param {number} tabId - Tab ID
     */
    analyzePerformanceMetrics(metrics, tabId) {
        try {
            // Check for performance issues
            const warnings = [];
            
            if (parseFloat(metrics.duration) > 8000) {
                warnings.push(`Very slow color scan: ${metrics.duration}`);
            }
            
            if (metrics.errors > 10) {
                warnings.push(`High error count: ${metrics.errors} errors`);
            }
            
            if (metrics.completionRate && parseFloat(metrics.completionRate) < 80) {
                warnings.push(`Low completion rate: ${metrics.completionRate}`);
            }
            
            if (metrics.elementsPerSecond < 100) {
                warnings.push(`Slow processing: ${metrics.elementsPerSecond} elements/sec`);
            }
            
            // Log warnings
            if (warnings.length > 0) {
                console.warn(`ColorScanner Performance Issues (Tab ${tabId}):`, warnings);
            }
            
            // Log successful scans for monitoring
            console.log(`ColorScanner Performance (Tab ${tabId}):`, {
                duration: metrics.duration,
                elements: `${metrics.scannedElements}/${metrics.totalElements}`,
                colors: metrics.uniqueColors,
                rate: `${metrics.elementsPerSecond} elem/sec`,
                errors: metrics.errors
            });
            
        } catch (error) {
            console.error('Error analyzing performance metrics:', error);
        }
    }

    // Color palette extraction methods
    async handleExtractColorPalette(tabId, sendResponse) {
        try {
            if (!tabId || tabId < 0) {
                throw new Error('No active tab found. Please ensure you have a valid webpage open.');
            }

            // Check if tab is accessible
            let tab;
            try {
                tab = await chrome.tabs.get(tabId);
            } catch (error) {
                throw new Error('Cannot access the current tab. Please refresh and try again.');
            }

            if (!tab) {
                throw new Error('Tab not found. Please refresh the page and try again.');
            }

            // Check for unsupported page types
            if (tab.url.startsWith('chrome://') || 
                tab.url.startsWith('chrome-extension://') || 
                tab.url.startsWith('edge://') ||
                tab.url.startsWith('about:') ||
                tab.url === 'chrome://newtab/' ||
                !tab.url.startsWith('http')) {
                throw new Error('Cannot extract colors from this page type');
            }

            // Set extraction state to in progress
            this.colorPaletteState.set(tabId, {
                isExtracting: true,
                startTime: Date.now(),
                url: tab.url
            });

            // Check cache first for same URL
            const cachedData = this.colorPaletteCache.get(tabId);
            if (cachedData && cachedData.url === tab.url && 
                (Date.now() - cachedData.timestamp) < 300000) { // 5 minutes cache
                console.log('Using cached color palette data for tab:', tabId);
                
                // Update state to completed
                this.colorPaletteState.set(tabId, {
                    isExtracting: false,
                    completed: true,
                    url: tab.url,
                    colorCount: cachedData.colors.length
                });

                sendResponse({
                    success: true,
                    colors: cachedData.colors,
                    cached: true
                });
                return;
            }

            // Ensure content script is injected with better error handling
            try {
                // First, try to ping the existing content script
                const pingResponse = await this.sendMessageWithTimeout(tabId, {
                    type: 'HEALTH_CHECK'
                }, 1000);
                
                if (!pingResponse || !pingResponse.success || !pingResponse.initialized || !pingResponse.colorScannerReady || !pingResponse.documentReady) {
                    throw new Error('Content script not fully ready for color extraction');
                }
                
                console.log('Content script already active and fully initialized');
            } catch (pingError) {
                console.log('Content script not fully ready, injecting/re-injecting...', pingError.message);
                
                try {
                    // Force inject content script and colorUtils (this will re-inject if already present)
                    await chrome.scripting.executeScript({
                        target: { tabId: tabId },
                        files: ['colorUtils.js', 'content.js']
                    });
                    
                    // Wait for content script to initialize with retry mechanism
                    let initializationAttempts = 0;
                    const maxAttempts = 10;
                    let verifyResponse = null;
                    
                    while (initializationAttempts < maxAttempts) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                        
                        try {
                            verifyResponse = await this.sendMessageWithTimeout(tabId, {
                                type: 'HEALTH_CHECK'
                            }, 1000);
                            
                            if (verifyResponse && verifyResponse.success && verifyResponse.initialized && verifyResponse.colorScannerReady && verifyResponse.documentReady) {
                                console.log(`Content script fully ready for color extraction after ${initializationAttempts + 1} attempts`);
                                break;
                            }
                        } catch (verifyError) {
                            console.log(`Initialization attempt ${initializationAttempts + 1} failed:`, verifyError.message);
                        }
                        
                        initializationAttempts++;
                    }
                    
                    if (!verifyResponse || !verifyResponse.success || !verifyResponse.initialized || !verifyResponse.colorScannerReady || !verifyResponse.documentReady) {
                        throw new Error(`Content script failed to fully initialize after ${maxAttempts} attempts. Status: ${JSON.stringify(verifyResponse)}`);
                    }
                } catch (injectionError) {
                    throw new Error(`Failed to inject content script: ${injectionError.message}`);
                }
            }

            // Send message to content script to extract color palette with extended timeout
            const response = await this.sendMessageWithTimeout(tabId, {
                type: 'EXTRACT_COLOR_PALETTE'
            }, 15000); // Extended timeout for large pages
            
            if (!response || !response.success) {
                // Update state to failed
                this.colorPaletteState.set(tabId, {
                    isExtracting: false,
                    failed: true,
                    error: response?.error || 'Color extraction failed',
                    url: tab.url
                });
                
                throw new Error(response?.error || 'Color extraction failed');
            }

            // Cache the results
            this.colorPaletteCache.set(tabId, {
                colors: response.colorData?.colors || response.colors || [],
                url: tab.url,
                timestamp: Date.now()
            });

            // Update state to completed
            this.colorPaletteState.set(tabId, {
                isExtracting: false,
                completed: true,
                url: tab.url,
                colorCount: (response.colorData?.colors || response.colors || []).length
            });
            
            // Store the color palette data (non-blocking)
            if (response.colorData) {
                this.storeColorPalette(tabId, tab.url, response.colorData).catch(storageError => {
                    console.warn('Background: Color palette storage failed, but extraction succeeded:', storageError);
                });
            } else {
                console.warn('Background: No colorData in response, skipping storage');
            }
            
            sendResponse({
                success: true,
                colors: response.colorData?.colors || response.colors || [],
                colorData: response.colorData
            });
        } catch (error) {
            console.error('Failed to extract color palette:', error);
            this.logError(tabId, 'Color palette extraction failed', error);
            
            // Update state to failed
            this.colorPaletteState.set(tabId, {
                isExtracting: false,
                failed: true,
                error: error.message,
                url: null
            });
            
            let errorMessage = 'Failed to extract colors from page. Please try again.';
            if (error.message.includes('Cannot extract colors from this page type')) {
                errorMessage = 'Cannot extract colors from Chrome internal pages. Please navigate to a regular website.';
            } else if (error.message.includes('Could not establish connection')) {
                errorMessage = 'Please refresh the page and try again.';
            } else if (error.message.includes('No active tab found')) {
                errorMessage = error.message;
            } else if (error.message.includes('Cannot access the current tab')) {
                errorMessage = error.message;
            } else if (error.message.includes('Tab not found')) {
                errorMessage = error.message;
            }
            
            sendResponse({
                success: false,
                error: errorMessage
            });
        }
    }

    handleColorPaletteExtracted(colorData, tabId, sendResponse) {
        console.log('Color palette extracted:', colorData);
        
        // Validate color data before processing
        if (!colorData || !Array.isArray(colorData.colors)) {
            console.error('Invalid color data received in background:', colorData);
            if (sendResponse) {
                sendResponse({ success: false, error: 'Invalid color data' });
            }
            return;
        }
        
        // Notify side panel about the extracted color palette
        console.log('Background sending color palette to side panel:', { colorData: colorData, tabId: tabId });
        this.notifySidePanel('COLOR_PALETTE_EXTRACTED', { colorData: colorData, tabId: tabId });
        
        // Open side panel to show the color palette
        this.openSidePanel();
        
        if (sendResponse) {
            sendResponse({ success: true });
        }
    }

    handleColorPalettePreloaded(paletteData, tabId, sendResponse) {
        try {
            console.log('Background: Color palette preloaded for tab:', tabId);
            
            // Cache the preloaded results
            this.colorPaletteCache.set(tabId, {
                colors: paletteData.colors || [],
                url: paletteData.url,
                timestamp: paletteData.timestamp,
                preloaded: true
            });

            // Update state to show preload is complete
            this.colorPaletteState.set(tabId, {
                isExtracting: false,
                completed: true,
                preloaded: true,
                url: paletteData.url,
                colorCount: (paletteData.colors || []).length
            });
            
            console.log(`Background: Preloaded ${(paletteData.colors || []).length} colors for tab ${tabId}`);
            
            if (sendResponse) {
                sendResponse({ success: true });
            }
        } catch (error) {
            console.error('Background: Error handling preloaded color palette:', error);
            if (sendResponse) {
                sendResponse({ success: false, error: error.message });
            }
        }
    }

    async storeColorPalette(tabId, url, colorData) {
        try {
            console.log('Background: Attempting to store color palette for tab:', tabId, 'colorData:', colorData);
            
            const key = `color_palette_${tabId}`;
            const paletteData = {
                url: url,
                timestamp: Date.now(),
                colors: colorData?.colors || [],
                totalElements: colorData?.totalElements || 0,
                scanDuration: colorData?.scanDuration || 0
            };
            
            await chrome.storage.local.set({
                [key]: paletteData
            });
            
            console.log('Background: Color palette stored successfully for tab:', tabId);
        } catch (error) {
            console.error('Background: Failed to store color palette:', error);
            this.logError(tabId, 'Color palette storage failed', error);
            throw error; // Re-throw so the caller can handle it
        }
    }

    async getStoredColorPalette(tabId) {
        try {
            const key = `color_palette_${tabId}`;
            const result = await chrome.storage.local.get([key]);
            return result[key] || null;
        } catch (error) {
            console.error('Failed to retrieve color palette:', error);
            this.logError(tabId, 'Color palette retrieval failed', error);
            return null;
        }
    }

    async handleGetStoredColorPalette(tabId, sendResponse) {
        try {
            if (!tabId) {
                throw new Error('Invalid tab ID');
            }

            const colorPalette = await this.getStoredColorPalette(tabId);
            
            sendResponse({
                success: true,
                colorPalette: colorPalette
            });
        } catch (error) {
            console.error('Failed to get stored color palette:', error);
            this.logError(tabId, 'Get stored color palette failed', error);
            
            sendResponse({
                success: false,
                error: 'Failed to retrieve stored color palette'
            });
        }
    }

    async cleanupColorPaletteData(tabId) {
        try {
            const key = `color_palette_${tabId}`;
            await chrome.storage.local.remove([key]);
            console.log('Color palette data cleaned up for tab:', tabId);
        } catch (error) {
            console.error('Failed to cleanup color palette data:', error);
        }
    }

    /**
     * Handle getting color palette state for a tab
     * @param {number} tabId - Tab ID
     * @param {Function} sendResponse - Response callback
     */
    handleGetColorPaletteState(tabId, sendResponse) {
        try {
            const state = this.colorPaletteState.get(tabId) || {
                isExtracting: false,
                completed: false,
                failed: false
            };
            
            const cachedData = this.colorPaletteCache.get(tabId);
            const hasCache = !!cachedData;
            
            sendResponse({
                success: true,
                state: state,
                hasCache: hasCache,
                cacheTimestamp: cachedData?.timestamp || null
            });
        } catch (error) {
            console.error('Failed to get color palette state:', error);
            sendResponse({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * Handle clearing color palette cache for a tab
     * @param {number} tabId - Tab ID
     * @param {Function} sendResponse - Response callback
     */
    handleClearColorPaletteCache(tabId, sendResponse) {
        try {
            this.colorPaletteCache.delete(tabId);
            this.colorPaletteState.delete(tabId);
            
            // Also clear storage
            this.cleanupColorPaletteData(tabId);
            
            console.log('Color palette cache cleared for tab:', tabId);
            sendResponse({ success: true });
        } catch (error) {
            console.error('Failed to clear color palette cache:', error);
            sendResponse({
                success: false,
                error: error.message
            });
        }
    }

    // Cleanup method
    cleanup() {
        this.inspectionState.clear();
        this.deactivatedState.clear();
        this.colorPaletteState.clear();
        this.colorPaletteCache.clear();
        this.errorLogs.clear();
        this.performanceMetrics.clear();
        this.lastActiveTab = null;
        console.log('Background service cleanup completed');
    }
}

// Initialize the background service
const backgroundService = new BackgroundService();

// Cleanup on extension shutdown
chrome.runtime.onSuspend?.addListener(() => {
    backgroundService.cleanup();
});
