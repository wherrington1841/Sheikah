import { handleOnRequest } from './_api-utils.js';

let dictionarySchemaEnsured = false;

export async function ensureJournalDictionarySchema(client) {
    if (dictionarySchemaEnsured) return;
    await client.query(`
        ALTER TABLE journal_dictionary
        ADD COLUMN IF NOT EXISTS entry_type VARCHAR(50) NOT NULL DEFAULT 'vocabulary';
    `);
    await client.query(`
        ALTER TABLE journal_dictionary
        ADD COLUMN IF NOT EXISTS replacement TEXT NOT NULL DEFAULT '';
    `);
    dictionarySchemaEnsured = true;
}

async function handleGetJournalDictionary(env, pool, headers) {
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await ensureJournalDictionarySchema(client);
        const res = await client.query(
            'SELECT word, definition, entry_type, replacement FROM journal_dictionary ORDER BY word ASC'
        );
        return new Response(JSON.stringify({ entries: res.rows }), { status: 200, headers });
    } finally {
        client.release();
    }
}

async function handleSaveJournalDictionaryEntry(body, env, pool, headers) {
    const { word, definition = '', entry_type = 'vocabulary', replacement = '' } = body;
    const trimmedWord = (word || '').trim();
    const normalizedType = entry_type === 'replacement' ? 'replacement' : 'vocabulary';
    const trimmedReplacement = (replacement || '').trim();
    const trimmedDefinition = (definition || '').trim();

    if (!trimmedWord) {
        return new Response(JSON.stringify({ error: 'Word/phrase cannot be empty' }), { status: 400, headers });
    }
    if (normalizedType === 'replacement' && !trimmedReplacement) {
        return new Response(JSON.stringify({ error: 'Replacement word/phrase cannot be empty' }), { status: 400, headers });
    }
    if (!env.DATABASE_URL) {
        return new Response(JSON.stringify({ error: 'Database connection not configured' }), { status: 500, headers });
    }
    const client = await pool.connect();
    try {
        await ensureJournalDictionarySchema(client);
        await client.query(
            `INSERT INTO journal_dictionary (word, definition, entry_type, replacement)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (word) DO UPDATE SET
               definition = EXCLUDED.definition,
               entry_type = EXCLUDED.entry_type,
               replacement = EXCLUDED.replacement`,
            [
                trimmedWord,
                normalizedType === 'vocabulary' ? trimmedDefinition : '',
                normalizedType,
                normalizedType === 'replacement' ? trimmedReplacement : ''
            ]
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