import { findLocationNameEntry } from '../location-utils.js';
import { handleOnRequest } from './_api-utils.js';
import { suggestBatchLocationNames } from '../gemini-utils.js';

async function handleGetLocationNames(env, pool, headers) {
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        const res = await client.query('SELECT * FROM location_names ORDER BY created_at ASC');
        return new Response(JSON.stringify({ locationNames: res.rows }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleSuggestBatchLocationNames(body, env, headers) {
    const { locations } = body;

    try {
        const suggestions = await suggestBatchLocationNames(env, locations);
        return new Response(JSON.stringify({ suggestions }), { status: 200, headers });
    } catch (err) {
        console.error('[location-names-api] suggestBatchLocationNames failed:', err);
        return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
    }
}


async function handleSaveLocationName(body, env, pool, headers) {
    const { id, displayName, latitude, longitude, address, radiusMeters } = body;
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        const allNamesRes = await client.query('SELECT * FROM location_names');
        const loc = { latitude, longitude, address };
        const existing = (id && !String(id).startsWith('temp-'))
            ? allNamesRes.rows.find(r => String(r.id) === String(id))
            : findLocationNameEntry(loc, allNamesRes.rows);
        const rMeters = typeof radiusMeters === 'number' ? radiusMeters : 150;
        const trimmedName = displayName && displayName.trim() ? displayName.trim() : null;
        const latNum = latitude != null ? Number(latitude) : null;
        const lngNum = longitude != null ? Number(longitude) : null;
        if (existing) {
            await client.query(
                'UPDATE location_names SET display_name = $1, radius_meters = $2, latitude = COALESCE($4, latitude), longitude = COALESCE($5, longitude) WHERE id = $3',
                [trimmedName, rMeters, existing.id, latNum, lngNum]
            );
        } else {
            await client.query(
                'INSERT INTO location_names (display_name, address, latitude, longitude, radius_meters) VALUES ($1, $2, $3, $4, $5)',
                [trimmedName, address || null, latNum, lngNum, rMeters]
            );
        }
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleUpdateLocationName(body, env, pool, headers) {
    const { id, displayName, radiusMeters, latitude, longitude } = body;
    if (!id) {
        return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
    }
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await client.query(
            'UPDATE location_names SET display_name = $1, radius_meters = $2, latitude = COALESCE($4, latitude), longitude = COALESCE($5, longitude) WHERE id = $3',
            [
                displayName || null,
                typeof radiusMeters === 'number' ? radiusMeters : 150,
                id,
                latitude != null ? Number(latitude) : null,
                longitude != null ? Number(longitude) : null
            ]
        );
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleDeleteLocationName(body, env, pool, headers) {
    const { id } = body;
    if (!id) {
        return new Response(JSON.stringify({ error: 'Missing id parameter' }), { status: 400, headers });
    }
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await client.query('DELETE FROM location_names WHERE id = $1', [id]);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } finally {
        client.release();
    }
}

export async function onRequest(context) {
    return handleOnRequest(context, {
        getActions: {
            getLocationNames: (_url, env, pool, headers) =>
                handleGetLocationNames(env, pool, headers),
        },
        postActions: {
            saveLocationName: handleSaveLocationName,
            suggestBatchLocationNames: (body, env, _pool, headers) =>
                handleSuggestBatchLocationNames(body, env, headers),
            updateLocationName: handleUpdateLocationName,
            deleteLocationName: handleDeleteLocationName,
        }
    });
}