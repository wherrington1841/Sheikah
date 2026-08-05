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

import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { useJournalTimeline } from '../hooks/useJournalTimeline';
import { useGoogleDocs } from '../hooks/useGoogleDocs';
import {
  transcribeAudio,
  getJournalDate,
} from '../utils/journalUtils';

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
    recordingTime,
    audioBlob,
    audioUrl,
    isPlaying,
    canvasRef,
    audioPlaybackRef,
    startRecording,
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

  // Google Docs and OAuth hook
  const {
    isGoogleConnected,
    setIsGoogleConnected,
    checkingAuth,
    checkGoogleOAuthStatus,
    isSaving,
    savedDoc,
    setSavedDoc,
    handleSaveToGoogleDocs
  } = useGoogleDocs({
    transcription,
    docName,
    selectedDate,
    audioBlob,
    setError,
    setShowSuccessDialog,
    journalAppStateCache
  });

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
    rawNotesData,
    setRawNotesData,
    unknownLocationsToName,
    setUnknownLocationsToName,

    handleGenerateDailyHistory,
    handleCompileTimelineWithCachedData,
    handleRefetchLocations,
    handleIgnoreLocationForSession,
    handleSaveTimelineToGoogleDocs
  } = useJournalTimeline({
    selectedDate,
    docName,
    isGoogleConnected,
    setError,
    setMaxVisitedStep,
    setShowSuccessDialog,
    journalAppStateCache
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
        locations: 'idle',
        todos: 'idle',
        calendar: 'idle',
        notes: 'idle',
        chrome: 'idle',
        stremio: 'idle'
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
        stremio: null
      });
      setLocationNameDrafts({});
      setSavedDoc(null);
      setSavedTimelineDoc(null);
      setShowSuccessDialog(false);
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
      rawNotesData,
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
    rawNotesData,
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
      <JournalHeader loading={isTranscribing || isSaving || isSavingTimeline} />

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
                sourceStatuses={sourceStatuses}
                sourceCounts={sourceCounts}
                unknownLocationsToName={unknownLocationsToName}
                handleCompileTimelineWithCachedData={handleCompileTimelineWithCachedData}
                handleRefetchLocations={handleRefetchLocations}
                handleIgnoreLocation={handleIgnoreLocationForSession}
                setError={setError}
              />
            )}

            {currentStep === 3 && (
              <StepRecording
                isRecording={isRecording}
                isPaused={isPaused}
                recordingTime={recordingTime}
                audioUrl={audioUrl}
                isPlaying={isPlaying}
                canvasRef={canvasRef}
                audioPlaybackRef={audioPlaybackRef}
                startRecording={() => startRecording(setError)}
                pauseRecording={pauseRecording}
                resumeRecording={resumeRecording}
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
    </div>
  );
}

export default JournalApp;

