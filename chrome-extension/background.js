// Helper to send a visit to the backend
async function sendVisitToBackend(visit) {
  const settings = await chrome.storage.local.get(['backendUrl', 'apiSecret']);
  if (!settings.backendUrl) {
    console.log('Sync skipped: Backend URL not configured in extension.');
    return;
  }

  // Clean the URL to check
  const url = settings.backendUrl.replace(/\/$/, '');
  const targetUrl = `${url}/api/chrome-history-api`;

  const headers = {
    'Content-Type': 'application/json'
  };

  if (settings.apiSecret) {
    headers['Authorization'] = `Bearer ${settings.apiSecret}`;
  }

  try {
    const payload = {
      url: visit.url,
      title: visit.title || '',
      visit_time: new Date(visit.lastVisitTime || Date.now()).toISOString(),
      typed_count: visit.typedCount || 0,
      visit_count: visit.visitCount || 0,
      is_local: visit.is_local !== false
    };

    console.log('Syncing visit to backend:', payload);
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Server returned status: ${response.status}`);
    }
    console.log('Successfully synced visit.');
  } catch (error) {
    console.error('Failed to sync visit to backend:', error);
  }
}

// Listen for visits in real-time
chrome.history.onVisited.addListener((historyItem) => {
  // Synced items from other devices (like iPhone) might not have lastVisitTime
  // populated on the historyItem at the moment of sync. We query getVisits to find
  // the actual timestamp of the last visit to this URL.
  chrome.history.getVisits({ url: historyItem.url }, (visits) => {
    let isLocal = true;
    if (visits && visits.length > 0) {
      const mostRecentVisit = visits[visits.length - 1];
      if (mostRecentVisit && mostRecentVisit.visitTime) {
        historyItem.lastVisitTime = mostRecentVisit.visitTime;
      }
      if (mostRecentVisit && 'isLocal' in mostRecentVisit) {
        isLocal = mostRecentVisit.isLocal !== false;
      }
    }
    historyItem.is_local = isLocal;
    sendVisitToBackend(historyItem);
  });
});
