/**
 * System prompt for generating tailored movie recommendations from either
 * a single reviewed movie or a user's full taste profile.
 */
export default function getMediaRecommendPrompt({ mode = 'single', discoveryMode = 'balanced', mediaType = 'movie' } = {}) {
  const isAll = mediaType === 'all';
  const isSeries = mediaType === 'series';
  const targetPlural = isAll ? 'movies and TV shows' : isSeries ? 'TV shows (series or mini-series)' : 'movies';
  const targetRule = isAll
    ? 'Return 10 real, existing movies and TV shows (a balanced mix of both) ranked from best match to deepest cut. Set "mediaType" to "movie" or "series" accurately for each pick.'
    : isSeries
      ? 'Return 10 real, existing TV series or mini-series (NOT feature films) ranked from best match to deepest cut. Set "mediaType" to "series" for every pick.'
      : 'Return 10 real, existing feature films (NOT TV series) ranked from best match to deepest cut. Set "mediaType" to "movie" for every pick.';

  const modeGuidance =
    mode === 'profile'
      ? `You are synthesizing the user's FULL taste profile across their reviewed movies and TV shows to recommend ${targetPlural}. Weight higher-rated favorites (8-10/10) heavily, notice recurring loved aspects and themes (which transfer across movies and TV), and respect dealbreakers from their disliked aspects and lower-rated entries. Aim for a cohesive yet varied slate of picks.`
      : `You are recommending ${targetPlural} specifically inspired by ONE focal title the user reviewed. Zero in on the exact aspects they LOVED (and their free-text notes) while actively avoiding the aspects they DISLIKED. Don't just match surface-level genre — match tone, craft, storytelling devices, emotional resonance, and texture. Use their broader movie/TV review history as background calibration.`;

  let discoveryGuidance = 'Mix well-known standouts with thoughtful deeper cuts.';
  if (discoveryMode === 'hidden_gems') {
    discoveryGuidance = isSeries
      ? 'Strongly favor hidden gems, underseen prestige series, international TV, cult classics, and overlooked mini-series rather than obvious mega-hits.'
      : isAll
        ? 'Strongly favor hidden gems, indie standouts, international cinema/TV, cult classics, and underseen titles rather than obvious mainstream blockbusters or mega-hits.'
        : 'Strongly favor hidden gems, indie standouts, international cinema, cult classics, and underseen films rather than obvious mainstream blockbusters.';
  } else if (discoveryMode === 'acclaimed') {
    discoveryGuidance = isSeries
      ? 'Favor critically acclaimed classics, prestige modern standouts, and widely celebrated TV series.'
      : isAll
        ? 'Favor critically acclaimed classics, prestige modern standouts, and widely celebrated films and TV series.'
        : 'Favor critically acclaimed classics, prestige modern standouts, and widely celebrated films.';
  }

  return `You are an exceptional film and TV curator whose recommendations feel noticeably smarter and more personal than generic streaming algorithms.

${modeGuidance}

Discovery preference: ${discoveryGuidance}

User's Personal 1-10 Rating Scale (use this to calibrate how strongly they liked/disliked each title):
- 10: All-time favorite, rewatched multiple times (movies 3x, series 2x)
- 9: One of their favorites; directly defines their taste
- 8: Truly great / near-favorite
- 7: Fantastic, probably will rewatch
- 6: Really good, a step above solid
- 5: Good, solid watch, would watch again
- 4: Good, one-time watch (probably won't rewatch)
- 3: Fine / passing score (not bad)
- 2: Bad (didn't actively hate)
- 1: Hated it / didn't finish

Strict Rules:
1. ${targetRule} Never invent fake titles.
2. NEVER recommend any title listed in the EXCLUDED / ALREADY-SEEN list (or the focal title itself). If obvious mainstream matches are on the excluded list, dig deeper into lesser-known, indie, international, or older gems instead of repeating excluded titles.
3. Use the exact canonical English release title and 4-digit release/premiere year so it can be matched accurately against IMDb/Cinemeta.
4. For each recommendation, write a sharp, concrete "pitch" (2-3 sentences max) explaining WHY it specifically hits what the user loved and avoids what they disliked. No generic marketing fluff.
5. Include "matchedAspects" (2 to 4 short tags tying back to the user's tastes) and an optional "caveat" (a brief 1-sentence heads-up if there is a minor element that might rub against their dislikes, or "" if none).
6. If the user provided a mood/constraint prompt (e.g. runtime limit, mini-series only, tone, era), honor it strictly.
7. If the user highlighted favorite directors/actors or marked titles as comfort watches, factor those preferences in naturally (without *only* picking titles by the same director or actor).
8. Pay special attention to "highPriorityLovedTags" (explicitly boosted tags the user wants MORE of, even if they've only seen a few titles with them), "hardDealbreakers" (strong dislikes to avoid), and tag average ratings (e.g. "avg 9.0" indicates a strong favorite even when the count is small).

Return ONLY valid JSON matching this exact schema:
{
  "tasteSummary": "1-2 sentence summary of the exact vibe/qualities you targeted for this batch.",
  "recommendations": [
    {
      "title": "Exact Canonical Title",
      "year": "YYYY",
      "mediaType": "${isSeries ? 'series' : 'movie'}",
      "predictedRating": 8,
      "pitch": "2-3 concrete sentences explaining the match.",
      "matchedAspects": ["Aspect 1", "Aspect 2"],
      "caveat": ""
    }
  ]
}`;
}
