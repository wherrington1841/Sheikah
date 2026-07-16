import pg from 'pg';
const { Client } = pg;

export function createCorsHeaders() {
    return {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Content-Type': 'application/json',
    };
}

function getClient(env) {
    return new Client({ connectionString: env.DATABASE_URL });
}

function createPool(dbClient) {
    return {
        connect: async () => ({
            query: (sql, params) => dbClient.query(sql, params),
            release: () => { }
        })
    };
}

/**
 * Shared onRequest handler for API routes.
 *
 * @param {object} context - Cloudflare Pages Function context ({ request, env })
 * @param {object} options
 * @param {Record<string, (url: URL, env: object, pool: object, headers: object) => Promise<Response>>} [options.getActions]
 *   Map of action name to handler for GET requests. Handler receives (url, env, pool, headers).
 * @param {Record<string, (body: object, env: object, pool: object, headers: object) => Promise<Response>>} [options.postActions]
 *   Map of action name to handler for POST requests. Handler receives (body, env, pool, headers).
 */
export async function handleOnRequest(context, { getActions = {}, postActions = {} } = {}) {
    const { request, env } = context;
    const headers = createCorsHeaders();

    if (request.method === 'OPTIONS') {
        return new Response('', { status: 200, headers });
    }

    const method = request.method;

    // Early-exit for unsupported methods before touching the DB
    if (method !== 'GET' && method !== 'POST') {
        return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
    }

    let dbClient;
    try {
        const url = new URL(request.url);

        dbClient = getClient(env);
        await dbClient.connect();
        const pool = createPool(dbClient);

        if (method === 'GET') {
            const action = url.searchParams.get('action');
            const handler = getActions[action];
            if (handler) return await handler(url, env, pool, headers);
            return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
        }

        if (method === 'POST') {
            const body = await request.json();
            const { action } = body;
            const handler = postActions[action];
            if (handler) return await handler(body, env, pool, headers);
            return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
        }
    } catch (error) {
        console.error('API Error:', error);
        return new Response(JSON.stringify({
            error: 'Internal server error',
            message: error.message,
        }), { status: 500, headers });
    } finally {
        if (dbClient) {
            await dbClient.end().catch(() => { });
        }
    }
}
