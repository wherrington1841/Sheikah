import { useState } from 'react';
import { checkGoogleOAuth, saveToGoogleDocs } from '../utils/journalUtils';
import { clearAudioChunks, clearJournalDraft } from '../utils/audioStorage';

export function useGoogleDocs({
  transcription,
  docName,
  selectedDate,
  audioBlob,
  preCompiledTimeline,
  existingTimelineSection,
  existingTimelineHtml,
  isEdited = false,
  setError,
  setShowSuccessDialog,
  journalAppStateCache
}) {
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState('idle'); // 'idle' | 'formatting' | 'uploading' | 'uploading-audio'
  const [savedDoc, setSavedDoc] = useState(() => journalAppStateCache?.savedDoc ?? null);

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

  const handleSaveToGoogleDocs = async (overrideTimeline) => {
    if (!transcription.trim()) return;
    setIsSaving(true);
    setSaveProgress('formatting');
    setError(null);
    setSavedDoc(null);
    setShowSuccessDialog(false);

    let finalDocName = docName.trim();
    if (!isEdited) {
      if (!/\s*-\s*unedited$/i.test(finalDocName)) {
        finalDocName = `${finalDocName} - UNEDITED`;
      }
    } else {
      finalDocName = finalDocName.replace(/\s*-\s*unedited$/i, '');
    }

    const hasAudio = !!audioBlob;

    // Dynamic progress stage updates during API request
    const progressTimer = setTimeout(() => {
      setSaveProgress('uploading');
    }, 600);

    const progressTimer2 = hasAudio ? setTimeout(() => {
      setSaveProgress('uploading-audio');
    }, 2800) : null;

    try {
      const data = await saveToGoogleDocs({
        transcription,
        docName: finalDocName,
        selectedDate,
        audioBlob,
        preCompiledTimeline: overrideTimeline !== undefined ? overrideTimeline : preCompiledTimeline,
        existingTimelineSection,
        existingTimelineHtml
      });
      clearTimeout(progressTimer);
      if (progressTimer2) clearTimeout(progressTimer2);
      setSavedDoc(data);
      setShowSuccessDialog(true);

      // Clean up local IndexedDB persistence after successful save
      await clearAudioChunks();
      await clearJournalDraft();
    } catch (err) {
      clearTimeout(progressTimer);
      if (progressTimer2) clearTimeout(progressTimer2);
      console.error('Save doc error:', err);
      setError(err.message || 'An error occurred while saving to Google Docs.');
    } finally {
      setIsSaving(false);
      setSaveProgress('idle');
    }
  };

  return {
    isGoogleConnected,
    setIsGoogleConnected,
    checkingAuth,
    checkGoogleOAuthStatus,
    isSaving,
    saveProgress,
    savedDoc,
    setSavedDoc,
    handleSaveToGoogleDocs
  };
}
