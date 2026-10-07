// ─── Plaid Connections Handlers ──────────────────────────────────────────────

export function parsePlaidConnection(row) {
  if (!row) return row;

  let accountNames = row.accountNames;
  while (typeof accountNames === 'string') {
    try {
      accountNames = JSON.parse(accountNames);
    } catch (e) {
      accountNames = {};
      break;
    }
  }
  if (!accountNames || typeof accountNames !== 'object' || Array.isArray(accountNames)) {
    accountNames = {};
  }

  let accountColors = row.accountColors;
  while (typeof accountColors === 'string') {
    try {
      accountColors = JSON.parse(accountColors);
    } catch (e) {
      accountColors = {};
      break;
    }
  }
  if (!accountColors || typeof accountColors !== 'object' || Array.isArray(accountColors)) {
    accountColors = {};
  }

  let accountIds = row.accountIds;
  if (typeof accountIds === 'string') {
    try {
      accountIds = JSON.parse(accountIds);
    } catch (e) {
      accountIds = accountIds ? accountIds.split(',').map(s => s.trim()).filter(Boolean) : [];
    }
  }
  if (!Array.isArray(accountIds)) {
    accountIds = [];
  }

  return {
    ...row,
    accountIds,
    accountNames,
    accountColors
  };
}

function stringifyObjectForDb(val) {
  if (typeof val === 'string') {
    try {
      val = JSON.parse(val);
    } catch (e) {
      return '{}';
    }
  }
  if (!val || typeof val !== 'object' || Array.isArray(val)) {
    return '{}';
  }
  return JSON.stringify(val);
}

async function resolveUserId(client, providedUserId) {
  if (providedUserId && String(providedUserId).trim()) return String(providedUserId).trim();
  const res = await client.query(`SELECT id FROM users WHERE is_default = TRUE LIMIT 1`);
  if (res.rows.length > 0) return res.rows[0].id;
  const fallback = await client.query(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`);
  return fallback.rows[0]?.id || '';
}

export async function handleGetPlaidConnections(url, env, pool, headers) {
  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));
  try {
    const res = await client.query(
      `SELECT 
        id, 
        institution_name AS "institutionName", 
        access_token AS "accessToken", 
        item_id AS "itemId", 
        last_sync::text AS "lastSync", 
        status, 
        account_ids AS "accountIds", 
        account_names AS "accountNames",
        account_colors AS "accountColors",
        created_date::text AS "createdDate" 
       FROM budget_plaid_connections 
       WHERE user_id = $1 
       ORDER BY created_at DESC`,
      [userId]
    );
    const parsed = res.rows.map(parsePlaidConnection);
    return new Response(JSON.stringify({ plaidConnections: parsed }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleAddPlaidConnection(body, env, pool, headers) {
  const conn = body.data || body.connection || {};
  const id = conn.id ? String(conn.id) : `conn_${Date.now()}`;

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `INSERT INTO budget_plaid_connections 
        (id, user_id, institution_name, access_token, item_id, last_sync, status, account_ids, account_names, account_colors, created_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO UPDATE SET
        institution_name = EXCLUDED.institution_name,
        access_token = EXCLUDED.access_token,
        item_id = EXCLUDED.item_id,
        last_sync = EXCLUDED.last_sync,
        status = EXCLUDED.status,
        account_ids = EXCLUDED.account_ids,
        account_names = EXCLUDED.account_names,
        account_colors = EXCLUDED.account_colors
       RETURNING id, institution_name AS "institutionName", access_token AS "accessToken", item_id AS "itemId", last_sync::text AS "lastSync", status, account_ids AS "accountIds", account_names AS "accountNames", account_colors AS "accountColors", created_date::text AS "createdDate"`,
      [
        id,
        userId,
        conn.institutionName || '',
        conn.accessToken || '',
        conn.itemId || '',
        conn.lastSync || new Date().toISOString(),
        conn.status || 'active',
        Array.isArray(conn.accountIds) ? conn.accountIds : (conn.accountIds ? String(conn.accountIds).split(',') : []),
        stringifyObjectForDb(conn.accountNames),
        stringifyObjectForDb(conn.accountColors),
        conn.createdDate || new Date().toISOString()
      ]
    );
    return new Response(JSON.stringify(parsePlaidConnection(res.rows[0])), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleUpdatePlaidConnection(body, env, pool, headers) {
  const conn = body.data || body.connection || {};

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `UPDATE budget_plaid_connections 
       SET institution_name = $1, access_token = $2, item_id = $3, last_sync = $4, status = $5, account_ids = $6, account_names = $7, account_colors = $8
       WHERE id = $9 AND user_id = $10
       RETURNING id, institution_name AS "institutionName", access_token AS "accessToken", item_id AS "itemId", last_sync::text AS "lastSync", status, account_ids AS "accountIds", account_names AS "accountNames", account_colors AS "accountColors", created_date::text AS "createdDate"`,
      [
        conn.institutionName || '',
        conn.accessToken || '',
        conn.itemId || '',
        conn.lastSync || new Date().toISOString(),
        conn.status || 'active',
        Array.isArray(conn.accountIds) ? conn.accountIds : (conn.accountIds ? String(conn.accountIds).split(',') : []),
        stringifyObjectForDb(conn.accountNames),
        stringifyObjectForDb(conn.accountColors),
        String(conn.id),
        userId
      ]
    );
    return new Response(JSON.stringify(parsePlaidConnection(res.rows[0])), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleDeletePlaidConnection(body, env, pool, headers) {
  const id = String(body.id || body.data?.id);

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query(`DELETE FROM budget_plaid_connections WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}
