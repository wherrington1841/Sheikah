/**
 * IGDB (via Twitch OAuth) metadata & search utilities for video games.
 * Requires IGDB_CLIENT_ID and IGDB_CLIENT_SECRET in environment variables.
 */

const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const IGDB_GAMES_URL = 'https://api.igdb.com/v4/games';

const IGDB_GAME_FIELDS = [
  'name',
  'first_release_date',
  'cover.image_id',
  'genres.name',
  'themes.name',
  'game_modes.name',
  'involved_companies.developer',
  'involved_companies.company.name',
  'summary',
  'total_rating',
  'aggregated_rating',
  'total_rating_count',
  'platforms.name',
  'platforms.abbreviation',
  'parent_game',
  'version_parent',
  'videos.name',
  'videos.video_id',
  'websites.url',
  'slug',
  'url',
].join(', ');

let cachedToken = null;
let cachedTokenExpiresAt = 0;

function getIgdbCredentials(env) {
  const clientId = (env?.IGDB_CLIENT_ID || process.env?.IGDB_CLIENT_ID || '').trim();
  const clientSecret = (env?.IGDB_CLIENT_SECRET || process.env?.IGDB_CLIENT_SECRET || '').trim();
  return { clientId, clientSecret };
}

export function isIgdbConfigured(env) {
  const { clientId, clientSecret } = getIgdbCredentials(env);
  return Boolean(clientId && clientSecret);
}

async function getIgdbAccessToken(env) {
  const { clientId, clientSecret } = getIgdbCredentials(env);
  if (!clientId || !clientSecret) {
    throw new Error('IGDB_CLIENT_ID and IGDB_CLIENT_SECRET are not configured.');
  }

  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiresAt - 60_000) {
    return { clientId, accessToken: cachedToken };
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  });

  const res = await fetch(`${TWITCH_TOKEN_URL}?${params.toString()}`, {
    method: 'POST',
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Twitch OAuth token request failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  if (!data?.access_token) {
    throw new Error('Twitch OAuth response missing access_token');
  }

  cachedToken = data.access_token;
  cachedTokenExpiresAt = now + (Number(data.expires_in) || 3600) * 1000;
  return { clientId, accessToken: cachedToken };
}

async function queryIgdbGames(env, apicalypseBody) {
  const { clientId, accessToken } = await getIgdbAccessToken(env);

  const doFetch = (token) =>
    fetch(IGDB_GAMES_URL, {
      method: 'POST',
      headers: {
        'Client-ID': clientId,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'text/plain',
      },
      body: apicalypseBody,
    });

  let res = await doFetch(accessToken);
  if (res.status === 401) {
    // Token may have been revoked/expired early — refresh once
    cachedToken = null;
    cachedTokenExpiresAt = 0;
    const refreshed = await getIgdbAccessToken(env);
    res = await doFetch(refreshed.accessToken);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`IGDB query failed (${res.status}): ${text}`);
  }

  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

function escapeApicalypseString(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTitle(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeFallbackGameExternalId(title, year) {
  const slug = normalizeTitle(title).replace(/\s+/g, '-').slice(0, 60) || 'untitled';
  return `manual:${slug}:${year || 'na'}`;
}

function extractIgdbYear(unixSeconds, fallbackYear = '') {
  if (typeof unixSeconds === 'number' && Number.isFinite(unixSeconds)) {
    const y = new Date(unixSeconds * 1000).getUTCFullYear();
    if (y >= 1970 && y <= 2035) return String(y);
  }
  const match = String(fallbackYear || '').match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : '';
}

function extractIgdbDevelopers(involvedCompanies) {
  if (!Array.isArray(involvedCompanies) || involvedCompanies.length === 0) return '';
  const devs = involvedCompanies
    .filter((ic) => ic?.developer && ic?.company?.name)
    .map((ic) => ic.company.name);
  const unique = [...new Set(devs)];
  if (unique.length > 0) return unique.slice(0, 3).join(', ');
  const fallback = involvedCompanies
    .map((ic) => ic?.company?.name)
    .filter(Boolean);
  return [...new Set(fallback)].slice(0, 2).join(', ');
}

function formatIgdbRating(game) {
  const raw =
    typeof game?.total_rating === 'number'
      ? game.total_rating
      : typeof game?.aggregated_rating === 'number'
        ? game.aggregated_rating
        : null;
  if (raw === null || Number.isNaN(raw) || raw <= 0) return '';
  return (raw / 10).toFixed(1);
}

function extractBestTrailerId(videos) {
  if (!Array.isArray(videos) || videos.length === 0) return '';
  const valid = videos.filter((v) => v?.video_id && /^[A-Za-z0-9_-]{6,20}$/.test(String(v.video_id).trim()));
  if (valid.length === 0) return '';
  const preferred =
    valid.find((v) => /launch\s*trailer|official\s*trailer|gameplay\s*trailer/i.test(v.name || '')) ||
    valid.find((v) => /trailer/i.test(v.name || '')) ||
    valid.find((v) => /teaser|gameplay/i.test(v.name || '')) ||
    valid[0];
  return String(preferred.video_id).trim();
}

function extractSteamUrl(websites) {
  if (!Array.isArray(websites) || websites.length === 0) return '';
  const match = websites.find((w) => typeof w?.url === 'string' && /store\.steampowered\.com\/app\//i.test(w.url));
  return match ? match.url.trim() : '';
}

export function normalizeIgdbGame(game, fallbackTitle = '', fallbackYear = '') {
  if (!game) {
    const year = extractIgdbYear(null, fallbackYear);
    return {
      external_id: makeFallbackGameExternalId(fallbackTitle, year),
      media_type: 'game',
      title: fallbackTitle || 'Untitled',
      year,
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

  const imageId = game?.cover?.image_id;
  const posterUrl = imageId
    ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${imageId}.jpg`
    : '';
  const genres = Array.isArray(game.genres)
    ? game.genres.map((g) => g?.name).filter(Boolean)
    : [];

  return {
    external_id: game.id ? `igdb:${game.id}` : makeFallbackGameExternalId(game.name || fallbackTitle, fallbackYear),
    media_type: 'game',
    title: game.name || fallbackTitle || 'Untitled',
    year: extractIgdbYear(game.first_release_date, fallbackYear),
    poster_url: posterUrl,
    genres,
    director: extractIgdbDevelopers(game.involved_companies),
    cast_members: [],
    description: game.summary ? String(game.summary).trim() : '',
    imdb_rating: formatIgdbRating(game),
    runtime: '',
    season_count: null,
    igdb_url: game.url || (game.slug ? `https://www.igdb.com/games/${game.slug}` : ''),
    trailer_youtube_id: extractBestTrailerId(game.videos),
    steam_url: extractSteamUrl(game.websites),
  };
}

/**
 * Run both an IGDB substring name match (`where name ~ *"..."*`) and full-text `search`
 * in parallel and merge/deduplicate by IGDB game ID.
 * IGDB's `search` strips stopwords (e.g. "Out of Space" -> "Space"), which can bury exact
 * title matches for indie games; combining with `where name ~ *"..."*` fixes that.
 */
async function queryIgdbByTitleAndSearch(env, cleanQuery, limit = 25) {
  const safeLim = Math.max(1, Math.min(50, Number(limit) || 25));
  const [baseNameRows, searchRows] = await Promise.all([
    queryIgdbGames(
      env,
      `fields ${IGDB_GAME_FIELDS}; where name ~ *"${cleanQuery}"* & parent_game = null & version_parent = null; sort total_rating_count desc; limit ${safeLim};`
    ).catch(() => []),
    queryIgdbGames(
      env,
      `search "${cleanQuery}"; fields ${IGDB_GAME_FIELDS}; limit ${safeLim};`
    ).catch(() => []),
  ]);

  const byId = new Map();
  for (const g of [...baseNameRows, ...searchRows]) {
    if (g?.id && !byId.has(g.id)) {
      byId.set(g.id, g);
    }
  }
  return Array.from(byId.values());
}

/**
 * Search IGDB for video games matching a query string.
 */
export async function searchIgdbGames(env, query, limit = 12) {
  const clean = escapeApicalypseString(query);
  if (!clean) return [];

  const safeLimit = Math.max(1, Math.min(25, Number(limit) || 12));
  const rows = await queryIgdbByTitleAndSearch(env, clean, Math.min(25, safeLimit * 2));

  const targetNorm = normalizeTitle(query);
  const scored = rows.map((g) => {
    let score = 0;
    const gNorm = normalizeTitle(g.name);
    if (gNorm === targetNorm) score += 160;
    else if (gNorm.startsWith(targetNorm)) score += 80;
    else if (gNorm.includes(targetNorm)) score += 40;
    if (g.cover?.image_id) score += 20;
    if (!g.parent_game && !g.version_parent) score += 30;
    else if (!g.version_parent) score += 10;
    if (g.total_rating_count) score += Math.min(55, Math.log10(g.total_rating_count + 1) * 18);
    if (g.first_release_date) score += 5;
    return { game: g, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, safeLimit).map((s) => normalizeIgdbGame(s.game));
}

/**
 * Fetch full details for a single IGDB game by external_id ("igdb:12345" or numeric id).
 */
export async function fetchIgdbGameDetail(env, externalId) {
  const match = String(externalId || '').match(/^(?:igdb:)?(\d+)$/);
  if (!match) return null;
  const numericId = match[1];
  try {
    const rows = await queryIgdbGames(
      env,
      `fields ${IGDB_GAME_FIELDS}; where id = ${numericId}; limit 1;`
    );
    return rows[0] ? normalizeIgdbGame(rows[0]) : null;
  } catch (err) {
    console.warn(`[IGDB] Detail fetch failed for ${externalId}:`, err.message);
    return null;
  }
}

/**
 * Resolve an AI-recommended game title + year against IGDB for cover art & metadata.
 */
export async function resolveGameWithIgdb(env, title, year = '') {
  const fallback = normalizeIgdbGame(null, title, year);
  if (!isIgdbConfigured(env)) return fallback;

  try {
    const clean = escapeApicalypseString(title);
    if (!clean) return fallback;
    const rows = await queryIgdbByTitleAndSearch(env, clean, 12);
    if (rows.length === 0) return fallback;

    const targetNorm = normalizeTitle(title);
    const targetYear = parseInt(year, 10);

    let best = rows[0];
    let bestScore = -1;

    for (const g of rows) {
      let score = 0;
      const gNorm = normalizeTitle(g.name);
      const gYear = parseInt(extractIgdbYear(g.first_release_date), 10);

      if (gNorm === targetNorm) score += 100;
      else if (gNorm.includes(targetNorm) || targetNorm.includes(gNorm)) score += 50;

      if (!Number.isNaN(targetYear) && !Number.isNaN(gYear)) {
        const diff = Math.abs(targetYear - gYear);
        if (diff === 0) score += 60;
        else if (diff === 1) score += 35;
        else if (diff <= 3) score += 10;
      }

      if (g.cover?.image_id) score += 10;
      if (g.total_rating_count) score += Math.min(20, Math.log10(g.total_rating_count + 1) * 8);

      if (score > bestScore) {
        bestScore = score;
        best = g;
      }
    }

    return normalizeIgdbGame(best, title, year);
  } catch (err) {
    console.warn(`[IGDB] Resolve failed for "${title}" (${year}):`, err.message);
    return fallback;
  }
}
