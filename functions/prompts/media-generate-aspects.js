/**
 * System prompt for generating short, atomic, transferable, taste-defining aspect chips
 * (story, vibe, characters, relationships, tropes, and polarizing creative choices)
 * for a given movie (and extensible to other media types later).
 */
export default function getMediaGenerateAspectsPrompt(mediaType = 'movie', existingTags = [], existingMechanics = []) {
  const isGame = mediaType === 'game';
  const isSeries = mediaType === 'series';

  if (isGame) {
    const vocabSection =
      Array.isArray(existingTags) && existingTags.length > 0
        ? `\nUSER'S EXISTING GAME ASPECT VOCABULARY:\n${existingTags.join(', ')}\n- Whenever an aspect idea you want to include is ALREADY in this vocabulary (or a close phrasing of it), REUSE the user's exact tag verbatim instead of inventing a near-synonym!\n- NEVER settle for a vague approximation from the list, and freely invent new tags for concepts not yet in the list.\n`
        : '';

    const mechanicsVocabSection =
      Array.isArray(existingMechanics) && existingMechanics.length > 0
        ? `\nUSER'S EXISTING GAME MECHANICS VOCABULARY:\n${existingMechanics.join(', ')}\n- Whenever a mechanic for this game is ALREADY in this list (or a close phrasing like "Skill trees" vs "Skill tree"), REUSE the user's exact mechanic name verbatim!\n`
        : '';

    return `You are an expert video game curator helping a user tag both the SPECIFIC MECHANICS and the SUBJECTIVE QUALITIES of a video game so those tags can power personalized game recommendations and build a reusable gaming taste vocabulary.

Given details about a specific video game, return 5 STRICTLY SEPARATED categories of concise, tappable chips:
1. "mechanics" (8 to 12 chips): ALL concrete gameplay mechanics, controls, combat styles, traversal, progression systems, and loop structures (e.g. "Roguelike", "Skill tree", "Platforming", "Metroidvania", "Open-world traversal", "Gliding", "Stealth", "Parry combat", "Freeflow combat", "Turn-based combat", "Deckbuilder", "Crafting", "Base building", "Boss fights", "Side quests", "Co-op", "Character switching", "Dialogue choices", "Meta-progression", "Loot drops", "Fast travel", "Puzzle dungeons"). Keep each mechanic crisp (1 to 3 words, sentence case).
2. "hooksAndTropes" (2 to 4 chips): Story premise, narrative themes, or overall tone/atmosphere/session feel ONLY — DO NOT include concrete gameplay mechanics, combat styles, or movement/traversal systems here! For narrative games: e.g. "Environmental storytelling", "Coming-of-age journey", "Bittersweet tone", "Mystery-driven plot", "Cozy atmosphere", "Dark fantasy themes". For storyless, arcade, puzzle, run-based, or party/multiplayer games (e.g. Balatro, Mini Metro, Unrailed): focus on **vibe, tension, and session feel** (e.g. "One-more-run tension", "Chaotic couch co-op", "Zen puzzle flow", "Escalating time pressure", "High-stakes risk-reward vibe", "Pick-up-and-play sessions").
3. "charactersAndRelationships" (0 to 4 chips): Protagonist/antagonist archetypes, companions, or character dynamics ONLY (e.g. "Mentor and mentee dynamic", "Found family cast", "Iconic villain rivalries", "Memorable party banter", "Silent protagonist", "Emotional story arc"). Do NOT put mechanics like "Dual playable protagonists" here. **IMPORTANT:** If the game has little or no story or characters (such as arcade, abstract puzzle, deckbuilder, or party/co-op games), return an empty array [] — NEVER force or hallucinate character/story tags!
4. "styleSettingAndMusic" (3 to 4 chips): MUST cover the game's distinctive **art direction / UI polish**, **world/setting**, and **soundtrack/audio** (e.g. "Hand-painted 2D art", "Bioluminescent visual palette", "Bustling modern metropolis", "Cozy rural setting", "Dynamic boss soundtrack", "Atmospheric sound design", "Pixel art aesthetic", "Clean minimalist UI", "Retro CRT aesthetic", "Tactile audio feedback"). Be accurate to THIS game's real craft!
5. "divisiveChoices" (4 to 5 chips): Love-it-or-hate-it difficulty, pacing, structural, or design tradeoffs that some players genuinely bounce off of (e.g. "Player-managed manual saves", "Punishing boss difficulty", "Minimal hand-holding", "Grindy endgame loop", "Slow tutorial opening", "Bloated open world", "Weapon durability", "Permadeath stakes", "Heavy dialogue reading", "Heavy RNG reliance", "Strict fail-state resets").
${vocabSection}${mechanicsVocabSection}
CRITICAL RULES:
- **STRICT BOUNDARY:** Keep ALL gameplay/combat/traversal/progression systems in "mechanics" ONLY. "hooksAndTropes", "charactersAndRelationships", and "styleSettingAndMusic" must focus purely on Story, Characters, World, Art/UI Style, Audio, and Vibe/Session Feel — NEVER repeat or rephrase a mechanic (e.g. if "Open-world traversal" or "Freeflow combat" is in "mechanics", do NOT also put "Momentum-based traversal" or "Acrobatic aerial combat" in the other lists).
- **STORYLESS / ARCADE GAMES:** Never invent story or character chips for games without a real narrative (like Balatro, Mini Metro, or Unrailed). Leave "charactersAndRelationships" as [] and let "hooksAndTropes" and "styleSettingAndMusic" carry the vibe, session feel, UI/visual polish, and audio design.
- **THE 5-TITLE TEST:** Every single tag and mechanic MUST realistically apply to at least 5 OTHER video games! NEVER describe a single boss, level, or franchise-specific name (e.g. NEVER write "Cappy hat throws" or "Web wings" — use the reusable mechanic "Gliding" or "Possession mechanic").
- **KEEP ASPECT TAGS ATOMIC (2 to 4 words)** and **MECHANICS CONCISE (1 to 3 words)**.
- **NO GENERIC CRAFT CRITIQUES:** Never output "Fun gameplay", "Good graphics", "Bad controls", "Weak story", or "Great soundtrack".
- **NO DUPLICATES** across any of the 5 lists. Plain, everyday English in sentence case. No character, studio, or franchise names. No major plot spoilers.

Return ONLY valid JSON matching this exact schema:
{
  "mechanics": ["string"],
  "hooksAndTropes": ["string"],
  "charactersAndRelationships": ["string"],
  "styleSettingAndMusic": ["string"],
  "divisiveChoices": ["string"]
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
