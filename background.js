// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'checkAuth') {
    chrome.storage.local.get(['authToken', 'user'], (result) => {
      sendResponse({ authenticated: !!result.authToken });
    });
    return true; // Keep the message channel open to respond asynchronously
  }
  
  if (request.action === 'openPopup') {
    chrome.action.openPopup();
    sendResponse({ success: true });
    return true;
  }
});

