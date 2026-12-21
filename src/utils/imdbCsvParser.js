/**
 * Parses an IMDb exported CSV file (either Ratings or Watchlist export)
 * into normalized movie items ready for `/api/media-api` (`import-imdb`).
 */

function parseCsvRows(text) {
  const cleaned = text.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM if present
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const TITLE_TYPE_MAP = new Map([
  ['movie', 'movie'],
  ['tv movie', 'movie'],
  ['tv series', 'series'],
  ['tv mini series', 'series'],
  ['tv mini-series', 'series'],
]);

export function parseImdbCsv(csvText) {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('CSV file appears to be empty.');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name) => headers.indexOf(name);

  const positionIdx = idx('position');
  const constIdx = idx('const');
  const titleIdx = idx('title');
  const yourRatingIdx = idx('your rating');
  const dateRatedIdx = idx('date rated');
  const titleTypeIdx = idx('title type');
  const imdbRatingIdx = idx('imdb rating');
  const runtimeIdx = idx('runtime (mins)');
  const yearIdx = idx('year');
  const genresIdx = idx('genres');
  const directorsIdx = idx('directors');

  if (constIdx === -1 || titleIdx === -1) {
    throw new Error(
      'Unrecognized CSV format. Please export directly from IMDb (must contain "Const" and "Title" columns).'
    );
  }

  const items = [];
  let skippedCount = 0;
  let movieCount = 0;
  let seriesCount = 0;
  let ratedRowCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const externalId = (r[constIdx] || '').trim();
    const title = (r[titleIdx] || '').trim();
    if (!externalId || !title) continue;

    let mediaType = 'movie';
    if (titleTypeIdx !== -1) {
      const titleType = (r[titleTypeIdx] || '').trim().toLowerCase();
      if (titleType) {
        const mapped = TITLE_TYPE_MAP.get(titleType);
        if (!mapped) {
          skippedCount++;
          continue;
        }
        mediaType = mapped;
      }
    }

    if (mediaType === 'series') seriesCount++;
    else movieCount++;

    const rawRuntime = runtimeIdx !== -1 ? (r[runtimeIdx] || '').trim() : '';
    const runtime = rawRuntime && /^\d+$/.test(rawRuntime) ? `${rawRuntime} min` : rawRuntime;

    const rawGenres = genresIdx !== -1 ? (r[genresIdx] || '').trim() : '';
    const genres = rawGenres
      ? rawGenres
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
      : [];

    const rawRating = yourRatingIdx !== -1 ? parseInt((r[yourRatingIdx] || '').trim(), 10) : NaN;
    const rating = !Number.isNaN(rawRating) ? Math.max(1, Math.min(10, rawRating)) : null;
    if (rating !== null) ratedRowCount++;

    const dateRated = dateRatedIdx !== -1 ? (r[dateRatedIdx] || '').trim() || null : null;

    items.push({
      external_id: externalId,
      media_type: mediaType,
      title,
      year: yearIdx !== -1 ? (r[yearIdx] || '').trim().slice(0, 10) : '',
      genres,
      director: directorsIdx !== -1 ? (r[directorsIdx] || '').trim() : '',
      imdb_rating: imdbRatingIdx !== -1 ? (r[imdbRatingIdx] || '').trim() : '',
      runtime,
      poster_url: externalId.startsWith('tt')
        ? `https://images.metahub.space/poster/medium/${externalId}/img`
        : '',
      rating,
      date_rated: dateRated,
    });
  }

  // IMDb Watchlist exports include a "Position" column (and empty "Your Rating" values),
  // whereas Ratings exports have no "Position" column and populated "Your Rating" values.
  const importType =
    positionIdx !== -1 || yourRatingIdx === -1 || ratedRowCount === 0
      ? 'watchlist'
      : 'ratings';

  return {
    importType,
    items,
    movieCount,
    seriesCount,
    skippedCount,
  };
}

export function isUntaggedReview(review) {
  const loved = Array.isArray(review?.loved_aspects) ? review.loved_aspects : [];
  const disliked = Array.isArray(review?.disliked_aspects) ? review.disliked_aspects : [];
  const lovedMechs = Array.isArray(review?.loved_mechanics) ? review.loved_mechanics : [];
  const dislikedMechs = Array.isArray(review?.disliked_mechanics) ? review.disliked_mechanics : [];
  const lovedPeople = Array.isArray(review?.loved_people) ? review.loved_people : [];
  const dislikedPeople = Array.isArray(review?.disliked_people) ? review.disliked_people : [];
  const notes = String(review?.notes || '').trim();
  return (
    loved.length === 0 &&
    disliked.length === 0 &&
    lovedMechs.length === 0 &&
    dislikedMechs.length === 0 &&
    lovedPeople.length === 0 &&
    dislikedPeople.length === 0 &&
    !review?.is_comfort_watch &&
    !notes
  );
}

export function formatWatchProgress(review) {
  if (!review || !review.watch_status) return null;
  const note = String(review.progress_note || '').trim();

  if (review.media_type === 'game') {
    if (review.watch_status === 'finished') {
      return {
        status: 'finished',
        label: note ? `Beaten (${note})` : 'Beaten',
        shortLabel: 'Beaten',
      };
    }
    if (review.watch_status === 'completed') {
      return {
        status: 'completed',
        label: note ? `Completed 100% (${note})` : 'Completed (100%)',
        shortLabel: '100%',
      };
    }
    if (review.watch_status === 'shelved') {
      return {
        status: 'shelved',
        label: note ? `Shelved · ${note}` : 'Shelved',
        shortLabel: 'Shelved',
      };
    }
    const prefix = review.watch_status === 'dropped' ? 'Dropped' : 'Playing';
    return {
      status: review.watch_status,
      label: note ? `${prefix} · ${note}` : prefix,
      shortLabel: prefix,
    };
  }

  if (review.media_type !== 'series') return null;
  const total = review.season_count > 0 ? review.season_count : null;
  const watched = review.seasons_watched > 0 ? review.seasons_watched : null;

  if (review.watch_status === 'finished') {
    const base = total ? `Finished · ${total}/${total} ${total === 1 ? 'season' : 'seasons'}` : 'Finished';
    return {
      status: 'finished',
      label: note ? `${base} (${note})` : base,
      shortLabel: 'Finished',
    };
  }

  const prefix = review.watch_status === 'dropped' ? 'Dropped' : 'Watching';
  const details = [];
  if (watched && total) details.push(`S${watched} of ${total}`);
  else if (watched) details.push(`S${watched}`);
  if (note) details.push(note);

  return {
    status: review.watch_status,
    label: details.length > 0 ? `${prefix} · ${details.join(' · ')}` : prefix,
    shortLabel: watched ? `${prefix} S${watched}` : prefix,
  };
}
