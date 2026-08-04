import { useState } from 'react';
import {
  fetchTimelineSource,
  compileTimeline,
  saveTimelineToGoogleDocs
} from '../utils/journalUtils';
import { buildDailyTimeline, isSameLocation } from '../../functions/location-utils';

export function useJournalTimeline({
  selectedDate,
  docName,
  isGoogleConnected,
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
    stremio: 'idle'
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
    stremio: null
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
  const [unknownLocationsToName, setUnknownLocationsToName] = useState(() => journalAppStateCache?.unknownLocationsToName ?? []);

  // Step 1: fetch the timeline preview and surface unknown locations
  const handleGenerateDailyHistory = async () => {
    setTimelineStep('generating');
    setTimelineData(null);
    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);
    setMaxVisitedStep(2);
    setUnknownLocationsToName([]);

    const initialStatuses = {
      spotify: 'loading',
      youtube: 'loading',
      fortnite: 'loading',
      locations: 'loading',
      todos: 'loading',
      calendar: 'loading',
      notes: 'loading',
      chrome: 'loading',
      stremio: 'loading'
    };
    setSourceStatuses(initialStatuses);
    setSourceCounts({
      spotify: null,
      youtube: null,
      fortnite: null,
      locations: null,
      todos: null,
      calendar: null,
      notes: null,
      chrome: null,
      stremio: null
    });

    let spotifyData = null;
    let youtubeData = null;
    let fortniteData = null;
    let locationsData = null;
    let todosData = null;
    let calendarData = null;
    let notesData = null;
    let chromeData = null;
    let stremioData = null;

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
          const res = await fetchWithMinTime('locations', 2400);
          locationsData = res;
          setSourceStatuses(prev => ({ ...prev, locations: 'success' }));
          setSourceCounts(prev => ({ ...prev, locations: res.locations?.length || 0 }));
        } catch (err) {
          console.error('Locations fetch error:', err);
          setSourceStatuses(prev => ({ ...prev, locations: 'error' }));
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
      })()
    ];

    try {
      await Promise.all(fetchPromises);

      // Cache raw data in state
      setRawSpotifyData(spotifyData);
      setRawYoutubeData(youtubeData);
      setRawFortniteData(fortniteData);
      setRawLocationsData(locationsData);
      setRawTodosData(todosData);
      setRawCalendarData(calendarData);
      setRawNotesData(notesData);
      setRawChromeData(chromeData);
      setRawStremioData(stremioData);

      const { unknownLocations: unknowns } = buildDailyTimeline(locationsData?.locations || [], locationsData?.locationNames || []);

      await new Promise(resolve => setTimeout(resolve, 400));

      if (unknowns.length > 0) {
        setUnknownLocationsToName(unknowns);
        setTimelineStep('naming-locations');
        setMaxVisitedStep(2);
      } else {
        // Compile the timeline immediately
        const compileData = {
          spotifyTracks: spotifyData?.spotifyTracks || [],
          ytVideos: youtubeData?.ytVideos || [],
          fortniteMatches: fortniteData?.fortniteMatches || [],
          completedTodos: todosData?.completedTodos || [],
          calendarEvents: calendarData?.calendarEvents || [],
          locations: locationsData?.locations || [],
          locationNames: locationsData?.locationNames || [],
          notes: notesData?.notes || [],
          chromeHistory: chromeData?.chromeHistory || [],
          stremioHistory: stremioData?.stremioHistory || [],
          timezoneOffset: new Date().getTimezoneOffset()
        };
        const finalTimeline = await compileTimeline(compileData);
        setTimelineData(finalTimeline);
        setTimelineStep('review');
        setMaxVisitedStep(3); // Lock next step to Step 3 (Record Audio)
      }
    } catch (err) {
      console.error('Timeline preview error:', err);
      setError(err.message || 'An error occurred while generating the timeline.');
      setTimelineStep(null);
    }
  };

  const handleCompileTimelineWithCachedData = async (locData = rawLocationsData) => {
    setTimelineStep('generating');
    try {
      const compileData = {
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
        timezoneOffset: new Date().getTimezoneOffset()
      };
      const finalTimeline = await compileTimeline(compileData);
      setTimelineData(finalTimeline);
      setTimelineStep('review');
      setMaxVisitedStep(3); // Unlock next step to Step 3 (Record Audio)
    } catch (err) {
      console.error('Timeline compile error:', err);
      setError(err.message || 'An error occurred while compiling the timeline.');
      setTimelineStep(null);
    }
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
      const { unknownLocations: unknowns } = buildDailyTimeline(res?.locations || [], res?.locationNames || []);
      setUnknownLocationsToName(unknowns);

      if (unknowns.length === 0) {
        await handleCompileTimelineWithCachedData(res);
      }
    } catch (err) {
      console.error('Error refetching locations:', err);
      setError(err.message || 'An error occurred while refetching locations.');
    }
  };

  // Step 3: save timeline doc to Google Drive
  const handleSaveTimelineToGoogleDocs = async () => {
    setIsSavingTimeline(true);
    setError(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);

    try {
      const data = await saveTimelineToGoogleDocs({ docName, selectedDate });
      setSavedTimelineDoc(data);
      setShowSuccessDialog(true);
    } catch (err) {
      console.error('Save timeline doc error:', err);
      setError(err.message || 'An error occurred while saving timeline to Google Docs.');
    } finally {
      setIsSavingTimeline(false);
    }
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
    unknownLocationsToName,
    setUnknownLocationsToName,

    handleGenerateDailyHistory,
    handleCompileTimelineWithCachedData,
    handleRefetchLocations,
    handleIgnoreLocationForSession,
    handleSaveTimelineToGoogleDocs
  };
}
