import { handleOnRequest } from './_api-utils.js';

async function handleGetJournalDictionary(env, pool, headers) {
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        const res = await client.query('SELECT * FROM journal_dictionary ORDER BY word ASC');
        return new Response(JSON.stringify({ entries: res.rows }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleSaveJournalDictionaryEntry(body, env, pool, headers) {
    const { word, definition } = body;
    if (!word || word.trim() === '') {
        return new Response(JSON.stringify({ error: 'Word/phrase cannot be empty' }), { status: 400, headers });
    }
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await client.query(
            'INSERT INTO journal_dictionary (word, definition) VALUES ($1, $2) ON CONFLICT (word) DO UPDATE SET definition = EXCLUDED.definition',
            [word.trim(), (definition || '').trim()]
        );
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleDeleteJournalDictionaryEntry(body, env, pool, headers) {
    const { word } = body;
    if (!word) {
        return new Response(JSON.stringify({ error: 'Word/phrase is required' }), { status: 400, headers });
    }
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await client.query('DELETE FROM journal_dictionary WHERE word = $1', [word]);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } finally {
        client.release();
    }
}

export async function onRequest(context) {
    return handleOnRequest(context, {
        getActions: {
            getJournalDictionary: (_url, env, pool, headers) =>
                handleGetJournalDictionary(env, pool, headers),
        },
        postActions: {
            saveJournalDictionaryEntry: handleSaveJournalDictionaryEntry,
            deleteJournalDictionaryEntry: handleDeleteJournalDictionaryEntry,
        },
    });
}