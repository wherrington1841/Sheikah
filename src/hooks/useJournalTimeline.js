import { useState, useEffect, useRef } from 'react';
import {
  fetchTimelineSource,
  compileTimeline,
  saveTimelineToGoogleDocs,
  getDistanceMeters
} from '../utils/journalUtils';
import { buildDailyTimeline, isSameLocation } from '../../functions/location-utils';
import { getJournalDraft } from '../utils/audioStorage.js';

// Helper to build timeline items with transit sections and name merging
export const buildFormattedTimelineItems = (locs, locNames, currentItemsToPreserve = []) => {
  const { timeline: locationTimeline } = buildDailyTimeline(locs || [], locNames || []);
  const locationSegments = locationTimeline.filter(item => item.locEntry);

  // Auto-merge adjacent locations that share the exact same label/name
  const mergedLocations = [];
  for (const item of locationSegments) {
    const itemLabel = (item.label || '').trim().toLowerCase();
    if (mergedLocations.length > 0) {
      const prev = mergedLocations[mergedLocations.length - 1];
      const prevLabel = (prev.label || '').trim().toLowerCase();

      if (itemLabel && prevLabel && itemLabel === prevLabel) {
        prev.endTimestamp = item.endTimestamp || item.timestamp;
        continue;
      }
    }
    mergedLocations.push({ ...item });
  }

  // Calculate travel/stay items
  const timelineItems = [];
  for (let i = 0; i < mergedLocations.length; i++) {
    const item = mergedLocations[i];
    timelineItems.push(item);

    if (i < mergedLocations.length - 1) {
      const currentEnd = item.endTimestamp ? new Date(item.endTimestamp).getTime() : new Date(item.timestamp).getTime();
      const nextStart = new Date(mergedLocations[i + 1].timestamp).getTime();
      if (nextStart - currentEnd > 5 * 60 * 1000) {
        timelineItems.push({
          label: 'In Transit',
          start: item.endTimestamp || item.timestamp,
          end: mergedLocations[i + 1].timestamp
        });
      }
    }
  }

  // If currentItemsToPreserve exists (user has performed deletions or active edits in UI),
  // preserve the exact list structure & user deletions, updating location names with fresh locNames
  if (currentItemsToPreserve && currentItemsToPreserve.length > 0) {
    const updatedUserItems = currentItemsToPreserve.map(item => {
      if (item.label === 'In Transit') return { ...item };
      const loc = item.locEntry || (item.latitude != null ? item : null);
      if (!loc) return { ...item };

      const matchedNameEntry = locNames.find(n => {
        if (!n.latitude || !n.longitude || loc.latitude == null || loc.longitude == null) return false;
        return getDistanceMeters(loc.latitude, loc.longitude, n.latitude, n.longitude) <= (n.radius_meters || 150);
      });

      if (matchedNameEntry) {
        return {
          ...item,
          label: matchedNameEntry.display_name
        };
      }
      return { ...item };
    });

    // Merge adjacent blocks that share identical labels after name update
    const mergedUserItems = [];
    for (const item of updatedUserItems) {
      if (mergedUserItems.length === 0) {
        mergedUserItems.push(item);
        continue;
      }

      const prev = mergedUserItems[mergedUserItems.length - 1];
      const prevLabel = (prev.label || '').trim().toLowerCase();
      const currLabel = (item.label || '').trim().toLowerCase();

      if (prevLabel && currLabel && prevLabel === currLabel) {
        const prevStart = prev.start || prev.timestamp;
        const prevEnd = prev.end || prev.endTimestamp || prevStart;
        const currStart = item.start || item.timestamp;
        const currEnd = item.end || item.endTimestamp || currStart;

        const mergedStart = new Date(prevStart).getTime() < new Date(currStart).getTime() ? prevStart : currStart;
        const mergedEnd = new Date(prevEnd).getTime() > new Date(currEnd).getTime() ? prevEnd : currEnd;

        mergedUserItems[mergedUserItems.length - 1] = {
          ...prev,
          start: mergedStart,
          end: mergedEnd,
          endTimestamp: mergedEnd
        };
      } else {
        mergedUserItems.push(item);
      }
    }

    return mergedUserItems;
  }

  const finalMerged = [];
  for (const item of timelineItems) {
    if (finalMerged.length === 0) {
      finalMerged.push(item);
      continue;
    }

    const prevLocation = finalMerged[finalMerged.length - 1];
    const prevLabel = (prevLocation.label || '').trim().toLowerCase();
    const currLabel = (item.label || '').trim().toLowerCase();

    if (
      finalMerged.length >= 2 &&
      item.label !== 'In Transit' &&
      finalMerged[finalMerged.length - 1].label === 'In Transit' &&
      finalMerged[finalMerged.length - 2].label !== 'In Transit'
    ) {
      const targetPrevLoc = finalMerged[finalMerged.length - 2];
      const targetPrevLabel = (targetPrevLoc.label || '').trim().toLowerCase();
      const transitBlock = finalMerged[finalMerged.length - 1];

      const tStart = new Date(transitBlock.start || transitBlock.timestamp).getTime();
      const tEnd = new Date(transitBlock.end || transitBlock.endTimestamp || transitBlock.start).getTime();
      const transitDurationMinutes = (tEnd - tStart) / (1000 * 60);

      if (targetPrevLabel && currLabel && targetPrevLabel === currLabel && transitDurationMinutes <= 15) {
        finalMerged.pop(); // Remove the intermediate short 'In Transit' block
        const pStart = targetPrevLoc.start || targetPrevLoc.timestamp;
        const pEnd = targetPrevLoc.end || targetPrevLoc.endTimestamp || pStart;
        const cStart = item.start || item.timestamp;
        const cEnd = item.end || item.endTimestamp || cStart;

        const mergedStart = new Date(pStart).getTime() < new Date(cStart).getTime() ? pStart : cStart;
        const mergedEnd = new Date(pEnd).getTime() > new Date(cEnd).getTime() ? pEnd : cEnd;

        finalMerged[finalMerged.length - 1] = {
          ...targetPrevLoc,
          start: mergedStart,
          end: mergedEnd,
          endTimestamp: mergedEnd
        };
        continue;
      }
    }

    finalMerged.push(item);
  }

  return finalMerged;
};

const NON_LOCATION_SOURCES = [
  { id: 'spotify', countKey: 'spotifyTracks' },
  { id: 'youtube', countKey: 'ytVideos' },
  { id: 'fortnite', countKey: 'fortniteMatches' },
  { id: 'todos', countKey: 'completedTodos' },
  { id: 'calendar', countKey: 'calendarEvents' },
  { id: 'notes', countKey: 'notes' },
  { id: 'chrome', countKey: 'chromeHistory' },
  { id: 'stremio', countKey: 'stremioHistory' },
  { id: 'steam', countKey: 'steamHistory' },
  { id: 'nintendo', countKey: 'nintendoHistory' }
];

const INITIAL_SOURCE_STATUSES = {
  spotify: 'idle',
  youtube: 'idle',
  fortnite: 'idle',
  locations: 'idle',
  todos: 'idle',
  calendar: 'idle',
  notes: 'idle',
  chrome: 'idle',
  stremio: 'idle',
  steam: 'idle',
  nintendo: 'idle'
};

const INITIAL_SOURCE_COUNTS = {
  spotify: null,
  youtube: null,
  fortnite: null,
  locations: null,
  todos: null,
  calendar: null,
  notes: null,
  chrome: null,
  stremio: null,
  steam: null,
  nintendo: null
};

export function useJournalTimeline({
  selectedDate,
  docName,
  isGoogleConnected,
  isEdited = false,
  setError,
  setMaxVisitedStep,
  setShowSuccessDialog,
  journalAppStateCache
}) {
  const [timelineStep, setTimelineStep] = useState(() => journalAppStateCache?.timelineStep ?? null);
  const [timelineData, setTimelineData] = useState(() => journalAppStateCache?.timelineData ?? null);
  const [sourceStatuses, setSourceStatuses] = useState(() => journalAppStateCache?.sourceStatuses ?? { ...INITIAL_SOURCE_STATUSES });
  const [sourceCounts, setSourceCounts] = useState(() => journalAppStateCache?.sourceCounts ?? { ...INITIAL_SOURCE_COUNTS });
  const [isCompilingTimeline, setIsCompilingTimeline] = useState(false);
  const [isSavingTimeline, setIsSavingTimeline] = useState(false);
  const [savedTimelineDoc, setSavedTimelineDoc] = useState(() => journalAppStateCache?.savedTimelineDoc ?? null);

  // Raw data caching for geofence radius changes and timeline recompiling
  const [rawSpotifyData, setRawSpotifyData] = useState(() => journalAppStateCache?.rawSpotifyData ?? null);
  const [rawYoutubeData, setRawYoutubeData] = useState(() => journalAppStateCache?.rawYoutubeData ?? null);
  const [rawFortniteData, setRawFortniteData] = useState(() => journalAppStateCache?.rawFortniteData ?? null);
  const [rawLocationsData, setRawLocationsData] = useState(() => journalAppStateCache?.rawLocationsData ?? null);
  const [rawTodosData, setRawTodosData] = useState(() => journalAppStateCache?.rawTodosData ?? null);
  const [rawCalendarData, setRawCalendarData] = useState(() => journalAppStateCache?.rawCalendarData ?? null);
  const [rawNotesData, setRawNotesData] = useState(() => journalAppStateCache?.rawNotesData ?? null);
  const [rawChromeData, setRawChromeData] = useState(() => journalAppStateCache?.rawChromeData ?? null);
  const [rawStremioData, setRawStremioData] = useState(() => journalAppStateCache?.rawStremioData ?? null);
  const [rawSteamData, setRawSteamData] = useState(() => journalAppStateCache?.rawSteamData ?? null);
  const [rawNintendoData, setRawNintendoData] = useState(() => journalAppStateCache?.rawNintendoData ?? null);
  const [unknownLocationsToName, setUnknownLocationsToName] = useState(() => journalAppStateCache?.unknownLocationsToName ?? []);
  const prevFetchedDateRef = useRef(null);
  const prefetchRef = useRef(null);

  const rawDataSetters = {
    spotify: setRawSpotifyData,
    youtube: setRawYoutubeData,
    fortnite: setRawFortniteData,
    todos: setRawTodosData,
    calendar: setRawCalendarData,
    notes: setRawNotesData,
    chrome: setRawChromeData,
    stremio: setRawStremioData,
    steam: setRawSteamData,
    nintendo: setRawNintendoData
  };

  // Start fetching all non-location sources in parallel (no artificial delays)
  const startNonLocationPrefetch = (dateToFetch) => {
    if (prefetchRef.current) {
      prefetchRef.current.cancelled = true;
    }

    const session = {
      date: dateToFetch,
      cancelled: false,
      isComplete: false,
      results: {},
      promise: null
    };
    prefetchRef.current = session;

    setSourceStatuses(prev => {
      const next = { ...prev };
      NON_LOCATION_SOURCES.forEach(({ id }) => {
        next[id] = 'loading';
      });
      return next;
    });
    setSourceCounts(prev => {
      const next = { ...prev };
      NON_LOCATION_SOURCES.forEach(({ id }) => {
        next[id] = null;
      });
      return next;
    });

    const fetchPromises = NON_LOCATION_SOURCES.map(async ({ id, countKey }) => {
      try {
        const res = await fetchTimelineSource({ source: id, selectedDate: dateToFetch });
        if (session.cancelled) return;
        session.results[id] = res;
        rawDataSetters[id](res);
        setSourceStatuses(prev => ({ ...prev, [id]: 'success' }));
        setSourceCounts(prev => ({ ...prev, [id]: res[countKey]?.length || 0 }));
      } catch (err) {
        if (session.cancelled) return;
        console.error(`${id} fetch error:`, err);
        setSourceStatuses(prev => ({ ...prev, [id]: 'error' }));
      }
    });

    session.promise = Promise.all(fetchPromises).then(() => {
      if (!session.cancelled) {
        session.isComplete = true;
      }
      return session.results;
    });

    return session;
  };

  // Auto-fetch location data AND prefetch all non-location sources when selectedDate changes
  useEffect(() => {
    let isMounted = true;

    if (prevFetchedDateRef.current && prevFetchedDateRef.current !== selectedDate) {
      setUnknownLocationsToName([]);
    }
    prevFetchedDateRef.current = selectedDate;

    setTimelineData(null);
    setSavedTimelineDoc(null);
    setTimelineStep('naming-locations');
    setRawLocationsData(null);
    setRawSpotifyData(null);
    setRawYoutubeData(null);
    setRawFortniteData(null);
    setRawTodosData(null);
    setRawCalendarData(null);
    setRawNotesData(null);
    setRawChromeData(null);
    setRawStremioData(null);
    setRawSteamData(null);
    setRawNintendoData(null);

    setSourceStatuses({
      ...INITIAL_SOURCE_STATUSES,
      locations: 'loading'
    });
    setSourceCounts({ ...INITIAL_SOURCE_COUNTS });

    const loadLocations = async () => {
      try {
        let hasDraft = false;
        // Check IndexedDB draft first before calling backend
        const draft = await getJournalDraft();
        if (isMounted && draft && draft.selectedDate === selectedDate && draft.unknownLocationsToName && draft.unknownLocationsToName.length > 0) {
          setUnknownLocationsToName(draft.unknownLocationsToName);
          setSourceStatuses(prev => ({ ...prev, locations: 'success' }));
          setSourceCounts(prev => ({ ...prev, locations: draft.unknownLocationsToName.length }));
          hasDraft = true;
        }

        const res = await fetchTimelineSource({ source: 'locations', selectedDate });
        if (!isMounted) return;

        setRawLocationsData(res);
        setSourceStatuses(prev => ({ ...prev, locations: 'success' }));
        if (!hasDraft) {
          setSourceCounts(prev => ({ ...prev, locations: res.locations?.length || 0 }));
          const timelineItems = buildFormattedTimelineItems(res?.locations, res?.locationNames);
          setUnknownLocationsToName(timelineItems);
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('Location auto-fetch error:', err);
        setSourceStatuses(prev => ({ ...prev, locations: 'error' }));
        setError(err.message || 'An error occurred while fetching location data.');
      }
    };

    loadLocations();
    const prefetchSession = startNonLocationPrefetch(selectedDate);

    return () => {
      isMounted = false;
      prefetchSession.cancelled = true;
    };
  }, [selectedDate]);

  const buildCompilePayload = (results = {}, locData = rawLocationsData) => ({
    userTimelineItems: unknownLocationsToName,
    spotifyTracks: results.spotify?.spotifyTracks ?? rawSpotifyData?.spotifyTracks ?? [],
    ytVideos: results.youtube?.ytVideos ?? rawYoutubeData?.ytVideos ?? [],
    fortniteMatches: results.fortnite?.fortniteMatches ?? rawFortniteData?.fortniteMatches ?? [],
    completedTodos: results.todos?.completedTodos ?? rawTodosData?.completedTodos ?? [],
    calendarEvents: results.calendar?.calendarEvents ?? rawCalendarData?.calendarEvents ?? [],
    locations: locData?.locations || [],
    locationNames: locData?.locationNames || [],
    notes: results.notes?.notes ?? rawNotesData?.notes ?? [],
    chromeHistory: results.chrome?.chromeHistory ?? rawChromeData?.chromeHistory ?? [],
    chromeGroups: results.chrome?.chromeGroups ?? rawChromeData?.chromeGroups ?? null,
    stremioHistory: results.stremio?.stremioHistory ?? rawStremioData?.stremioHistory ?? [],
    steamHistory: results.steam?.steamHistory ?? rawSteamData?.steamHistory ?? [],
    nintendoHistory: results.nintendo?.nintendoHistory ?? rawNintendoData?.nintendoHistory ?? [],
    timezoneOffset: new Date().getTimezoneOffset()
  });

  // Force a fresh fetch of all non-location sources and compile (used for explicit Re-generate)
  const handleGenerateDailyHistory = async () => {
    const isRefreshingReview = timelineStep === 'review' && Boolean(timelineData);
    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);

    if (isRefreshingReview) {
      setIsCompilingTimeline(true);
    } else {
      setTimelineStep('generating');
      setTimelineData(null);
      setMaxVisitedStep(2);
    }

    const session = startNonLocationPrefetch(selectedDate);

    try {
      const results = await session.promise;
      if (session.cancelled) return;

      const compileData = buildCompilePayload(results, rawLocationsData);
      const finalTimeline = await compileTimeline(compileData);
      if (session.cancelled) return;

      setTimelineData(finalTimeline);
      setTimelineStep('review');
      setMaxVisitedStep(3); // Unlock next step to Step 3 (Record Audio)
    } catch (err) {
      console.error('Timeline preview error:', err);
      setError(err.message || 'An error occurred while generating the timeline.');
      if (!isRefreshingReview) {
        setTimelineStep('naming-locations');
      }
    } finally {
      setIsCompilingTimeline(false);
    }
  };

  // Compile timeline immediately using prefetched data (only showing the loading grid if prefetch is still in flight)
  const handleCompileTimelineWithCachedData = async (locData = rawLocationsData) => {
    const session = prefetchRef.current;

    // If no prefetch exists for the active date, perform a fresh fetch
    if (!session || session.date !== selectedDate) {
      return await handleGenerateDailyHistory();
    }

    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);

    const needsToWaitForPrefetch = !session.isComplete;
    if (needsToWaitForPrefetch) {
      setTimelineStep('generating');
      setMaxVisitedStep(2);
    } else {
      setIsCompilingTimeline(true);
    }

    try {
      const results = needsToWaitForPrefetch ? await session.promise : session.results;
      if (session.cancelled) return;

      const compileData = buildCompilePayload(results, locData);
      const finalTimeline = await compileTimeline(compileData);
      if (session.cancelled) return;

      setTimelineData(finalTimeline);
      setTimelineStep('review');
      setMaxVisitedStep(3); // Unlock next step to Step 3 (Record Audio)
    } catch (err) {
      console.error('Timeline compile error:', err);
      setError(err.message || 'An error occurred while compiling the timeline.');
      setTimelineStep('naming-locations');
    } finally {
      setIsCompilingTimeline(false);
    }
  };

  const handleRemoveLocationItem = (indexToRemove) => {
    setUnknownLocationsToName(prev => {
      if (indexToRemove < 0 || indexToRemove >= prev.length) return prev;

      const target = prev[indexToRemove];
      const isTransit = target.label === 'In Transit';

      const updated = [...prev];

      if (isTransit) {
        // Splice out the deleted 'In Transit' block completely
        updated.splice(indexToRemove, 1);
      } else {
        // Convert target location item to 'In Transit'
        const start = target.start || target.timestamp || (target.locEntry && (target.locEntry.firstTimestamp || target.locEntry.timestamp));
        const end = target.end || target.endTimestamp || (target.locEntry && target.locEntry.lastTimestamp) || start;

        updated[indexToRemove] = {
          label: 'In Transit',
          start,
          end
        };
      }

      // Step 1: Merge adjacent 'In Transit' blocks
      const transitMerged = [];
      for (const item of updated) {
        if (transitMerged.length > 0 && transitMerged[transitMerged.length - 1].label === 'In Transit' && item.label === 'In Transit') {
          const prevItem = transitMerged[transitMerged.length - 1];
          const prevStart = prevItem.start || prevItem.timestamp;
          const prevEnd = prevItem.end || prevItem.endTimestamp || prevStart;
          const currStart = item.start || item.timestamp;
          const currEnd = item.end || item.endTimestamp || currStart;

          const mergedStart = new Date(prevStart).getTime() < new Date(currStart).getTime() ? prevStart : currStart;
          const mergedEnd = new Date(prevEnd).getTime() > new Date(currEnd).getTime() ? prevEnd : currEnd;

          transitMerged[transitMerged.length - 1] = {
            label: 'In Transit',
            start: mergedStart,
            end: mergedEnd
          };
        } else {
          transitMerged.push({ ...item });
        }
      }

      // Step 2: Auto-merge identical location blocks separated by short transit gaps (<= 15 mins) or directly adjacent (no transit gap)
      const finalMerged = [];
      for (const item of transitMerged) {
        if (finalMerged.length === 0) {
          finalMerged.push(item);
          continue;
        }

        const prevLocation = finalMerged[finalMerged.length - 1];
        const prevLabel = (prevLocation.label || '').trim().toLowerCase();
        const currLabel = (item.label || '').trim().toLowerCase();

        // Case A: Directly adjacent blocks with the same label
        if (item.label !== 'In Transit' && prevLocation.label !== 'In Transit' && prevLabel && currLabel && prevLabel === currLabel) {
          const prevStart = prevLocation.start || prevLocation.timestamp;
          const prevEnd = prevLocation.end || prevLocation.endTimestamp || prevStart;
          const currStart = item.start || item.timestamp;
          const currEnd = item.end || item.endTimestamp || currStart;

          const mergedStart = new Date(prevStart).getTime() < new Date(currStart).getTime() ? prevStart : currStart;
          const mergedEnd = new Date(prevEnd).getTime() > new Date(currEnd).getTime() ? prevEnd : currEnd;

          finalMerged[finalMerged.length - 1] = {
            ...prevLocation,
            start: mergedStart,
            end: mergedEnd,
            endTimestamp: mergedEnd
          };
          continue;
        }

        // Case B: Same location separated by a short 'In Transit' block (<= 15 mins)
        if (
          finalMerged.length >= 2 &&
          item.label !== 'In Transit' &&
          finalMerged[finalMerged.length - 1].label === 'In Transit' &&
          finalMerged[finalMerged.length - 2].label !== 'In Transit'
        ) {
          const targetPrevLoc = finalMerged[finalMerged.length - 2];
          const targetPrevLabel = (targetPrevLoc.label || '').trim().toLowerCase();
          const transitBlock = finalMerged[finalMerged.length - 1];

          const tStart = new Date(transitBlock.start || transitBlock.timestamp).getTime();
          const tEnd = new Date(transitBlock.end || transitBlock.endTimestamp || transitBlock.start).getTime();
          const transitDurationMinutes = (tEnd - tStart) / (1000 * 60);

          if (targetPrevLabel && currLabel && targetPrevLabel === currLabel && transitDurationMinutes <= 15) {
            finalMerged.pop(); // Remove the intermediate short 'In Transit' block
            const pStart = targetPrevLoc.start || targetPrevLoc.timestamp;
            const pEnd = targetPrevLoc.end || targetPrevLoc.endTimestamp || pStart;
            const cStart = item.start || item.timestamp;
            const cEnd = item.end || item.endTimestamp || cStart;

            const mergedStart = new Date(pStart).getTime() < new Date(cStart).getTime() ? pStart : cStart;
            const mergedEnd = new Date(pEnd).getTime() > new Date(cEnd).getTime() ? pEnd : cEnd;

            finalMerged[finalMerged.length - 1] = {
              ...targetPrevLoc,
              start: mergedStart,
              end: mergedEnd,
              endTimestamp: mergedEnd
            };
            continue;
          }
        }

        finalMerged.push(item);
      }

      return finalMerged;
    });
  };

  const handleIgnoreLocationForSession = (locToIgnore) => {
    // 1. Remove from unknown locations UI list
    let remainingUnknowns = [];
    setUnknownLocationsToName(prev => {
      remainingUnknowns = prev.filter(loc => !isSameLocation(loc, locToIgnore));
      return remainingUnknowns;
    });

    // 2. Filter out raw locations matching this location for the session
    let updatedLocData = rawLocationsData;
    if (rawLocationsData?.locations) {
      const filteredLocations = rawLocationsData.locations.filter(
        loc => !isSameLocation(loc, locToIgnore)
      );
      updatedLocData = {
        ...rawLocationsData,
        locations: filteredLocations
      };
      setRawLocationsData(updatedLocData);
    }

    // 3. If no unknown locations remain, automatically compile the timeline
    if (remainingUnknowns.length === 0) {
      handleCompileTimelineWithCachedData(updatedLocData);
    }
  };

  const handleRefetchLocations = async (dateParam = selectedDate) => {
    try {
      const res = await fetchTimelineSource({ source: 'locations', selectedDate: dateParam });
      setRawLocationsData(res);

      setUnknownLocationsToName(prev => {
        return buildFormattedTimelineItems(res?.locations, res?.locationNames, prev);
      });
    } catch (err) {
      console.error('Error refetching locations:', err);
      setError(err.message || 'An error occurred while refetching locations.');
    }
  };

  const handleResetLocations = async (dateParam = selectedDate) => {
    try {
      setSourceStatuses(prev => ({ ...prev, locations: 'loading' }));
      const res = await fetchTimelineSource({ source: 'locations', selectedDate: dateParam });
      setRawLocationsData(res);
      setSourceStatuses(prev => ({ ...prev, locations: 'success' }));
      setSourceCounts(prev => ({ ...prev, locations: res.locations?.length || 0 }));

      const freshItems = buildFormattedTimelineItems(res?.locations, res?.locationNames);
      setUnknownLocationsToName(freshItems);
    } catch (err) {
      console.error('Error resetting locations:', err);
      setSourceStatuses(prev => ({ ...prev, locations: 'error' }));
      setError(err.message || 'An error occurred while resetting location blocks.');
    }
  };

  // Step 3: save timeline doc to Google Drive
  const handleSaveTimelineToGoogleDocs = async () => {
    setIsSavingTimeline(true);
    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);

    let finalDocName = docName.trim();
    if (!isEdited) {
      if (!/\s*-\s*unedited$/i.test(finalDocName)) {
        finalDocName = `${finalDocName} - UNEDITED`;
      }
    } else {
      finalDocName = finalDocName.replace(/\s*-\s*unedited$/i, '');
    }

    try {
      const data = await saveTimelineToGoogleDocs({
        docName: finalDocName,
        selectedDate,
        userTimelineItems: unknownLocationsToName
      });
      setSavedTimelineDoc(data);
      setShowSuccessDialog(true);
    } catch (err) {
      console.error('Save timeline doc error:', err);
      setError(err.message || 'An error occurred while saving timeline to Google Docs.');
    } finally {
      setIsSavingTimeline(false);
    }
  };

  const handleAddLocationItem = (newItem) => {
    setUnknownLocationsToName(prev => [...prev, newItem]);
  };

  const handleUpdateLocationItem = (indexToUpdate, updatedItem) => {
    setUnknownLocationsToName(prev => {
      if (indexToUpdate < 0 || indexToUpdate >= prev.length) return prev;
      const updated = [...prev];
      updated[indexToUpdate] = updatedItem;
      return updated;
    });
  };

  return {
    timelineStep,
    setTimelineStep,
    timelineData,
    setTimelineData,
    sourceStatuses,
    setSourceStatuses,
    sourceCounts,
    setSourceCounts,
    isCompilingTimeline,
    isSavingTimeline,
    savedTimelineDoc,
    setSavedTimelineDoc,
    rawSpotifyData,
    setRawSpotifyData,
    rawYoutubeData,
    setRawYoutubeData,
    rawFortniteData,
    setRawFortniteData,
    rawLocationsData,
    setRawLocationsData,
    rawTodosData,
    setRawTodosData,
    rawCalendarData,
    setRawCalendarData,
    rawNotesData,
    setRawNotesData,
    rawChromeData,
    setRawChromeData,
    rawStremioData,
    setRawStremioData,
    rawSteamData,
    setRawSteamData,
    rawNintendoData,
    setRawNintendoData,
    unknownLocationsToName,
    setUnknownLocationsToName,

    handleGenerateDailyHistory,
    handleCompileTimelineWithCachedData,
    handleRefetchLocations,
    handleResetLocations,
    handleIgnoreLocationForSession,
    handleRemoveLocationItem,
    handleAddLocationItem,
    handleUpdateLocationItem,
    handleSaveTimelineToGoogleDocs
  };
}
