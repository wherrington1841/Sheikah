import { handleOnRequest } from './_api-utils.js';
import {
  generateMediaAspects,
  generateGameMechanics,
  generateMediaRecommendations,
  generateMediaTasteProfile,
  condenseMediaAspect,
  evaluateMovieForUser,
  parseGameReviewDoc,
} from '../gemini-utils.js';
import {
  isIgdbConfigured,
  searchIgdbGames,
  fetchIgdbGameDetail,
  resolveGameWithIgdb,
} from '../igdb-utils.js';
import {
  isTmdbConfigured,
  fetchTmdbCreditsByImdbId,
} from '../tmdb-utils.js';
import { normalizeSteamGameTitle } from '../steam-api.js';

const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';

function parseJsonField(val, fallback) {
  if (val === null || val === undefined) return fallback;
  let parsed = val;
  // Unwrap once or twice in case a row was double-encoded earlier
  for (let i = 0; i < 2 && typeof parsed === 'string'; i++) {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return fallback;
    }
  }
  return parsed ?? fallback;
}

function normalizeMediaItemRow(row) {
  if (!row) return row;
  const genres = parseJsonField(row.genres, []);
  const castMembers = parseJsonField(row.cast_members, []);
  const cachedAspects = parseJsonField(row.cached_aspects, null);
  const cachedMechanics = parseJsonField(row.cached_mechanics, []);
  return {
    ...row,
    genres: Array.isArray(genres) ? genres : [],
    cast_members: Array.isArray(castMembers) ? castMembers : [],
    cached_aspects: cachedAspects && typeof cachedAspects === 'object' ? cachedAspects : null,
    cached_mechanics: Array.isArray(cachedMechanics) ? cachedMechanics : [],
  };
}

function formatDateOnly(val) {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function sanitizeCategoryRatings(raw) {
  const parsed = parseJsonField(raw, []);
  if (!Array.isArray(parsed)) return [];
  const seen = new Set();
  const out = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const label = String(item.label || item.key || '').trim();
    if (!label) continue;
    const key = String(item.key || label)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key || seen.has(key)) continue;
    const rawRating = item.rating;
    const num =
      rawRating !== null && rawRating !== undefined && rawRating !== ''
        ? parseInt(rawRating, 10)
        : NaN;
    const rating = !Number.isNaN(num) ? Math.max(1, Math.min(10, num)) : null;
    const notes = String(item.notes || '').trim();
    if (rating === null && !notes) continue;
    seen.add(key);
    out.push({ key, label, rating, notes });
  }
  return out;
}

function normalizePlayLogRow(row) {
  if (!row) return row;
  return {
    id: row.id,
    user_id: row.user_id,
    review_id: row.review_id,
    media_item_id: row.media_item_id,
    played_date: formatDateOnly(row.played_date),
    duration_minutes:
      row.duration_minutes !== null && row.duration_minutes !== undefined
        ? Number(row.duration_minutes)
        : null,
    progress_percent:
      row.progress_percent !== null && row.progress_percent !== undefined
        ? Number(row.progress_percent)
        : null,
    notes: row.notes || '',
    source: row.source || 'manual',
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function normalizeReviewRow(row) {
  if (!row) return row;
  const genres = parseJsonField(row.genres, []);
  const castMembers = parseJsonField(row.cast_members, []);
  const cachedAspects = parseJsonField(row.cached_aspects, null);
  const cachedMechanics = parseJsonField(row.cached_mechanics, []);
  const loved = parseJsonField(row.loved_aspects, []);
  const disliked = parseJsonField(row.disliked_aspects, []);
  const lovedMechanics = parseJsonField(row.loved_mechanics, []);
  const dislikedMechanics = parseJsonField(row.disliked_mechanics, []);
  const lovedPeople = parseJsonField(row.loved_people, []);
  const dislikedPeople = parseJsonField(row.disliked_people, []);
  const categoryRatings = sanitizeCategoryRatings(row.category_ratings);
  const hoursVal =
    row.hours_played !== null && row.hours_played !== undefined && row.hours_played !== ''
      ? Number(row.hours_played)
      : null;
  return {
    ...row,
    genres: Array.isArray(genres) ? genres : [],
    cast_members: Array.isArray(castMembers) ? castMembers : [],
    cached_aspects: cachedAspects && typeof cachedAspects === 'object' ? cachedAspects : null,
    cached_mechanics: Array.isArray(cachedMechanics) ? cachedMechanics : [],
    loved_aspects: Array.isArray(loved) ? loved : [],
    disliked_aspects: Array.isArray(disliked) ? disliked : [],
    loved_mechanics: Array.isArray(lovedMechanics) ? lovedMechanics : [],
    disliked_mechanics: Array.isArray(dislikedMechanics) ? dislikedMechanics : [],
    loved_people: Array.isArray(lovedPeople) ? lovedPeople : [],
    disliked_people: Array.isArray(dislikedPeople) ? dislikedPeople : [],
    is_comfort_watch: Boolean(row.is_comfort_watch),
    watch_status: row.watch_status || null,
    seasons_watched:
      row.seasons_watched !== null && row.seasons_watched !== undefined
        ? Number(row.seasons_watched)
        : null,
    progress_note: row.progress_note || '',
    started_at: formatDateOnly(row.started_at),
    finished_at: formatDateOnly(row.finished_at),
    hours_played: hoursVal !== null && !Number.isNaN(hoursVal) ? hoursVal : null,
    category_ratings: categoryRatings,
  };
}

function formatWatchProgressForLlm(r) {
  if (!r || !r.watch_status) return undefined;
  const note = String(r.progress_note || '').trim();

  if (r.media_type === 'game') {
    const labels = {
      finished: 'Beaten',
      completed: 'Completed (100%)',
      watching: 'Currently playing',
      shelved: 'Shelved (plan to return)',
      dropped: 'Dropped',
    };
    const verb = labels[r.watch_status] || r.watch_status;
    return note ? `${verb} (${note})` : verb;
  }

  if (r.media_type !== 'series') return undefined;
  const total = r.season_count > 0 ? r.season_count : null;
  const watched = r.seasons_watched > 0 ? r.seasons_watched : null;
  if (r.watch_status === 'finished') {
    const base = total ? `Finished (all ${total} ${total === 1 ? 'season' : 'seasons'})` : 'Finished';
    return note ? `${base} — ${note}` : base;
  }
  const verb = r.watch_status === 'dropped' ? 'Dropped' : 'Watching';
  const parts = [];
  if (watched && total) parts.push(`through S${watched} of ${total}`);
  else if (watched) parts.push(`through S${watched}`);
  if (note) parts.push(note);
  return parts.length > 0 ? `${verb} (${parts.join(', ')})` : verb;
}

function stripDebugPayloadFromRecReason(recReason) {
  if (!recReason || typeof recReason !== 'string') return recReason;
  const trimmed = recReason.trim();
  if (!trimmed.startsWith('{')) return recReason;
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && 'debugPayload' in parsed) {
      const { debugPayload: _omit, ...rest } = parsed;
      return JSON.stringify(rest);
    }
  } catch {
    return recReason;
  }
  return recReason;
}

function normalizeWatchlistRow(row) {
  if (!row) return row;
  const genres = parseJsonField(row.genres, []);
  return {
    ...row,
    genres: Array.isArray(genres) ? genres : [],
    rec_reason: stripDebugPayloadFromRecReason(row.rec_reason),
  };
}

function normalizeSessionRow(row) {
  if (!row) return row;
  const modifiers = parseJsonField(row.modifiers, {});
  const recommendations = parseJsonField(row.recommendations, []);
  return {
    ...row,
    modifiers: modifiers && typeof modifiers === 'object' ? modifiers : {},
    recommendations: Array.isArray(recommendations) ? recommendations : [],
  };
}

function normalizeTitle(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeFallbackExternalId(title, year) {
  const slug = normalizeTitle(title).replace(/\s+/g, '-').slice(0, 60) || 'untitled';
  return `manual:${slug}:${year || 'na'}`;
}

function extractYear(releaseInfo, mediaType = 'movie') {
  if (!releaseInfo) return '';
  const str = String(releaseInfo).trim();
  if (mediaType === 'series') {
    const rangeMatch = str.match(/\b((?:19|20)\d{2})\s*[-–]\s*((?:19|20)\d{2})?\b/);
    if (rangeMatch) {
      return rangeMatch[2] ? `${rangeMatch[1]}–${rangeMatch[2]}` : `${rangeMatch[1]}–`;
    }
    const openMatch = str.match(/\b((?:19|20)\d{2})\s*[-–]\s*$/);
    if (openMatch) {
      return `${openMatch[1]}–`;
    }
  }
  const match = str.match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : str.slice(0, 15);
}

function parseSeasonCount(meta) {
  if (!meta) return null;
  if (typeof meta.season_count === 'number' && meta.season_count > 0) return meta.season_count;
  if (typeof meta.seasonCount === 'number' && meta.seasonCount > 0) return meta.seasonCount;
  if (Array.isArray(meta.videos) && meta.videos.length > 0) {
    const seasons = new Set(
      meta.videos
        .map((v) => Number(v?.season))
        .filter((n) => Number.isFinite(n) && n > 0)
    );
    return seasons.size > 0 ? seasons.size : null;
  }
  return null;
}

function parseDirector(meta) {
  if (!meta) return '';
  if (Array.isArray(meta.director)) return meta.director.filter(Boolean).join(', ');
  if (typeof meta.director === 'string') return meta.director;
  return '';
}

function parseCast(meta) {
  if (!meta) return [];
  if (Array.isArray(meta.cast)) return meta.cast.filter(Boolean).map(String).slice(0, 25);
  return [];
}

function normalizeMediaType(val, fallback = 'movie') {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'game' || s === 'games' || s === 'video game' || s === 'videogame') return 'game';
  if (s === 'series' || s === 'tv' || s === 'show') return 'series';
  if (s === 'movie' || s === 'film') return 'movie';
  return fallback;
}

function normalizeCinemetaMeta(meta, fallbackTitle = '', fallbackYear = '', mediaType = 'movie') {
  const resolvedType = normalizeMediaType(meta?.type, normalizeMediaType(mediaType));
  if (!meta) {
    return {
      external_id: makeFallbackExternalId(fallbackTitle, fallbackYear),
      media_type: resolvedType,
      title: fallbackTitle,
      year: extractYear(fallbackYear, resolvedType),
      poster_url: '',
      genres: [],
      director: '',
      cast_members: [],
      description: '',
      imdb_rating: '',
      runtime: '',
      season_count: null,
    };
  }

  return {
    external_id: meta.imdb_id || meta.id || makeFallbackExternalId(meta.name || fallbackTitle, extractYear(meta.releaseInfo || meta.year || fallbackYear, resolvedType)),
    media_type: resolvedType,
    title: meta.name || fallbackTitle,
    year: extractYear(meta.releaseInfo || meta.year || fallbackYear, resolvedType),
    poster_url: meta.poster || '',
    genres: Array.isArray(meta.genres) ? meta.genres : Array.isArray(meta.genre) ? meta.genre : [],
    director: parseDirector(meta),
    cast_members: parseCast(meta),
    description: meta.description || '',
    imdb_rating: meta.imdbRating ? String(meta.imdbRating) : '',
    runtime: meta.runtime || '',
    season_count: resolvedType === 'series' ? parseSeasonCount(meta) : null,
  };
}

async function fetchCinemetaDetail(imdbId, mediaType = 'movie') {
  if (!imdbId || !String(imdbId).startsWith('tt')) return null;
  const cinemetaType = normalizeMediaType(mediaType) === 'series' ? 'series' : 'movie';
  try {
    const res = await fetch(`${CINEMETA_BASE}/meta/${cinemetaType}/${encodeURIComponent(imdbId)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.meta || null;
  } catch {
    return null;
  }
}

async function resolveMovieWithCinemeta(title, year, mediaType = 'movie') {
  const cinemetaType = normalizeMediaType(mediaType) === 'series' ? 'series' : 'movie';
  const fallback = normalizeCinemetaMeta(null, title, year, cinemetaType);
  try {
    const searchUrl = `${CINEMETA_BASE}/catalog/${cinemetaType}/top/search=${encodeURIComponent(title)}.json`;
    const res = await fetch(searchUrl);
    if (!res.ok) return fallback;

    const data = await res.json();
    const metas = Array.isArray(data?.metas) ? data.metas : [];
    if (metas.length === 0) return fallback;

    const targetNorm = normalizeTitle(title);
    const targetYear = parseInt(year, 10);

    // Score candidates by title match + year proximity
    let best = metas[0];
    let bestScore = -1;

    for (const m of metas.slice(0, 10)) {
      let score = 0;
      const mNorm = normalizeTitle(m.name);
      const mYear = parseInt(extractYear(m.releaseInfo || m.year), 10);

      if (mNorm === targetNorm) score += 100;
      else if (mNorm.includes(targetNorm) || targetNorm.includes(mNorm)) score += 50;

      if (!Number.isNaN(targetYear) && !Number.isNaN(mYear)) {
        const diff = Math.abs(targetYear - mYear);
        if (diff === 0) score += 60;
        else if (diff === 1) score += 35;
        else if (diff <= 3) score += 10;
      }

      if (m.poster) score += 5;

      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }

    const detail = await fetchCinemetaDetail(best.imdb_id || best.id, cinemetaType);
    return normalizeCinemetaMeta(detail || best, title, year, cinemetaType);
  } catch (err) {
    console.warn(`[MediaAPI] Cinemeta resolve failed for "${title}" (${year}, ${cinemetaType}):`, err.message);
    return fallback;
  }
}

async function upsertMediaItem(pool, rawMovie, env = null) {
  const mediaType = normalizeMediaType(rawMovie.media_type || rawMovie.type, 'movie');
  const rawGenres = parseJsonField(rawMovie.genres ?? rawMovie.genre, []);
  const rawCast = parseJsonField(rawMovie.cast_members ?? rawMovie.cast, []);
  let movie = {
    external_id: rawMovie.external_id || rawMovie.imdb_id || rawMovie.id || makeFallbackExternalId(rawMovie.title || rawMovie.name, rawMovie.year),
    media_type: mediaType,
    title: rawMovie.title || rawMovie.name || 'Untitled',
    year: extractYear(rawMovie.year || rawMovie.releaseInfo || '', mediaType),
    poster_url: rawMovie.poster_url || rawMovie.poster || '',
    genres: Array.isArray(rawGenres) ? rawGenres : [],
    director: Array.isArray(rawMovie.director) ? rawMovie.director.join(', ') : (rawMovie.director || ''),
    cast_members: Array.isArray(rawCast) ? rawCast.slice(0, 25) : [],
    description: rawMovie.description || '',
    imdb_rating: rawMovie.imdb_rating || rawMovie.imdbRating ? String(rawMovie.imdb_rating || rawMovie.imdbRating) : '',
    runtime: rawMovie.runtime || '',
    season_count: mediaType === 'series' ? parseSeasonCount(rawMovie) : null,
  };

  // Enrich sparse Cinemeta items (e.g. from search results) with full metadata
  const needsSeriesMeta = movie.media_type === 'series' && (!movie.season_count || !String(movie.year || '').includes('–'));
  if (movie.external_id.startsWith('tt') && (!movie.poster_url || (!movie.director && movie.media_type === 'movie') || movie.genres.length === 0 || !movie.description || needsSeriesMeta)) {
    const [detail, tmdbCredits] = await Promise.all([
      fetchCinemetaDetail(movie.external_id, movie.media_type),
      env && isTmdbConfigured(env)
        ? fetchTmdbCreditsByImdbId(env, movie.external_id, movie.media_type)
        : Promise.resolve(null),
    ]);
    if (detail) {
      const enriched = normalizeCinemetaMeta(detail, movie.title, movie.year, movie.media_type);
      movie = {
        ...movie,
        title: enriched.title || movie.title,
        year: enriched.year || movie.year,
        poster_url: enriched.poster_url || movie.poster_url,
        genres: enriched.genres.length > 0 ? enriched.genres : movie.genres,
        director: enriched.director || movie.director,
        cast_members: enriched.cast_members.length > 0 ? enriched.cast_members : movie.cast_members,
        description: enriched.description || movie.description,
        imdb_rating: enriched.imdb_rating || movie.imdb_rating,
        runtime: enriched.runtime || movie.runtime,
        season_count: enriched.season_count ?? movie.season_count,
      };
    }
    if (tmdbCredits) {
      if (tmdbCredits.cast.length > movie.cast_members.length) {
        movie.cast_members = tmdbCredits.cast;
      }
      if (!movie.director && tmdbCredits.directors.length > 0) {
        movie.director = tmdbCredits.directors.join(', ');
      }
    }
  } else if (
    movie.media_type === 'game' &&
    movie.external_id.startsWith('igdb:') &&
    env &&
    isIgdbConfigured(env) &&
    (!movie.poster_url || !movie.director || movie.genres.length === 0 || !movie.description)
  ) {
    const enriched = await fetchIgdbGameDetail(env, movie.external_id);
    if (enriched) {
      movie = {
        ...movie,
        title: enriched.title || movie.title,
        year: enriched.year || movie.year,
        poster_url: enriched.poster_url || movie.poster_url,
        genres: enriched.genres.length > 0 ? enriched.genres : movie.genres,
        director: enriched.director || movie.director,
        description: enriched.description || movie.description,
        imdb_rating: enriched.imdb_rating || movie.imdb_rating,
      };
    }
  }

  const result = await pool.query(
    `INSERT INTO media_items (
      media_type, external_id, title, year, poster_url, genres,
      director, cast_members, description, imdb_rating, runtime, season_count, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, $10, $11, $12, CURRENT_TIMESTAMP)
    ON CONFLICT (media_type, external_id) DO UPDATE SET
      title = COALESCE(NULLIF(EXCLUDED.title, ''), media_items.title),
      year = CASE
        WHEN LENGTH(COALESCE(EXCLUDED.year, '')) > LENGTH(COALESCE(media_items.year, ''))
        THEN EXCLUDED.year
        ELSE COALESCE(NULLIF(EXCLUDED.year, ''), media_items.year)
      END,
      poster_url = COALESCE(NULLIF(EXCLUDED.poster_url, ''), media_items.poster_url),
      genres = CASE
        WHEN jsonb_typeof(EXCLUDED.genres) = 'array' AND jsonb_array_length(EXCLUDED.genres) > 0
        THEN EXCLUDED.genres
        ELSE media_items.genres
      END,
      director = COALESCE(NULLIF(EXCLUDED.director, ''), media_items.director),
      cast_members = CASE
        WHEN jsonb_typeof(EXCLUDED.cast_members) = 'array' AND jsonb_array_length(EXCLUDED.cast_members) > 0
        THEN EXCLUDED.cast_members
        ELSE media_items.cast_members
      END,
      description = COALESCE(NULLIF(EXCLUDED.description, ''), media_items.description),
      imdb_rating = COALESCE(NULLIF(EXCLUDED.imdb_rating, ''), media_items.imdb_rating),
      runtime = COALESCE(NULLIF(EXCLUDED.runtime, ''), media_items.runtime),
      season_count = COALESCE(EXCLUDED.season_count, media_items.season_count),
      updated_at = CURRENT_TIMESTAMP
    RETURNING *`,
    [
      movie.media_type,
      movie.external_id,
      movie.title,
      movie.year,
      movie.poster_url,
      JSON.stringify(movie.genres),
      movie.director,
      JSON.stringify(movie.cast_members),
      movie.description,
      movie.imdb_rating,
      movie.runtime,
      movie.season_count,
    ]
  );

  return normalizeMediaItemRow(result.rows[0]);
}

function jsonResponse(data, headers, status = 200) {
  return new Response(JSON.stringify(data), { status, headers });
}

/**
 * Builds an aggregated taste summary (top loved/disliked tags + top genres across ALL reviews,
 * plus optional genre-specific summary when evaluating or matching a target movie's genres)
 * and selects a balanced blend of genre-matched, high-rated, low-rated/disliked, and mid-range reviews.
 */
function buildBalancedTasteContext(
  allReviews,
  {
    targetGenres = [],
    tagPreferences = [],
    maxHigh = 14,
    maxLow = 10,
    maxMid = 4,
    maxGenreHigh = 6,
    maxGenreLow = 4,
  } = {}
) {
  const aggregateWithAvg = (list, field) => {
    const stats = new Map();
    for (const r of list) {
      const hasNumRating = typeof r.rating === 'number';
      for (const raw of Array.isArray(r[field]) ? r[field] : []) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const k = clean.toLowerCase();
        const entry = stats.get(k) || { label: clean, count: 0, ratingSum: 0, ratedCount: 0 };
        entry.count += 1;
        if (hasNumRating) {
          entry.ratingSum += r.rating;
          entry.ratedCount += 1;
        }
        stats.set(k, entry);
      }
    }
    return Array.from(stats.values()).map((e) => ({
      label: e.label,
      count: e.count,
      avg: e.ratedCount > 0 ? Number((e.ratingSum / e.ratedCount).toFixed(1)) : null,
    }));
  };

  const formatAggTag = (e) => {
    if (e.avg !== null) return `${e.label} (${e.count}, avg ${e.avg})`;
    return e.count > 1 ? `${e.label} (${e.count})` : e.label;
  };

  const aggregate = (list, field, limit) =>
    aggregateWithAvg(list, field)
      .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0))
      .slice(0, limit)
      .map(formatAggTag);

  const allLovedStats = aggregateWithAvg(allReviews, 'loved_aspects');
  const highRatingRareTags = allLovedStats
    .filter((e) => e.count >= 1 && e.count <= 5 && e.avg !== null && e.avg >= 8.0)
    .sort((a, b) => b.avg - a.avg || b.count - a.count)
    .slice(0, 15)
    .map(formatAggTag);

  const highPriorityLovedTags = (Array.isArray(tagPreferences) ? tagPreferences : [])
    .filter((p) => p.preference === 'boosted')
    .map((p) => p.tag);
  const hardDealbreakers = (Array.isArray(tagPreferences) ? tagPreferences : [])
    .filter((p) => p.preference === 'dealbreaker')
    .map((p) => p.tag);
  const manualLovedTags = (Array.isArray(tagPreferences) ? tagPreferences : [])
    .filter((p) => p.preference === 'loved')
    .map((p) => p.tag);
  const manualDislikedTags = (Array.isArray(tagPreferences) ? tagPreferences : [])
    .filter((p) => p.preference === 'disliked')
    .map((p) => p.tag);

  const genreCounts = new Map();
  for (const r of allReviews) {
    const weight = r.rating && r.rating >= 7 ? 2 : 1;
    for (const g of Array.isArray(r.genres) ? r.genres : []) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + weight);
    }
  }
  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([g]) => g);

  const hasTags = (r) =>
    (Array.isArray(r.loved_aspects) && r.loved_aspects.length > 0) ||
    (Array.isArray(r.disliked_aspects) && r.disliked_aspects.length > 0);
  const hasDislikes = (r) =>
    Array.isArray(r.disliked_aspects) && r.disliked_aspects.length > 0;

  // Genre-matched slice when targetGenres are provided (e.g. evaluating a Romance/Comedy or Horror movie)
  const targetGenreSet = new Set(
    (Array.isArray(targetGenres) ? targetGenres : [])
      .map((g) => String(g || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const genreSimilarity = (r) => {
    if (targetGenreSet.size === 0 || !Array.isArray(r.genres) || r.genres.length === 0) {
      return { overlap: 0, jaccard: 0 };
    }
    const rSet = new Set(r.genres.map((g) => String(g || '').trim().toLowerCase()).filter(Boolean));
    let overlap = 0;
    for (const g of rSet) {
      if (targetGenreSet.has(g)) overlap++;
    }
    const union = targetGenreSet.size + rSet.size - overlap;
    return { overlap, jaccard: union > 0 ? overlap / union : 0 };
  };

  let genreSpecificSummary;
  const genreSelected = [];
  const usedTitles = new Set();

  if (targetGenreSet.size > 0) {
    const genreMatched = allReviews
      .map((r) => ({ r, ...genreSimilarity(r) }))
      .filter((x) => x.overlap > 0);

    if (genreMatched.length > 0) {
      // Prefer close genre matches (high Jaccard similarity, e.g. pure Comedy+Romance over 8-genre animated musicals)
      const closeMatches = genreMatched.filter((x) => x.jaccard >= 0.45);
      const summarySource = (closeMatches.length >= 5 ? closeMatches : genreMatched).map((x) => x.r);

      const ratedInGenre = summarySource.filter((r) => typeof r.rating === 'number');
      const avgInGenre =
        ratedInGenre.length > 0
          ? Number((ratedInGenre.reduce((s, r) => s + r.rating, 0) / ratedInGenre.length).toFixed(1))
          : null;

      genreSpecificSummary = {
        targetGenres: Array.isArray(targetGenres) ? targetGenres : [],
        reviewedInGenre: summarySource.length,
        avgRatingInGenre: avgInGenre ? `${avgInGenre}/10` : undefined,
        lovedTagsInGenre: aggregate(summarySource, 'loved_aspects', 15),
        dislikedTagsInGenre: aggregate(summarySource, 'disliked_aspects', 15),
      };

      // Pick top-rated and lowest-rated/disliked movies closest in genre profile
      const gHigh = [...genreMatched]
        .filter((x) => (x.r.rating ?? 0) >= 6)
        .sort(
          (a, b) =>
            b.jaccard - a.jaccard ||
            (b.r.rating || 0) - (a.r.rating || 0) ||
            Number(hasTags(b.r)) - Number(hasTags(a.r))
        )
        .slice(0, maxGenreHigh)
        .map((x) => x.r);

      for (const r of gHigh) {
        usedTitles.add(r.title);
        genreSelected.push(r);
      }

      const gLow = [...genreMatched]
        .filter((x) => !usedTitles.has(x.r.title) && ((x.r.rating !== null && x.r.rating <= 4) || hasDislikes(x.r)))
        .sort(
          (a, b) =>
            b.jaccard - a.jaccard ||
            Number(hasDislikes(b.r)) - Number(hasDislikes(a.r)) ||
            (a.r.rating ?? 99) - (b.r.rating ?? 99)
        )
        .slice(0, maxGenreLow)
        .map((x) => x.r);

      for (const r of gLow) {
        usedTitles.add(r.title);
        genreSelected.push(r);
      }
    }
  }

  const topLovedMechanics = aggregate(allReviews, 'loved_mechanics', 25);
  const topDislikedMechanics = aggregate(allReviews, 'disliked_mechanics', 25);

  const baseLovedTags = aggregate(allReviews, 'loved_aspects', 40);
  const baseDislikedTags = aggregate(allReviews, 'disliked_aspects', 40);
  const mergeManualTags = (baseList, extras) => {
    if (!extras.length) return baseList;
    const seen = new Set(baseList.map((s) => s.replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()));
    const merged = [...baseList];
    for (const tag of extras) {
      const k = String(tag || '').trim().toLowerCase();
      if (k && !seen.has(k)) {
        seen.add(k);
        merged.push(tag);
      }
    }
    return merged;
  };

  const tasteSummaryStats = {
    totalReviewed: allReviews.length,
    topGenres,
    ...(highPriorityLovedTags.length > 0 ? { highPriorityLovedTags } : {}),
    ...(hardDealbreakers.length > 0 ? { hardDealbreakers } : {}),
    topLovedTags: mergeManualTags(baseLovedTags, manualLovedTags),
    ...(highRatingRareTags.length > 0 ? { highRatingRareTags } : {}),
    topDislikedTags: mergeManualTags(baseDislikedTags, manualDislikedTags),
    ...(topLovedMechanics.length > 0 ? { topLovedMechanics } : {}),
    ...(topDislikedMechanics.length > 0 ? { topDislikedMechanics } : {}),
    ...(genreSpecificSummary ? { genreSpecificSummary } : {}),
  };

  // General high-rated favorites (7-10), prioritizing tagged reviews
  const highPool = allReviews
    .filter((r) => !usedTitles.has(r.title) && (r.rating ?? 0) >= 7)
    .sort((a, b) => Number(hasTags(b)) - Number(hasTags(a)) || (b.rating || 0) - (a.rating || 0))
    .slice(0, maxHigh);

  for (const r of highPool) usedTitles.add(r.title);

  // General low-rated (1-4) or reviews with disliked aspect tags
  const lowPool = allReviews
    .filter((r) => !usedTitles.has(r.title) && ((r.rating !== null && r.rating <= 4) || hasDislikes(r)))
    .sort((a, b) => Number(hasDislikes(b)) - Number(hasDislikes(a)) || (a.rating ?? 99) - (b.rating ?? 99))
    .slice(0, maxLow);

  for (const r of lowPool) usedTitles.add(r.title);

  // Mid-range (5-6) tagged reviews for calibration
  const midPool = allReviews
    .filter((r) => !usedTitles.has(r.title) && r.rating !== null && r.rating >= 5 && r.rating <= 6 && hasTags(r))
    .slice(0, maxMid);

  return {
    tasteSummaryStats,
    balancedReviews: [...genreSelected, ...highPool, ...lowPool, ...midPool],
  };
}

export async function onRequest(context) {
  return handleOnRequest(context, {
    postActions: {
      'search-games': async (body, env, pool, headers) => {
        const { query = '', limit = 12 } = body;
        const trimmed = String(query || '').trim();
        if (!trimmed) {
          return jsonResponse({ games: [], configured: isIgdbConfigured(env) }, headers);
        }
        if (!isIgdbConfigured(env)) {
          return jsonResponse(
            {
              games: [],
              configured: false,
              error: 'IGDB search is not configured yet (set IGDB_CLIENT_ID and IGDB_CLIENT_SECRET).',
            },
            headers
          );
        }
        try {
          const games = await searchIgdbGames(env, trimmed, limit);
          return jsonResponse({ games, configured: true }, headers);
        } catch (err) {
          console.error('[MediaAPI] IGDB search failed:', err.message);
          return jsonResponse(
            { games: [], configured: true, error: 'IGDB search failed. Please try again.' },
            headers,
            502
          );
        }
      },

      'get-game-trailer': async (body, env, _pool, headers) => {
        const { externalId = '', title = '', year = '' } = body;
        if (!isIgdbConfigured(env)) {
          return jsonResponse({ trailerYoutubeId: '', steamUrl: '' }, headers);
        }
        try {
          let detail = null;
          if (String(externalId).startsWith('igdb:')) {
            detail = await fetchIgdbGameDetail(env, externalId);
          }
          if (!detail && title) {
            detail = await resolveGameWithIgdb(env, title, year);
          }
          return jsonResponse(
            {
              trailerYoutubeId: detail?.trailer_youtube_id || '',
              steamUrl: detail?.steam_url || '',
            },
            headers
          );
        } catch (err) {
          console.warn('[MediaAPI] get-game-trailer failed:', err.message);
          return jsonResponse({ trailerYoutubeId: '', steamUrl: '' }, headers);
        }
      },

      'search-imdb': async (body, _env, _pool, headers) => {
        const { query = '', mediaType = 'all' } = body;
        const trimmed = String(query || '').trim();
        if (!trimmed) return jsonResponse({ results: [] }, headers);
        try {
          const url = `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(trimmed)}.json`;
          const res = await fetch(url, {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'Mozilla/5.0',
            },
          });
          if (!res.ok) return jsonResponse({ results: [] }, headers);
          const data = await res.json();
          const raw = Array.isArray(data?.d) ? data.d : [];
          const movieQids = new Set(['movie', 'tvMovie', 'video', 'short']);
          const seriesQids = new Set(['tvSeries', 'tvMiniSeries']);

          const results = [];
          for (const item of raw) {
            if (!item?.id || !String(item.id).startsWith('tt') || !item?.l) continue;
            const qid = item.qid || '';
            let resolvedType = null;
            if (movieQids.has(qid)) resolvedType = 'movie';
            else if (seriesQids.has(qid)) resolvedType = 'series';
            if (!resolvedType) continue;
            if (mediaType === 'movie' && resolvedType !== 'movie') continue;
            if (mediaType === 'series' && resolvedType !== 'series') continue;

            // Skip behind-the-scenes / deleted scenes clutter unless explicitly searched
            const lowerTitle = String(item.l).toLowerCase();
            if (
              (lowerTitle.includes('deleted scenes') ||
                lowerTitle.startsWith('behind the scenes') ||
                lowerTitle.startsWith('the making of')) &&
              !trimmed.toLowerCase().includes('making') &&
              !trimmed.toLowerCase().includes('behind') &&
              !trimmed.toLowerCase().includes('deleted')
            ) {
              continue;
            }

            results.push({
              id: item.id,
              imdb_id: item.id,
              name: item.l,
              releaseInfo: item.y ? String(item.y) : '',
              poster: item.i?.imageUrl || '',
              _mediaType: resolvedType,
              _qid: qid,
            });
          }
          return jsonResponse({ results }, headers);
        } catch (err) {
          console.warn('[MediaAPI] search-imdb failed:', err.message);
          return jsonResponse({ results: [] }, headers);
        }
      },

      'get-dashboard-data': async (body, env, pool, headers) => {
        const { userId, mediaType = 'all' } = body;
        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);

        const filterByType = mediaType && mediaType !== 'all';
        const typeClause = filterByType ? ' AND m.media_type = $2' : '';
        const queryParams = filterByType ? [userId, normalizeMediaType(mediaType)] : [userId];

        const [reviewsRes, watchlistRes, watchlistStatusRes, sessionsRes, favPeopleRes, tagPrefsRes, listsRes, listItemsRes] = await Promise.all([
          pool.query(
            `SELECT
              r.id AS review_id,
              r.user_id,
              r.media_item_id,
              r.rating,
              r.loved_aspects,
              r.disliked_aspects,
              r.loved_mechanics,
              r.disliked_mechanics,
              r.loved_people,
              r.disliked_people,
              r.is_comfort_watch,
              r.watch_status,
              r.seasons_watched,
              r.progress_note,
              r.started_at,
              r.finished_at,
              r.hours_played,
              r.category_ratings,
              r.notes,
              r.reviewed_at,
              r.updated_at AS review_updated_at,
              m.media_type,
              m.external_id,
              m.title,
              m.year,
              m.poster_url,
              m.genres,
              m.director,
              m.cast_members,
              m.imdb_rating,
              m.runtime,
              m.season_count
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.user_id = $1${typeClause}
            ORDER BY r.updated_at DESC`,
            queryParams
          ),
          pool.query(
            `SELECT
              w.id AS watchlist_id,
              w.user_id,
              w.media_item_id,
              w.status,
              w.source,
              w.rec_reason,
              w.rec_source_title,
              w.is_owned,
              w.owned_platform,
              w.notes,
              w.created_at AS added_at,
              w.updated_at AS watchlist_updated_at,
              m.media_type,
              m.external_id,
              m.title,
              m.year,
              m.poster_url,
              m.genres,
              m.director,
              m.description,
              m.imdb_rating,
              m.runtime,
              m.season_count
            FROM media_watchlist w
            JOIN media_items m ON m.id = w.media_item_id
            WHERE w.user_id = $1 AND w.status = 'want_to_watch'${typeClause}
            ORDER BY w.created_at DESC`,
            queryParams
          ),
          pool.query(
            `SELECT w.status, m.external_id
            FROM media_watchlist w
            JOIN media_items m ON m.id = w.media_item_id
            WHERE w.user_id = $1 AND w.status IN ('watched', 'dismissed')${typeClause}`,
            queryParams
          ),
          pool.query(
            `SELECT *
            FROM media_rec_sessions
            WHERE user_id = $1
            ORDER BY created_at DESC
            LIMIT 12`,
            [userId]
          ),
          pool.query(
            `SELECT id, name, role, created_at
            FROM media_favorite_people
            WHERE user_id = $1
            ORDER BY created_at DESC`,
            [userId]
          ),
          pool.query(
            `SELECT id, tag, preference, created_at
            FROM media_tag_preferences
            WHERE user_id = $1
            ORDER BY created_at DESC`,
            [userId]
          ),
          pool.query(
            `SELECT id, name, color, created_at, updated_at
            FROM media_lists
            WHERE user_id = $1
            ORDER BY created_at ASC`,
            [userId]
          ).catch(() => ({ rows: [] })),
          pool.query(
            `SELECT li.list_id, li.media_item_id
            FROM media_list_items li
            JOIN media_lists l ON l.id = li.list_id
            WHERE l.user_id = $1
            ORDER BY li.added_at DESC`,
            [userId]
          ).catch(() => ({ rows: [] })),
        ]);

        const reviews = reviewsRes.rows.map(normalizeReviewRow);
        const watchlist = watchlistRes.rows.map(normalizeWatchlistRow);
        const watched = watchlistStatusRes.rows.filter(r => r.status === 'watched');
        const dismissed = watchlistStatusRes.rows.filter(r => r.status === 'dismissed');
        const recentSessions = sessionsRes.rows.map(normalizeSessionRow);

        const listItemsByListId = new Map();
        for (const row of listItemsRes.rows) {
          const lid = Number(row.list_id);
          if (!listItemsByListId.has(lid)) listItemsByListId.set(lid, []);
          listItemsByListId.get(lid).push(Number(row.media_item_id));
        }
        const customLists = listsRes.rows.map((l) => ({
          id: Number(l.id),
          name: l.name,
          color: l.color || 'indigo',
          itemIds: listItemsByListId.get(Number(l.id)) || [],
          created_at: l.created_at,
          updated_at: l.updated_at,
        }));

        return jsonResponse(
          {
            reviews,
            watchlist,
            watchedExternalIds: [
              ...new Set([
                ...reviews.map(r => r.external_id),
                ...watched.map(w => w.external_id),
              ]),
            ],
            dismissedExternalIds: dismissed.map(d => d.external_id),
            dismissedCount: dismissed.length,
            recentSessions,
            favoritePeople: favPeopleRes.rows,
            tagPreferences: tagPrefsRes.rows,
            customLists,
          },
          headers
        );
      },

      'generate-aspects': async (body, env, pool, headers) => {
        const { movie, userId = null, forceRefresh = false } = body;
        if (!movie || (!movie.title && !movie.name)) {
          return jsonResponse({ error: 'movie with title is required' }, headers, 400);
        }

        let mediaItem = await upsertMediaItem(pool, movie, env);

        const needsCast =
          mediaItem.external_id?.startsWith('tt') &&
          (!Array.isArray(mediaItem.cast_members) ||
            mediaItem.cast_members.length === 0 ||
            (mediaItem.media_type === 'series' && !mediaItem.season_count));

        const isGameItem = mediaItem.media_type === 'game';
        const hasCachedAspects =
          !forceRefresh &&
          mediaItem.cached_aspects &&
          (isGameItem
            ? Boolean(mediaItem.cached_aspects.lovedSummary || mediaItem.cached_aspects.dislikedSummary)
            : Array.isArray(mediaItem.cached_aspects.positive) && mediaItem.cached_aspects.positive.length > 0);
        const hasCachedMechanics =
          !isGameItem ||
          (!forceRefresh &&
            Array.isArray(mediaItem.cached_mechanics) &&
            mediaItem.cached_mechanics.length > 0);

        if (hasCachedAspects && hasCachedMechanics && !needsCast) {
          return jsonResponse(
            {
              mediaItem,
              aspects: mediaItem.cached_aspects,
              mechanics: mediaItem.cached_mechanics || [],
              cached: true,
            },
            headers
          );
        }

        // Fetch user's top existing tags for movies/TV (video games generate blind to avoid anchoring bias)
        let existingTags = [];
        let existingMechanics = [];
        if (!isGameItem && !hasCachedAspects && userId) {
          try {
            const tagsRes = await pool.query(
              `SELECT r.loved_aspects, r.disliked_aspects, r.loved_mechanics, r.disliked_mechanics
               FROM media_reviews r
               JOIN media_items m ON m.id = r.media_item_id
               WHERE r.user_id = $1 AND ${isGameItem ? "m.media_type = 'game'" : "m.media_type != 'game'"}`,
              [userId]
            );
            const tagCounts = new Map();
            const tagLabels = new Map();
            const mechCounts = new Map();
            const mechLabels = new Map();
            for (const row of tagsRes.rows) {
              const all = [
                ...parseJsonField(row.loved_aspects, []),
                ...parseJsonField(row.disliked_aspects, []),
              ];
              for (const raw of all) {
                const clean = String(raw || '').trim();
                if (!clean) continue;
                const key = clean.toLowerCase();
                tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
                if (!tagLabels.has(key)) tagLabels.set(key, clean);
              }
              if (isGameItem) {
                const allMechs = [
                  ...parseJsonField(row.loved_mechanics, []),
                  ...parseJsonField(row.disliked_mechanics, []),
                ];
                for (const raw of allMechs) {
                  const clean = String(raw || '').trim();
                  if (!clean) continue;
                  const key = clean.toLowerCase();
                  mechCounts.set(key, (mechCounts.get(key) || 0) + 1);
                  if (!mechLabels.has(key)) mechLabels.set(key, clean);
                }
              }
            }
            existingTags = Array.from(tagCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 250)
              .map(([k]) => tagLabels.get(k));
            existingMechanics = Array.from(mechCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 150)
              .map(([k]) => mechLabels.get(k));
          } catch (err) {
            console.warn('[MediaAPI] Failed to load existing tag vocabulary:', err.message);
          }
        }

        // Run Cinemeta cast lookup and Gemini aspect/mechanics generation in parallel
        const [detail, freshResult, backfillMechanics] = await Promise.all([
          needsCast ? fetchCinemetaDetail(mediaItem.external_id, mediaItem.media_type) : Promise.resolve(null),
          hasCachedAspects
            ? Promise.resolve(mediaItem.cached_aspects)
            : generateMediaAspects(env, mediaItem, existingTags, existingMechanics),
          hasCachedAspects && !hasCachedMechanics
            ? generateGameMechanics(env, mediaItem, existingMechanics)
            : Promise.resolve(null),
        ]);

        const freshAspects = {
          positive: Array.isArray(freshResult?.positive) ? freshResult.positive : [],
          negative: Array.isArray(freshResult?.negative) ? freshResult.negative : [],
          ...(isGameItem
            ? {
                lovedSummary: String(freshResult?.lovedSummary || '').trim(),
                dislikedSummary: String(freshResult?.dislikedSummary || '').trim(),
              }
            : {}),
        };
        const freshMechanics = isGameItem
          ? Array.isArray(backfillMechanics)
            ? backfillMechanics
            : Array.isArray(freshResult?.mechanics) && freshResult.mechanics.length > 0
              ? freshResult.mechanics
              : mediaItem.cached_mechanics || []
          : [];

        const castMembers = detail ? parseCast(detail) : mediaItem.cast_members || [];
        const director = (detail ? parseDirector(detail) : '') || mediaItem.director || '';
        const description = detail?.description || mediaItem.description || '';
        const enrichedYear = detail ? extractYear(detail.releaseInfo || detail.year || '', mediaItem.media_type) : '';
        const seasonCount =
          detail && mediaItem.media_type === 'series'
            ? parseSeasonCount(detail)
            : mediaItem.season_count ?? null;

        const updatedRes = await pool.query(
          `UPDATE media_items
          SET cached_aspects = ($1::text)::jsonb,
              cached_mechanics = ($2::text)::jsonb,
              cast_members = COALESCE(($3::text)::jsonb, media_items.cast_members),
              director = COALESCE(NULLIF($4, ''), media_items.director),
              description = COALESCE(NULLIF($5, ''), media_items.description),
              year = CASE
                WHEN LENGTH(COALESCE($6, '')) > LENGTH(COALESCE(media_items.year, ''))
                THEN $6
                ELSE COALESCE(NULLIF($6, ''), media_items.year)
              END,
              season_count = COALESCE($7, media_items.season_count),
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $8
          RETURNING *`,
          [
            JSON.stringify(freshAspects),
            JSON.stringify(freshMechanics),
            castMembers.length > 0 ? JSON.stringify(castMembers) : null,
            director,
            description,
            enrichedYear,
            seasonCount,
            mediaItem.id,
          ]
        );

        mediaItem = normalizeMediaItemRow(updatedRes.rows[0]);
        return jsonResponse(
          { mediaItem, aspects: freshAspects, mechanics: freshMechanics, cached: hasCachedAspects && hasCachedMechanics },
          headers
        );
      },

      'save-review': async (body, env, pool, headers) => {
        const {
          userId,
          movie,
          rating,
          lovedAspects = [],
          dislikedAspects = [],
          lovedMechanics = [],
          dislikedMechanics = [],
          lovedPeople = [],
          dislikedPeople = [],
          isComfortWatch = false,
          watchStatus = null,
          seasonsWatched = null,
          progressNote = '',
          notes = '',
        } = body;

        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);
        if (!movie || (!movie.title && !movie.name)) {
          return jsonResponse({ error: 'movie is required' }, headers, 400);
        }

        const parsedRating = rating !== null && rating !== undefined && rating !== ''
          ? Math.max(1, Math.min(10, parseInt(rating, 10)))
          : null;

        const mediaItem = await upsertMediaItem(pool, movie, env);

        const allowedWatchStatuses =
          mediaItem.media_type === 'game'
            ? new Set(['finished', 'completed', 'watching', 'shelved', 'dropped'])
            : new Set(['finished', 'watching', 'dropped']);
        const supportsProgress = mediaItem.media_type === 'series' || mediaItem.media_type === 'game';
        const cleanWatchStatus =
          supportsProgress && allowedWatchStatuses.has(watchStatus)
            ? watchStatus
            : null;
        const parsedSeasonsWatched =
          mediaItem.media_type === 'series' &&
          cleanWatchStatus &&
          seasonsWatched !== null &&
          seasonsWatched !== undefined &&
          seasonsWatched !== ''
            ? Math.max(1, parseInt(seasonsWatched, 10))
            : null;
        const cleanSeasonsWatched =
          mediaItem.media_type === 'series'
            ? parsedSeasonsWatched && !Number.isNaN(parsedSeasonsWatched)
              ? parsedSeasonsWatched
              : cleanWatchStatus === 'finished' && mediaItem.season_count > 0
                ? mediaItem.season_count
                : null
            : null;
        const cleanProgressNote =
          cleanWatchStatus ? String(progressNote || '').trim().slice(0, 100) : '';

        const cleanPeople = (arr) =>
          Array.isArray(arr)
            ? arr
                .filter((p) => p && p.name)
                .map((p) => ({
                  name: String(p.name).trim(),
                  role: p.role === 'director' ? 'director' : 'actor',
                }))
            : [];

        const reviewRes = await pool.query(
          `INSERT INTO media_reviews (
            user_id, media_item_id, rating, loved_aspects, disliked_aspects,
            loved_mechanics, disliked_mechanics,
            loved_people, disliked_people, is_comfort_watch, watch_status,
            seasons_watched, progress_note, notes, reviewed_at, updated_at
          ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, $12, $13, $14, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (user_id, media_item_id) DO UPDATE SET
            rating = EXCLUDED.rating,
            loved_aspects = EXCLUDED.loved_aspects,
            disliked_aspects = EXCLUDED.disliked_aspects,
            loved_mechanics = EXCLUDED.loved_mechanics,
            disliked_mechanics = EXCLUDED.disliked_mechanics,
            loved_people = EXCLUDED.loved_people,
            disliked_people = EXCLUDED.disliked_people,
            is_comfort_watch = EXCLUDED.is_comfort_watch,
            watch_status = EXCLUDED.watch_status,
            seasons_watched = EXCLUDED.seasons_watched,
            progress_note = EXCLUDED.progress_note,
            notes = EXCLUDED.notes,
            updated_at = CURRENT_TIMESTAMP
          RETURNING *`,
          [
            userId,
            mediaItem.id,
            parsedRating,
            JSON.stringify(Array.isArray(lovedAspects) ? lovedAspects : []),
            JSON.stringify(Array.isArray(dislikedAspects) ? dislikedAspects : []),
            JSON.stringify(Array.isArray(lovedMechanics) ? lovedMechanics : []),
            JSON.stringify(Array.isArray(dislikedMechanics) ? dislikedMechanics : []),
            JSON.stringify(cleanPeople(lovedPeople)),
            JSON.stringify(cleanPeople(dislikedPeople)),
            Boolean(isComfortWatch),
            cleanWatchStatus,
            cleanSeasonsWatched,
            cleanProgressNote,
            String(notes || '').trim(),
          ]
        );

        // If this movie was on the user's watchlist, mark it as watched automatically
        await pool.query(
          `UPDATE media_watchlist
          SET status = 'watched', updated_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND media_item_id = $2 AND status = 'want_to_watch'`,
          [userId, mediaItem.id]
        );

        const row = reviewRes.rows[0];
        return jsonResponse(
          {
            review: normalizeReviewRow({
              review_id: row.id,
              user_id: row.user_id,
              media_item_id: row.media_item_id,
              rating: row.rating,
              loved_aspects: row.loved_aspects,
              disliked_aspects: row.disliked_aspects,
              loved_mechanics: row.loved_mechanics,
              disliked_mechanics: row.disliked_mechanics,
              loved_people: row.loved_people,
              disliked_people: row.disliked_people,
              is_comfort_watch: row.is_comfort_watch,
              watch_status: row.watch_status,
              seasons_watched: row.seasons_watched,
              progress_note: row.progress_note,
              started_at: row.started_at,
              finished_at: row.finished_at,
              hours_played: row.hours_played,
              category_ratings: row.category_ratings,
              notes: row.notes,
              reviewed_at: row.reviewed_at,
              review_updated_at: row.updated_at,
              media_type: mediaItem.media_type,
              external_id: mediaItem.external_id,
              title: mediaItem.title,
              year: mediaItem.year,
              poster_url: mediaItem.poster_url,
              genres: mediaItem.genres,
              director: mediaItem.director,
              cast_members: mediaItem.cast_members,
              description: mediaItem.description,
              imdb_rating: mediaItem.imdb_rating,
              runtime: mediaItem.runtime,
              season_count: mediaItem.season_count ?? null,
              cached_aspects: mediaItem.cached_aspects,
            }),
          },
          headers
        );
      },

      'delete-review': async (body, env, pool, headers) => {
        const { userId, reviewId } = body;
        if (!userId || !reviewId) {
          return jsonResponse({ error: 'userId and reviewId are required' }, headers, 400);
        }

        await pool.query(
          'DELETE FROM media_reviews WHERE id = $1 AND user_id = $2',
          [reviewId, userId]
        );
        return jsonResponse({ success: true }, headers);
      },

      'get-full-review': async (body, env, pool, headers) => {
        const { userId, reviewId } = body;
        if (!userId || !reviewId) {
          return jsonResponse({ error: 'userId and reviewId are required' }, headers, 400);
        }

        const [reviewRes, logsRes, vocabRes] = await Promise.all([
          pool.query(
            `SELECT
              r.id AS review_id,
              r.user_id,
              r.media_item_id,
              r.rating,
              r.loved_aspects,
              r.disliked_aspects,
              r.loved_mechanics,
              r.disliked_mechanics,
              r.loved_people,
              r.disliked_people,
              r.is_comfort_watch,
              r.watch_status,
              r.seasons_watched,
              r.progress_note,
              r.started_at,
              r.finished_at,
              r.hours_played,
              r.category_ratings,
              r.notes,
              r.reviewed_at,
              r.updated_at AS review_updated_at,
              m.media_type,
              m.external_id,
              m.title,
              m.year,
              m.poster_url,
              m.genres,
              m.director,
              m.cast_members,
              m.description,
              m.imdb_rating,
              m.runtime,
              m.season_count,
              m.cached_aspects,
              m.cached_mechanics
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.id = $1 AND r.user_id = $2`,
            [reviewId, userId]
          ),
          pool.query(
            `SELECT *
            FROM media_play_logs
            WHERE review_id = $1 AND user_id = $2
            ORDER BY played_date ASC, id ASC`,
            [reviewId, userId]
          ),
          pool.query(
            `SELECT r.loved_aspects, r.disliked_aspects, r.loved_mechanics, r.disliked_mechanics,
                    r.loved_people, r.disliked_people, m.media_type
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.user_id = $1`,
            [userId]
          ),
        ]);

        if (reviewRes.rows.length === 0) {
          return jsonResponse({ error: 'Review not found' }, headers, 404);
        }

        const fullReview = normalizeReviewRow(reviewRes.rows[0]);
        const isGameTarget = fullReview.media_type === 'game';
        const tallyVocab = (rows, fields) => {
          const counts = new Map();
          const labels = new Map();
          for (const row of rows) {
            for (const f of fields) {
              for (const raw of parseJsonField(row[f], [])) {
                const clean = String(raw || '').trim();
                if (!clean) continue;
                const key = clean.toLowerCase();
                counts.set(key, (counts.get(key) || 0) + 1);
                if (!labels.has(key)) labels.set(key, clean);
              }
            }
          }
          return Array.from(counts.entries())
            .map(([k, count]) => ({ label: labels.get(k), count }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
        };
        const scopedVocabRows = vocabRes.rows.filter((r) =>
          isGameTarget ? r.media_type === 'game' : r.media_type !== 'game'
        );
        const existingAspects = tallyVocab(scopedVocabRows, ['loved_aspects', 'disliked_aspects']);
        const existingMechanics = isGameTarget
          ? tallyVocab(scopedVocabRows, ['loved_mechanics', 'disliked_mechanics'])
          : [];
        const existingPeople = !isGameTarget
          ? (() => {
              const counts = new Map();
              const entries = new Map();
              for (const row of scopedVocabRows) {
                for (const f of ['loved_people', 'disliked_people']) {
                  for (const p of parseJsonField(row[f], [])) {
                    const name = String(p?.name || '').trim();
                    if (!name) continue;
                    const role = p?.role === 'director' ? 'director' : 'actor';
                    const key = `${role}:${name.toLowerCase()}`;
                    counts.set(key, (counts.get(key) || 0) + 1);
                    if (!entries.has(key)) entries.set(key, { name, role });
                  }
                }
              }
              return Array.from(counts.entries())
                .map(([k, count]) => ({ ...entries.get(k), count }))
                .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
            })()
          : [];

        return jsonResponse(
          {
            review: fullReview,
            playLogs: logsRes.rows.map(normalizePlayLogRow),
            existingAspects,
            existingMechanics,
            existingPeople,
            tmdbConfigured: isTmdbConfigured(env),
          },
          headers
        );
      },

      'save-full-review': async (body, env, pool, headers) => {
        const {
          userId,
          reviewId,
          rating,
          watchStatus = null,
          seasonsWatched,
          progressNote = '',
          isComfortWatch = false,
          startedAt = null,
          finishedAt = null,
          hoursPlayed = null,
          categoryRatings = [],
          notes = '',
          lovedAspects,
          dislikedAspects,
          lovedMechanics,
          dislikedMechanics,
          lovedPeople,
          dislikedPeople,
          importPlayLogs = null,
        } = body;

        if (!userId || !reviewId) {
          return jsonResponse({ error: 'userId and reviewId are required' }, headers, 400);
        }

        const existingRes = await pool.query(
          `SELECT r.*, m.media_type, m.season_count
           FROM media_reviews r
           JOIN media_items m ON m.id = r.media_item_id
           WHERE r.id = $1 AND r.user_id = $2`,
          [reviewId, userId]
        );
        if (existingRes.rows.length === 0) {
          return jsonResponse({ error: 'Review not found' }, headers, 404);
        }
        const existing = existingRes.rows[0];
        const mediaType = existing.media_type;

        const parsedRating =
          rating !== null && rating !== undefined && rating !== ''
            ? Math.max(1, Math.min(10, parseInt(rating, 10)))
            : null;
        const allowedStatuses =
          mediaType === 'game'
            ? new Set(['finished', 'completed', 'watching', 'shelved', 'dropped'])
            : mediaType === 'series'
              ? new Set(['finished', 'watching', 'dropped'])
              : new Set();
        const cleanStatus = allowedStatuses.has(watchStatus) ? watchStatus : null;
        const parsedSeasonsWatched =
          mediaType === 'series' &&
          cleanStatus &&
          seasonsWatched !== null &&
          seasonsWatched !== undefined &&
          seasonsWatched !== ''
            ? Math.max(1, parseInt(seasonsWatched, 10))
            : null;
        const cleanSeasonsWatched =
          mediaType === 'series'
            ? parsedSeasonsWatched && !Number.isNaN(parsedSeasonsWatched)
              ? parsedSeasonsWatched
              : cleanStatus === 'finished' && existing.season_count > 0
                ? existing.season_count
                : seasonsWatched === undefined
                  ? existing.seasons_watched
                  : null
            : null;
        const cleanProgressNote = cleanStatus ? String(progressNote || '').trim().slice(0, 100) : '';
        const cleanStartedAt = formatDateOnly(startedAt);
        const cleanFinishedAt = formatDateOnly(finishedAt);
        const rawHours =
          hoursPlayed !== null && hoursPlayed !== undefined && hoursPlayed !== ''
            ? Number(hoursPlayed)
            : null;
        const cleanHours =
          rawHours !== null && !Number.isNaN(rawHours) && rawHours >= 0
            ? Number(rawHours.toFixed(1))
            : null;
        const cleanCategories = sanitizeCategoryRatings(categoryRatings);
        const cleanLoved = Array.isArray(lovedAspects)
          ? lovedAspects
          : parseJsonField(existing.loved_aspects, []);
        const cleanDisliked = Array.isArray(dislikedAspects)
          ? dislikedAspects
          : parseJsonField(existing.disliked_aspects, []);
        const cleanLovedMechs = Array.isArray(lovedMechanics)
          ? lovedMechanics
          : parseJsonField(existing.loved_mechanics, []);
        const cleanDislikedMechs = Array.isArray(dislikedMechanics)
          ? dislikedMechanics
          : parseJsonField(existing.disliked_mechanics, []);
        const sanitizePeopleList = (arr) =>
          arr
            .filter((p) => p && p.name)
            .map((p) => ({
              name: String(p.name).trim(),
              role: p.role === 'director' ? 'director' : 'actor',
            }))
            .filter((p) => p.name);
        const cleanLovedPeople = Array.isArray(lovedPeople)
          ? sanitizePeopleList(lovedPeople)
          : parseJsonField(existing.loved_people, []);
        const cleanDislikedPeople = Array.isArray(dislikedPeople)
          ? sanitizePeopleList(dislikedPeople)
          : parseJsonField(existing.disliked_people, []);

        await pool.query(
          `UPDATE media_reviews
          SET rating = $1,
              watch_status = $2,
              seasons_watched = $3,
              progress_note = $4,
              is_comfort_watch = $5,
              started_at = $6::date,
              finished_at = $7::date,
              hours_played = $8,
              category_ratings = ($9::text)::jsonb,
              loved_aspects = ($10::text)::jsonb,
              disliked_aspects = ($11::text)::jsonb,
              loved_mechanics = ($12::text)::jsonb,
              disliked_mechanics = ($13::text)::jsonb,
              loved_people = ($14::text)::jsonb,
              disliked_people = ($15::text)::jsonb,
              notes = $16,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $17 AND user_id = $18`,
          [
            parsedRating,
            cleanStatus,
            cleanSeasonsWatched,
            cleanProgressNote,
            Boolean(isComfortWatch),
            cleanStartedAt,
            cleanFinishedAt,
            cleanHours,
            JSON.stringify(cleanCategories),
            JSON.stringify(cleanLoved),
            JSON.stringify(cleanDisliked),
            JSON.stringify(cleanLovedMechs),
            JSON.stringify(cleanDislikedMechs),
            JSON.stringify(cleanLovedPeople),
            JSON.stringify(cleanDislikedPeople),
            String(notes || '').trim(),
            reviewId,
            userId,
          ]
        );

        if (Array.isArray(importPlayLogs) && importPlayLogs.length > 0) {
          for (const entry of importPlayLogs) {
            const pDate = formatDateOnly(entry.played_date || entry.playedDate);
            const pNotes = String(entry.notes || '').trim();
            if (!pDate || !pNotes) continue;
            const rawDur = entry.duration_minutes ?? entry.durationMinutes;
            const dur = rawDur !== null && rawDur !== undefined && rawDur !== '' ? parseInt(rawDur, 10) : NaN;
            const rawPct = entry.progress_percent ?? entry.progressPercent;
            const pct = rawPct !== null && rawPct !== undefined && rawPct !== '' ? parseInt(rawPct, 10) : NaN;
            await pool.query(
              `INSERT INTO media_play_logs (
                user_id, review_id, media_item_id, played_date, duration_minutes, progress_percent, notes, source, created_at, updated_at
              ) VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
              [
                userId,
                reviewId,
                existing.media_item_id,
                pDate,
                !Number.isNaN(dur) && dur > 0 ? dur : null,
                !Number.isNaN(pct) ? Math.max(0, Math.min(100, pct)) : null,
                pNotes,
                entry.source || 'doc_import',
              ]
            );
          }
        }

        const [fullRes, logsRes] = await Promise.all([
          pool.query(
            `SELECT
              r.id AS review_id, r.user_id, r.media_item_id, r.rating,
              r.loved_aspects, r.disliked_aspects, r.loved_mechanics, r.disliked_mechanics,
              r.loved_people, r.disliked_people,
              r.is_comfort_watch, r.watch_status, r.seasons_watched, r.progress_note,
              r.started_at, r.finished_at, r.hours_played, r.category_ratings,
              r.notes, r.reviewed_at, r.updated_at AS review_updated_at,
              m.media_type, m.external_id, m.title, m.year, m.poster_url, m.genres,
              m.director, m.cast_members, m.description, m.imdb_rating, m.runtime,
              m.season_count, m.cached_aspects, m.cached_mechanics
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.id = $1 AND r.user_id = $2`,
            [reviewId, userId]
          ),
          pool.query(
            `SELECT * FROM media_play_logs
            WHERE review_id = $1 AND user_id = $2
            ORDER BY played_date ASC, id ASC`,
            [reviewId, userId]
          ),
        ]);

        return jsonResponse(
          {
            review: normalizeReviewRow(fullRes.rows[0]),
            playLogs: logsRes.rows.map(normalizePlayLogRow),
          },
          headers
        );
      },

      'upsert-play-log': async (body, env, pool, headers) => {
        const {
          userId,
          reviewId,
          logId = null,
          playedDate,
          durationMinutes = null,
          progressPercent = null,
          notes = '',
          source = 'manual',
        } = body;

        if (!userId || !reviewId) {
          return jsonResponse({ error: 'userId and reviewId are required' }, headers, 400);
        }
        const cleanDate = formatDateOnly(playedDate);
        if (!cleanDate) {
          return jsonResponse({ error: 'Valid playedDate (YYYY-MM-DD) is required' }, headers, 400);
        }
        const cleanNotes = String(notes || '').trim();

        const reviewCheck = await pool.query(
          'SELECT id, media_item_id FROM media_reviews WHERE id = $1 AND user_id = $2',
          [reviewId, userId]
        );
        if (reviewCheck.rows.length === 0) {
          return jsonResponse({ error: 'Review not found' }, headers, 404);
        }
        const mediaItemId = reviewCheck.rows[0].media_item_id;

        const dur =
          durationMinutes !== null && durationMinutes !== undefined && durationMinutes !== ''
            ? parseInt(durationMinutes, 10)
            : NaN;
        const cleanDur = !Number.isNaN(dur) && dur > 0 ? dur : null;

        const pct =
          progressPercent !== null && progressPercent !== undefined && progressPercent !== ''
            ? parseInt(progressPercent, 10)
            : NaN;
        const cleanPct = !Number.isNaN(pct) ? Math.max(0, Math.min(100, pct)) : null;

        let res;
        if (logId) {
          res = await pool.query(
            `UPDATE media_play_logs
            SET played_date = $1::date,
                duration_minutes = $2,
                progress_percent = $3,
                notes = $4,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $5 AND review_id = $6 AND user_id = $7
            RETURNING *`,
            [cleanDate, cleanDur, cleanPct, cleanNotes, logId, reviewId, userId]
          );
        } else {
          res = await pool.query(
            `INSERT INTO media_play_logs (
              user_id, review_id, media_item_id, played_date, duration_minutes, progress_percent, notes, source, created_at, updated_at
            ) VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            RETURNING *`,
            [userId, reviewId, mediaItemId, cleanDate, cleanDur, cleanPct, cleanNotes, source]
          );
        }

        if (res.rows.length === 0) {
          return jsonResponse({ error: 'Play log entry not found' }, headers, 404);
        }

        return jsonResponse({ playLog: normalizePlayLogRow(res.rows[0]) }, headers);
      },

      'delete-play-log': async (body, env, pool, headers) => {
        const { userId, logId } = body;
        if (!userId || !logId) {
          return jsonResponse({ error: 'userId and logId are required' }, headers, 400);
        }
        await pool.query(
          'DELETE FROM media_play_logs WHERE id = $1 AND user_id = $2',
          [logId, userId]
        );
        return jsonResponse({ success: true }, headers);
      },

      'get-media-timeline': async (body, env, pool, headers) => {
        const { userId } = body;
        if (!userId) {
          return jsonResponse({ error: 'userId is required' }, headers, 400);
        }

        const res = await pool.query(
          `SELECT
            l.id,
            l.review_id,
            l.media_item_id,
            l.played_date,
            l.duration_minutes,
            l.progress_percent,
            l.notes,
            l.source,
            r.rating,
            r.watch_status,
            r.is_comfort_watch,
            m.media_type,
            m.title,
            m.year,
            m.poster_url
          FROM media_play_logs l
          JOIN media_reviews r ON r.id = l.review_id
          JOIN media_items m ON m.id = l.media_item_id
          WHERE l.user_id = $1
          ORDER BY l.played_date DESC, l.id DESC`,
          [userId]
        );

        const logs = res.rows.map((row) => ({
          ...normalizePlayLogRow(row),
          rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
          watch_status: row.watch_status || null,
          is_comfort_watch: Boolean(row.is_comfort_watch),
          media_type: row.media_type,
          title: row.title,
          year: row.year || '',
          poster_url: row.poster_url || '',
        }));

        return jsonResponse({ logs }, headers);
      },

      'parse-game-review-doc': async (body, env, pool, headers) => {
        const { rawText = '', gameTitle = '' } = body;
        const trimmed = String(rawText || '').trim();
        if (!trimmed) {
          return jsonResponse({ error: 'Please paste your review text first.' }, headers, 400);
        }
        const parsed = await parseGameReviewDoc(env, trimmed, String(gameTitle || '').trim());
        return jsonResponse({ parsed }, headers);
      },

      'upsert-watchlist': async (body, env, pool, headers) => {
        const {
          userId,
          movie,
          status = 'want_to_watch',
          source = 'manual',
          recReason = null,
          recSourceTitle = null,
        } = body;

        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);
        if (!movie || (!movie.title && !movie.name)) {
          return jsonResponse({ error: 'movie is required' }, headers, 400);
        }

        const allowedStatuses = new Set(['want_to_watch', 'watched', 'dismissed']);
        if (!allowedStatuses.has(status)) {
          return jsonResponse({ error: 'Invalid status' }, headers, 400);
        }

        const mediaItem = await upsertMediaItem(pool, movie, env);

        // Auto-detect if a newly added game is already owned in the synced Steam library cache
        let autoOwned = false;
        let autoPlatform = null;
        if (mediaItem.media_type === 'game' && status === 'want_to_watch') {
          try {
            const normTitle = normalizeSteamGameTitle(mediaItem.title);
            if (normTitle) {
              const ownedRes = await pool.query(
                'SELECT 1 FROM steam_owned_games WHERE normalized_name = $1 LIMIT 1',
                [normTitle]
              );
              if (ownedRes.rows.length > 0) {
                autoOwned = true;
                autoPlatform = 'Steam';
              }
            }
          } catch {
            // steam_owned_games cache is optional
          }
        }

        const res = await pool.query(
          `INSERT INTO media_watchlist (
            user_id, media_item_id, status, source, rec_reason, rec_source_title, is_owned, owned_platform, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (user_id, media_item_id) DO UPDATE SET
            status = EXCLUDED.status,
            source = CASE WHEN EXCLUDED.rec_reason IS NOT NULL THEN EXCLUDED.source ELSE media_watchlist.source END,
            rec_reason = COALESCE(EXCLUDED.rec_reason, media_watchlist.rec_reason),
            rec_source_title = COALESCE(EXCLUDED.rec_source_title, media_watchlist.rec_source_title),
            is_owned = CASE WHEN media_watchlist.is_owned THEN TRUE ELSE EXCLUDED.is_owned END,
            owned_platform = COALESCE(media_watchlist.owned_platform, EXCLUDED.owned_platform),
            updated_at = CURRENT_TIMESTAMP
          RETURNING *`,
          [userId, mediaItem.id, status, source, recReason, recSourceTitle, autoOwned, autoPlatform]
        );

        const row = res.rows[0];
        return jsonResponse(
          {
            item: {
              watchlist_id: row.id,
              user_id: row.user_id,
              media_item_id: row.media_item_id,
              status: row.status,
              source: row.source,
              rec_reason: row.rec_reason,
              rec_source_title: row.rec_source_title,
              is_owned: Boolean(row.is_owned),
              owned_platform: row.owned_platform || null,
              notes: row.notes || '',
              added_at: row.created_at,
              watchlist_updated_at: row.updated_at,
              media_type: mediaItem.media_type,
              external_id: mediaItem.external_id,
              title: mediaItem.title,
              year: mediaItem.year,
              poster_url: mediaItem.poster_url,
              genres: mediaItem.genres,
              director: mediaItem.director,
              description: mediaItem.description,
              imdb_rating: mediaItem.imdb_rating,
              runtime: mediaItem.runtime,
              season_count: mediaItem.season_count ?? null,
            },
          },
          headers
        );
      },

      'remove-watchlist': async (body, env, pool, headers) => {
        const { userId, watchlistId, mediaItemId } = body;
        if (!userId || (!watchlistId && !mediaItemId)) {
          return jsonResponse({ error: 'userId and watchlistId or mediaItemId required' }, headers, 400);
        }

        if (watchlistId) {
          await pool.query(
            'DELETE FROM media_watchlist WHERE id = $1 AND user_id = $2',
            [watchlistId, userId]
          );
        } else {
          await pool.query(
            'DELETE FROM media_watchlist WHERE media_item_id = $1 AND user_id = $2',
            [mediaItemId, userId]
          );
        }

        return jsonResponse({ success: true }, headers);
      },

      'update-watchlist-ownership': async (body, _env, pool, headers) => {
        const { userId, watchlistId, isOwned, ownedPlatform = null } = body;
        if (!userId || !watchlistId) {
          return jsonResponse({ error: 'userId and watchlistId are required' }, headers, 400);
        }
        const cleanOwned = Boolean(isOwned);
        const cleanPlatform = cleanOwned && ownedPlatform ? String(ownedPlatform).trim().slice(0, 40) : null;

        const res = await pool.query(
          `UPDATE media_watchlist
          SET is_owned = $1,
              owned_platform = $2,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $3 AND user_id = $4
          RETURNING id, is_owned, owned_platform`,
          [cleanOwned, cleanPlatform, watchlistId, userId]
        );
        if (res.rows.length === 0) {
          return jsonResponse({ error: 'Watchlist item not found' }, headers, 404);
        }
        const row = res.rows[0];
        return jsonResponse(
          {
            watchlistId: row.id,
            is_owned: Boolean(row.is_owned),
            owned_platform: row.owned_platform || null,
          },
          headers
        );
      },

      'update-watchlist-notes': async (body, _env, pool, headers) => {
        const { userId, watchlistId, notes = '' } = body;
        if (!userId || !watchlistId) {
          return jsonResponse({ error: 'userId and watchlistId are required' }, headers, 400);
        }
        const cleanNotes = String(notes || '').slice(0, 4000);
        const res = await pool.query(
          `UPDATE media_watchlist
           SET notes = $1, updated_at = CURRENT_TIMESTAMP
           WHERE id = $2 AND user_id = $3
           RETURNING id, notes`,
          [cleanNotes, Number(watchlistId), userId]
        );
        if (res.rows.length === 0) {
          return jsonResponse({ error: 'Watchlist item not found' }, headers, 404);
        }
        return jsonResponse(
          {
            watchlistId: res.rows[0].id,
            notes: res.rows[0].notes || '',
          },
          headers
        );
      },

      'save-media-list': async (body, _env, pool, headers) => {
        const { userId, listId = null, name, color = 'indigo', mediaItemIds = null } = body;
        const cleanName = String(name || '').trim().slice(0, 120);
        if (!userId || !cleanName) {
          return jsonResponse({ error: 'userId and name are required' }, headers, 400);
        }
        const allowedColors = new Set(['indigo', 'rose', 'amber', 'emerald', 'sky', 'purple']);
        const cleanColor = allowedColors.has(color) ? color : 'indigo';

        let savedId = listId ? Number(listId) : null;
        if (savedId) {
          const upd = await pool.query(
            `UPDATE media_lists
             SET name = $1, color = $2, updated_at = CURRENT_TIMESTAMP
             WHERE id = $3 AND user_id = $4
             RETURNING id`,
            [cleanName, cleanColor, savedId, userId]
          );
          if (upd.rows.length === 0) {
            return jsonResponse({ error: 'List not found' }, headers, 404);
          }
        } else {
          const ins = await pool.query(
            `INSERT INTO media_lists (user_id, name, color, created_at, updated_at)
             VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             RETURNING id`,
            [userId, cleanName, cleanColor]
          );
          savedId = Number(ins.rows[0].id);
        }

        if (Array.isArray(mediaItemIds)) {
          const uniqueIds = [...new Set(mediaItemIds.map(Number).filter((n) => Number.isFinite(n) && n > 0))];
          await pool.query('DELETE FROM media_list_items WHERE list_id = $1', [savedId]);
          if (uniqueIds.length > 0) {
            await pool.query(
              `INSERT INTO media_list_items (list_id, media_item_id, added_at)
               SELECT $1, id, CURRENT_TIMESTAMP FROM unnest($2::int[]) AS id
               ON CONFLICT (list_id, media_item_id) DO NOTHING`,
              [savedId, uniqueIds]
            );
          }
        }

        const [listsRes, itemsRes] = await Promise.all([
          pool.query('SELECT id, name, color, created_at, updated_at FROM media_lists WHERE user_id = $1 ORDER BY created_at ASC', [userId]),
          pool.query(
            `SELECT li.list_id, li.media_item_id
             FROM media_list_items li
             JOIN media_lists l ON l.id = li.list_id
             WHERE l.user_id = $1
             ORDER BY li.added_at DESC`,
            [userId]
          ),
        ]);
        const byList = new Map();
        for (const r of itemsRes.rows) {
          const lid = Number(r.list_id);
          if (!byList.has(lid)) byList.set(lid, []);
          byList.get(lid).push(Number(r.media_item_id));
        }
        const customLists = listsRes.rows.map((l) => ({
          id: Number(l.id),
          name: l.name,
          color: l.color || 'indigo',
          itemIds: byList.get(Number(l.id)) || [],
          created_at: l.created_at,
          updated_at: l.updated_at,
        }));
        const savedList = customLists.find((l) => l.id === savedId) || null;
        return jsonResponse({ list: savedList, customLists }, headers);
      },

      'delete-media-list': async (body, _env, pool, headers) => {
        const { userId, listId } = body;
        if (!userId || !listId) {
          return jsonResponse({ error: 'userId and listId are required' }, headers, 400);
        }
        await pool.query('DELETE FROM media_lists WHERE id = $1 AND user_id = $2', [Number(listId), userId]);

        const [listsRes, itemsRes] = await Promise.all([
          pool.query('SELECT id, name, color, created_at, updated_at FROM media_lists WHERE user_id = $1 ORDER BY created_at ASC', [userId]),
          pool.query(
            `SELECT li.list_id, li.media_item_id
             FROM media_list_items li
             JOIN media_lists l ON l.id = li.list_id
             WHERE l.user_id = $1
             ORDER BY li.added_at DESC`,
            [userId]
          ),
        ]);
        const byList = new Map();
        for (const r of itemsRes.rows) {
          const lid = Number(r.list_id);
          if (!byList.has(lid)) byList.set(lid, []);
          byList.get(lid).push(Number(r.media_item_id));
        }
        const customLists = listsRes.rows.map((l) => ({
          id: Number(l.id),
          name: l.name,
          color: l.color || 'indigo',
          itemIds: byList.get(Number(l.id)) || [],
          created_at: l.created_at,
          updated_at: l.updated_at,
        }));
        return jsonResponse({ customLists }, headers);
      },

      'toggle-list-item': async (body, _env, pool, headers) => {
        const { userId, listId, mediaItemId, present } = body;
        if (!userId || !listId || !mediaItemId) {
          return jsonResponse({ error: 'userId, listId, and mediaItemId are required' }, headers, 400);
        }
        const lid = Number(listId);
        const mid = Number(mediaItemId);
        const ownCheck = await pool.query('SELECT id FROM media_lists WHERE id = $1 AND user_id = $2', [lid, userId]);
        if (ownCheck.rows.length === 0) {
          return jsonResponse({ error: 'List not found' }, headers, 404);
        }

        if (present === true) {
          await pool.query(
            'INSERT INTO media_list_items (list_id, media_item_id, added_at) VALUES ($1, $2, CURRENT_TIMESTAMP) ON CONFLICT (list_id, media_item_id) DO NOTHING',
            [lid, mid]
          );
        } else if (present === false) {
          await pool.query('DELETE FROM media_list_items WHERE list_id = $1 AND media_item_id = $2', [lid, mid]);
        } else {
          const exists = await pool.query('SELECT id FROM media_list_items WHERE list_id = $1 AND media_item_id = $2', [lid, mid]);
          if (exists.rows.length > 0) {
            await pool.query('DELETE FROM media_list_items WHERE list_id = $1 AND media_item_id = $2', [lid, mid]);
          } else {
            await pool.query('INSERT INTO media_list_items (list_id, media_item_id, added_at) VALUES ($1, $2, CURRENT_TIMESTAMP)', [lid, mid]);
          }
        }

        const [listsRes, itemsRes] = await Promise.all([
          pool.query('SELECT id, name, color, created_at, updated_at FROM media_lists WHERE user_id = $1 ORDER BY created_at ASC', [userId]),
          pool.query(
            `SELECT li.list_id, li.media_item_id
             FROM media_list_items li
             JOIN media_lists l ON l.id = li.list_id
             WHERE l.user_id = $1
             ORDER BY li.added_at DESC`,
            [userId]
          ),
        ]);
        const byList = new Map();
        for (const r of itemsRes.rows) {
          const id = Number(r.list_id);
          if (!byList.has(id)) byList.set(id, []);
          byList.get(id).push(Number(r.media_item_id));
        }
        const customLists = listsRes.rows.map((l) => ({
          id: Number(l.id),
          name: l.name,
          color: l.color || 'indigo',
          itemIds: byList.get(Number(l.id)) || [],
          created_at: l.created_at,
          updated_at: l.updated_at,
        }));
        return jsonResponse({ customLists }, headers);
      },

      'generate-recommendations': async (body, env, pool, headers) => {
        const {
          userId,
          mode = 'single',
          sourceMediaItemId = null,
          discoveryMode = 'balanced',
          moodPrompt = '',
          mediaType = 'all',
        } = body;

        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);

        const targetMediaType =
          mediaType === 'all' ? 'all' : normalizeMediaType(mediaType, 'movie');
        const isGameScope = targetMediaType === 'game';

        // Scope games to game reviews; blend movies & TV shows together so film/TV tags transfer
        const reviewTypeWhere = isGameScope ? " AND m.media_type = 'game'" : " AND m.media_type != 'game'";
        const [reviewsRes, watchlistRes, favPeopleRes, tagPrefsRes] = await Promise.all([
          pool.query(
            `SELECT
              r.media_item_id,
              r.rating,
              r.loved_aspects,
              r.disliked_aspects,
              r.loved_mechanics,
              r.disliked_mechanics,
              r.loved_people,
              r.disliked_people,
              r.is_comfort_watch,
              r.watch_status,
              r.seasons_watched,
              r.progress_note,
              r.started_at,
              r.finished_at,
              r.hours_played,
              r.category_ratings,
              r.notes,
              m.media_type,
              m.title,
              m.year,
              m.director,
              m.genres,
              m.season_count,
              m.external_id
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.user_id = $1${reviewTypeWhere}
            ORDER BY r.rating DESC NULLS LAST, r.updated_at DESC`,
            [userId]
          ),
          pool.query(
            `SELECT m.title, m.year, m.external_id, m.media_type, w.status
            FROM media_watchlist w
            JOIN media_items m ON m.id = w.media_item_id
            WHERE w.user_id = $1`,
            [userId]
          ),
          pool.query(
            `SELECT name, role FROM media_favorite_people WHERE user_id = $1`,
            [userId]
          ),
          pool.query(
            `SELECT tag, preference FROM media_tag_preferences WHERE user_id = $1`,
            [userId]
          ),
        ]);

        const allReviews = reviewsRes.rows.map(normalizeReviewRow);
        if (allReviews.length === 0) {
          return jsonResponse(
            {
              error: isGameScope
                ? 'Please review at least one video game before generating game recommendations.'
                : 'Please review at least one movie or TV show before generating recommendations.',
            },
            headers,
            400
          );
        }

        let focalReview = null;
        let sourceTitle = isGameScope ? 'My Gaming Taste Profile' : 'My Taste Profile';
        let profileReviews = [];

        const formatReviewForLlm = (r) => ({
          title: r.title,
          type: r.media_type === 'game' ? 'Video Game' : r.media_type === 'series' ? 'TV Show' : 'Movie',
          year: r.year,
          ...(r.media_type === 'game'
            ? { developer: r.director || undefined }
            : { director: r.director || undefined }),
          genres: Array.isArray(r.genres) && r.genres.length > 0 ? r.genres : undefined,
          rating: r.rating ? `${r.rating}/10` : undefined,
          hoursPlayed: r.hours_played ? `${r.hours_played}h` : undefined,
          categoryRatings:
            Array.isArray(r.category_ratings) && r.category_ratings.length > 0
              ? r.category_ratings.map((c) =>
                  c.rating !== null ? `${c.label}: ${c.rating}/10` : `${c.label}: noted`
                )
              : undefined,
          watchProgress: formatWatchProgressForLlm(r),
          comfortWatch: r.is_comfort_watch ? true : undefined,
          lovedAspects: Array.isArray(r.loved_aspects) && r.loved_aspects.length > 0 ? r.loved_aspects : undefined,
          dislikedAspects: Array.isArray(r.disliked_aspects) && r.disliked_aspects.length > 0 ? r.disliked_aspects : undefined,
          lovedMechanics: Array.isArray(r.loved_mechanics) && r.loved_mechanics.length > 0 ? r.loved_mechanics : undefined,
          dislikedMechanics: Array.isArray(r.disliked_mechanics) && r.disliked_mechanics.length > 0 ? r.disliked_mechanics : undefined,
          lovedPeople: Array.isArray(r.loved_people) && r.loved_people.length > 0
            ? r.loved_people.map((p) => `${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`)
            : undefined,
          dislikedPeople: Array.isArray(r.disliked_people) && r.disliked_people.length > 0
            ? r.disliked_people.map((p) => `${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`)
            : undefined,
          notes: r.notes || undefined,
        });

        // Merge manual favorite people (movies/TV only) + people/developers starred across scoped reviews
        const favPeopleSet = new Set();
        if (!isGameScope) {
          for (const fp of favPeopleRes.rows) {
            favPeopleSet.add(`${fp.name} (${fp.role})`);
          }
        }
        for (const r of allReviews) {
          for (const p of r.loved_people || []) {
            favPeopleSet.add(`${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`);
          }
        }
        const favoritePeople = Array.from(favPeopleSet).slice(0, 25);

        let tasteSummaryStats;
        let balancedReviews;

        if (mode === 'single') {
          const found = allReviews.find(r => Number(r.media_item_id) === Number(sourceMediaItemId));
          if (!found) {
            return jsonResponse(
              { error: 'Selected review not found.' },
              headers,
              400
            );
          }
          ({ tasteSummaryStats, balancedReviews } = buildBalancedTasteContext(allReviews, {
            targetGenres: found.genres || [],
            tagPreferences: tagPrefsRes.rows,
          }));
          focalReview = formatReviewForLlm(found);
          sourceTitle = found.title;
          // Include genre-matched + balanced mix of other reviews as background calibration
          profileReviews = balancedReviews
            .filter(r => Number(r.media_item_id) !== Number(sourceMediaItemId))
            .slice(0, 14)
            .map(formatReviewForLlm);
        } else {
          ({ tasteSummaryStats, balancedReviews } = buildBalancedTasteContext(allReviews, {
            tagPreferences: tagPrefsRes.rows,
          }));
          profileReviews = balancedReviews.map(formatReviewForLlm);
        }

        // Build exclusion list from reviewed, watchlisted, watched, and dismissed items
        const excludeSet = new Set();
        const excludeNormalized = new Set();
        const matchesExcludeScope = (itemType) => {
          const norm = normalizeMediaType(itemType, 'movie');
          if (targetMediaType === 'all') return norm !== 'game';
          return norm === targetMediaType;
        };

        for (const r of allReviews) {
          if (!matchesExcludeScope(r.media_type)) continue;
          excludeSet.add(r.year ? `${r.title} (${r.year})` : r.title);
          excludeNormalized.add(normalizeTitle(r.title));
        }
        for (const w of watchlistRes.rows) {
          if (!matchesExcludeScope(w.media_type)) continue;
          excludeSet.add(w.year ? `${w.title} (${w.year})` : w.title);
          excludeNormalized.add(normalizeTitle(w.title));
        }

        const excludeList = Array.from(excludeSet);

        const aiResult = await generateMediaRecommendations(env, {
          mode,
          mediaType: targetMediaType,
          discoveryMode,
          moodPrompt,
          focalReview,
          profileReviews,
          tasteSummaryStats,
          favoritePeople,
          excludeTitles: excludeList,
        });

        // Filter accidental repeats against excluded titles and deduplicate
        const seenInBatch = new Set();
        const collectUnseen = (recs) => {
          const kept = [];
          const dropped = [];
          for (const rec of recs || []) {
            const norm = normalizeTitle(rec.title);
            if (!norm || excludeNormalized.has(norm) || seenInBatch.has(norm)) {
              dropped.push(rec.title);
              continue;
            }
            seenInBatch.add(norm);
            kept.push(rec);
          }
          return { kept, dropped };
        };

        const firstPass = collectUnseen(aiResult.recommendations);
        let filteredRecs = firstPass.kept;
        console.log(
          `[MediaAPI] Recs pass 1: Gemini returned ${aiResult.recommendations.length}, kept ${filteredRecs.length}, dropped ${firstPass.dropped.length} already-seen (${firstPass.dropped.slice(0, 6).join(', ')})`
        );

        // If the user has seen most of the obvious picks, do one quick deeper-cut retry to backfill up to 6
        if (filteredRecs.length < 4) {
          const retryMood = [
            moodPrompt?.trim(),
            'Avoid obvious mainstream blockbusters; dig deeper for lesser-known or older picks the user has not seen.',
          ]
            .filter(Boolean)
            .join(' ');

          const retryExclude = [
            ...firstPass.dropped,
            ...filteredRecs.map((r) => r.title),
            ...excludeList,
          ];

          const retryResult = await generateMediaRecommendations(env, {
            mode,
            mediaType: targetMediaType,
            discoveryMode: 'hidden_gems',
            moodPrompt: retryMood,
            focalReview,
            profileReviews,
            tasteSummaryStats,
            favoritePeople,
            excludeTitles: retryExclude,
          });

          const secondPass = collectUnseen(retryResult.recommendations);
          console.log(
            `[MediaAPI] Recs pass 2 (deeper cuts): Gemini returned ${retryResult.recommendations.length}, kept ${secondPass.kept.length}`
          );
          filteredRecs = [...filteredRecs, ...secondPass.kept];
        }

        const topRecs = filteredRecs.slice(0, 6);

        const resolvedRecs = await Promise.all(
          topRecs.map(async (rec) => {
            const recType =
              targetMediaType === 'all'
                ? normalizeMediaType(rec.mediaType, 'movie')
                : targetMediaType;
            const meta =
              recType === 'game'
                ? await resolveGameWithIgdb(env, rec.title, rec.year)
                : await resolveMovieWithCinemeta(rec.title, rec.year, recType);
            return {
              ...meta,
              predictedRating: rec.predictedRating ?? null,
              pitch: rec.pitch,
              matchedAspects: rec.matchedAspects,
              caveat: rec.caveat,
            };
          })
        );

        const modifiers = {
          discoveryMode,
          mediaType: targetMediaType,
          moodPrompt: moodPrompt?.trim() || '',
          tasteSummary: aiResult.tasteSummary || '',
        };

        const sessionRes = await pool.query(
          `INSERT INTO media_rec_sessions (
            user_id, mode, source_media_item_id, source_title, modifiers, recommendations, created_at
          ) VALUES ($1, $2, $3, $4, ($5::text)::jsonb, ($6::text)::jsonb, CURRENT_TIMESTAMP)
          RETURNING *`,
          [
            userId,
            mode,
            mode === 'single' ? sourceMediaItemId : null,
            sourceTitle,
            JSON.stringify(modifiers),
            JSON.stringify(resolvedRecs),
          ]
        );

        return jsonResponse({ session: normalizeSessionRow(sessionRes.rows[0]) }, headers);
      },

      'delete-session': async (body, env, pool, headers) => {
        const { userId, sessionId } = body;
        if (!userId || !sessionId) {
          return jsonResponse({ error: 'userId and sessionId are required' }, headers, 400);
        }

        await pool.query(
          'DELETE FROM media_rec_sessions WHERE id = $1 AND user_id = $2',
          [sessionId, userId]
        );
        return jsonResponse({ success: true }, headers);
      },

      'generate-taste-profile': async (body, env, pool, headers) => {
        const { userId, mediaType = 'all' } = body;
        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);

        const targetType = mediaType === 'all' ? 'all' : normalizeMediaType(mediaType, 'movie');
        const filterByType = targetType !== 'all';
        const typeWhereClause = filterByType ? ' AND m.media_type = $2' : " AND m.media_type != 'game'";

        const [reviewsRes, favPeopleRes, tagPrefsRes] = await Promise.all([
          pool.query(
            `SELECT
              r.rating,
              r.loved_aspects,
              r.disliked_aspects,
              r.loved_mechanics,
              r.disliked_mechanics,
              r.loved_people,
              r.disliked_people,
              r.is_comfort_watch,
              r.watch_status,
              r.seasons_watched,
              r.progress_note,
              r.started_at,
              r.finished_at,
              r.hours_played,
              r.category_ratings,
              r.notes,
              m.media_type,
              m.title,
              m.year,
              m.director,
              m.genres,
              m.season_count
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.user_id = $1${typeWhereClause}
            ORDER BY r.rating DESC NULLS LAST, r.updated_at DESC`,
            filterByType ? [userId, targetType] : [userId]
          ),
          pool.query(
            `SELECT name, role FROM media_favorite_people WHERE user_id = $1`,
            [userId]
          ),
          pool.query(
            `SELECT tag, preference FROM media_tag_preferences WHERE user_id = $1`,
            [userId]
          ),
        ]);

        const reviews = reviewsRes.rows.map(normalizeReviewRow);
        if (reviews.length === 0) {
          return jsonResponse(
            {
              error:
                targetType === 'game'
                  ? 'Review at least one video game to generate a gaming taste profile.'
                  : targetType === 'series'
                    ? 'Review at least one TV show to generate a TV taste profile.'
                    : targetType === 'movie'
                      ? 'Review at least one movie to generate a movie taste profile.'
                      : 'Review at least one movie or TV show to generate a taste profile.',
            },
            headers,
            400
          );
        }

        const { tasteSummaryStats, balancedReviews } = buildBalancedTasteContext(reviews, {
          tagPreferences: tagPrefsRes.rows,
        });

        const formatted = balancedReviews.map((r) => ({
          title: r.title,
          type: r.media_type === 'game' ? 'Video Game' : r.media_type === 'series' ? 'TV Show' : 'Movie',
          year: r.year || undefined,
          ...(r.media_type === 'game'
            ? { developer: r.director || undefined }
            : { director: r.director || undefined }),
          genres: r.genres.length > 0 ? r.genres : undefined,
          rating: r.rating ? `${r.rating}/10` : undefined,
          hoursPlayed: r.hours_played ? `${r.hours_played}h` : undefined,
          categoryRatings:
            Array.isArray(r.category_ratings) && r.category_ratings.length > 0
              ? r.category_ratings.map((c) =>
                  c.rating !== null ? `${c.label}: ${c.rating}/10` : `${c.label}: noted`
                )
              : undefined,
          watchProgress: formatWatchProgressForLlm(r),
          comfortWatch: r.is_comfort_watch ? true : undefined,
          lovedAspects: r.loved_aspects.length > 0 ? r.loved_aspects : undefined,
          dislikedAspects: r.disliked_aspects.length > 0 ? r.disliked_aspects : undefined,
          lovedPeople: r.loved_people.length > 0 ? r.loved_people.map((p) => `${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`) : undefined,
          dislikedPeople: r.disliked_people.length > 0 ? r.disliked_people.map((p) => `${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`) : undefined,
          notes: r.notes || undefined,
        }));

        const favPeopleSet = new Set(
          targetType === 'game'
            ? []
            : favPeopleRes.rows.map((fp) => `${fp.name} (${fp.role})`)
        );
        for (const r of reviews) {
          for (const p of r.loved_people || []) {
            favPeopleSet.add(`${p.name} (${r.media_type === 'game' ? 'developer' : p.role})`);
          }
        }

        const profile = await generateMediaTasteProfile(
          env,
          formatted,
          targetType,
          Array.from(favPeopleSet),
          tasteSummaryStats
        );
        return jsonResponse({ profile }, headers);
      },

      'add-favorite-person': async (body, env, pool, headers) => {
        const { userId, name, role = 'actor' } = body;
        if (!userId || !String(name || '').trim()) {
          return jsonResponse({ error: 'userId and name are required' }, headers, 400);
        }
        const cleanName = String(name).trim();
        const cleanRole = role === 'director' ? 'director' : 'actor';

        const res = await pool.query(
          `INSERT INTO media_favorite_people (user_id, name, role, created_at)
          VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
          ON CONFLICT (user_id, name, role) DO UPDATE SET name = EXCLUDED.name
          RETURNING id, name, role, created_at`,
          [userId, cleanName, cleanRole]
        );
        return jsonResponse({ person: res.rows[0] }, headers);
      },

      'remove-favorite-person': async (body, env, pool, headers) => {
        const { userId, id } = body;
        if (!userId || !id) {
          return jsonResponse({ error: 'userId and id are required' }, headers, 400);
        }
        await pool.query(
          'DELETE FROM media_favorite_people WHERE id = $1 AND user_id = $2',
          [id, userId]
        );
        return jsonResponse({ success: true }, headers);
      },

      'remove-aspect-tag': async (body, env, pool, headers) => {
        const { userId, tag } = body;
        const target = String(tag || '').trim().toLowerCase();
        if (!userId || !target) {
          return jsonResponse({ error: 'userId and tag are required' }, headers, 400);
        }

        const res = await pool.query(
          'SELECT id, loved_aspects, disliked_aspects FROM media_reviews WHERE user_id = $1',
          [userId]
        );

        let updatedCount = 0;
        for (const row of res.rows) {
          const oldL = parseJsonField(row.loved_aspects, []);
          const oldD = parseJsonField(row.disliked_aspects, []);
          const newL = (Array.isArray(oldL) ? oldL : []).filter(
            (a) => String(a || '').trim().toLowerCase() !== target
          );
          const newD = (Array.isArray(oldD) ? oldD : []).filter(
            (a) => String(a || '').trim().toLowerCase() !== target
          );
          if (newL.length !== oldL.length || newD.length !== oldD.length) {
            await pool.query(
              `UPDATE media_reviews
              SET loved_aspects = ($1::text)::jsonb,
                  disliked_aspects = ($2::text)::jsonb,
                  updated_at = CURRENT_TIMESTAMP
              WHERE id = $3 AND user_id = $4`,
              [JSON.stringify(newL), JSON.stringify(newD), row.id, userId]
            );
            updatedCount++;
          }
        }

        return jsonResponse({ success: true, updatedCount }, headers);
      },

      'condense-aspect': async (body, env, pool, headers) => {
        const { text, movieTitle = '', movieYear = '', mediaType = 'movie', kind = 'aspect' } = body;
        if (!String(text || '').trim()) {
          return jsonResponse({ error: 'text is required' }, headers, 400);
        }
        const tag = await condenseMediaAspect(
          env,
          String(text).trim(),
          String(movieTitle || '').trim(),
          String(movieYear || '').trim(),
          normalizeMediaType(mediaType, 'movie'),
          kind === 'mechanic' ? 'mechanic' : 'aspect'
        );
        return jsonResponse({ tag }, headers);
      },

      'enrich-movie': async (body, env, pool, headers) => {
        const { externalId, mediaItemId, mediaType = 'movie' } = body;
        const extStr = String(externalId || '');
        const isImdb = extStr.startsWith('tt');
        const isIgdb = extStr.startsWith('igdb:');
        if (!externalId || (!isImdb && !isIgdb)) {
          return jsonResponse({ error: 'Valid IMDb or IGDB externalId is required' }, headers, 400);
        }

        const resolvedType = isIgdb ? 'game' : normalizeMediaType(mediaType, 'movie');
        let normalized = null;
        if (isIgdb) {
          if (!isIgdbConfigured(env)) {
            return jsonResponse({ enriched: false }, headers);
          }
          normalized = await fetchIgdbGameDetail(env, extStr);
        } else {
          const [detail, tmdbCredits] = await Promise.all([
            fetchCinemetaDetail(extStr, resolvedType),
            isTmdbConfigured(env)
              ? fetchTmdbCreditsByImdbId(env, extStr, resolvedType)
              : Promise.resolve(null),
          ]);
          if (detail) {
            normalized = normalizeCinemetaMeta(detail, '', '', resolvedType);
          }
          if (tmdbCredits) {
            if (!normalized) {
              normalized = normalizeCinemetaMeta(null, '', '', resolvedType);
              normalized.external_id = extStr;
            }
            if (tmdbCredits.cast.length > normalized.cast_members.length) {
              normalized.cast_members = tmdbCredits.cast;
            }
            if (!normalized.director && tmdbCredits.directors.length > 0) {
              normalized.director = tmdbCredits.directors.join(', ');
            }
          }
        }
        if (!normalized) {
          return jsonResponse({ enriched: false }, headers);
        }

        const updatedRes = await pool.query(
          `UPDATE media_items
          SET description = COALESCE(NULLIF($1, ''), media_items.description),
              cast_members = COALESCE(($2::text)::jsonb, media_items.cast_members),
              director = COALESCE(NULLIF($3, ''), media_items.director),
              runtime = COALESCE(NULLIF($4, ''), media_items.runtime),
              imdb_rating = COALESCE(NULLIF($5, ''), media_items.imdb_rating),
              year = CASE
                WHEN LENGTH(COALESCE($6, '')) > LENGTH(COALESCE(media_items.year, ''))
                THEN $6
                ELSE COALESCE(NULLIF($6, ''), media_items.year)
              END,
              season_count = COALESCE($7, media_items.season_count),
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $8 OR (media_type = $9 AND external_id = $10)
          RETURNING *`,
          [
            normalized.description,
            normalized.cast_members.length > 0 ? JSON.stringify(normalized.cast_members) : null,
            normalized.director,
            normalized.runtime,
            normalized.imdb_rating,
            normalized.year,
            normalized.season_count,
            mediaItemId || -1,
            resolvedType,
            externalId,
          ]
        );

        return jsonResponse(
          {
            enriched: true,
            mediaItem: updatedRes.rows[0] ? normalizeMediaItemRow(updatedRes.rows[0]) : normalized,
          },
          headers
        );
      },

      'fetch-full-cast': async (body, env, pool, headers) => {
        const { externalId, mediaItemId, mediaType = 'movie' } = body;
        const extStr = String(externalId || '').trim();
        if (!extStr.startsWith('tt')) {
          return jsonResponse({ cast: [], castDetails: [], configured: isTmdbConfigured(env) }, headers);
        }
        if (!isTmdbConfigured(env)) {
          return jsonResponse({ cast: [], castDetails: [], configured: false }, headers);
        }

        const resolvedType = normalizeMediaType(mediaType, 'movie');
        const credits = await fetchTmdbCreditsByImdbId(env, extStr, resolvedType, { limit: 25 });
        if (!credits || credits.cast.length === 0) {
          return jsonResponse({ cast: [], castDetails: [], configured: true }, headers);
        }

        const directorStr = credits.directors.join(', ');
        await pool.query(
          `UPDATE media_items
          SET cast_members = ($1::text)::jsonb,
              director = COALESCE(NULLIF(media_items.director, ''), NULLIF($2, '')),
              updated_at = CURRENT_TIMESTAMP
          WHERE id = $3 OR (media_type = $4 AND external_id = $5)`,
          [
            JSON.stringify(credits.cast),
            directorStr,
            mediaItemId || -1,
            resolvedType,
            extStr,
          ]
        );

        return jsonResponse(
          {
            cast: credits.cast,
            castDetails: credits.castDetails,
            director: directorStr,
            configured: true,
          },
          headers
        );
      },

      'toggle-tag-preference': async (body, env, pool, headers) => {
        const { userId, tag, preference = 'boosted' } = body;
        const cleanTag = String(tag || '').trim();
        if (!userId || !cleanTag) {
          return jsonResponse({ error: 'userId and tag are required' }, headers, 400);
        }
        const VALID_TAG_PREFS = new Set(['boosted', 'dealbreaker', 'loved', 'disliked']);
        const cleanPref = VALID_TAG_PREFS.has(preference) ? preference : 'boosted';

        const existing = await pool.query(
          'SELECT id, preference FROM media_tag_preferences WHERE user_id = $1 AND LOWER(tag) = LOWER($2)',
          [userId, cleanTag]
        );

        if (existing.rows.length > 0 && existing.rows[0].preference === cleanPref) {
          await pool.query('DELETE FROM media_tag_preferences WHERE id = $1', [existing.rows[0].id]);
        } else if (existing.rows.length > 0) {
          await pool.query(
            'UPDATE media_tag_preferences SET preference = $1, tag = $2 WHERE id = $3',
            [cleanPref, cleanTag, existing.rows[0].id]
          );
        } else {
          await pool.query(
            'INSERT INTO media_tag_preferences (user_id, tag, preference, created_at) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)',
            [userId, cleanTag, cleanPref]
          );
        }

        const allRes = await pool.query(
          'SELECT id, tag, preference, created_at FROM media_tag_preferences WHERE user_id = $1 ORDER BY created_at DESC',
          [userId]
        );
        return jsonResponse({ tagPreferences: allRes.rows }, headers);
      },

      'evaluate-watchlist-movie': async (body, env, pool, headers) => {
        const { userId, watchlistId, movie } = body;
        if (!userId || !movie?.title) {
          return jsonResponse({ error: 'userId and movie are required' }, headers, 400);
        }

        const isGameTarget = normalizeMediaType(movie.media_type, 'movie') === 'game';
        const scopeClause = isGameTarget ? " AND m.media_type = 'game'" : " AND m.media_type != 'game'";

        // Scope games to game reviews; blend movies & TV shows together
        const [reviewsRes, tagPrefsRes] = await Promise.all([
          pool.query(
            `SELECT
              r.rating,
              r.loved_aspects,
              r.disliked_aspects,
              r.loved_mechanics,
              r.disliked_mechanics,
              r.is_comfort_watch,
              r.watch_status,
              r.seasons_watched,
              r.progress_note,
              r.started_at,
              r.finished_at,
              r.hours_played,
              r.category_ratings,
              r.notes,
              m.media_type,
              m.title,
              m.year,
              m.genres,
              m.season_count
            FROM media_reviews r
            JOIN media_items m ON m.id = r.media_item_id
            WHERE r.user_id = $1${scopeClause}
            ORDER BY r.rating DESC NULLS LAST, r.updated_at DESC`,
            [userId]
          ),
          pool.query(
            `SELECT tag, preference FROM media_tag_preferences WHERE user_id = $1`,
            [userId]
          ),
        ]);

        const allReviews = reviewsRes.rows.map(normalizeReviewRow);
        if (allReviews.length === 0) {
          return jsonResponse(
            {
              error: isGameTarget
                ? 'Review at least one video game first so AI knows your gaming taste.'
                : 'Review at least one movie or TV show first so AI knows your taste.',
            },
            headers,
            400
          );
        }

        const { tasteSummaryStats, balancedReviews } = buildBalancedTasteContext(allReviews, {
          targetGenres: Array.isArray(movie.genres) ? movie.genres : [],
          tagPreferences: tagPrefsRes.rows,
        });

        const formatted = balancedReviews.map((r) => ({
          title: r.title,
          type: r.media_type === 'game' ? 'Video Game' : r.media_type === 'series' ? 'TV Show' : 'Movie',
          year: r.year || undefined,
          genres: r.genres.length > 0 ? r.genres : undefined,
          rating: r.rating ? `${r.rating}/10` : undefined,
          hoursPlayed: r.hours_played ? `${r.hours_played}h` : undefined,
          categoryRatings:
            Array.isArray(r.category_ratings) && r.category_ratings.length > 0
              ? r.category_ratings.map((c) =>
                  c.rating !== null ? `${c.label}: ${c.rating}/10` : `${c.label}: noted`
                )
              : undefined,
          watchProgress: formatWatchProgressForLlm(r),
          comfortWatch: r.is_comfort_watch ? true : undefined,
          lovedAspects: r.loved_aspects.length > 0 ? r.loved_aspects : undefined,
          dislikedAspects: r.disliked_aspects.length > 0 ? r.disliked_aspects : undefined,
          lovedMechanics: r.loved_mechanics.length > 0 ? r.loved_mechanics : undefined,
          dislikedMechanics: r.disliked_mechanics.length > 0 ? r.disliked_mechanics : undefined,
          notes: r.notes || undefined,
        }));

        const evaluation = await evaluateMovieForUser(
          env,
          movie,
          formatted,
          tasteSummaryStats
        );

        const serialized = JSON.stringify(evaluation);
        let savedSourceTitle = 'AI Taste Check';
        if (watchlistId) {
          const upd = await pool.query(
            `UPDATE media_watchlist
            SET rec_reason = $1,
                rec_source_title = COALESCE(NULLIF(rec_source_title, ''), 'AI Taste Check'),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2 AND user_id = $3
            RETURNING rec_source_title`,
            [serialized, watchlistId, userId]
          );
          if (upd.rows[0]?.rec_source_title) {
            savedSourceTitle = upd.rows[0].rec_source_title;
          }
        }

        return jsonResponse(
          {
            evaluation,
            rec_reason: serialized,
            rec_source_title: savedSourceTitle,
          },
          headers
        );
      },

      'import-imdb': async (body, env, pool, headers) => {
        const { userId, importType = 'ratings', items = [] } = body;
        if (!userId) return jsonResponse({ error: 'userId is required' }, headers, 400);
        if (!Array.isArray(items) || items.length === 0) {
          return jsonResponse({ error: 'No items to import.' }, headers, 400);
        }

        // Deduplicate by (media_type, external_id)
        const uniqueMap = new Map();
        for (const raw of items) {
          const extId = String(raw.external_id || '').trim();
          const title = String(raw.title || '').trim();
          if (!extId || !title) continue;
          const mType = normalizeMediaType(raw.media_type || raw.type, 'movie');
          uniqueMap.set(`${mType}:${extId}`, {
            media_type: mType,
            external_id: extId,
            title,
            year: extractYear(raw.year || '', mType),
            poster_url:
              raw.poster_url ||
              (extId.startsWith('tt')
                ? `https://images.metahub.space/poster/medium/${extId}/img`
                : ''),
            genres: Array.isArray(raw.genres) ? raw.genres : [],
            director: String(raw.director || '').trim(),
            imdb_rating: raw.imdb_rating ? String(raw.imdb_rating).trim() : '',
            runtime: String(raw.runtime || '').trim(),
            rating:
              raw.rating !== null && raw.rating !== undefined && raw.rating !== ''
                ? Math.max(1, Math.min(10, parseInt(raw.rating, 10)))
                : null,
            date_rated: raw.date_rated || null,
          });
        }

        const deduped = Array.from(uniqueMap.values());
        const CHUNK_SIZE = 50;
        let importedCount = 0;

        for (let i = 0; i < deduped.length; i += CHUNK_SIZE) {
          const chunk = deduped.slice(i, i + CHUNK_SIZE);

          // 1. Bulk upsert media_items
          const itemValues = [];
          const itemPlaceholders = chunk.map((m, idx) => {
            const base = idx * 9;
            itemValues.push(
              m.media_type,
              m.external_id,
              m.title,
              m.year,
              m.poster_url,
              JSON.stringify(m.genres),
              m.director,
              m.imdb_rating,
              m.runtime
            );
            return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::jsonb, $${base + 7}, $${base + 8}, $${base + 9}, CURRENT_TIMESTAMP)`;
          });

          const upsertedItems = await pool.query(
            `INSERT INTO media_items (
              media_type, external_id, title, year, poster_url, genres,
              director, imdb_rating, runtime, updated_at
            ) VALUES ${itemPlaceholders.join(', ')}
            ON CONFLICT (media_type, external_id) DO UPDATE SET
              title = COALESCE(NULLIF(media_items.title, ''), EXCLUDED.title),
              year = COALESCE(NULLIF(media_items.year, ''), EXCLUDED.year),
              poster_url = COALESCE(NULLIF(media_items.poster_url, ''), EXCLUDED.poster_url),
              genres = CASE
                WHEN jsonb_typeof(media_items.genres) = 'array' AND jsonb_array_length(media_items.genres) > 0
                THEN media_items.genres
                ELSE EXCLUDED.genres
              END,
              director = COALESCE(NULLIF(media_items.director, ''), EXCLUDED.director),
              imdb_rating = COALESCE(NULLIF(EXCLUDED.imdb_rating, ''), media_items.imdb_rating),
              runtime = COALESCE(NULLIF(media_items.runtime, ''), EXCLUDED.runtime),
              updated_at = CURRENT_TIMESTAMP
            RETURNING id, media_type, external_id`,
            itemValues
          );

          const idByKey = new Map(
            upsertedItems.rows.map((r) => [`${r.media_type}:${r.external_id}`, r.id])
          );

          if (importType === 'ratings') {
            // 2a. Bulk upsert media_reviews (preserving existing aspects & notes!)
            const reviewValues = [];
            const reviewPlaceholders = [];
            const mediaIdsForChunk = [];

            for (const m of chunk) {
              const mediaItemId = idByKey.get(`${m.media_type}:${m.external_id}`);
              if (!mediaItemId || m.rating === null) continue;
              mediaIdsForChunk.push(mediaItemId);
              const base = reviewValues.length;
              const reviewedAt = m.date_rated && !Number.isNaN(Date.parse(m.date_rated))
                ? new Date(m.date_rated).toISOString()
                : new Date().toISOString();
              reviewValues.push(userId, mediaItemId, m.rating, reviewedAt);
              reviewPlaceholders.push(
                `($${base + 1}, $${base + 2}, $${base + 3}, '[]'::jsonb, '[]'::jsonb, '', $${base + 4}::timestamptz, CURRENT_TIMESTAMP)`
              );
            }

            if (reviewPlaceholders.length > 0) {
              await pool.query(
                `INSERT INTO media_reviews (
                  user_id, media_item_id, rating, loved_aspects, disliked_aspects, notes, reviewed_at, updated_at
                ) VALUES ${reviewPlaceholders.join(', ')}
                ON CONFLICT (user_id, media_item_id) DO UPDATE SET
                  rating = COALESCE(media_reviews.rating, EXCLUDED.rating),
                  updated_at = CURRENT_TIMESTAMP`,
                reviewValues
              );

              // Mark any matching watchlist entries as watched
              await pool.query(
                `UPDATE media_watchlist
                SET status = 'watched', updated_at = CURRENT_TIMESTAMP
                WHERE user_id = $1 AND status = 'want_to_watch' AND media_item_id = ANY($2::int[])`,
                [userId, mediaIdsForChunk]
              );

              importedCount += reviewPlaceholders.length;
            }
          } else {
            // 2b. Bulk insert into media_watchlist (skip already reviewed or already in watchlist)
            const wlValues = [];
            const wlPlaceholders = [];

            for (const m of chunk) {
              const mediaItemId = idByKey.get(`${m.media_type}:${m.external_id}`);
              if (!mediaItemId) continue;
              const base = wlValues.length;
              wlValues.push(userId, mediaItemId);
              wlPlaceholders.push(
                `($${base + 1}::varchar, $${base + 2}::int, 'want_to_watch', 'imdb_import', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
              );
            }

            if (wlPlaceholders.length > 0) {
              const ins = await pool.query(
                `INSERT INTO media_watchlist (
                  user_id, media_item_id, status, source, created_at, updated_at
                )
                SELECT v.user_id, v.media_item_id, v.status, v.source, v.created_at, v.updated_at
                FROM (VALUES ${wlPlaceholders.join(', ')}) AS v(user_id, media_item_id, status, source, created_at, updated_at)
                WHERE NOT EXISTS (
                  SELECT 1 FROM media_reviews r
                  WHERE r.user_id = v.user_id AND r.media_item_id = v.media_item_id
                )
                ON CONFLICT (user_id, media_item_id) DO NOTHING`,
                wlValues
              );
              importedCount += ins.rowCount || 0;
            }
          }
        }

        return jsonResponse({ importedCount, importType }, headers);
      },
    },
  });
}
