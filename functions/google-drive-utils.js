/**
 * Google Drive API utilities for journal file operations.
 */

// In-memory cache for resolved folder IDs during function execution lifetime
const folderIdCache = new Map();

/**
 * Finds an existing folder by name (case-insensitive) under the given parent,
 * or creates it if it doesn't exist. Returns the folder's Drive ID.
 */
export async function findOrCreateFolder(accessToken, folderName, parentId = null) {
  const cacheKey = `${parentId || 'root'}:${folderName.toLowerCase()}`;
  if (folderIdCache.has(cacheKey)) {
    return folderIdCache.get(cacheKey);
  }

  // Query all folders under parent (or root) to do case-insensitive matching in JS
  let q = `mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    q += ` and '${parentId}' in parents`;
  } else {
    q += ` and 'root' in parents`;
  }

  const reqHeaders = {
    Authorization: `Bearer ${accessToken}`
  };

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&includeItemsFromAllDrives=true&supportsAllDrives=true`;
  const res = await fetch(searchUrl, {
    headers: reqHeaders
  });

  if (!res.ok) {
    throw new Error(`Failed to search folder "${folderName}": ${res.statusText} (${await res.text()})`);
  }

  const data = await res.json();
  const folders = data.files || [];

  // Case-insensitive comparison
  const matchedFolder = folders.find(f => f.name.toLowerCase() === folderName.toLowerCase());
  if (matchedFolder) {
    folderIdCache.set(cacheKey, matchedFolder.id);
    return matchedFolder.id;
  }

  // Create the folder if it does not exist
  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      ...reqHeaders,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: parentId ? [parentId] : []
    })
  });

  if (!createRes.ok) {
    throw new Error(`Failed to create folder "${folderName}": ${createRes.statusText} (${await createRes.text()})`);
  }

  const folderData = await createRes.json();
  folderIdCache.set(cacheKey, folderData.id);
  return folderData.id;
}

/**
 * Converts plain journal markdown-style text into an HTML document
 * suitable for uploading to Google Drive as a Google Doc.
 */
export function convertJournalTextToHtml(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let html = '<html><head><meta charset="utf-8"></head><body style="font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.5; color: #333333;">';

  let inMainList = false;
  let inSubList = false;
  let inNestedList = false;

  function closeNestedList() {
    if (inNestedList) {
      html += '</ul>';
      inNestedList = false;
    }
  }

  function closeSubList() {
    closeNestedList();
    if (inSubList) {
      html += '</ul>';
      inSubList = false;
    }
  }

  function closeMainList() {
    closeSubList();
    if (inMainList) {
      html += '</ul>';
      inMainList = false;
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (line.startsWith('\t\t•') || line.startsWith('    •')) {
      // Nested sub-bullet (third level)
      if (!inNestedList) {
        if (!inSubList) {
          if (!inMainList) {
            html += '<ul style="list-style-type: none; padding-left: 0;">';
            inMainList = true;
          }
          html += '<ul style="margin-left: 20px; list-style-type: circle; color: #555555; font-size: 10pt;">';
          inSubList = true;
        }
        html += '<ul style="margin-left: 20px; list-style-type: square; color: #777777; font-size: 9.5pt;">';
        inNestedList = true;
      }
      const cleanContent = trimmed.substring(2); // Strip "• "
      html += `<li>${cleanContent}</li>`;
    } else if (line.startsWith('\t-') || line.startsWith('  -')) {
      // Indented sub-event (second level)
      closeNestedList();
      if (!inSubList) {
        if (!inMainList) {
          html += '<ul style="list-style-type: none; padding-left: 0;">';
          inMainList = true;
        }
        html += '<ul style="margin-left: 20px; list-style-type: circle; color: #555555; font-size: 10pt;">';
        inSubList = true;
      }
      const cleanContent = trimmed.substring(2); // Strip "- "
      html += `<li>${cleanContent}</li>`;
    } else if (trimmed === '---') {
      closeMainList();
      html += '<hr style="border: 0; border-top: 1px solid #cccccc; margin: 20px 0;"/>';
    } else if (line.startsWith('#### ')) {
      closeMainList();
      html += `<h4 style="margin: 15px 0 5px 0; font-size: 11pt; color: #334155;">${trimmed.substring(5)}</h4>`;
    } else if (line.startsWith('### ')) {
      closeMainList();
      html += `<h3 style="margin: 20px 0 10px 0; font-size: 12pt; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">${trimmed.substring(4)}</h3>`;
    } else if (line.startsWith('-')) {
      // Main timeline block (first level)
      closeSubList();
      if (!inMainList) {
        html += '<ul style="list-style-type: none; padding-left: 0;">';
        inMainList = true;
      }
      const cleanContent = trimmed.substring(2); // Strip "- "
      html += `<li style="font-weight: bold; margin-top: 15px; font-size: 11pt;">${cleanContent}</li>`;
    } else if (trimmed === 'Daily Timeline') {
      closeMainList();
      // Skip the Daily Timeline title
    } else if (trimmed === '') {
      closeMainList();
      html += '<br/>';
    } else if (trimmed.startsWith('<div')) {
      closeMainList();
      html += trimmed;
    } else {
      closeMainList();
      html += `<p style="margin: 10px 0;">${trimmed}</p>`;
    }
  }

  closeMainList();
  html += '</body></html>';
  return html;
}

/**
 * Saves a journal text entry to Google Drive as a Google Doc under
 * Writing/Journals/<year>/<month>/.
 */
export async function saveJournalDoc(accessToken, text, filename, localDate) {
  let yearStr, monthStr, dayStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    dayStr = dateObj.getUTCDate().toString();
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
    dayStr = now.getDate().toString();
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (folderErr) {
    throw new Error(`Failed to resolve target folder path in Google Drive: ${folderErr.message}`);
  }

  const htmlContent = convertJournalTextToHtml(text);

  // Create a new file in Google Drive converting text/html to a Google Doc (multipart upload)
  const boundary = 'foo_bar_boundary';
  const metadata = JSON.stringify({
    name: filename || `${monthStr} ${dayStr} ${yearStr}`,
    mimeType: 'application/vnd.google-apps.document',
    parents: [monthFolderId]
  });
  const multipartBody = [
    `\r\n--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    metadata,
    `\r\n--${boundary}\r\n`,
    'Content-Type: text/html; charset=UTF-8\r\n\r\n',
    htmlContent,
    `\r\n--${boundary}--\r\n`
  ].join('');

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartBody
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive Upload API Error: ${uploadRes.statusText} - ${errText}`);
  }

  const docData = await uploadRes.json();
  return { docId: docData.id, name: docData.name };
}

/**
 * Saves a journal audio file to Google Drive under
 * Writing/Journals/<year>/<month>/.
 */
export async function saveJournalAudio(accessToken, audioData, audioMimeType, filename, localDate) {
  let yearStr, monthStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (folderErr) {
    throw new Error(`Failed to resolve target folder path in Google Drive: ${folderErr.message}`);
  }

  // Determine file extension from mimeType
  let extension = '.webm';
  if (audioMimeType.includes('ogg')) {
    extension = '.ogg';
  } else if (audioMimeType.includes('wav')) {
    extension = '.wav';
  } else if (audioMimeType.includes('mp4') || audioMimeType.includes('m4a')) {
    extension = '.m4a';
  }

  const audioFilename = `${filename || 'Audio Entry'}${extension}`;

  const boundary = 'foo_bar_boundary_audio';
  const metadata = JSON.stringify({
    name: audioFilename,
    parents: [monthFolderId]
  });

  const multipartBody = [
    `\r\n--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    metadata,
    `\r\n--${boundary}\r\n`,
    `Content-Type: ${audioMimeType}\r\n`,
    'Content-Transfer-Encoding: base64\r\n\r\n',
    audioData,
    `\r\n--${boundary}--\r\n`
  ].join('');

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body: multipartBody
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Google Drive Audio Upload API Error: ${uploadRes.statusText} - ${errText}`);
  }

  const docData = await uploadRes.json();
  return { docId: docData.id, name: docData.name };
}

/**
 * Lists all existing journal dates in Google Drive under Writing/Journals/<year>/<month>
 * or across all journal folders if year/month not specified.
 * Returns an array of date strings formatted YYYY-MM-DD.
 */
export async function listJournalDates(accessToken, year, month) {
  let parentFolderId = null;

  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);

    if (year != null) {
      const yearStr = String(year);
      const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
      if (month != null) {
        // month is 1-indexed (1-12)
        const dateObj = new Date(Date.UTC(year, month - 1, 1));
        const monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
        parentFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
      } else {
        parentFolderId = yearFolderId;
      }
    }
  } catch (err) {
    console.error('Error resolving folder structure for journal dates:', err);
  }

  let q = `mimeType = 'application/vnd.google-apps.document' and trashed = false`;
  if (parentFolderId) {
    q += ` and '${parentFolderId}' in parents`;
  }

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,parents,createdTime)&pageSize=1000&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  const res = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    console.error('Failed to list journal dates from Google Drive:', await res.text());
    return [];
  }

  const data = await res.json();
  const files = data.files || [];

  const dateSet = new Set();

  files.forEach(file => {
    // 1) Match file names like "October 8 2026", "October 08 2026", "October 8, 2026", "2026-10-08"
    const nameStr = file.name.trim();

    // ISO format: 2026-10-08
    const isoMatch = nameStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const fYear = isoMatch[1];
      const fMonth = String(isoMatch[2]).padStart(2, '0');
      const fDay = String(isoMatch[3]).padStart(2, '0');
      dateSet.add(`${fYear}-${fMonth}-${fDay}`);
      return;
    }

    // Written format: "October 8 2026" or "October 8, 2026"
    const textMatch = nameStr.match(/([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
    if (textMatch) {
      const monthName = textMatch[1];
      const day = parseInt(textMatch[2], 10);
      const fileYear = parseInt(textMatch[3], 10);
      const monthDate = new Date(`${monthName} 1, ${fileYear}`);
      if (!isNaN(monthDate.getTime())) {
        const monthNum = String(monthDate.getMonth() + 1).padStart(2, '0');
        const dayNum = String(day).padStart(2, '0');
        dateSet.add(`${fileYear}-${monthNum}-${dayNum}`);
      }
    }
  });

  return Array.from(dateSet);
}

/**
 * Checks whether a journal Google Doc with the given filename already exists
 * in the Writing/Journals/<year>/<month>/ folder on Google Drive.
 */
export async function checkJournalDocExists(accessToken, filename, localDate) {
  let yearStr, monthStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  } else {
    const now = new Date();
    yearStr = now.getFullYear().toString();
    monthStr = now.toLocaleDateString('en-US', { month: 'long' });
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (err) {
    console.error('Error resolving folder path:', err);
    return false;
  }

  const q = `name = '${filename.replace(/'/g, "\\'")}' and '${monthFolderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  const res = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!res.ok) {
    throw new Error(`Failed to search for journal file: ${res.statusText} (${await res.text()})`);
  }

  const data = await res.json();
  return !!(data.files && data.files.length > 0);
}

