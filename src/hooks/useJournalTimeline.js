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
  const [sourceStatuses, setSourceStatuses] = useState(() => journalAppStateCache?.sourceStatuses ?? {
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
  });
  const [sourceCounts, setSourceCounts] = useState(() => journalAppStateCache?.sourceCounts ?? {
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
  });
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

  // Auto-fetch location data when selectedDate changes or on initial mount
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

    setSourceStatuses({
      spotify: 'idle',
      youtube: 'idle',
      fortnite: 'idle',
      locations: 'loading',
      todos: 'idle',
      calendar: 'idle',
      notes: 'idle',
      chrome: 'idle',
      stremio: 'idle',
      steam: 'idle',
      nintendo: 'idle'
    });

    setSourceCounts({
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
    });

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

    return () => {
      isMounted = false;
    };
  }, [selectedDate]);

  // Step 2: fetch remaining sources and compile the full daily history
  const handleGenerateDailyHistory = async () => {
    setTimelineStep('generating');
    setTimelineData(null);
    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);
    setMaxVisitedStep(2);

    const initialStatuses = {
      spotify: 'loading',
      youtube: 'loading',
      fortnite: 'loading',
      locations: sourceStatuses.locations || 'success',
      todos: 'loading',
      calendar: 'loading',
      notes: 'loading',
      chrome: 'loading',
      stremio: 'loading',
      steam: 'loading',
      nintendo: 'loading'
    };
    setSourceStatuses(initialStatuses);
    setSourceCounts(prev => ({
      ...prev,
      spotify: null,
      youtube: null,
      fortnite: null,
      todos: null,
      calendar: null,
      notes: null,
      chrome: null,
      stremio: null,
      steam: null,
      nintendo: null
    }));

    let spotifyData = null;
    let youtubeData = null;
    let fortniteData = null;
    let todosData = null;
    let calendarData = null;
    let notesData = null;
    let chromeData = null;
    let stremioData = null;
    let steamData = null;
    let nintendoData = null;

    const fetchWithMinTime = async (source, minMs) => {
      const start = Date.now();
      let data = null;
      let error = null;
      try {
        data = await fetchTimelineSource({ source, selectedDate });
      } catch (err) {
        error = err;
      }
      const elapsed = Date.now() - start;
      if (elapsed < minMs) {
        await new Promise(resolve => setTimeout(resolve, minMs - elapsed));
      }
      if (error) throw error;
      return data;
    };

    const fetchPromises = [
      (async () => {
        try {
          const res = await fetchWithMinTime('spotify', 600);
          spotifyData = res;
          setSourceStatuses(prev => ({ ...prev, spotify: 'success' }));
          setSourceCounts(prev => ({ ...prev, spotify: res.spotifyTracks?.length || 0 }));
        } catch (err) {
          console.error('Spotify fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, spotify: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('youtube', 1200);
          youtubeData = res;
          setSourceStatuses(prev => ({ ...prev, youtube: 'success' }));
          setSourceCounts(prev => ({ ...prev, youtube: res.ytVideos?.length || 0 }));
        } catch (err) {
          console.error('YouTube fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, youtube: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('fortnite', 1800);
          fortniteData = res;
          setSourceStatuses(prev => ({ ...prev, fortnite: 'success' }));
          setSourceCounts(prev => ({ ...prev, fortnite: res.fortniteMatches?.length || 0 }));
        } catch (err) {
          console.error('Fortnite fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, fortnite: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('todos', 2400);
          todosData = res;
          setSourceStatuses(prev => ({ ...prev, todos: 'success' }));
          setSourceCounts(prev => ({ ...prev, todos: res.completedTodos?.length || 0 }));
        } catch (err) {
          console.error('Todos fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, todos: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('calendar', 2400);
          calendarData = res;
          setSourceStatuses(prev => ({ ...prev, calendar: 'success' }));
          setSourceCounts(prev => ({ ...prev, calendar: res.calendarEvents?.length || 0 }));
        } catch (err) {
          console.error('Calendar fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, calendar: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('notes', 2400);
          notesData = res;
          setSourceStatuses(prev => ({ ...prev, notes: 'success' }));
          setSourceCounts(prev => ({ ...prev, notes: res.notes?.length || 0 }));
        } catch (err) {
          console.error('Notes fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, notes: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('chrome', 2400);
          chromeData = res;
          setSourceStatuses(prev => ({ ...prev, chrome: 'success' }));
          setSourceCounts(prev => ({ ...prev, chrome: res.chromeHistory?.length || 0 }));
        } catch (err) {
          console.error('Chrome history fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, chrome: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('stremio', 1800);
          stremioData = res;
          setSourceStatuses(prev => ({ ...prev, stremio: 'success' }));
          setSourceCounts(prev => ({ ...prev, stremio: res.stremioHistory?.length || 0 }));
        } catch (err) {
          console.error('Stremio fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, stremio: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('steam', 1800);
          steamData = res;
          setSourceStatuses(prev => ({ ...prev, steam: 'success' }));
          setSourceCounts(prev => ({ ...prev, steam: res.steamHistory?.length || 0 }));
        } catch (err) {
          console.error('Steam fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, steam: 'error' }));
        }
      })(),
      (async () => {
        try {
          const res = await fetchWithMinTime('nintendo', 1800);
          nintendoData = res;
          setSourceStatuses(prev => ({ ...prev, nintendo: 'success' }));
          setSourceCounts(prev => ({ ...prev, nintendo: res.nintendoHistory?.length || 0 }));
        } catch (err) {
          console.error('Nintendo fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, nintendo: 'error' }));
        }
      })()
    ];

    try {
      await Promise.all(fetchPromises);

      // Cache raw data in state
      setRawSpotifyData(spotifyData);
      setRawYoutubeData(youtubeData);
      setRawFortniteData(fortniteData);
      setRawTodosData(todosData);
      setRawCalendarData(calendarData);
      setRawNotesData(notesData);
      setRawChromeData(chromeData);
      setRawStremioData(stremioData);
      setRawSteamData(steamData);
      setRawNintendoData(nintendoData);

      await new Promise(resolve => setTimeout(resolve, 400));

      // Compile the timeline using user-edited location state
      const compileData = {
        userTimelineItems: unknownLocationsToName,
        spotifyTracks: spotifyData?.spotifyTracks || [],
        ytVideos: youtubeData?.ytVideos || [],
        fortniteMatches: fortniteData?.fortniteMatches || [],
        completedTodos: todosData?.completedTodos || [],
        calendarEvents: calendarData?.calendarEvents || [],
        locations: rawLocationsData?.locations || [],
        locationNames: rawLocationsData?.locationNames || [],
        notes: notesData?.notes || [],
        chromeHistory: chromeData?.chromeHistory || [],
        stremioHistory: stremioData?.stremioHistory || [],
        steamHistory: steamData?.steamHistory || [],
        nintendoHistory: nintendoData?.nintendoHistory || [],
        timezoneOffset: new Date().getTimezoneOffset()
      };
      const finalTimeline = await compileTimeline(compileData);
      setTimelineData(finalTimeline);
      setTimelineStep('review');
      setMaxVisitedStep(3); // Lock next step to Step 3 (Record Audio)
    } catch (err) {
      console.error('Timeline preview error:', err);
      setError(err.message || 'An error occurred while generating the timeline.');
      setTimelineStep('naming-locations');
    }
  };

  const handleCompileTimelineWithCachedData = async (locData = rawLocationsData) => {
    // If remaining data sources have not been loaded yet, trigger handleGenerateDailyHistory
    if (!rawSpotifyData && !rawYoutubeData && !rawCalendarData) {
      return await handleGenerateDailyHistory();
    }

    setTimelineStep('generating');
    try {
      const compileData = {
        userTimelineItems: unknownLocationsToName,
        spotifyTracks: rawSpotifyData?.spotifyTracks || [],
        ytVideos: rawYoutubeData?.ytVideos || [],
        fortniteMatches: rawFortniteData?.fortniteMatches || [],
        completedTodos: rawTodosData?.completedTodos || [],
        calendarEvents: rawCalendarData?.calendarEvents || [],
        locations: locData?.locations || [],
        locationNames: locData?.locationNames || [],
        notes: rawNotesData?.notes || [],
        chromeHistory: rawChromeData?.chromeHistory || [],
        stremioHistory: rawStremioData?.stremioHistory || [],
        steamHistory: rawSteamData?.steamHistory || [],
        nintendoHistory: rawNintendoData?.nintendoHistory || [],
        timezoneOffset: new Date().getTimezoneOffset()
      };
      const finalTimeline = await compileTimeline(compileData);
      setTimelineData(finalTimeline);
      setTimelineStep('review');
      setMaxVisitedStep(3); // Unlock next step to Step 3 (Record Audio)
    } catch (err) {
      console.error('Timeline compile error:', err);
      setError(err.message || 'An error occurred while compiling the timeline.');
      setTimelineStep('naming-locations');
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
