// Clicking the toolbar icon opens the side panel and grants access to that tab (activeTab).
chrome.action.onClicked.addListener(tab => {
    chrome.sidePanel.open({ windowId: tab.windowId });
    // Tells an already open panel that this tab is now available.
    chrome.runtime.sendMessage({ type: 'access-granted', tabId: tab.id }).catch(() => {});
});

// Versions before 3.0 had another name, and saved page addresses and element text. Remove those.
// Runs each time this script starts, so it doesn't depend on catching the update event.
const KNOWN_KEYS = ['format', 'copies', 'reviewAsked', 'showRenameNotice'];
async function removeOldData() {
    const stored = Object.keys(await chrome.storage.local.get());
    if (stored.every(key => KNOWN_KEYS.includes(key))) return;
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ showRenameNotice: true });
}
removeOldData();
// Listening is enough to make Chrome start this script right after an update.
chrome.runtime.onInstalled.addListener(() => {});
