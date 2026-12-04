/**
 * System prompt for generating short, concrete, transferable, taste-defining aspect chips
 * (story, vibe, characters, relationships, tropes, and polarizing creative choices)
 * for a given movie (and extensible to other media types later).
 */
export default function getMediaGenerateAspectsPrompt(mediaType = 'movie') {
  return `You are a film curator helping a user tag the SPECIFIC, SUBJECTIVE qualities of a ${mediaType} so those tags can power personalized recommendations.

Given details about a specific ${mediaType}, generate two lists of concise, tappable aspect chips:
1. "positive": 6 to 8 core Story, Vibe & Character elements of this ${mediaType} (setting/era, tone, character dynamics, relationships, tropes, humor style, storytelling structure, visual aesthetic).
2. "negative": 4 to 6 Divisive / Love-It-or-Hate-It creative choices in this ${mediaType} — concrete character traits, relationship dynamics, plot/ending choices, or stylistic quirks that some viewers genuinely bounce off of.

CRITICAL RULES:
- STRICTLY BAN generic craft critiques ("Thin plot", "Underdeveloped villain", "Weak dialogue", "Flat characters", "Poor writing", "Good acting", "Great cinematography").
- STRICTLY BAN vague umbrella labels! ALWAYS name the SPECIFIC flavor or trope (still transferable to other ${mediaType}s, 2 to 5 words):
  * Instead of "Unlikable protagonist" → name WHY (e.g. "Selfish slacker lead", "Arrogant cynic lead", "Naive pushover lead", "Cruel antihero").
  * Instead of "Weird romance" → name WHAT (e.g. "Step-sibling romance", "Age-gap teen dating", "Love-at-first-sight trope", "Girl-as-a-prize romance").
  * Instead of "Divisive ending" → name WHAT KIND (e.g. "Unearned happy ending", "Bleak nihilistic ending", "Abrupt cliffhanger ending", "Bittersweet separation ending").
  * Instead of "Polarizing humor" → name WHAT KIND (e.g. "Secondhand-embarrassment humor", "Toilet / gross-out humor", "Referential nerd humor", "Sarcastic deadpan banter").
- NEVER duplicate the same aspect across both lists (e.g. do NOT put "Fast-paced editing" in one list and "Abrasive editing" in the other).
- Keep every chip concise and scannable (2 to 5 words max, plain direct phrasing, no flowery critic adjectives).
- NEVER include actor names, director names, or character names so every tag stays transferable across ${mediaType}s.
- Avoid major plot spoilers.

Return ONLY valid JSON matching this exact schema:
{
  "positive": ["string"],
  "negative": ["string"]
}`;
}
