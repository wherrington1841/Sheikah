import { useState } from 'react';
import { checkGoogleOAuth, saveToGoogleDocs } from '../utils/journalUtils';
import { clearAudioChunks, clearJournalDraft } from '../utils/audioStorage';

export function useGoogleDocs({
  transcription,
  docName,
  selectedDate,
  audioBlob,
  setError,
  setShowSuccessDialog,
  journalAppStateCache
}) {
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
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

      // Clean up local IndexedDB persistence after successful save
      await clearAudioChunks();
      await clearJournalDraft();
    } catch (err) {
      console.error('Save doc error:', err);
      setError(err.message || 'An error occurred while saving to Google Docs.');
    } finally {
      setIsSaving(false);
    }
  };

  return {
    isGoogleConnected,
    setIsGoogleConnected,
    checkingAuth,
    checkGoogleOAuthStatus,
    isSaving,
    savedDoc,
    setSavedDoc,
    handleSaveToGoogleDocs
  };
}
