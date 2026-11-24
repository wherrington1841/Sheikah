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
export function convertJournalTextToHtml(text, existingTimelineHtml = null) {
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

  function formatInlineLinks(lineStr) {
    if (!lineStr) return '';
    if (/<a\s+[^>]*href=/i.test(lineStr)) {
      return lineStr;
    }
    // Markdown style: [title](url)
    let formatted = lineStr.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, p1, p2) => {
      return `<a href="${p2}" style="color: #0284c7; text-decoration: underline;">${p1}</a>`;
    });
    // Plain text export style: title (https://...)
    formatted = formatted.replace(/([^\n()]+)\s*\((https?:\/\/[^)]+)\)/g, (_match, p1, p2) => {
      if (/<a\s+[^>]*href=/i.test(p1)) return _match;
      return `${p1.trim()} (<a href="${p2}" style="color: #0284c7; text-decoration: underline;">${p2}</a>)`;
    });
    // Standalone URLs: https://...
    formatted = formatted.replace(/(?<!href="|href='|name="|name='|>)\b(https?:\/\/[^\s<"']+)/g, (_match, p1) => {
      return `<a href="${p1}" style="color: #0284c7; text-decoration: underline;">${p1}</a>`;
    });
    return formatted;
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
      const cleanContent = formatInlineLinks(trimmed.substring(2)); // Strip "• "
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
      const cleanContent = formatInlineLinks(trimmed.substring(2)); // Strip "- "
      html += `<li>${cleanContent}</li>`;
    } else if (trimmed === '---') {
      closeMainList();
      html += '<hr style="border: 0; border-top: 1px solid #cccccc; margin: 20px 0;"/>';
    } else if (line.startsWith('#### ')) {
      closeMainList();
      const content = formatInlineLinks(trimmed.substring(5));
      html += `<h4 style="margin: 15px 0 5px 0; font-size: 11pt; color: #334155; font-family: Arial, sans-serif;">${content}</h4>`;
    } else if (line.startsWith('### ')) {
      closeMainList();
      const content = formatInlineLinks(trimmed.substring(4));
      html += `<h3 style="margin: 20px 0 10px 0; font-size: 12pt; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; font-family: Arial, sans-serif;">${content}</h3>`;
    } else if (line.startsWith('-')) {
      // Main timeline block (first level)
      closeSubList();
      if (!inMainList) {
        html += '<ul style="list-style-type: none; padding-left: 0;">';
        inMainList = true;
      }
      const cleanContent = formatInlineLinks(trimmed.substring(2)); // Strip "- "
      html += `<li style="font-weight: bold; margin-top: 15px; font-size: 11pt;">${cleanContent}</li>`;
    } else if (trimmed === 'Daily Timeline') {
      closeMainList();
      // Skip the Daily Timeline title
    } else if (trimmed === '') {
      closeMainList();
      html += '<p style="margin: 0;">&nbsp;</p>';
    } else if (trimmed.startsWith('<div') || trimmed.startsWith('<a name=') || trimmed.startsWith('<a id=') || trimmed.startsWith('<hr')) {
      closeMainList();
      html += trimmed;
    } else {
      closeMainList();
      const content = formatInlineLinks(trimmed);
      html += `<p style="margin: 10px 0;">${content}</p>`;
    }
  }

  closeMainList();
  if (existingTimelineHtml && existingTimelineHtml.trim()) {
    let normalizedTimeline = existingTimelineHtml.trim().replace(/<a\s+(?:name|id)="([^"]+)"(?:\s+(?:name|id)="[^"]+")*\s*>\s*<\/a>/gi, '<a id="$1" name="$1">&nbsp;</a>');
    html += '<hr style="border: 0; border-top: 1px solid #cccccc; margin: 20px 0;"/>' + normalizedTimeline;
  }
  html += '</body></html>';
  return html;
}

/**
 * Saves a journal text entry to Google Drive as a Google Doc under
 * Writing/Journals/<year>/<month>/.
 */
export async function saveJournalDoc(accessToken, text, filename, localDate, existingTimelineHtml = null) {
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

  // Check for existing document for this date to replace in-place
  let existingFileId = null;
  try {
    const q = `'${monthFolderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1000&includeItemsFromAllDrives=true&supportsAllDrives=true`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      const files = searchData.files || [];
      const match = files.find(f => {
        const nameStr = f.name.trim();
        if (localDate && nameStr.includes(localDate)) return true;
        if (monthStr && dayStr && yearStr) {
          const regex = new RegExp(`${monthStr}\\s+0?${dayStr}\\b.*${yearStr}`, 'i');
          if (regex.test(nameStr)) return true;
        }
        return false;
      });
      if (match) existingFileId = match.id;
    }
  } catch (err) {
    console.warn('Error searching for existing journal doc to replace:', err.message);
  }

  const htmlContent = convertJournalTextToHtml(text, existingTimelineHtml);
  const targetName = filename || `${monthStr} ${dayStr} ${yearStr}`;

  const boundary = 'foo_bar_boundary';
  const metadataObj = { name: targetName };
  if (!existingFileId) {
    metadataObj.mimeType = 'application/vnd.google-apps.document';
    metadataObj.parents = [monthFolderId];
  }
  const metadata = JSON.stringify(metadataObj);

  const multipartBody = [
    `\r\n--${boundary}\r\n`,
    'Content-Type: application/json; charset=UTF-8\r\n\r\n',
    metadata,
    `\r\n--${boundary}\r\n`,
    'Content-Type: text/html; charset=UTF-8\r\n\r\n',
    htmlContent,
    `\r\n--${boundary}--\r\n`
  ].join('');

  const uploadUrl = existingFileId 
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&supportsAllDrives=true`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true`;

  const uploadRes = await fetch(uploadUrl, {
    method: existingFileId ? 'PATCH' : 'POST',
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

  // Check for existing audio file for this date to replace in-place
  let existingAudioId = null;
  try {
    const q = `'${monthFolderId}' in parents and mimeType != 'application/vnd.google-apps.document' and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1000&includeItemsFromAllDrives=true&supportsAllDrives=true`;
    const searchRes = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (searchRes.ok) {
      const searchData = await searchRes.json();
      const files = searchData.files || [];
      const match = files.find(f => {
        const nameStr = f.name.trim();
        if (localDate && nameStr.includes(localDate)) return true;
        if (monthStr && dayStr && yearStr) {
          const regex = new RegExp(`${monthStr}\\s+0?${dayStr}\\b.*${yearStr}`, 'i');
          if (regex.test(nameStr)) return true;
        }
        return false;
      });
      if (match) existingAudioId = match.id;
    }
  } catch (err) {
    console.warn('Error searching for existing audio file to replace:', err.message);
  }

  // Determine file extension from mimeType
  const lowerMime = (audioMimeType || '').toLowerCase();
  let extension = '.webm';
  if (lowerMime.includes('mpeg') || lowerMime.includes('mp3')) {
    extension = '.mp3';
  } else if (lowerMime.includes('ogg')) {
    extension = '.ogg';
  } else if (lowerMime.includes('wav')) {
    extension = '.wav';
  } else if (lowerMime.includes('mp4') || lowerMime.includes('m4a')) {
    extension = '.m4a';
  }

  const cleanBaseName = (filename || 'Audio Entry').replace(/\s*-\s*unedited$/i, '').trim() || 'Audio Entry';
  const audioFilename = `${cleanBaseName}${extension}`;

  const boundary = 'foo_bar_boundary_audio';
  const metadataObj = { name: audioFilename };
  if (!existingAudioId) {
    metadataObj.parents = [monthFolderId];
  }
  const metadata = JSON.stringify(metadataObj);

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

  const uploadUrl = existingAudioId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingAudioId}?uploadType=multipart&supportsAllDrives=true`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true`;

  const uploadRes = await fetch(uploadUrl, {
    method: existingAudioId ? 'PATCH' : 'POST',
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

  const dateMap = new Map();

  files.forEach(file => {
    const nameStr = file.name.trim();
    const isUnedited = /unedited/i.test(nameStr);
    let dateStr = null;

    // ISO format: 2026-10-08
    const isoMatch = nameStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const fYear = isoMatch[1];
      const fMonth = String(isoMatch[2]).padStart(2, '0');
      const fDay = String(isoMatch[3]).padStart(2, '0');
      dateStr = `${fYear}-${fMonth}-${fDay}`;
    } else {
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
          dateStr = `${fileYear}-${monthNum}-${dayNum}`;
        }
      }
    }

    if (dateStr) {
      const existing = dateMap.get(dateStr);
      if (!existing) {
        dateMap.set(dateStr, { date: dateStr, status: isUnedited ? 'unedited' : 'edited', isEdited: !isUnedited });
      } else if (!isUnedited) {
        dateMap.set(dateStr, { date: dateStr, status: 'edited', isEdited: true });
      }
    }
  });

  return Array.from(dateMap.values());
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

/**
 * Parses the HTML version of a journal Google Doc to extract the original
 * HTML timeline section (everything after the divider or timeline header/list).
 */
export function parseJournalDocHtml(rawHtml) {
  if (!rawHtml) return { existingTimelineHtml: null };

  let bodyContent = rawHtml;
  const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  if (bodyMatch) {
    bodyContent = bodyMatch[1];
  }

  const dividerRegex = /(?:<hr[^>]*>|<p[^>]*>\s*(?:<span[^>]*>)?\s*(?:-{3,}|_{3,})\s*(?:<\/span>)?\s*<\/p>|(?:<h\d[^>]*>|<p[^>]*>)\s*(?:<span[^>]*>)?\s*Daily Timeline|(?:<h\d[^>]*>|<p[^>]*>)\s*(?:<span[^>]*>)?\s*Web Browsing Details|<li[^>]*>\s*(?:<span[^>]*>)?\s*[-•]?\s*[📍🚙🏠📱💻])/i;

  const match = bodyContent.match(dividerRegex);
  if (match) {
    const matchIndex = match.index;
    let timelineHtml = bodyContent.slice(matchIndex).trim();
    timelineHtml = timelineHtml.replace(/^(?:<hr[^>]*>|<p[^>]*>\s*(?:<span[^>]*>)?\s*(?:-{3,}|_{3,})\s*(?:<\/span>)?\s*<\/p>)\s*/i, '').trim();
    timelineHtml = timelineHtml.replace(/<a\s+(?:name|id)="([^"]+)"(?:\s+(?:name|id)="[^"]+")*\s*>\s*<\/a>/gi, '<a id="$1" name="$1">&nbsp;</a>');
    return { existingTimelineHtml: timelineHtml };
  }

  return { existingTimelineHtml: null };
}

/**
 * Parses a journal document, separating the clean journal text from the
 * timeline section (everything after signifiers like ---, ___, Daily Timeline, etc).
 */
export function parseJournalDocContent(fullText) {
  if (!fullText) return { text: '', existingTimelineSection: null };
  const signifierRegex = /\n\s*(?:-{3,}|_{3,}|<hr\s*\/?>|#+\s*Daily Timeline|Daily Timeline|#+\s*Web Browsing Details|Web Browsing Details|- [📍🚙🏠📱💻])/i;
  const matchIndex = fullText.search(signifierRegex);
  if (matchIndex !== -1) {
    const text = fullText.slice(0, matchIndex).trim();
    const rawSection = fullText.slice(matchIndex).trim();
    const cleanSection = rawSection.replace(/^(?:-{3,}|_{3,}|<hr\s*\/?>)\s*\n?/i, '').trim();
    return {
      text,
      existingTimelineSection: cleanSection
    };
  }
  return {
    text: fullText.trim(),
    existingTimelineSection: null
  };
}

export function extractJournalText(fullText) {
  return parseJournalDocContent(fullText).text;
}

/**
 * Fetches the raw text content of an existing journal Google Doc for a given date
 * in Writing/Journals/<year>/<month>/.
 */
export async function getJournalDocContent(accessToken, localDate) {
  let yearStr, monthStr, dayStr;
  if (localDate) {
    const parts = localDate.split('-');
    const dateObj = new Date(Date.UTC(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2])));
    yearStr = dateObj.getUTCFullYear().toString();
    monthStr = dateObj.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
    dayStr = dateObj.getUTCDate().toString();
  } else {
    return null;
  }

  let monthFolderId;
  try {
    const writingFolderId = await findOrCreateFolder(accessToken, 'Writing');
    const journalsFolderId = await findOrCreateFolder(accessToken, 'Journals', writingFolderId);
    const yearFolderId = await findOrCreateFolder(accessToken, yearStr, journalsFolderId);
    monthFolderId = await findOrCreateFolder(accessToken, monthStr, yearFolderId);
  } catch (err) {
    console.error('Error resolving folder path for getJournalDocContent:', err);
    return null;
  }

  const q = `'${monthFolderId}' in parents and mimeType = 'application/vnd.google-apps.document' and trashed = false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,createdTime)&pageSize=1000&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  const res = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    console.error('Failed to list files for getJournalDocContent:', await res.text());
    return null;
  }

  const data = await res.json();
  const files = data.files || [];

  // Look for file matching date pattern
  const targetFile = files.find(f => {
    const nameStr = f.name.trim();
    if (nameStr.includes(localDate)) return true;
    const regex = new RegExp(`${monthStr}\\s+0?${dayStr}\\b.*${yearStr}`, 'i');
    return regex.test(nameStr);
  });

  if (!targetFile) return null;

  // Export as text/plain
  const exportUrl = `https://www.googleapis.com/drive/v3/files/${targetFile.id}/export?mimeType=text/plain`;
  const exportRes = await fetch(exportUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!exportRes.ok) {
    console.error(`Failed to export journal doc "${targetFile.name}":`, await exportRes.text());
    return null;
  }

  const rawText = await exportRes.text();
  const parsed = parseJournalDocContent(rawText);

  let existingTimelineHtml = null;
  try {
    const exportHtmlUrl = `https://www.googleapis.com/drive/v3/files/${targetFile.id}/export?mimeType=text/html`;
    const exportHtmlRes = await fetch(exportHtmlUrl, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (exportHtmlRes.ok) {
      const rawHtml = await exportHtmlRes.text();
      const parsedHtml = parseJournalDocHtml(rawHtml);
      existingTimelineHtml = parsedHtml.existingTimelineHtml;
    }
  } catch (htmlErr) {
    console.warn('Could not export HTML for timeline preservation:', htmlErr.message);
  }

  return {
    fileId: targetFile.id,
    name: targetFile.name,
    text: parsed.text,
    existingTimelineSection: parsed.existingTimelineSection,
    existingTimelineHtml
  };
}

