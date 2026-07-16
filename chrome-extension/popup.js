document.addEventListener('DOMContentLoaded', async () => {
  const backendUrlInput = document.getElementById('backendUrl');
  const apiSecretInput = document.getElementById('apiSecret');
  const saveBtn = document.getElementById('saveBtn');
  const saveFeedback = document.getElementById('saveFeedback');

  const timeRangeSelect = document.getElementById('timeRange');
  const syncBtn = document.getElementById('syncBtn');
  const syncFeedback = document.getElementById('syncFeedback');
  const statusBadge = document.getElementById('status');

  // Load existing configuration
  const settings = await chrome.storage.local.get(['backendUrl', 'apiSecret']);
  if (settings.backendUrl) {
    backendUrlInput.value = settings.backendUrl;
    statusBadge.textContent = 'Active';
    statusBadge.classList.add('connected');
  }
  if (settings.apiSecret) {
    apiSecretInput.value = settings.apiSecret;
  }

  // Save config
  saveBtn.addEventListener('click', async () => {
    const backendUrl = backendUrlInput.value.trim();
    const apiSecret = apiSecretInput.value.trim();

    if (!backendUrl) {
      showFeedback(saveFeedback, 'Backend URL is required.', 'error');
      return;
    }

    await chrome.storage.local.set({ backendUrl, apiSecret });
    statusBadge.textContent = 'Active';
    statusBadge.classList.add('connected');
    showFeedback(saveFeedback, 'Configuration saved successfully!', 'success');
  });

  // Manual Sync
  syncBtn.addEventListener('click', async () => {
    const settings = await chrome.storage.local.get(['backendUrl', 'apiSecret']);
    if (!settings.backendUrl) {
      showFeedback(syncFeedback, 'Please configure and save the connection first.', 'error');
      return;
    }

    setSyncLoading(true);
    showFeedback(syncFeedback, 'Searching history...', 'success');

    try {
      const range = timeRangeSelect.value;
      let startTime = Date.now() - 24 * 60 * 60 * 1000; // default 24h
      if (range === '7d') {
        startTime = Date.now() - 7 * 24 * 60 * 60 * 1000;
      } else if (range === '30d') {
        startTime = Date.now() - 30 * 24 * 60 * 60 * 1000;
      }

      // Query local history
      chrome.history.search({
        text: '',
        startTime: startTime,
        maxResults: 5000
      }, async (historyItems) => {
        if (!historyItems || historyItems.length === 0) {
          showFeedback(syncFeedback, 'No history entries found in range.', 'success');
          setSyncLoading(false);
          return;
        }

        showFeedback(syncFeedback, `Found ${historyItems.length} items. Syncing...`, 'success');

        const getIsLocal = (url) => new Promise((resolve) => {
          chrome.history.getVisits({ url }, (visits) => {
            if (visits && visits.length > 0) {
              const lastVisit = visits[visits.length - 1];
              resolve(lastVisit.isLocal !== false);
            } else {
              resolve(true);
            }
          });
        });

        // Prepare items
        const payload = await Promise.all(historyItems.map(async (item) => {
          const isLocal = await getIsLocal(item.url);
          return {
            url: item.url,
            title: item.title || '',
            visit_time: new Date(item.lastVisitTime || Date.now()).toISOString(),
            typed_count: item.typedCount || 0,
            visit_count: item.visitCount || 0,
            is_local: isLocal
          };
        }));

        // Send to backend in chunks of 200 items
        const chunkSize = 200;
        let successCount = 0;
        let skippedCount = 0;
        const cleanUrl = settings.backendUrl.replace(/\/$/, '');
        const targetUrl = `${cleanUrl}/api/chrome-history-api`;

        const headers = { 'Content-Type': 'application/json' };
        if (settings.apiSecret) {
          headers['Authorization'] = `Bearer ${settings.apiSecret}`;
        }

        for (let i = 0; i < payload.length; i += chunkSize) {
          const chunk = payload.slice(i, i + chunkSize);
          try {
            const res = await fetch(targetUrl, {
              method: 'POST',
              headers: headers,
              body: JSON.stringify(chunk)
            });
            if (res.ok) {
              const data = await res.json();
              successCount += data.count || 0;
              skippedCount += data.skipped || 0;
            } else {
              console.error(`Chunk send failed status: ${res.status}`);
            }
          } catch (e) {
            console.error('Network error during chunk sync:', e);
          }
        }

        const skippedMsg = skippedCount > 0 ? ` (${skippedCount} skipped — URLs too long)` : '';
        showFeedback(syncFeedback, `Synced ${successCount} visits successfully!${skippedMsg}`, 'success');
        setSyncLoading(false);
      });

    } catch (err) {
      console.error(err);
      showFeedback(syncFeedback, 'Error: ' + err.message, 'error');
      setSyncLoading(false);
    }
  });

  function showFeedback(element, message, type) {
    element.className = 'feedback ' + type;
    element.textContent = message;
    setTimeout(() => {
      element.style.display = 'block';
    }, 10);
  }

  function setSyncLoading(isLoading) {
    if (isLoading) {
      syncBtn.disabled = true;
      syncBtn.innerHTML = '<span class="loader"></span>Syncing...';
    } else {
      syncBtn.disabled = false;
      syncBtn.textContent = 'Sync Now';
    }
  }
});
