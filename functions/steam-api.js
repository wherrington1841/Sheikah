import { getDbClient } from './db-client.js';
import { sendSteamNotification } from './push-api.js';
import { resolveGameWithIgdb } from './igdb-utils.js';
import { evaluateMovieForUser } from './gemini-utils.js';

const STEAM_PLAYER_SUMMARIES_URL = 'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/';
const STEAM_OWNED_GAMES_URL = 'https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/';
const STEAM_WISHLIST_URL = 'https://api.steampowered.com/IWishlistService/GetWishlist/v1/';
const STEAM_STORE_BROWSE_URL = 'https://api.steampowered.com/IStoreBrowseService/GetItems/v1/';

export function normalizeSteamGameTitle(title) {
  return String(title || '')
    .replace(/[™®©]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Polls Steam API for current gaming status and logs active session history.
 */
export async function syncSteamHistory(env, client) {
  const apiKey = env?.STEAM_API_KEY || process.env?.STEAM_API_KEY;
  const steamId = env?.STEAM_ID_64 || process.env?.STEAM_ID_64;

  if (!apiKey || !steamId) {
    console.log('Skipping Steam sync: STEAM_API_KEY or STEAM_ID_64 not set.');
    return;
  }

  const nowIso = new Date().toISOString();

  try {
    // 1. Fetch current player summary for real-time status
    const summaryUrl = `${STEAM_PLAYER_SUMMARIES_URL}?key=${apiKey.trim()}&steamids=${steamId.trim()}`;
    const summaryRes = await fetch(summaryUrl);

    let currentGameId = null;
    let currentGameName = null;

    if (summaryRes.ok) {
      const summaryData = await summaryRes.json();
      const player = summaryData?.response?.players?.[0];
      if (player && player.gameextrainfo) {
        currentGameName = player.gameextrainfo;
        currentGameId = player.gameid ? parseInt(player.gameid, 10) : 0;
      }
    } else {
      console.error(`Steam GetPlayerSummaries HTTP error ${summaryRes.status}`);
    }

    // 2. Process active gaming session in database
    if (currentGameName) {
      console.log(`[Steam API] User currently playing: ${currentGameName} (App ID: ${currentGameId})`);

      // Check for an ongoing open session (session_end IS NULL) for this game
      const openSessionRes = await client.query(
        `SELECT id, session_start, last_seen FROM steam_history
         WHERE game_name = $1 AND session_end IS NULL
         ORDER BY last_seen DESC LIMIT 1`,
        [currentGameName]
      );

      if (openSessionRes.rows.length > 0) {
        const activeRow = openSessionRes.rows[0];
        // Ongoing session found: update last_seen timestamp
        await client.query(
          `UPDATE steam_history
           SET last_seen = $1,
               synced_at = $1
           WHERE id = $2`,
          [nowIso, activeRow.id]
        );
        console.log(`[Steam API] Updated ongoing session for ${currentGameName} (id: ${activeRow.id}).`);
      } else {
        // Start a brand new play session
        await client.query(
          `INSERT INTO steam_history (game_id, game_name, session_start, last_seen, session_end, synced_at)
           VALUES ($1, $2, $3, $3, NULL, $3)`,
          [currentGameId, currentGameName, nowIso]
        );
        console.log(`[Steam API] Started new play session for ${currentGameName}.`);

        // Send Session Started Push Notification
        const timeZone = env?.USER_TIMEZONE || 'America/Denver';
        const formattedTime = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
        await sendSteamNotification(env, client, {
          title: `🎮 Started Playing`,
          body: `${currentGameName} at ${formattedTime}`,
          url: '/journal'
        });
      }
    } else {
      console.log('[Steam API] User is not currently playing any Steam game.');

      // Check if there are any open sessions to close (game stopped)
      const openSessionsRes = await client.query(
        `SELECT id, game_name, session_start, last_seen FROM steam_history WHERE session_end IS NULL`
      );

      for (const row of openSessionsRes.rows) {
        await client.query(
          `UPDATE steam_history SET session_end = last_seen WHERE id = $1`,
          [row.id]
        );
        console.log(`[Steam API] Closed finished play session (id: ${row.id}).`);

        // Calculate session duration in minutes
        let durationStr = '';
        if (row.session_start && row.last_seen) {
          const mins = Math.max(1, Math.round((new Date(row.last_seen).getTime() - new Date(row.session_start).getTime()) / (1000 * 60)));
          durationStr = ` (${mins} mins)`;
        }

        // Send Session Ended Push Notification
        await sendSteamNotification(env, client, {
          title: `🎮 Finished Playing ${row.game_name}`,
          body: `Steam session ended${durationStr}.`,
          url: '/journal'
        });
      }
    }
  } catch (err) {
    console.error('[Steam API] Error syncing Steam history:', err.message);
    throw err;
  }
}

/**
 * Gets Steam gaming activity sessions for a given local day window.
 */
export async function getSteamHistoryForDay(env, dateStr, timezoneOffset, pool) {
  const client = pool ? await pool.connect() : getDbClient(env);
  try {
    const localDate = new Date(`${dateStr}T00:00:00`);
    const dayStartUtc = new Date(localDate.getTime() + (timezoneOffset * 60 * 1000));
    const dayEndUtc = new Date(dayStartUtc.getTime() + (24 * 60 * 60 * 1000) - 1);

    const res = await client.query(
      `SELECT game_id, game_name, session_start, last_seen, session_end
       FROM steam_history
       WHERE (session_start >= $1 AND session_start <= $2)
          OR (last_seen >= $1 AND last_seen <= $2)
       ORDER BY session_start ASC`,
      [dayStartUtc.toISOString(), dayEndUtc.toISOString()]
    );

    return res.rows.map(row => ({
      game_id: row.game_id,
      game_name: row.game_name,
      session_start: row.session_start || row.last_seen,
      last_seen: row.last_seen,
      session_end: row.session_end || row.last_seen
    }));
  } catch (err) {
    console.warn('[Steam API] Error querying steam_history table:', err.message);
    return [];
  } finally {
    if (pool && client) client.release();
  }
}

/**
 * Fetches owned Steam games for STEAM_ID_64 + optional comma-separated STEAM_FAMILY_IDS,
 * caches them in `steam_owned_games`, and marks matching existing unowned games in
 * `media_watchlist` as `is_owned = TRUE, owned_platform = 'Steam'`.
 * Never adds new games to `media_watchlist` and never overwrites games already marked owned.
 */
export async function syncSteamOwnedGames(env, client, { force = false } = {}) {
  const apiKey = (env?.STEAM_API_KEY || process.env?.STEAM_API_KEY || '').trim();
  const primaryId = (env?.STEAM_ID_64 || process.env?.STEAM_ID_64 || '').trim();
  const familyRaw = (env?.STEAM_FAMILY_IDS || process.env?.STEAM_FAMILY_IDS || '').trim();

  if (!apiKey || !primaryId) {
    console.log('[Steam Owned] Skipping: STEAM_API_KEY or STEAM_ID_64 not set.');
    return { skipped: true, totalOwned: 0, watchlistUpdated: 0 };
  }

  // Throttle scheduled runs to at most once every 55 minutes (unless forced/manual)
  if (!force) {
    try {
      const lastRes = await client.query('SELECT MAX(updated_at) AS last_sync FROM steam_owned_games');
      const lastSync = lastRes.rows[0]?.last_sync ? new Date(lastRes.rows[0].last_sync).getTime() : 0;
      if (lastSync && Date.now() - lastSync < 55 * 60 * 1000) {
        return { skipped: true, reason: 'recently_synced', totalOwned: 0, watchlistUpdated: 0 };
      }
    } catch {
      // table may not exist yet or query failed; proceed
    }
  }

  const familyIds = familyRaw
    ? familyRaw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const steamIds = [...new Set([primaryId, ...familyIds])];

  const ownedByAppId = new Map();
  const perAccountCounts = [];

  await Promise.all(
    steamIds.map(async (sid) => {
      try {
        const url = `${STEAM_OWNED_GAMES_URL}?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(sid)}&include_appinfo=1&include_played_free_games=1&format=json`;
        const res = await fetch(url);
        if (!res.ok) {
          console.warn(`[Steam Owned] HTTP ${res.status} for steamid ${sid}`);
          return;
        }
        const data = await res.json();
        const games = Array.isArray(data?.response?.games) ? data.response.games : [];
        perAccountCounts.push({ sid, count: games.length });
        for (const g of games) {
          if (!g?.appid || !g?.name) continue;
          const existing = ownedByAppId.get(g.appid);
          // Prefer primaryId as owner if owned by both
          if (!existing || sid === primaryId) {
            ownedByAppId.set(g.appid, {
              appid: Number(g.appid),
              name: String(g.name).trim().slice(0, 255),
              normalized_name: normalizeSteamGameTitle(g.name).slice(0, 255),
              owner_steam_id: sid,
            });
          }
        }
      } catch (err) {
        console.warn(`[Steam Owned] Failed for steamid ${sid}:`, err.message);
      }
    })
  );

  const allOwned = Array.from(ownedByAppId.values()).filter((g) => g.normalized_name);
  if (allOwned.length === 0) {
    console.log('[Steam Owned] No owned games returned (check Steam Game Details privacy).');
    return { skipped: false, totalOwned: 0, watchlistUpdated: 0, perAccountCounts };
  }

  // Batch upsert into steam_owned_games
  const appIds = allOwned.map((g) => g.appid);
  const names = allOwned.map((g) => g.name);
  const normNames = allOwned.map((g) => g.normalized_name);
  const owners = allOwned.map((g) => g.owner_steam_id);

  await client.query(
    `INSERT INTO steam_owned_games (appid, name, normalized_name, owner_steam_id, updated_at)
     SELECT * FROM unnest($1::int[], $2::text[], $3::text[], $4::text[]) AS t(appid, name, normalized_name, owner_steam_id),
     LATERAL (SELECT CURRENT_TIMESTAMP AS updated_at) ts
     ON CONFLICT (appid) DO UPDATE SET
       name = EXCLUDED.name,
       normalized_name = EXCLUDED.normalized_name,
       owner_steam_id = EXCLUDED.owner_steam_id,
       updated_at = CURRENT_TIMESTAMP`,
    [appIds, names, normNames, owners]
  );

  // Match against existing unowned games in media_watchlist ONLY (never inserts new watchlist rows)
  const ownedNormSet = new Set(normNames);
  const wlRes = await client.query(
    `SELECT w.id, m.title
     FROM media_watchlist w
     JOIN media_items m ON m.id = w.media_item_id
     WHERE w.status = 'want_to_watch'
       AND m.media_type = 'game'
       AND COALESCE(w.is_owned, FALSE) = FALSE`
  );

  const matchedIds = [];
  const matchedTitles = [];
  for (const row of wlRes.rows) {
    const norm = normalizeSteamGameTitle(row.title);
    if (norm && ownedNormSet.has(norm)) {
      matchedIds.push(row.id);
      matchedTitles.push(row.title);
    }
  }

  if (matchedIds.length > 0) {
    await client.query(
      `UPDATE media_watchlist
       SET is_owned = TRUE,
           owned_platform = 'Steam',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ANY($1::int[])
         AND COALESCE(is_owned, FALSE) = FALSE`,
      [matchedIds]
    );
  }

  console.log(
    `[Steam Owned] Synced ${allOwned.length} unique games across ${steamIds.length} account(s); marked ${matchedIds.length} backlog game(s) as Owned (Steam).`
  );
  return {
    skipped: false,
    totalOwned: allOwned.length,
    accountsChecked: steamIds.length,
    perAccountCounts,
    watchlistUpdated: matchedIds.length,
    matchedTitles,
  };
}

function safeJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

async function loadGameTasteContextForScoring(client, userId) {
  const [reviewsRes, tagPrefsRes] = await Promise.all([
    client.query(
      `SELECT
        r.rating,
        r.loved_aspects,
        r.disliked_aspects,
        r.loved_mechanics,
        r.disliked_mechanics,
        r.is_comfort_watch,
        r.watch_status,
        r.hours_played,
        r.category_ratings,
        r.notes,
        m.media_type,
        m.title,
        m.year,
        m.genres
      FROM media_reviews r
      JOIN media_items m ON m.id = r.media_item_id
      WHERE r.user_id = $1 AND m.media_type = 'game'
      ORDER BY r.rating DESC NULLS LAST, r.updated_at DESC`,
      [userId]
    ),
    client.query(
      `SELECT tag, preference FROM media_tag_preferences WHERE user_id = $1`,
      [userId]
    ),
  ]);

  const reviews = reviewsRes.rows.map((r) => ({
    ...r,
    genres: safeJsonArray(r.genres),
    loved_aspects: safeJsonArray(r.loved_aspects),
    disliked_aspects: safeJsonArray(r.disliked_aspects),
    loved_mechanics: safeJsonArray(r.loved_mechanics),
    disliked_mechanics: safeJsonArray(r.disliked_mechanics),
    category_ratings: safeJsonArray(r.category_ratings),
  }));
  if (reviews.length === 0) return null;

  const aggField = (field, limit) => {
    const map = new Map();
    for (const r of reviews) {
      for (const raw of r[field] || []) {
        const clean = String(raw || '').trim();
        if (!clean) continue;
        const k = clean.toLowerCase();
        const entry = map.get(k) || { label: clean, count: 0, sum: 0, rated: 0 };
        entry.count += 1;
        if (typeof r.rating === 'number') {
          entry.sum += r.rating;
          entry.rated += 1;
        }
        map.set(k, entry);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count || (b.rated ? b.sum / b.rated : 0) - (a.rated ? a.sum / a.rated : 0))
      .slice(0, limit)
      .map((e) => (e.rated > 0 ? `${e.label} (${e.count}, avg ${(e.sum / e.rated).toFixed(1)})` : e.label));
  };

  const prefs = tagPrefsRes.rows || [];
  const highPriorityLovedTags = prefs.filter((p) => p.preference === 'boosted').map((p) => p.tag);
  const hardDealbreakers = prefs.filter((p) => p.preference === 'dealbreaker').map((p) => p.tag);
  const manualLoved = prefs.filter((p) => p.preference === 'loved').map((p) => p.tag);
  const manualDisliked = prefs.filter((p) => p.preference === 'disliked').map((p) => p.tag);

  const genreCounts = new Map();
  for (const r of reviews) {
    const w = r.rating && r.rating >= 7 ? 2 : 1;
    for (const g of r.genres) genreCounts.set(g, (genreCounts.get(g) || 0) + w);
  }
  const topGenres = Array.from(genreCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([g]) => g);

  const tasteSummaryStats = {
    totalReviewed: reviews.length,
    topGenres,
    ...(highPriorityLovedTags.length > 0 ? { highPriorityLovedTags } : {}),
    ...(hardDealbreakers.length > 0 ? { hardDealbreakers } : {}),
    topLovedTags: [...aggField('loved_aspects', 35), ...manualLoved],
    topDislikedTags: [...aggField('disliked_aspects', 35), ...manualDisliked],
    topLovedMechanics: aggField('loved_mechanics', 25),
    topDislikedMechanics: aggField('disliked_mechanics', 25),
  };

  const formattedReviews = reviews.slice(0, 20).map((r) => ({
    title: r.title,
    type: 'Video Game',
    year: r.year || undefined,
    genres: r.genres.length > 0 ? r.genres : undefined,
    rating: r.rating ? `${r.rating}/10` : undefined,
    hoursPlayed: r.hours_played ? `${r.hours_played}h` : undefined,
    comfortWatch: r.is_comfort_watch ? true : undefined,
    lovedAspects: r.loved_aspects.length > 0 ? r.loved_aspects : undefined,
    dislikedAspects: r.disliked_aspects.length > 0 ? r.disliked_aspects : undefined,
    lovedMechanics: r.loved_mechanics.length > 0 ? r.loved_mechanics : undefined,
    dislikedMechanics: r.disliked_mechanics.length > 0 ? r.disliked_mechanics : undefined,
    notes: r.notes || undefined,
  }));

  return { tasteSummaryStats, formattedReviews };
}

/**
 * Fetches the user's Steam Wishlist (IWishlistService/GetWishlist/v1), resolves any
 * never-before-synced games via Steam Store Browse + IGDB, and adds them to `media_watchlist`
 * (skipping games already in `media_watchlist` or `media_reviews`, and never re-adding an
 * appid that was previously synced and later removed/dismissed).
 */
export async function syncSteamWishlist(env, client, { force = false, maxNew = 20 } = {}) {
  const apiKey = (env?.STEAM_API_KEY || process.env?.STEAM_API_KEY || '').trim();
  const steamId = (env?.STEAM_ID_64 || process.env?.STEAM_ID_64 || '').trim();
  const mediaUserId = (env?.MEDIA_USER_ID || process.env?.MEDIA_USER_ID || 'will').trim();

  if (!apiKey || !steamId) {
    console.log('[Steam Wishlist] Skipping: STEAM_API_KEY or STEAM_ID_64 not set.');
    return { skipped: true, added: 0, alreadyPresent: 0 };
  }

  // Throttle scheduled runs to at most once every 55 minutes (unless forced/manual)
  if (!force) {
    try {
      const lastRes = await client.query('SELECT MAX(synced_at) AS last_sync FROM steam_wishlist_synced');
      const lastSync = lastRes.rows[0]?.last_sync ? new Date(lastRes.rows[0].last_sync).getTime() : 0;
      if (lastSync && Date.now() - lastSync < 55 * 60 * 1000) {
        return { skipped: true, reason: 'recently_synced', added: 0, alreadyPresent: 0 };
      }
    } catch {
      // proceed
    }
  }

  const wlRes = await fetch(
    `${STEAM_WISHLIST_URL}?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamId)}`
  );
  if (!wlRes.ok) {
    console.warn(`[Steam Wishlist] HTTP ${wlRes.status} from IWishlistService`);
    return { skipped: false, error: `HTTP ${wlRes.status}`, added: 0, alreadyPresent: 0 };
  }

  const wlData = await wlRes.json();
  const rawItems = Array.isArray(wlData?.response?.items) ? wlData.response.items : [];
  if (rawItems.length === 0) {
    return { skipped: false, totalWishlist: 0, added: 0, alreadyPresent: 0 };
  }

  // Filter out appids already processed in previous syncs
  const syncedRes = await client.query('SELECT appid FROM steam_wishlist_synced');
  const syncedSet = new Set(syncedRes.rows.map((r) => Number(r.appid)));

  const pendingItems = rawItems
    .filter((i) => i?.appid && !syncedSet.has(Number(i.appid)))
    .slice(0, maxNew);

  if (pendingItems.length === 0) {
    return { skipped: false, totalWishlist: rawItems.length, newChecked: 0, added: 0, alreadyPresent: 0 };
  }

  // Batch-resolve Steam titles & release years in a single HTTP request
  const inputJson = JSON.stringify({
    ids: pendingItems.map((i) => ({ appid: Number(i.appid) })),
    context: { language: 'english', country_code: 'US' },
    data_request: { include_release: true },
  });
  const browseRes = await fetch(
    `${STEAM_STORE_BROWSE_URL}?input_json=${encodeURIComponent(inputJson)}`
  );
  if (!browseRes.ok) {
    console.warn(`[Steam Wishlist] HTTP ${browseRes.status} from IStoreBrowseService`);
    return { skipped: false, error: `Browse HTTP ${browseRes.status}`, added: 0, alreadyPresent: 0 };
  }
  const browseData = await browseRes.json();
  const storeItems = Array.isArray(browseData?.response?.store_items)
    ? browseData.response.store_items
    : [];

  // Load existing watchlist (any status) + reviewed game titles + synced owned Steam games
  const [existingWlRes, existingRevRes, ownedRes] = await Promise.all([
    client.query(
      `SELECT m.title, m.external_id
       FROM media_watchlist w
       JOIN media_items m ON m.id = w.media_item_id
       WHERE w.user_id = $1 AND m.media_type = 'game'`,
      [mediaUserId]
    ),
    client.query(
      `SELECT m.title, m.external_id
       FROM media_reviews r
       JOIN media_items m ON m.id = r.media_item_id
       WHERE r.user_id = $1 AND m.media_type = 'game'`,
      [mediaUserId]
    ),
    client.query('SELECT normalized_name FROM steam_owned_games'),
  ]);

  const existingTitleSet = new Set(
    [...existingWlRes.rows, ...existingRevRes.rows]
      .map((r) => normalizeSteamGameTitle(r.title))
      .filter(Boolean)
  );
  const existingExtIdSet = new Set(
    [...existingWlRes.rows, ...existingRevRes.rows].map((r) => r.external_id).filter(Boolean)
  );
  const ownedNormSet = new Set(ownedRes.rows.map((r) => r.normalized_name).filter(Boolean));

  const addedTitles = [];
  const skippedTitles = [];
  let tasteContextLoaded = false;
  let tasteContext = null;
  const hasGeminiKey = Boolean((env?.GEMINI_API_KEY || process.env?.GEMINI_API_KEY || '').trim());

  for (const sItem of storeItems) {
    const appid = Number(sItem?.appid);
    const title = String(sItem?.name || '').trim();
    if (!appid || !title) continue;

    const norm = normalizeSteamGameTitle(title);
    if (existingTitleSet.has(norm)) {
      await client.query(
        `INSERT INTO steam_wishlist_synced (appid, media_item_id, title, synced_at)
         VALUES ($1, NULL, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (appid) DO NOTHING`,
        [appid, title.slice(0, 255)]
      );
      skippedTitles.push(title);
      continue;
    }

    const relTs = sItem?.release?.original_release_date || sItem?.release?.steam_release_date || 0;
    const year = relTs > 0 ? String(new Date(relTs * 1000).getUTCFullYear()) : '';

    // Resolve via IGDB for cover art, genres, rating, synopsis, and canonical igdb:<id>
    const resolved = await resolveGameWithIgdb(env, title, year);
    if (existingExtIdSet.has(resolved.external_id)) {
      await client.query(
        `INSERT INTO steam_wishlist_synced (appid, media_item_id, title, synced_at)
         VALUES ($1, NULL, $2, CURRENT_TIMESTAMP)
         ON CONFLICT (appid) DO NOTHING`,
        [appid, title.slice(0, 255)]
      );
      skippedTitles.push(title);
      continue;
    }

    const itemRes = await client.query(
      `INSERT INTO media_items (
        external_id, media_type, title, year, poster_url, genres, director, cast_members, description, imdb_rating, runtime, season_count, updated_at
      ) VALUES ($1, 'game', $2, $3, $4, ($5::text)::jsonb, $6, '[]'::jsonb, $7, $8, '', NULL, CURRENT_TIMESTAMP)
      ON CONFLICT (media_type, external_id) DO UPDATE SET
        title = COALESCE(NULLIF(EXCLUDED.title, ''), media_items.title),
        year = COALESCE(NULLIF(EXCLUDED.year, ''), media_items.year),
        poster_url = COALESCE(NULLIF(EXCLUDED.poster_url, ''), media_items.poster_url),
        genres = CASE WHEN jsonb_array_length(EXCLUDED.genres) > 0 THEN EXCLUDED.genres ELSE media_items.genres END,
        director = COALESCE(NULLIF(EXCLUDED.director, ''), media_items.director),
        description = COALESCE(NULLIF(EXCLUDED.description, ''), media_items.description),
        imdb_rating = COALESCE(NULLIF(EXCLUDED.imdb_rating, ''), media_items.imdb_rating),
        updated_at = CURRENT_TIMESTAMP
      RETURNING id`,
      [
        resolved.external_id,
        resolved.title,
        resolved.year || '',
        resolved.poster_url || '',
        JSON.stringify(Array.isArray(resolved.genres) ? resolved.genres : []),
        resolved.director || '',
        resolved.description || '',
        resolved.imdb_rating || '',
      ]
    );
    const mediaItemId = itemRes.rows[0].id;
    const isOwned = ownedNormSet.has(norm) || ownedNormSet.has(normalizeSteamGameTitle(resolved.title));

    let recReasonJson = null;
    if (hasGeminiKey) {
      try {
        if (!tasteContextLoaded) {
          tasteContextLoaded = true;
          tasteContext = await loadGameTasteContextForScoring(client, mediaUserId);
        }
        if (tasteContext) {
          const evaluation = await evaluateMovieForUser(
            env,
            resolved,
            tasteContext.formattedReviews,
            tasteContext.tasteSummaryStats
          );
          recReasonJson = JSON.stringify(evaluation);
        }
      } catch (err) {
        console.warn(`[Steam Wishlist] AI scoring failed for "${resolved.title}":`, err.message);
      }
    }

    await client.query(
      `INSERT INTO media_watchlist (
        user_id, media_item_id, status, source, rec_reason, rec_source_title, is_owned, owned_platform, created_at, updated_at
      ) VALUES ($1, $2, 'want_to_watch', 'steam_wishlist', $3, 'Steam Wishlist', $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT (user_id, media_item_id) DO NOTHING`,
      [mediaUserId, mediaItemId, recReasonJson, isOwned, isOwned ? 'Steam' : null]
    );

    await client.query(
      `INSERT INTO steam_wishlist_synced (appid, media_item_id, title, synced_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (appid) DO UPDATE SET media_item_id = EXCLUDED.media_item_id, synced_at = CURRENT_TIMESTAMP`,
      [appid, mediaItemId, resolved.title.slice(0, 255)]
    );

    existingTitleSet.add(norm);
    existingExtIdSet.add(resolved.external_id);
    addedTitles.push(resolved.title);
  }

  console.log(
    `[Steam Wishlist] Checked ${pendingItems.length} new wishlist item(s): added ${addedTitles.length}, skipped ${skippedTitles.length} already in Sheikah.`
  );
  return {
    skipped: false,
    totalWishlist: rawItems.length,
    newChecked: pendingItems.length,
    added: addedTitles.length,
    alreadyPresent: skippedTitles.length,
    addedTitles,
    skippedTitles,
  };
}
