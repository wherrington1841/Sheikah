/**
 * TMDB (The Movie Database) credits & metadata utilities for Movies and TV Shows.
 * Supports TMDB_API_READ_ACCESS_TOKEN (v4 Bearer token, preferred) or TMDB_API_KEY (v3 key).
 */

const TMDB_BASE = 'https://api.themoviedb.org/3';

function getTmdbCredentials(env) {
  const readAccessToken = (
    env?.TMDB_API_READ_ACCESS_TOKEN ||
    process.env?.TMDB_API_READ_ACCESS_TOKEN ||
    ''
  ).trim();
  const apiKey = (env?.TMDB_API_KEY || process.env?.TMDB_API_KEY || '').trim();
  return { readAccessToken, apiKey };
}

export function isTmdbConfigured(env) {
  const { readAccessToken, apiKey } = getTmdbCredentials(env);
  return Boolean(readAccessToken || apiKey);
}

async function tmdbFetch(env, path) {
  const { readAccessToken, apiKey } = getTmdbCredentials(env);
  if (!readAccessToken && !apiKey) return null;

  const sep = path.includes('?') ? '&' : '?';
  const url = readAccessToken
    ? `${TMDB_BASE}${path}`
    : `${TMDB_BASE}${path}${sep}api_key=${encodeURIComponent(apiKey)}`;

  const headers = { Accept: 'application/json' };
  if (readAccessToken) {
    headers.Authorization = `Bearer ${readAccessToken}`;
  }

  try {
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.warn(`[TMDB] Request failed for ${path}:`, err.message);
    return null;
  }
}

/**
 * Fetches full cast (including supporting/side characters) and directors for a Movie or TV Show
 * using its IMDb ID (e.g. "tt0903747").
 * Returns { cast: string[], castDetails: Array<{ name, character }>, directors: string[] } or null.
 */
export async function fetchTmdbCreditsByImdbId(env, imdbId, mediaType = 'movie', { limit = 25 } = {}) {
  if (!imdbId || !String(imdbId).startsWith('tt') || !isTmdbConfigured(env)) {
    return null;
  }

  const findData = await tmdbFetch(
    env,
    `/find/${encodeURIComponent(imdbId)}?external_source=imdb_id`
  );
  if (!findData) return null;

  const isSeries = mediaType === 'series' || mediaType === 'tv';
  const tvMatch = Array.isArray(findData.tv_results) ? findData.tv_results[0] : null;
  const movieMatch = Array.isArray(findData.movie_results) ? findData.movie_results[0] : null;

  const target = isSeries ? tvMatch || movieMatch : movieMatch || tvMatch;
  if (!target?.id) return null;

  const targetIsTv = target === tvMatch;
  let credits = null;
  if (targetIsTv) {
    credits = await tmdbFetch(env, `/tv/${target.id}/aggregate_credits`);
    if (!credits || !Array.isArray(credits.cast) || credits.cast.length === 0) {
      credits = await tmdbFetch(env, `/tv/${target.id}/credits`);
    }
  } else {
    credits = await tmdbFetch(env, `/movie/${target.id}/credits`);
  }

  if (!credits) return null;

  const seenCast = new Set();
  const castDetails = [];
  for (const person of Array.isArray(credits.cast) ? credits.cast : []) {
    const name = String(person?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seenCast.has(key)) continue;
    seenCast.add(key);

    let character = '';
    if (typeof person.character === 'string' && person.character.trim()) {
      character = person.character.trim();
    } else if (Array.isArray(person.roles) && person.roles.length > 0) {
      character = String(person.roles[0]?.character || '').trim();
    }

    castDetails.push({ name, character });
    if (castDetails.length >= limit) break;
  }

  const seenDirectors = new Set();
  const directors = [];
  for (const member of Array.isArray(credits.crew) ? credits.crew : []) {
    const name = String(member?.name || '').trim();
    if (!name) continue;
    const isDirector =
      member?.job === 'Director' ||
      (Array.isArray(member?.jobs) && member.jobs.some((j) => j?.job === 'Director'));
    if (!isDirector) continue;
    const key = name.toLowerCase();
    if (seenDirectors.has(key)) continue;
    seenDirectors.add(key);
    directors.push(name);
    if (directors.length >= 4) break;
  }

  return {
    cast: castDetails.map((c) => c.name),
    castDetails,
    directors,
  };
}
