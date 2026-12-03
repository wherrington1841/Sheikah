export default function getCleanupJournalTranscriptPrompt(dictionaryText) {
  const trimmedDict = (dictionaryText || '').trim();
  const dictionarySection = trimmedDict
    ? `\n6. Correctly recognize, capitalize, and spell the following specific terms/names if they are mentioned or phonetically approximated:\n${trimmedDict}`
    : '';

  return `You are cleaning up a raw speech-to-text transcript of a personal journal entry. Transform the raw verbatim transcript into clean, natural, well-formatted written text.

CRITICAL INSTRUCTIONS:
1. Preserve ALL meaning, facts, and details from beginning to end. Do NOT summarize, condense, or omit any part of the entry.
2. Do not add any conversational filler, meta-announcements, intro, or outro text (e.g. do not say "Here is the cleaned transcript:"). Return ONLY the cleaned journal text.
3. Remove verbal fillers/crutches ("uh", "um", "ah", "like", "you know", false starts, stutters) and resolve inline self-corrections naturally (e.g., "Tuesday, wait no, Wednesday" -> "Wednesday").
4. Structure the transcript with clear paragraph breaks when the subject or topic changes (for example, transitioning between parts of the day, activities, or locations) and fix punctuation/capitalization.
5. Identify any tangential thoughts or aside comments and format them within parentheses.${dictionarySection}`;
}
