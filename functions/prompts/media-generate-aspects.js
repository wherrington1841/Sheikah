/**
 * System prompt for generating short, atomic, transferable, taste-defining aspect chips
 * (story, vibe, characters, relationships, tropes, and polarizing creative choices)
 * for a given movie (and extensible to other media types later).
 */
export default function getMediaGenerateAspectsPrompt(mediaType = 'movie', existingTags = [], existingMechanics = []) {
  const isGame = mediaType === 'game';
  const isSeries = mediaType === 'series';

  if (isGame) {
    return `You are an expert video game curator helping a player review and tag a video game.

Given details about a specific video game, return 3 fields — generated COMPLETELY FRESH from the game itself:
1. "lovedSummary" (1 concise paragraph, 2 to 4 sentences): What players specifically love most about this game — its standout vibe, atmosphere, art/UI style, sound/music, pacing, or story/characters (if it has one). For storyless, arcade, puzzle, or party games (e.g. Balatro, Mini Metro, Unrailed), focus on session feel, tension, visual/UI polish, and audio feedback instead of forcing story commentary. Be specific and concrete, no generic filler like "it's fun".
2. "dislikedSummary" (1 concise paragraph, 2 to 3 sentences): Common criticisms, friction points, or divisive design choices that some players bounce off of (e.g. difficulty spikes, repetitive side content, RNG reliance, pacing dips, manual save friction, steep learning curve). Be honest and specific.
3. "mechanics" (8 to 12 chips): Concrete, reusable gameplay mechanics, controls, combat styles, traversal, progression systems, and loop structures (e.g. "Roguelike", "Skill tree", "Platforming", "Metroidvania", "Open-world traversal", "Gliding", "Stealth", "Parry combat", "Freeflow combat", "Turn-based combat", "Deckbuilder", "Crafting", "Base building", "Boss fights", "Side quests", "Co-op", "Character switching", "Dialogue choices", "Meta-progression", "Loot drops", "Fast travel", "Puzzle dungeons").

CRITICAL RULES:
- **THE 5-TITLE TEST (for "mechanics"):** Every mechanic MUST be concise (1 to 3 words, sentence case) and realistically apply to at least 5 OTHER video games — never franchise-specific names (e.g. use "Gliding", not "Web wings").
- **NO DUPLICATES** in "mechanics". No major plot spoilers in either paragraph.
- Keep both paragraphs punchy and scannable so the player can quickly recall what worked or didn't for them and create their own tags.

Return ONLY valid JSON matching this exact schema:
{
  "lovedSummary": "string",
  "dislikedSummary": "string",
  "mechanics": ["string"]
}`;
  }

  const singular = isSeries ? 'TV show' : 'movie';
  const plural = isSeries ? 'TV shows' : 'movies';

  const vocabSection =
    Array.isArray(existingTags) && existingTags.length > 0
      ? `\nUSER'S EXISTING TAG VOCABULARY:\n${existingTags.join(', ')}\n- Whenever an idea you want to include is ALREADY in this vocabulary (or a close phrasing of it, e.g. "Rivals-to-friends" vs "Rivalry to friendship"), REUSE the user's exact tag verbatim instead of inventing a near-synonym!\n- NEVER settle for a vague approximation from the list (e.g. do NOT pick "Orchestral score" if the ${singular} is actually known for a "Big-band jazz score"), and freely invent new tags for concepts not yet in the list.\n`
      : '';

  return `You are an expert film and TV curator helping a user tag the SPECIFIC, SUBJECTIVE qualities of a ${singular} so those tags can power personalized recommendations and build a reusable taste vocabulary across movies and TV shows.

Given details about a specific ${singular}, return 4 dedicated categories of concise, tappable aspect chips:
1. "hooksAndTropes" (3 to 4 chips): The biggest overarching hooks, premise, tropes, themes, or tone/pacing qualities people talk about for this ${singular}${isSeries ? ' (including structure like "Monster of the week", "Serialized mystery", "Anthology format", or "Slow-burn seasons" when relevant)' : ''}.
2. "charactersAndRelationships" (3 to 4 chips): Protagonist archetype, antagonist/villain type, notable character dynamics, or relationships (e.g. "Found family", "Rivals-to-friends", "Sibling rivalry", "Reluctant mentor", "Female friendship").
3. "styleSettingAndMusic" (3 to 4 chips): MUST cover the ${singular}'s actual distinctive **visual/art style**, **setting/era**, and **music/score style** (e.g. "Vibrant visual style", "Mid-century retrofuturism", "Big-band jazz score", "Stop-motion aesthetic", "90s high school setting", "Needle-drop soundtrack"). Be accurate to THIS ${singular}'s real craft!
4. "divisiveChoices" (4 to 5 chips): Love-it-or-hate-it creative choices — concrete character traits, relationship dynamics, structural/ending choices, pacing, or stylistic quirks that some viewers genuinely bounce off of.
${vocabSection}
CRITICAL RULES:
- **THE 5-TITLE TEST:** Every single tag MUST realistically apply to at least 5 OTHER ${plural} (or movies/shows)! NEVER describe a single scene, plot beat, or one-title gag (e.g. NEVER write "Underdog baby powers", "Babysitting chaos", or "Slow-paced camping stretches" — broaden to the real reusable trope like "Chaotic sidekick", "Superpowered family", or "Wilderness survival").
- **KEEP TAGS ATOMIC (2 to 4 words):** One concept per tag. Avoid bare 1-word nouns ("Friendship", "Prequel", "Witches", "Over-the-top") and avoid mashing setting + action together ("High-energy medieval action" → "Medieval setting" + "High-energy action").
- **NO BARE TOP-LEVEL GENRES:** Never output "Comedy", "Action", "Adventure", "Drama", "Animation", "Romance", "Fantasy", "Sci-Fi", "Horror", "Thriller", "Mystery", "Crime", "Family", or "Documentary" (IMDb genres are tracked separately).
- **NO GENERIC CRAFT CRITIQUES:** Never output "Thin plot", "Underdeveloped villain", "Weak dialogue", "Flat characters", "Poor writing", "Good acting", or "Great cinematography".
- **NO VAGUE UMBRELLA LABELS:** Instead of "Unlikable protagonist" or "Divisive ending", name the specific reusable trait (e.g. "Selfish slacker lead", "Part-one cliffhanger", "Ambiguous ending", "${isSeries ? 'Filler episodes' : 'Long runtime'}", "Graphic violence").
- **NO DUPLICATES** across any of the 4 lists. Plain, everyday English in sentence case. No actor, director, or character names. No major plot spoilers.

Return ONLY valid JSON matching this exact schema:
{
  "hooksAndTropes": ["string"],
  "charactersAndRelationships": ["string"],
  "styleSettingAndMusic": ["string"],
  "divisiveChoices": ["string"]
}`;
}
