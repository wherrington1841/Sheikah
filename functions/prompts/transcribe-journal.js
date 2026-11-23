export default function getTranscribeJournalPrompt(dictionaryText) {
  const trimmedDict = (dictionaryText || '').trim();
  const dictionarySection = trimmedDict
    ? `\n5. Correctly recognize, capitalize, and spell the following specific terms/names if they are mentioned:\n${trimmedDict}`
    : '';

  return `Please transcribe this audio recording into clean, formatted text. Maintain paragraphs, bullet points, and clean syntax where logical.

CRITICAL INSTRUCTIONS:
1. Do not add any conversational filler, meta-announcements, intro or outro text (e.g. do not say "Here is the transcription:"). Just return the transcription directly.
2. Remove all verbal fillers/crutches such as "uh", "um", "ah", "like", "you know", and similar conversational fillers. Make the transcription flow naturally as clean written text.
3. Structure the transcript with clear paragraph breaks when the subject or topic changes (for example, when transitioning from talking about work to other parts of the day, or shifting locations).
4. Identify any tangential thoughts or aside comments and format them within parentheses.${dictionarySection}`;
}
