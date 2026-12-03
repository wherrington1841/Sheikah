import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, Loader2, ChevronLeft, ChevronRight, RefreshCw, X, FileText, AlertCircle } from 'lucide-react';
import JournalHeader from '../components/journal/JournalHeader';
import WizardSteps from '../components/journal/WizardSteps';
import StepDateAndName from '../components/journal/StepDateAndName';
import StepTimeline from '../components/journal/StepTimeline';
import StepRecording from '../components/journal/StepRecording';
import StepTranscription from '../components/journal/StepTranscription';
import SaveSuccessDialog from '../components/journal/SaveSuccessDialog';

import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useLiveTranscription } from '../hooks/useLiveTranscription';
import { useJournalTimeline } from '../hooks/useJournalTimeline';
import { useGoogleDocs } from '../hooks/useGoogleDocs';
import {
  transcribeAudio,
  getJournalDate,
  fetchJournalDoc
} from '../utils/journalUtils';
import { saveJournalDraft, clearAudioChunks, clearJournalDraft } from '../utils/audioStorage';

const stepTitles = [
  'Select Date',
  'Generate Timeline',
  'Record Audio',
  'Transcribe Audio',
  'Save'
];

let journalAppStateCache = null;

function JournalApp() {
  const navigate = useNavigate();

  // Audio Recorder Hook
  const {
    isRecording,
    isPaused,
    isProcessingAudio,
    recordingTime,
    audioBlob,
    audioUrl,
    isPlaying,
    canvasRef,
    audioPlaybackRef,
    hasPendingRecovery,
    recoverPendingRecording,
    discardPendingRecovery,
    startRecording,
    appendRecording,
    pauseRecording,
    resumeRecording,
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

  // Live Streaming Transcription Hook
  const {
    liveStatus,
    interimText,
    liveError,
    startLiveTranscription,
    pauseLiveTranscription,
    resumeLiveTranscription,
    stopLiveTranscription,
    resetLiveTranscription
  } = useLiveTranscription({
    onTranscriptUpdate: (text) => {
      setTranscription(text);
    }
  });
  const [existingTimelineSection, setExistingTimelineSection] = useState(() => journalAppStateCache?.existingTimelineSection ?? null);
  const [existingTimelineHtml, setExistingTimelineHtml] = useState(() => journalAppStateCache?.existingTimelineHtml ?? null);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [isEdited, setIsEdited] = useState(() => journalAppStateCache?.isEdited ?? false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [docName, setDocName] = useState(() => journalAppStateCache?.docName ?? '');
  const [error, setError] = useState(null);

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

  const [locationNameDrafts, setLocationNameDrafts] = useState(() => journalAppStateCache?.locationNameDrafts ?? {});
  const [showSuccessDialog, setShowSuccessDialog] = useState(() => journalAppStateCache?.showSuccessDialog ?? false);

  // Wizard state management
  const [currentStep, setCurrentStep] = useState(() => journalAppStateCache?.currentStep ?? 1);
  const [maxVisitedStep, setMaxVisitedStep] = useState(() => journalAppStateCache?.maxVisitedStep ?? 1);

  // Timeline state hook
  const {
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
    rawYoutubeData,
    rawFortniteData,
    rawLocationsData,
    rawTodosData,
    rawCalendarData,
    rawNotesData,
    rawChromeData,
    rawStremioData,
    rawSteamData,
    rawNintendoData,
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
  } = useJournalTimeline({
    selectedDate,
    docName,
    isGoogleConnected: true, // will receive google auth updates
    isEdited,
    setError,
    setMaxVisitedStep,
    setShowSuccessDialog,
    journalAppStateCache
  });

  // Google Docs and OAuth hook
  const {
    isGoogleConnected,
    setIsGoogleConnected,
    checkingAuth,
    checkGoogleOAuthStatus,
    isSaving,
    saveProgress,
    savedDoc,
    setSavedDoc,
    handleSaveToGoogleDocs
  } = useGoogleDocs({
    transcription,
    docName,
    selectedDate,
    audioBlob,
    preCompiledTimeline: timelineData,
    existingTimelineSection,
    existingTimelineHtml,
    isEdited,
    setError,
    setShowSuccessDialog,
    journalAppStateCache
  });

  const resetJournalStates = async () => {
    setTimelineStep(null);
    setTimelineData(null);
    setTranscription('');
    setLocationNameDrafts({});
    setSavedDoc(null);
    setShowSuccessDialog(false);
    setError(null);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    setAudioBlob(null);
    setAudioUrl(null);
    setIsEdited(false);
    setExistingTimelineSection(null);
    setExistingTimelineHtml(null);
    resetLiveTranscription();
    try {
      await clearAudioChunks();
      await clearJournalDraft();
    } catch (e) {
      console.warn('Error clearing journal draft:', e);
    }
  };

  const handleDateSelection = async (dateStr, status) => {
    await resetJournalStates();
    setSelectedDate(dateStr);

    if (status === 'unedited' || status === 'edited') {
      setIsLoadingDoc(true);
      setError(null);
      try {
        const doc = await fetchJournalDoc(dateStr);
        if (doc && doc.text) {
          setTranscription(doc.text.trim());
          setExistingTimelineSection(doc.existingTimelineSection || null);
          setExistingTimelineHtml(doc.existingTimelineHtml || null);
          setIsEdited(true);
          setCurrentStep(4);
          setMaxVisitedStep(5);
        }
      } catch (err) {
        console.error('Error fetching journal doc for editing:', err);
      } finally {
        setIsLoadingDoc(false);
      }
    }
  };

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

    // Only clear states if selectedDate has changed after mounting (and not recovering a draft)
    if (prevDateRef.current !== selectedDate && !hasPendingRecovery) {
      resetJournalStates();
    }
    prevDateRef.current = selectedDate;
  }, [selectedDate, hasPendingRecovery]);
  const handleRecoverSession = (draft) => {
    if (!draft) return;

    if (draft.selectedDate) {
      prevDateRef.current = draft.selectedDate;
      setSelectedDate(draft.selectedDate);
    }
    if (draft.docName) setDocName(draft.docName);
    if (draft.timelineData) {
      setTimelineData(draft.timelineData);
      setTimelineStep(draft.timelineStep || 'review');
    }
    if (draft.unknownLocationsToName && draft.unknownLocationsToName.length > 0) {
      setUnknownLocationsToName(draft.unknownLocationsToName);
    }
    if (draft.transcription) setTranscription(draft.transcription);
    if (typeof draft.isEdited === 'boolean') setIsEdited(draft.isEdited);

    const defaultStep = (draft.timelineData || draft.unknownLocationsToName?.length > 0) ? 2 : 1;
    const restoredStep = draft.audioBlob ? (draft.currentStep && draft.currentStep >= 3 ? draft.currentStep : 3) : (draft.currentStep || defaultStep);
    const restoredMax = Math.max(restoredStep, draft.maxVisitedStep || restoredStep, defaultStep);

    setCurrentStep(restoredStep);
    setMaxVisitedStep(restoredMax);
  };

  // Automatically load draft state into app components when recovery data is detected on mount
  useEffect(() => {
    if (hasPendingRecovery) {
      recoverPendingRecording(handleRecoverSession);
    }
  }, [hasPendingRecovery]);

  // Auto-save full session state (timeline & wizard progress) to IndexedDB draft
  useEffect(() => {
    if (hasPendingRecovery) return;

    const timer = setTimeout(() => {
      if (timelineData || transcription || (audioBlob && currentStep >= 3) || (unknownLocationsToName && unknownLocationsToName.length > 0)) {
        saveJournalDraft({
          timelineData,
          timelineStep,
          unknownLocationsToName,
          selectedDate,
          docName,
          transcription,
          isEdited,
          currentStep,
          maxVisitedStep
        });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [hasPendingRecovery, timelineData, timelineStep, unknownLocationsToName, selectedDate, docName, transcription, isEdited, currentStep, maxVisitedStep, audioBlob]);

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
      transcription,
      isEdited,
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
      rawTodosData,
      rawCalendarData,
      rawNotesData,
      rawChromeData,
      rawStremioData,
      rawSteamData,
      rawNintendoData,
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
    transcription,
    isEdited,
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
    rawTodosData,
    rawCalendarData,
    rawNotesData,
    rawChromeData,
    rawStremioData,
    rawSteamData,
    rawNintendoData,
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

  // Send audio blob to Gemini for transcription
  const handleTranscribeAudio = async () => {
    if (!audioBlob) return;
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

  const handleStartRecordingWithLive = async () => {
    setError(null);
    const stream = await startRecording(setError);
    if (stream) {
      startLiveTranscription(stream, { initialText: '' });
    }
  };

  const handleAppendRecordingWithLive = async () => {
    setError(null);
    const stream = await appendRecording(setError);
    if (stream) {
      startLiveTranscription(stream, { initialText: transcription });
    }
  };

  const handlePauseRecordingWithLive = () => {
    pauseRecording();
    pauseLiveTranscription();
  };

  const handleResumeRecordingWithLive = () => {
    resumeRecording();
    resumeLiveTranscription();
  };

  const handleStopRecordingWithLive = async () => {
    stopRecording();
    const finalText = await stopLiveTranscription();
    if (finalText && finalText.trim()) {
      setTranscription(finalText);
      setMaxVisitedStep(prev => Math.max(prev, 5));
    }
  };

  const onRetake = async () => {
    resetLiveTranscription();
    await handleRetake();
    setTranscription('');
    setSavedDoc(null);
    setShowSuccessDialog(false);
    setError(null);
    setMaxVisitedStep(3);
    if (journalAppStateCache) {
      journalAppStateCache.audioBlob = null;
      journalAppStateCache.audioUrl = null;
      journalAppStateCache.transcription = '';
    }
  };

  const handleRestart = async () => {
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
    setError(null);
    setCurrentStep(1);
    setMaxVisitedStep(1);
    resetLiveTranscription();
    await handleRetake();
    setTranscription('');
    setIsEdited(false);

    // Clear local storage / IndexedDB persisted session
    try {
      await clearAudioChunks();
      await clearJournalDraft();
    } catch (e) {
      console.warn('Failed to clear journal draft on restart:', e);
    }
  };

  const bothPopulated = timelineStep === 'review' && timelineData && transcription.trim().length > 0;

  const formattedSelectedDate = React.useMemo(() => {
    if (!selectedDate) return '';
    const parts = selectedDate.split('-');
    if (parts.length !== 3) return selectedDate;
    const [year, month, day] = parts.map(Number);
    const dateObj = new Date(year, month - 1, day);
    if (isNaN(dateObj.getTime())) return selectedDate;
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }, [selectedDate]);

  return (
    <div className="bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 h-screen flex flex-col font-sans overflow-hidden">

      {/* Header */}
      <JournalHeader
        loading={isTranscribing || isSaving || isSavingTimeline}
        subtitle={currentStep > 1 ? formattedSelectedDate : null}
      />

      {/* Wizard Steps Header */}
      <WizardSteps
        currentStep={currentStep}
        setCurrentStep={(stepNum) => {
          if (stepNum === 1 && isEdited) {
            resetJournalStates();
          } else {
            setCurrentStep(stepNum);
          }
        }}
        maxVisitedStep={maxVisitedStep}
        stepContainerRef={stepContainerRef}
        handleStepScroll={handleStepScroll}
        timelineData={timelineData}
      />

      {/* Main Container */}
      <main className="max-w-4xl w-full mx-auto flex-1 p-4 pb-4 flex flex-col min-h-0">

        {error && (
          <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-4 text-red-700 dark:text-red-400 text-sm mb-4">
            {error}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm flex-1 flex flex-col justify-between min-h-0">
          <div className="flex-1 flex flex-col min-h-0 overflow-y-auto pr-1">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-800 pb-2">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 tracking-wide">
                {currentStep === 4 && isEdited ? 'Edit Journal Entry' : stepTitles[currentStep - 1]}
              </h2>
              {currentStep === 4 && (
                <label className="flex items-center space-x-2 cursor-pointer select-none text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors flex-shrink-0">
                  <span className="text-sm font-semibold">Edited</span>
                  <input
                    type="checkbox"
                    checked={isEdited}
                    onChange={(e) => setIsEdited(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 dark:bg-slate-800 focus:ring-blue-500 cursor-pointer"
                  />
                </label>
              )}
              {currentStep === 2 && (timelineStep === null || timelineStep === 'locations-loading' || timelineStep === 'naming-locations') && (
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={() => {
                      if (window.confirm('Reset all location block edits and re-fetch from backend?')) {
                        handleResetLocations();
                      }
                    }}
                    title="Reset location blocks (re-fetch from server)"
                    className="p-1 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-100 dark:border-red-500/30 hover:border-red-200 dark:hover:border-red-500/50 rounded-lg transition-colors shadow-sm"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    id="generate-daily-history-btn"
                    onClick={() => handleCompileTimelineWithCachedData()}
                    disabled={isCompilingTimeline}
                    className="py-1.5 px-3.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-400 text-white font-semibold rounded-xl text-xs sm:text-sm transition-all shadow-sm flex items-center justify-center space-x-1.5"
                  >
                    {isCompilingTimeline ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="w-4 h-4" />
                        <span>Generate</span>
                      </>
                    )}
                  </button>
                </div>
              )}
              {currentStep === 2 && timelineStep === 'review' && (
                <div className="flex items-center space-x-1.5">
                  <button
                    onClick={handleGenerateDailyHistory}
                    disabled={isCompilingTimeline}
                    title={isCompilingTimeline ? 'Refreshing Timeline...' : 'Re-generate Timeline'}
                    className="p-1 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 disabled:opacity-60 border border-blue-100 dark:border-blue-500/30 hover:border-blue-200 dark:hover:border-blue-500/50 rounded-lg transition-colors shadow-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCompilingTimeline ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={() => {
                      setTimelineStep(null);
                      setTimelineData(null);
                      setMaxVisitedStep(2);
                    }}
                    title="Clear Timeline"
                    className="p-1 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 border border-red-100 dark:border-red-500/30 hover:border-red-200 dark:hover:border-red-500/50 rounded-lg transition-colors shadow-sm"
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
                isGoogleConnected={isGoogleConnected}
                onSelectDate={handleDateSelection}
                isLoadingDoc={isLoadingDoc}
              />
            )}

            {currentStep === 2 && (
              <StepTimeline
                checkingAuth={checkingAuth}
                isGoogleConnected={isGoogleConnected}
                timelineStep={timelineStep}
                timelineData={timelineData}
                generateDailyHistory={handleGenerateDailyHistory}
                sourceStatuses={sourceStatuses}
                sourceCounts={sourceCounts}
                unknownLocationsToName={unknownLocationsToName}
                rawLocationsData={rawLocationsData}
                handleCompileTimelineWithCachedData={handleCompileTimelineWithCachedData}
                handleRefetchLocations={handleRefetchLocations}
                handleResetLocations={handleResetLocations}
                handleIgnoreLocation={handleIgnoreLocationForSession}
                handleRemoveLocationItem={handleRemoveLocationItem}
                handleAddLocationItem={handleAddLocationItem}
                handleUpdateLocationItem={handleUpdateLocationItem}
                selectedDate={selectedDate}
                setError={setError}
              />
            )}

            {currentStep === 3 && (
              <StepRecording
                isRecording={isRecording}
                isPaused={isPaused}
                isProcessingAudio={isProcessingAudio}
                recordingTime={recordingTime}
                audioBlob={audioBlob}
                audioUrl={audioUrl}
                isPlaying={isPlaying}
                canvasRef={canvasRef}
                audioPlaybackRef={audioPlaybackRef}
                startRecording={handleStartRecordingWithLive}
                appendRecording={handleAppendRecordingWithLive}
                pauseRecording={handlePauseRecordingWithLive}
                resumeRecording={handleResumeRecordingWithLive}
                stopRecording={handleStopRecordingWithLive}
                togglePlayAudio={togglePlayAudio}
                handleRetake={onRetake}
                handleAudioEnded={handleAudioEnded}
                formatTime={formatTime}
                timelineData={timelineData}
                selectedDate={selectedDate}
                liveStatus={liveStatus}
                transcription={transcription}
                interimText={interimText}
                liveError={liveError}
              />
            )}

            {currentStep === 4 && (
              <StepTranscription
                audioBlob={audioBlob}
                isTranscribing={isTranscribing}
                transcription={transcription}
                setTranscription={setTranscription}
                transcribeAudio={handleTranscribeAudio}
                isEdited={isEdited}
                setIsEdited={setIsEdited}
              />
            )}


          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center justify-between pt-6 mt-6 border-t border-slate-100 dark:border-slate-800">
            {currentStep > 1 ? (
              <button
                onClick={async () => {
                  if (isEdited) {
                    await resetJournalStates();
                  } else {
                    setCurrentStep(currentStep - 1);
                  }
                }}
                className="p-2 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-100 dark:border-blue-500/30 hover:border-blue-200 dark:hover:border-blue-500/50 rounded-lg transition-all flex items-center justify-center shadow-sm"
                aria-label="Back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10" />
            )}

            {/* Save Button in the middle */}
            {(() => {
              const canSave = (!!transcription.trim() || !!timelineData) && !isSaving && !isSavingTimeline && isGoogleConnected;
              return (
                <button
                  onClick={async () => {
                    if (transcription.trim() || bothPopulated) {
                      await handleSaveToGoogleDocs(timelineData);
                    } else if (timelineData) {
                      await handleSaveTimelineToGoogleDocs();
                    }
                  }}
                  disabled={!canSave}
                  className={`flex items-center space-x-2 py-2 px-4 rounded-lg font-semibold text-sm transition-all duration-300 transform active:scale-95 ${!canSave
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed border border-transparent'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-sm hover:shadow-emerald-600/20'
                    }`}
                >
                  {isSaving || isSavingTimeline ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {saveProgress === 'formatting' && 'Formatting document...'}
                        {saveProgress === 'uploading' && 'Uploading Doc...'}
                        {saveProgress === 'uploading-audio' && 'Uploading Audio...'}
                        {saveProgress === 'idle' && 'Saving...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save to Drive</span>
                    </>
                  )}
                </button>
              );
            })()}

            {currentStep < 4 ? (
              <button
                disabled={currentStep === 2 && !timelineData}
                onClick={() => {
                  let nextStep = currentStep + 1;
                  setCurrentStep(nextStep);
                  setMaxVisitedStep(prev => Math.max(prev, nextStep));
                }}
                className="p-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-white rounded-lg transition-all flex items-center justify-center shadow-sm"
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
    </div>
  );
}

export default JournalApp;

