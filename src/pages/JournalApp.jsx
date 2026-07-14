import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, Loader2, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import JournalHeader from '../components/journal/JournalHeader';
import WizardSteps from '../components/journal/WizardSteps';
import StepDateAndName from '../components/journal/StepDateAndName';
import StepTimeline from '../components/journal/StepTimeline';
import StepRecording from '../components/journal/StepRecording';
import StepTranscription from '../components/journal/StepTranscription';
import SaveSuccessDialog from '../components/journal/SaveSuccessDialog';
import LocationEditModal from '../components/journal/LocationEditModal';

import { useAudioRecorder } from '../hooks/useAudioRecorder';
import {
  checkGoogleOAuth,
  transcribeAudio,
  saveToGoogleDocs,
  fetchTimelineSource,
  compileTimeline,
  saveLocationName,
  saveTimelineToGoogleDocs,
  getUnknownLocations
} from '../utils/journalUtils';

const stepTitles = [
  'Select Date',
  'Generate Timeline',
  'Record Audio',
  'Transcribe Audio',
  'Save'
];

const getJournalDate = () => {
  const now = new Date();
  if (now.getHours() < 3) {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return yesterday;
  }
  return now;
};

let journalAppStateCache = null;

const locationKey = (loc) =>
  loc.address
    ? loc.address.replace(/\s+/g, ' ').trim().toLowerCase()
    : `${loc.latitude},${loc.longitude}`;

function JournalApp() {
  const navigate = useNavigate();

  // Google OAuth connection state
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Audio Recorder Hook
  const {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    isPlaying,
    canvasRef,
    audioPlaybackRef,
    startRecording,
    stopRecording,
    togglePlayAudio,
    handleAudioEnded,
    handleRetake,
    formatTime,
    setAudioBlob,
    setAudioUrl
  } = useAudioRecorder();

  // Load audio states from cache if available on mount
  useEffect(() => {
    if (journalAppStateCache) {
      if (journalAppStateCache.audioBlob) {
        setAudioBlob(journalAppStateCache.audioBlob);
      }
      if (journalAppStateCache.audioUrl) {
        setAudioUrl(journalAppStateCache.audioUrl);
      }
    }
  }, [setAudioBlob, setAudioUrl]);

  // Transcription & Saving states
  const [transcription, setTranscription] = useState(() => journalAppStateCache?.transcription ?? '');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [docName, setDocName] = useState(() => journalAppStateCache?.docName ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [savedDoc, setSavedDoc] = useState(() => journalAppStateCache?.savedDoc ?? null);
  const [error, setError] = useState(null);

  // Timeline preview / location naming states
  const [timelineStep, setTimelineStep] = useState(() => journalAppStateCache?.timelineStep ?? null);
  const [timelineData, setTimelineData] = useState(() => journalAppStateCache?.timelineData ?? null);
  const [sourceStatuses, setSourceStatuses] = useState(() => journalAppStateCache?.sourceStatuses ?? {
    spotify: 'idle',
    youtube: 'idle',
    fortnite: 'idle',
    locations: 'idle'
  });
  const [sourceCounts, setSourceCounts] = useState(() => journalAppStateCache?.sourceCounts ?? {
    spotify: null,
    youtube: null,
    fortnite: null,
    locations: null
  });
  const [locationNameDrafts, setLocationNameDrafts] = useState(() => journalAppStateCache?.locationNameDrafts ?? {});
  const [isSavingLocationNames, setIsSavingLocationNames] = useState(false);
  const [locationNamesSavedSuccess, setLocationNamesSavedSuccess] = useState(() => journalAppStateCache?.locationNamesSavedSuccess ?? false);
  const [isSavingTimeline, setIsSavingTimeline] = useState(false);
  const [savedTimelineDoc, setSavedTimelineDoc] = useState(() => journalAppStateCache?.savedTimelineDoc ?? null);

  const [showSuccessDialog, setShowSuccessDialog] = useState(() => journalAppStateCache?.showSuccessDialog ?? false);

  // Raw data caching for geofence radius changes and timeline recompiling
  const [rawSpotifyData, setRawSpotifyData] = useState(() => journalAppStateCache?.rawSpotifyData ?? null);
  const [rawYoutubeData, setRawYoutubeData] = useState(() => journalAppStateCache?.rawYoutubeData ?? null);
  const [rawFortniteData, setRawFortniteData] = useState(() => journalAppStateCache?.rawFortniteData ?? null);
  const [rawLocationsData, setRawLocationsData] = useState(() => journalAppStateCache?.rawLocationsData ?? null);
  const [unknownLocationsToName, setUnknownLocationsToName] = useState(() => journalAppStateCache?.unknownLocationsToName ?? []);

  // Modal settings states
  const [activeLocationToEdit, setActiveLocationToEdit] = useState(null);
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [isDeletingLocation, setIsDeletingLocation] = useState(false);

  // Wizard state management
  const [currentStep, setCurrentStep] = useState(() => journalAppStateCache?.currentStep ?? 1);
  const [maxVisitedStep, setMaxVisitedStep] = useState(() => journalAppStateCache?.maxVisitedStep ?? 1);

  const [aiSuggestions, setAiSuggestions] = useState({});
  const [fetchingAiSuggestions, setFetchingAiSuggestions] = useState(false);

  const fetchBatchSuggestions = async (unknownsList) => {
    if (!unknownsList || unknownsList.length === 0) return;
    setFetchingAiSuggestions(true);
    try {
      const locationsPayload = unknownsList.map((loc, idx) => ({
        id: locationKey(loc),
        address: loc.address,
        latitude: loc.latitude,
        longitude: loc.longitude
      }));

      const res = await fetch('/journal-api', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'suggestBatchLocationNames',
          locations: locationsPayload
        })
      });
      if (res.ok) {
        const data = await res.json();
        const newSuggestions = {};
        if (data.suggestions) {
          data.suggestions.forEach(item => {
            newSuggestions[item.id] = item.suggestion;
          });
          setAiSuggestions(prev => ({ ...prev, ...newSuggestions }));
        }
      }
    } catch (err) {
      console.error('Error fetching batch AI suggestions:', err);
    } finally {
      setFetchingAiSuggestions(false);
    }
  };

  useEffect(() => {
    if (unknownLocationsToName && unknownLocationsToName.length > 0) {
      const missing = unknownLocationsToName.filter(loc => !aiSuggestions[locationKey(loc)]);
      if (missing.length > 0) {
        fetchBatchSuggestions(missing);
      }
    }
  }, [unknownLocationsToName]);

  const [selectedDate, setSelectedDate] = useState(() => {
    if (journalAppStateCache?.selectedDate) {
      return journalAppStateCache.selectedDate;
    }
    const d = getJournalDate();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });

  const prevDateRef = useRef(selectedDate);

  useEffect(() => {
    if (!selectedDate) return;
    const parts = selectedDate.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const dateObj = new Date(year, monthIdx, day);
      const monthStr = dateObj.toLocaleDateString('en-US', { month: 'long' });
      setDocName(`${monthStr} ${day} ${year}`);
    }

    // Only clear states if selectedDate has changed after mounting
    if (prevDateRef.current !== selectedDate) {
      setTimelineData(null);
      setTimelineStep(null);
      setSourceStatuses({
        spotify: 'idle',
        youtube: 'idle',
        fortnite: 'idle',
        locations: 'idle'
      });
      setSourceCounts({
        spotify: null,
        youtube: null,
        fortnite: null,
        locations: null
      });
      setLocationNameDrafts({});
      setSavedDoc(null);
      setSavedTimelineDoc(null);
      setShowSuccessDialog(false);
      setLocationNamesSavedSuccess(false);
      setError(null);
      setCurrentStep(1);
      setMaxVisitedStep(1);
      setAudioBlob(null);
      setAudioUrl(null);
      setRawSpotifyData(null);
      setRawYoutubeData(null);
      setRawFortniteData(null);
      setRawLocationsData(null);
      setUnknownLocationsToName([]);
    }
    prevDateRef.current = selectedDate;
  }, [selectedDate]);

  // Keep cache in sync with state variables
  useEffect(() => {
    journalAppStateCache = {
      selectedDate,
      currentStep,
      maxVisitedStep,
      timelineStep,
      timelineData,
      sourceStatuses,
      sourceCounts,
      locationNameDrafts,
      locationNamesSavedSuccess,
      transcription,
      audioBlob,
      audioUrl,
      savedDoc,
      savedTimelineDoc,
      showSuccessDialog,
      docName,
      rawSpotifyData,
      rawYoutubeData,
      rawFortniteData,
      rawLocationsData,
      unknownLocationsToName
    };
  }, [
    selectedDate,
    currentStep,
    maxVisitedStep,
    timelineStep,
    timelineData,
    sourceStatuses,
    sourceCounts,
    locationNameDrafts,
    locationNamesSavedSuccess,
    transcription,
    audioBlob,
    audioUrl,
    savedDoc,
    savedTimelineDoc,
    showSuccessDialog,
    docName,
    rawSpotifyData,
    rawYoutubeData,
    rawFortniteData,
    rawLocationsData,
    unknownLocationsToName
  ]);

  const stepContainerRef = useRef(null);
  const currentStepRef = useRef(currentStep);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef(null);

  useEffect(() => {
    currentStepRef.current = currentStep;
    const container = stepContainerRef.current;
    if (container) {
      const selectedCard = container.querySelector(`[data-step-num="${currentStep}"]`);
      if (selectedCard) {
        isProgrammaticScrollRef.current = true;
        selectedCard.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    }
  }, [currentStep]);

  const handleStepScroll = () => {
    if (!stepContainerRef.current || window.innerWidth >= 768) return;

    if (isProgrammaticScrollRef.current) {
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = setTimeout(() => {
        isProgrammaticScrollRef.current = false;
      }, 150);
      return;
    }

    const container = stepContainerRef.current;
    const containerCenter = container.scrollLeft + container.clientWidth / 2;

    let closestStepNum = null;
    let minDistance = Infinity;

    const cards = container.querySelectorAll('[data-step-num]');
    cards.forEach(card => {
      const cardCenter = card.offsetLeft + card.clientWidth / 2;
      const distance = Math.abs(containerCenter - cardCenter);
      if (distance < minDistance) {
        minDistance = distance;
        const stepNum = parseInt(card.getAttribute('data-step-num'), 10);
        closestStepNum = stepNum;
      }
    });

    if (closestStepNum && closestStepNum !== currentStepRef.current) {
      const isLocked = closestStepNum > maxVisitedStep;
      if (!isLocked) {
        currentStepRef.current = closestStepNum;
        setCurrentStep(closestStepNum);
      }
    }
  };

  // Check Google OAuth status on mount
  useEffect(() => {
    document.documentElement.classList.add('theme-research');
    checkGoogleOAuthStatus();

    return () => {
      document.documentElement.classList.remove('theme-research');
    };
  }, []);

  // Check URL query parameters for OAuth status notifications
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('oauth') === 'success') {
      window.history.replaceState({}, document.title, window.location.pathname);
      checkGoogleOAuthStatus();
    } else if (params.get('oauth') === 'error') {
      const details = params.get('details') || '';
      setError(`Failed to connect Google Account: ${details}`);
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const checkGoogleOAuthStatus = async () => {
    setCheckingAuth(true);
    try {
      const connected = await checkGoogleOAuth();
      setIsGoogleConnected(connected);
    } catch (err) {
      console.error('Error checking Google Auth status:', err);
      setIsGoogleConnected(false);
    } finally {
      setCheckingAuth(false);
    }
  };

  // Send audio blob to Gemini for transcription
  const handleTranscribeAudio = async () => {
    if (!audioBlob) return;
    setTranscription('');
    setIsTranscribing(true);
    setError(null);
    setMaxVisitedStep(4);

    try {
      const text = await transcribeAudio(audioBlob);
      setTranscription(text);
      setMaxVisitedStep(5);
    } catch (err) {
      console.error('Transcription error:', err);
      setError(err.message || 'An error occurred during transcription.');
    } finally {
      setIsTranscribing(false);
    }
  };

  // Save transcription to Google Docs
  const handleSaveToGoogleDocs = async () => {
    if (!transcription.trim()) return;
    setIsSaving(true);
    setError(null);
    setSavedDoc(null);
    setShowSuccessDialog(false);

    try {
      const data = await saveToGoogleDocs({
        transcription,
        docName,
        selectedDate,
        audioBlob
      });
      setSavedDoc(data);
      setShowSuccessDialog(true);
    } catch (err) {
      console.error('Save doc error:', err);
      setError(err.message || 'An error occurred while saving to Google Docs.');
    } finally {
      setIsSaving(false);
    }
  };

  // Step 1: fetch the timeline preview and surface unknown locations
  const handleGenerateDailyHistory = async () => {
    setTimelineStep('generating');
    setTimelineData(null);
    setLocationNameDrafts({});
    setError(null);
    setSavedDoc(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);
    setAudioBlob(null);
    setAudioUrl(null);
    setTranscription('');
    setLocationNamesSavedSuccess(false);
    setMaxVisitedStep(2);
    setUnknownLocationsToName([]);

    const initialStatuses = {
      spotify: 'loading',
      youtube: 'loading',
      fortnite: 'loading',
      locations: 'loading'
    };
    setSourceStatuses(initialStatuses);
    setSourceCounts({
      spotify: null,
      youtube: null,
      fortnite: null,
      locations: null
    });

    let spotifyData = null;
    let youtubeData = null;
    let fortniteData = null;
    let locationsData = null;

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
      })()
    ];

    try {
      await Promise.all(fetchPromises);

      // Cache raw data in state
      setRawSpotifyData(spotifyData);
      setRawYoutubeData(youtubeData);
      setRawFortniteData(fortniteData);
      setRawLocationsData(locationsData);

      const unknowns = getUnknownLocations(locationsData?.locations || [], locationsData?.locationNames || []);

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
          locations: locationsData?.locations || [],
          locationNames: locationsData?.locationNames || [],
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
        locations: locData?.locations || [],
        locationNames: locData?.locationNames || [],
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

  const handleRefetchLocations = async () => {
    try {
      const res = await fetchTimelineSource({ source: 'locations', selectedDate });
      setRawLocationsData(res);
      const unknowns = getUnknownLocations(res?.locations || [], res?.locationNames || []);
      setUnknownLocationsToName(unknowns);

      if (unknowns.length === 0) {
        await handleCompileTimelineWithCachedData(res);
      }
    } catch (err) {
      console.error('Error refetching locations:', err);
      setError(err.message || 'An error occurred while refetching locations.');
    }
  };


  // Step 2: save location names only
  const handleSaveLocationNamesOnly = async () => {
    setIsSavingLocationNames(true);
    setLocationNamesSavedSuccess(false);
    setError(null);

    try {
      const unknowns = timelineData?.unknownLocations || [];
      for (const loc of unknowns) {
        const draft = locationNameDrafts[locationKey(loc)] ?? '';
        await saveLocationName({
          displayName: draft,
          latitude: loc.latitude,
          longitude: loc.longitude,
          address: loc.address
        });
      }
      setLocationNamesSavedSuccess(true);
      setTimeout(() => setLocationNamesSavedSuccess(false), 5000);
    } catch (err) {
      console.error('Error saving location names:', err);
      setError(err.message || 'An error occurred while saving location names.');
    } finally {
      setIsSavingLocationNames(false);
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

  const onRetake = () => {
    handleRetake();
    setTranscription('');
    setSavedDoc(null);
    setShowSuccessDialog(false);
    setError(null);
    setMaxVisitedStep(3);
  };

  const handleRestart = () => {
    journalAppStateCache = null;
    const d = getJournalDate();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const defaultDate = `${year}-${month}-${day}`;

    setSelectedDate(defaultDate);
    setTimelineData(null);
    setTimelineStep(null);
    setSourceStatuses({
      spotify: 'idle',
      youtube: 'idle',
      fortnite: 'idle',
      locations: 'idle'
    });
    setSourceCounts({
      spotify: null,
      youtube: null,
      fortnite: null,
      locations: null
    });
    setLocationNameDrafts({});
    setSavedDoc(null);
    setSavedTimelineDoc(null);
    setShowSuccessDialog(false);
    setLocationNamesSavedSuccess(false);
    setError(null);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    handleRetake();
    setTranscription('');
  };

  const bothPopulated = timelineStep === 'review' && timelineData && transcription.trim().length > 0;

  return (
    <div className="bg-slate-50 text-slate-800 h-screen flex flex-col font-sans overflow-hidden">

      {/* Header */}
      <JournalHeader loading={isTranscribing || isSaving || isSavingLocationNames || isSavingTimeline} />

      {/* Wizard Steps Header */}
      <WizardSteps
        currentStep={currentStep}
        setCurrentStep={setCurrentStep}
        maxVisitedStep={maxVisitedStep}
        stepContainerRef={stepContainerRef}
        handleStepScroll={handleStepScroll}
        timelineData={timelineData}
      />

      {/* Main Container */}
      <main className="max-w-4xl w-full mx-auto flex-1 p-4 pb-4 flex flex-col min-h-0">

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-700 text-sm mb-4">
            {error}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex-1 flex flex-col justify-between min-h-0">
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto pr-1">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-2">
              <h2 className="text-lg font-semibold text-slate-800 tracking-wide">
                {stepTitles[currentStep - 1]}
              </h2>
              {currentStep === 2 && timelineStep === 'review' && (
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={handleGenerateDailyHistory}
                    title="Re-generate Timeline"
                    className="p-1 text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 hover:border-blue-200 rounded-lg transition-colors shadow-sm"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setTimelineStep(null);
                      setTimelineData(null);
                      setMaxVisitedStep(2);
                    }}
                    title="Clear Timeline"
                    className="p-1 text-red-600 bg-red-50 hover:bg-red-100 border border-red-100 hover:border-red-200 rounded-lg transition-colors shadow-sm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {currentStep === 5 && (transcription || isTranscribing) && (
                <div className="flex items-center space-x-1.5">
                  {audioBlob && (
                    <button
                      onClick={handleTranscribeAudio}
                      disabled={isTranscribing}
                      title="Re-transcribe Audio"
                      className="p-1 text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 hover:border-blue-200 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isTranscribing ? 'animate-spin' : ''}`} />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setTranscription('');
                    }}
                    disabled={isTranscribing}
                    title="Clear Transcription"
                    className="p-1 text-red-600 bg-red-50 hover:bg-red-100 border border-red-100 hover:border-red-200 rounded-lg transition-colors shadow-sm disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {currentStep === 1 && (
              <StepDateAndName
                selectedDate={selectedDate}
                setSelectedDate={setSelectedDate}
                docName={docName}
                setDocName={setDocName}
                setMaxVisitedStep={setMaxVisitedStep}
              />
            )}

            {currentStep === 2 && (
              <StepTimeline
                checkingAuth={checkingAuth}
                isGoogleConnected={isGoogleConnected}
                timelineStep={timelineStep}
                timelineData={timelineData}
                generateDailyHistory={handleGenerateDailyHistory}
                setTimelineStep={setTimelineStep}
                setTimelineData={setTimelineData}
                setMaxVisitedStep={setMaxVisitedStep}
                sourceStatuses={sourceStatuses}
                sourceCounts={sourceCounts}
                unknownLocationsToName={unknownLocationsToName}
                setActiveLocationToEdit={setActiveLocationToEdit}
                handleCompileTimelineWithCachedData={handleCompileTimelineWithCachedData}
              />
            )}

            {currentStep === 3 && (
              <StepRecording
                isRecording={isRecording}
                recordingTime={recordingTime}
                audioUrl={audioUrl}
                isPlaying={isPlaying}
                canvasRef={canvasRef}
                audioPlaybackRef={audioPlaybackRef}
                startRecording={() => startRecording(setError)}
                stopRecording={stopRecording}
                togglePlayAudio={togglePlayAudio}
                handleRetake={onRetake}
                handleAudioEnded={handleAudioEnded}
                formatTime={formatTime}
                timelineData={timelineData}
              />
            )}

            {currentStep === 4 && (
              <StepTranscription
                audioBlob={audioBlob}
                isTranscribing={isTranscribing}
                transcription={transcription}
                setTranscription={setTranscription}
                transcribeAudio={handleTranscribeAudio}
              />
            )}


          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100">
            {currentStep > 1 ? (
              <button
                onClick={() => {
                  setCurrentStep(currentStep - 1);
                }}
                className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 border border-blue-100 hover:border-blue-200 rounded-lg transition-all flex items-center justify-center shadow-sm"
                aria-label="Back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10" />
            )}

            {/* Save Button in the middle */}
            <button
              onClick={async () => {
                if (bothPopulated) {
                  await handleSaveToGoogleDocs();
                } else if (transcription.trim()) {
                  await handleSaveToGoogleDocs();
                } else if (timelineData) {
                  await handleSaveTimelineToGoogleDocs();
                }
              }}
              disabled={!timelineData || isSaving || isSavingTimeline || !isGoogleConnected}
              className={`flex items-center space-x-2 py-2 px-4 rounded-lg font-semibold text-sm transition-all duration-300 transform active:scale-95 ${!timelineData || isSaving || isSavingTimeline || !isGoogleConnected
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed border border-transparent'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-sm hover:shadow-emerald-600/20'
                }`}
            >
              {isSaving || isSavingTimeline ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Save to Drive</span>
                </>
              )}
            </button>

            {currentStep < 4 ? (
              <button
                disabled={currentStep === 2 && !timelineData}
                onClick={() => {
                  let nextStep = currentStep + 1;
                  setCurrentStep(nextStep);
                  setMaxVisitedStep(prev => Math.max(prev, nextStep));
                }}
                className="p-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
                aria-label="Next"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10" />
            )}
          </div>
        </div>
      </main>

      {/* Save Success Dialog */}
      <SaveSuccessDialog
        showSuccessDialog={showSuccessDialog}
        setShowSuccessDialog={setShowSuccessDialog}
        savedDoc={savedDoc}
        savedTimelineDoc={savedTimelineDoc}
        onRestart={handleRestart}
      />

      {/* Location Edit Modal */}
      {activeLocationToEdit && (
        <LocationEditModal
          entry={activeLocationToEdit}
          preFetchedSuggestion={aiSuggestions[locationKey(activeLocationToEdit)] || ''}
          onClose={() => setActiveLocationToEdit(null)}
          onSave={async (id, displayName, radiusMeters) => {
            setIsSavingLocation(true);
            try {
              await saveLocationName({
                displayName,
                latitude: activeLocationToEdit.latitude,
                longitude: activeLocationToEdit.longitude,
                address: activeLocationToEdit.address,
                radiusMeters: Number(radiusMeters)
              });
              await handleRefetchLocations();
              setActiveLocationToEdit(null);
            } catch (err) {
              console.error('Failed to save location name:', err);
              setError(err.message || 'Failed to save location name.');
            } finally {
              setIsSavingLocation(false);
            }
          }}
          saving={isSavingLocation}
          onDelete={() => { }}
          deleting={false}
        />
      )}
    </div>
  );
}

export default JournalApp;

