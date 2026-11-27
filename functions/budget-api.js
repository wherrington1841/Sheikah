import { handleOnRequest } from './api/_api-utils.js';
import {
  handleGetCategories,
  handleAddCategory,
  handleUpdateCategory,
  handleDeleteCategory,
  handleBatchUpdateCategories
} from './budget-categories-api.js';
import {
  handleGetPlaidConnections,
  handleAddPlaidConnection,
  handleUpdatePlaidConnection,
  handleDeletePlaidConnection,
  parsePlaidConnection
} from './budget-plaid-api.js';

// Re-export handlers for modular usage
export {
  handleGetCategories,
  handleAddCategory,
  handleUpdateCategory,
  handleDeleteCategory,
  handleBatchUpdateCategories,
  handleGetPlaidConnections,
  handleAddPlaidConnection,
  handleUpdatePlaidConnection,
  handleDeletePlaidConnection
};

async function resolveUserId(client, providedUserId) {
  if (providedUserId && String(providedUserId).trim()) return String(providedUserId).trim();
  const res = await client.query(`SELECT id FROM users WHERE is_default = TRUE LIMIT 1`);
  if (res.rows.length > 0) return res.rows[0].id;
  const fallback = await client.query(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`);
  return fallback.rows[0]?.id || '';
}

// ─── Transactions Handlers ───────────────────────────────────────────────────

async function handleGetAllData(url, env, pool, headers) {
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');
  const searchParam = url.searchParams.get('search');
  const categoryIdParam = url.searchParams.get('categoryId');
  const typeParam = url.searchParams.get('type');
  const accountIdParam = url.searchParams.get('accountId');
  const yearParam = url.searchParams.get('year');
  const monthParam = url.searchParams.get('month');
  const startDateParam = url.searchParams.get('startDate');
  const endDateParam = url.searchParams.get('endDate');
  const monthStrParam = url.searchParams.get('monthStr');
  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));
  try {
    let whereClauses = ['user_id = $1'];
    const queryParams = [userId];

    if (yearParam !== null && monthParam !== null && yearParam !== undefined && monthParam !== undefined) {
      const year = parseInt(yearParam, 10);
      const mNum = parseInt(monthParam, 10);
      const mIndex = (mNum >= 0 && mNum <= 11) ? mNum : mNum - 1;
      const startDate = new Date(Date.UTC(year, mIndex, 1)).toISOString().split('T')[0];
      const endDate = new Date(Date.UTC(year, mIndex + 1, 0)).toISOString().split('T')[0];
      queryParams.push(startDate, endDate);
      whereClauses.push(`date >= $${queryParams.length - 1} AND date <= $${queryParams.length}`);
    } else if (startDateParam && endDateParam) {
      queryParams.push(startDateParam, endDateParam);
      whereClauses.push(`date >= $${queryParams.length - 1} AND date <= $${queryParams.length}`);
    } else if (monthStrParam && /^\d{4}-\d{2}$/.test(monthStrParam)) {
      queryParams.push(`${monthStrParam}-%`);
      whereClauses.push(`date::text LIKE $${queryParams.length}`);
    }

    if (searchParam) {
      const trimmed = searchParam.trim();
      const cleanSearch = trimmed.replace(/[\$,]/g, '');
      queryParams.push(`%${trimmed}%`);
      const textIdx = queryParams.length;

      if (cleanSearch && cleanSearch !== trimmed) {
        queryParams.push(`%${cleanSearch}%`);
        const cleanIdx = queryParams.length;
        whereClauses.push(`(name ILIKE $${textIdx} OR original_description ILIKE $${textIdx} OR note ILIKE $${textIdx} OR tags ILIKE $${textIdx} OR amount::text ILIKE $${cleanIdx} OR ABS(amount)::text ILIKE $${cleanIdx})`);
      } else {
        whereClauses.push(`(name ILIKE $${textIdx} OR original_description ILIKE $${textIdx} OR note ILIKE $${textIdx} OR tags ILIKE $${textIdx} OR amount::text ILIKE $${textIdx} OR ABS(amount)::text ILIKE $${textIdx})`);
      }
    }

    if (categoryIdParam) {
      const catIds = categoryIdParam.split(',').map(id => parseInt(id.trim(), 10)).filter(id => !isNaN(id));
      if (catIds.length === 1) {
        queryParams.push(catIds[0]);
        whereClauses.push(`category_id = $${queryParams.length}`);
      } else if (catIds.length > 1) {
        queryParams.push(catIds);
        whereClauses.push(`category_id = ANY($${queryParams.length}::int[])`);
      }
    }

    if (typeParam) {
      if (typeParam === 'income') {
        whereClauses.push("type = 'income'");
      } else if (typeParam === 'regular' || typeParam === 'expense') {
        whereClauses.push("(type = 'expense' OR (type IS NULL AND (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow')) OR (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow'))");
      } else if (typeParam === 'internal transfer') {
        whereClauses.push("type = 'internal transfer'");
      } else if (typeParam === 'savings outflow' || typeParam === 'savings_outflow') {
        whereClauses.push("(type = 'savings outflow' OR type = 'savings_outflow')");
      } else if (typeParam === 'investment_trade') {
        whereClauses.push("(type = 'investment_trade' OR category = 'Investment Income')");
      } else {
        queryParams.push(typeParam);
        whereClauses.push(`type = $${queryParams.length}`);
      }
    } else {
      // By default, exclude investment trades from standard budget transaction lists
      whereClauses.push("(type IS NULL OR type != 'investment_trade')");
    }

    // Exclude split_parent tombstones from transaction listings
    whereClauses.push("(status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))");

    if (accountIdParam) {
      if (accountIdParam === 'unassigned') {
        whereClauses.push("(account_id IS NULL OR account_id = '')");
      } else {
        queryParams.push(accountIdParam);
        whereClauses.push(`account_id = $${queryParams.length}`);
      }
    }

    const reviewedParam = url.searchParams.get('reviewed');
    if (reviewedParam === 'false') {
      whereClauses.push('(reviewed = false OR reviewed IS NULL)');
    } else if (reviewedParam === 'true') {
      whereClauses.push('reviewed = true');
    }

    const unreviewedFirstParam = url.searchParams.get('unreviewedFirst');
    let orderByClause = 'ORDER BY date DESC, created_at DESC, id DESC';
    if (unreviewedFirstParam === 'true') {
      orderByClause = 'ORDER BY (CASE WHEN (reviewed = false OR reviewed IS NULL) THEN 0 ELSE 1 END) ASC, date DESC, created_at DESC, id DESC';
    }

    let queryText = `SELECT 
        id, 
        date::text, 
        name AS description, 
        original_description AS "originalDescription",
        amount, 
        status, 
        category_id AS "categoryId", 
        category, 
        excluded, 
        tags, 
        type, 
        account_id AS "accountId",
        note, 
        recurring, 
        reviewed,
        cost_basis AS "costBasis",
        net_gain AS "netGain",
        COUNT(*) OVER()::int AS total
       FROM budget_transactions 
       WHERE ${whereClauses.join(' AND ')} 
       ${orderByClause}`;

    const whereQueryParams = [...queryParams];

    if (limitParam) {
      const limit = parseInt(limitParam, 10);
      const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
      queryParams.push(limit, offset);
      queryText += ` LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
    }

    const txRes = await client.query(queryText, queryParams);

    const catRes = await client.query(
      `SELECT id, name, color, icon_id AS "iconId", budget 
       FROM budget_categories 
       WHERE user_id = $1 
       ORDER BY id ASC`,
      [userId]
    );

    const unreviewedRes = await client.query(
      `SELECT COUNT(*)::int AS count FROM budget_transactions WHERE user_id = $1 AND (reviewed = false OR reviewed IS NULL) AND (type IS NULL OR type != 'investment_trade') AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))`,
      [userId]
    );

    const plaidConnRes = await client.query(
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

    let total = 0;
    if (txRes.rows.length > 0) {
      total = txRes.rows[0].total;
    } else {
      const countRes = await client.query(`SELECT COUNT(*)::int AS count FROM budget_transactions WHERE ${whereClauses.join(' AND ')}`, whereQueryParams);
      total = parseInt(countRes.rows[0]?.count || 0, 10);
    }
    const unreviewedCount = parseInt(unreviewedRes.rows[0]?.count || 0, 10);
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const cleanTxs = txRes.rows.map(({ total: _, ...rest }) => ({
      ...rest,
      amount: parseFloat(rest.amount || 0),
      costBasis: rest.costBasis !== null && rest.costBasis !== undefined ? parseFloat(rest.costBasis) : null,
      netGain: rest.netGain !== null && rest.netGain !== undefined ? parseFloat(rest.netGain) : null,
    }));

    return new Response(JSON.stringify({
      transactions: cleanTxs,
      categories: catRes.rows,
      plaidConnections: plaidConnRes.rows.map(parsePlaidConnection),
      total,
      unreviewedCount,
      hasMore: offset + cleanTxs.length < total
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleGetTransactions(url, env, pool, headers) {
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');
  const searchParam = url.searchParams.get('search');
  const categoryIdParam = url.searchParams.get('categoryId');
  const typeParam = url.searchParams.get('type');
  const accountIdParam = url.searchParams.get('accountId');
  const monthStrParam = url.searchParams.get('monthStr');
  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));
  try {
    let whereClauses = ['user_id = $1'];
    const queryParams = [userId];

    if (monthStrParam && /^\d{4}-\d{2}$/.test(monthStrParam)) {
      queryParams.push(`${monthStrParam}-%`);
      whereClauses.push(`date::text LIKE $${queryParams.length}`);
    }

    if (searchParam) {
      const trimmed = searchParam.trim();
      const cleanSearch = trimmed.replace(/[\$,]/g, '');
      queryParams.push(`%${trimmed}%`);
      const textIdx = queryParams.length;

      if (cleanSearch && cleanSearch !== trimmed) {
        queryParams.push(`%${cleanSearch}%`);
        const cleanIdx = queryParams.length;
        whereClauses.push(`(name ILIKE $${textIdx} OR original_description ILIKE $${textIdx} OR note ILIKE $${textIdx} OR tags ILIKE $${textIdx} OR amount::text ILIKE $${cleanIdx} OR ABS(amount)::text ILIKE $${cleanIdx})`);
      } else {
        whereClauses.push(`(name ILIKE $${textIdx} OR original_description ILIKE $${textIdx} OR note ILIKE $${textIdx} OR tags ILIKE $${textIdx} OR amount::text ILIKE $${textIdx} OR ABS(amount)::text ILIKE $${textIdx})`);
      }
    }

    if (categoryIdParam) {
      const catIds = categoryIdParam.split(',').map(id => parseInt(id.trim(), 10)).filter(id => !isNaN(id));
      if (catIds.length === 1) {
        queryParams.push(catIds[0]);
        whereClauses.push(`category_id = $${queryParams.length}`);
      } else if (catIds.length > 1) {
        queryParams.push(catIds);
        whereClauses.push(`category_id = ANY($${queryParams.length}::int[])`);
      }
    }

    if (typeParam) {
      if (typeParam === 'income') {
        whereClauses.push("type = 'income'");
      } else if (typeParam === 'regular' || typeParam === 'expense') {
        whereClauses.push("(type = 'expense' OR (type IS NULL AND (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow')) OR (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow'))");
      } else if (typeParam === 'internal transfer') {
        whereClauses.push("type = 'internal transfer'");
      } else if (typeParam === 'savings outflow' || typeParam === 'savings_outflow') {
        whereClauses.push("(type = 'savings outflow' OR type = 'savings_outflow')");
      } else if (typeParam === 'investment_trade') {
        whereClauses.push("(type = 'investment_trade' OR category = 'Investment Income')");
      } else {
        queryParams.push(typeParam);
        whereClauses.push(`type = $${queryParams.length}`);
      }
    } else {
      // By default, exclude investment trades from standard budget transaction lists
      whereClauses.push("(type IS NULL OR type != 'investment_trade')");
    }

    // Exclude split_parent tombstones from transaction listings
    whereClauses.push("(status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))");

    if (accountIdParam) {
      if (accountIdParam === 'unassigned') {
        whereClauses.push("(account_id IS NULL OR account_id = '')");
      } else {
        queryParams.push(accountIdParam);
        whereClauses.push(`account_id = $${queryParams.length}`);
      }
    }

    const reviewedParam = url.searchParams.get('reviewed');
    if (reviewedParam === 'false') {
      whereClauses.push('(reviewed = false OR reviewed IS NULL)');
    } else if (reviewedParam === 'true') {
      whereClauses.push('reviewed = true');
    }

    const unreviewedFirstParam = url.searchParams.get('unreviewedFirst');
    let orderByClause = 'ORDER BY date DESC, created_at DESC, id DESC';
    if (unreviewedFirstParam === 'true') {
      orderByClause = 'ORDER BY (CASE WHEN (reviewed = false OR reviewed IS NULL) THEN 0 ELSE 1 END) ASC, date DESC, created_at DESC, id DESC';
    }

    let queryText = `SELECT 
        id, 
        date::text, 
        name AS description, 
        original_description AS "originalDescription",
        amount, 
        status, 
        category_id AS "categoryId", 
        category, 
        excluded, 
        tags, 
        type, 
        account_id AS "accountId",
        note, 
        recurring, 
        reviewed,
        cost_basis AS "costBasis",
        net_gain AS "netGain",
        COUNT(*) OVER()::int AS total
       FROM budget_transactions 
       WHERE ${whereClauses.join(' AND ')} 
       ${orderByClause}`;

    const whereQueryParams = [...queryParams];

    if (limitParam) {
      const limit = parseInt(limitParam, 10);
      const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
      queryParams.push(limit, offset);
      queryText += ` LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
    }

    const res = await client.query(queryText, queryParams);
    const unreviewedRes = await client.query(
      `SELECT COUNT(*)::int AS count FROM budget_transactions WHERE user_id = $1 AND (reviewed = false OR reviewed IS NULL) AND (type IS NULL OR type != 'investment_trade') AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))`,
      [userId]
    );

    let total = 0;
    if (res.rows.length > 0) {
      total = res.rows[0].total;
    } else {
      const countRes = await client.query(`SELECT COUNT(*)::int AS count FROM budget_transactions WHERE ${whereClauses.join(' AND ')}`, whereQueryParams);
      total = parseInt(countRes.rows[0]?.count || 0, 10);
    }
    const unreviewedCount = parseInt(unreviewedRes.rows[0]?.count || 0, 10);
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const cleanTxs = res.rows.map(({ total: _, ...rest }) => ({
      ...rest,
      amount: parseFloat(rest.amount || 0),
      costBasis: rest.costBasis !== null && rest.costBasis !== undefined ? parseFloat(rest.costBasis) : null,
      netGain: rest.netGain !== null && rest.netGain !== undefined ? parseFloat(rest.netGain) : null,
    }));

    return new Response(JSON.stringify({
      transactions: cleanTxs,
      total,
      unreviewedCount,
      hasMore: offset + cleanTxs.length < total
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddTransaction(body, env, pool, headers) {
  const tx = body.data || body.transaction || {};
  const id = tx.id || `txn_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `INSERT INTO budget_transactions 
        (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed, cost_basis, net_gain)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed, cost_basis AS "costBasis", net_gain AS "netGain"`,
      [
        id,
        userId,
        tx.date || new Date().toISOString().split('T')[0],
        tx.name || tx.description || 'Untitled',
        tx.originalDescription || tx.name || tx.description || 'Untitled',
        tx.amount || 0,
        tx.status || 'posted',
        tx.categoryId || null,
        tx.category || '',
        tx.excluded || false,
        tx.tags || '',
        tx.type || 'regular',
        tx.accountId || null,
        tx.note || '',
        tx.recurring || false,
        tx.reviewed !== undefined ? tx.reviewed : true,
        tx.costBasis !== undefined && tx.costBasis !== null ? parseFloat(tx.costBasis) : null,
        tx.netGain !== undefined && tx.netGain !== null ? parseFloat(tx.netGain) : null
      ]
    );
    return new Response(JSON.stringify({ transaction: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateTransaction(body, env, pool, headers) {
  const tx = body.data || body.transaction || {};
  if (!tx.id) {
    return new Response(JSON.stringify({ error: 'Missing transaction id' }), { status: 400, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `UPDATE budget_transactions 
       SET date = $1, name = $2, original_description = COALESCE(original_description, $3), amount = $4, status = $5, category_id = $6, category = $7, 
           excluded = $8, tags = $9, type = $10, account_id = $11, note = $12, 
           recurring = $13, reviewed = $14, cost_basis = $15, net_gain = $16
       WHERE id = $17 AND user_id = $18
       RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed, cost_basis AS "costBasis", net_gain AS "netGain"`,
      [
        tx.date,
        tx.name || tx.description || 'Untitled',
        tx.originalDescription || null,
        tx.amount || 0,
        tx.status || 'posted',
        tx.categoryId || null,
        tx.category || '',
        tx.excluded || false,
        tx.tags || '',
        tx.type || 'regular',
        tx.accountId || null,
        tx.note || '',
        tx.recurring || false,
        tx.reviewed !== undefined ? tx.reviewed : true,
        tx.costBasis !== undefined && tx.costBasis !== null ? parseFloat(tx.costBasis) : null,
        tx.netGain !== undefined && tx.netGain !== null ? parseFloat(tx.netGain) : null,
        tx.id,
        userId
      ]
    );
    return new Response(JSON.stringify({ transaction: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteTransaction(body, env, pool, headers) {
  const id = body.id || body.data?.id;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing transaction id' }), { status: 400, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query(`DELETE FROM budget_transactions WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSplitTransaction(body, env, pool, headers) {
  const originalId = body.originalTransactionId || body.id;
  const splits = body.splits || [];

  if (!originalId || !Array.isArray(splits) || splits.length === 0) {
    return new Response(JSON.stringify({ error: 'Missing originalTransactionId or splits array' }), { status: 400, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query('BEGIN');

    const origRes = await client.query(
      `SELECT * FROM budget_transactions WHERE id = $1 AND user_id = $2`,
      [originalId, userId]
    );

    if (origRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return new Response(JSON.stringify({ error: 'Original transaction not found' }), { status: 404, headers });
    }

    const origTx = origRes.rows[0];
    const createdTransactions = [];

    for (let i = 0; i < splits.length; i++) {
      const split = splits[i];
      const newId = `${origTx.id}_split_${i + 1}_${Date.now()}`;
      const name = split.description || split.name || origTx.name;
      const amount = parseFloat(split.amount) || 0;

      const insRes = await client.query(
        `INSERT INTO budget_transactions 
          (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed, split_parent_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed`,
        [
          newId,
          userId,
          origTx.date,
          name,
          origTx.original_description || origTx.name,
          amount,
          origTx.status || 'posted',
          split.categoryId || null,
          split.category || '',
          split.excluded !== undefined ? split.excluded : (origTx.excluded || false),
          split.tags !== undefined ? split.tags : (origTx.tags || ''),
          origTx.type || 'regular',
          origTx.account_id || null,
          split.note !== undefined ? split.note : (origTx.note || ''),
          false,
          true,
          originalId
        ]
      );
      const row = insRes.rows[0];
      if (row && row.amount !== undefined) {
        row.amount = parseFloat(row.amount || 0);
      }
      createdTransactions.push(row);
    }

    // Mark original parent transaction as a tombstone record (hidden from UI, tracks bank sync)
    await client.query(
      `UPDATE budget_transactions SET status = 'split_parent', excluded = true WHERE id = $1 AND user_id = $2`,
      [originalId, userId]
    );

    await client.query('COMMIT');
    return new Response(JSON.stringify({ success: true, createdTransactions, deletedId: originalId }), { status: 200, headers });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error splitting transaction:', error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers });
  } finally {
    client.release();
  }
}

async function handleAmortizeTransaction(body, env, pool, headers) {
  const originalId = body.originalTransactionId || body.id;
  const installments = body.installments || [];

  if (!originalId || !Array.isArray(installments) || installments.length === 0) {
    return new Response(JSON.stringify({ error: 'Missing originalTransactionId or installments array' }), { status: 400, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query('BEGIN');

    const origRes = await client.query(
      `SELECT * FROM budget_transactions WHERE id = $1 AND user_id = $2`,
      [originalId, userId]
    );

    if (origRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return new Response(JSON.stringify({ error: 'Original transaction not found' }), { status: 404, headers });
    }

    const origTx = origRes.rows[0];
    const createdTransactions = [];

    for (let i = 0; i < installments.length; i++) {
      const inst = installments[i];
      const newId = `${origTx.id}_amortized_${i + 1}_${Date.now()}`;
      const name = inst.description || inst.name || origTx.name;
      const amount = parseFloat(inst.amount) || 0;
      const date = inst.date || origTx.date;

      const insRes = await client.query(
        `INSERT INTO budget_transactions 
          (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed, split_parent_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed`,
        [
          newId,
          userId,
          date,
          name,
          origTx.original_description || origTx.name,
          amount,
          origTx.status || 'posted',
          inst.categoryId || origTx.category_id || null,
          inst.category || origTx.category || '',
          inst.excluded !== undefined ? inst.excluded : (origTx.excluded || false),
          inst.tags !== undefined ? inst.tags : (origTx.tags || ''),
          origTx.type || 'regular',
          origTx.account_id || null,
          inst.note !== undefined ? inst.note : (origTx.note || ''),
          false,
          true,
          originalId
        ]
      );
      createdTransactions.push(insRes.rows[0]);
    }

    // Mark original parent transaction as a tombstone record (hidden from UI, tracks bank sync)
    await client.query(
      `UPDATE budget_transactions SET status = 'split_parent', excluded = true WHERE id = $1 AND user_id = $2`,
      [originalId, userId]
    );

    await client.query('COMMIT');
    return new Response(JSON.stringify({ success: true, createdTransactions, deletedId: originalId }), { status: 200, headers });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error amortizing transaction:', error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers });
  } finally {
    client.release();
  }
}

export async function handleImportCSV(body, env, pool, headers) {
  const transactions = body.data || [];
  if (!Array.isArray(transactions)) {
    return new Response(JSON.stringify({ error: 'Data must be an array of transactions' }), { status: 400, headers });
  }

  if (transactions.length === 0) {
    return new Response(JSON.stringify({ imported: 0, skipped: 0, newImported: 0, insertedTransactions: [] }), { status: 200, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  let imported = 0;
  let skipped = 0;
  let newImported = 0;

  try {
    await client.query('BEGIN');

    // Find date range of incoming transactions to fetch relevant existing DB records in a single query
    const dates = transactions.map(t => (t.date || '').substring(0, 10)).filter(Boolean).sort();
    const minDateStr = dates.length > 0 ? dates[0] : new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().substring(0, 10);
    // Expand start date window by 15 days to account for pending vs posted date offsets
    const startDateObj = new Date(minDateStr);
    startDateObj.setDate(startDateObj.getDate() - 16);
    const fetchMinDate = startDateObj.toISOString().substring(0, 10);

    // Pre-fetch all user transactions in date range in 1 single bulk query
    const existingDbRes = await client.query(
      `SELECT id, status, amount, account_id, date::text FROM budget_transactions WHERE user_id = $1 AND date >= $2`,
      [userId, fetchMinDate]
    );

    // Build fast in-memory lookup indices
    const dbMapById = new Map();
    const dbRows = existingDbRes.rows;
    for (const row of dbRows) {
      dbMapById.set(row.id, row);
    }

    const insertedTransactions = [];

    for (const tx of transactions) {
      let rawId = tx.id || `plaid_${tx.transaction_id || tx.id}`;
      let id = rawId;
      if (userId && !rawId.startsWith(`${userId}_`) && !rawId.includes(`_${userId}_`)) {
        id = `${userId}_${rawId}`;
      }
      const txAmount = parseFloat(tx.amount || 0);
      const txAccountId = tx.accountId || null;
      const txDate = (tx.date || '').substring(0, 10);
      const isPosted = (tx.status || 'posted') === 'posted';

      // Helper to match transaction IDs across format changes (e.g., plaid_will_..., plaid_..., will_plaid_...)
      const matchPlaidId = (idA, idB) => {
        if (!idA || !idB) return false;
        if (idA === idB) return true;
        // Extract core Plaid ID by removing user prefix and 'plaid_' / 'plaid_inv_' prefixes
        const cleanA = idA.replace(/^[a-zA-Z0-9]+_/, '').replace(/^plaid_(inv_)?/, '');
        const cleanB = idB.replace(/^[a-zA-Z0-9]+_/, '').replace(/^plaid_(inv_)?/, '');
        if (cleanA && cleanB && cleanA === cleanB) return true;
        return idA.includes(cleanB) || idB.includes(cleanA);
      };

      // 1. Check pendingTransactionId reference
      if (tx.pendingTransactionId) {
        let pendingRaw = tx.pendingTransactionId.startsWith('plaid_') ? tx.pendingTransactionId : `plaid_${tx.pendingTransactionId}`;
        let pendingDbId = pendingRaw;
        if (userId && !pendingRaw.startsWith(`${userId}_`) && !pendingRaw.includes(`_${userId}_`)) {
          pendingDbId = `${userId}_${pendingRaw}`;
        }
        let pendingMatch = dbMapById.get(pendingDbId);
        if (!pendingMatch) {
          pendingMatch = dbRows.find(r => r.id === pendingDbId || matchPlaidId(r.id, tx.pendingTransactionId));
        }

        if (pendingMatch) {
          if (pendingMatch.status === 'split_parent' || pendingMatch.status === 'split_parent_posted') {
            if (isPosted && pendingMatch.status === 'split_parent') {
              await client.query(
                `UPDATE budget_transactions SET status = 'split_parent_posted' WHERE id = $1 AND user_id = $2`,
                [pendingMatch.id, userId]
              );
              await client.query(
                `UPDATE budget_transactions SET status = 'posted' WHERE split_parent_id = $1 AND user_id = $2`,
                [pendingMatch.id, userId]
              );
            }
            skipped++;
            continue;
          }

          if (pendingMatch.status === 'pending') {
            await client.query(
              `UPDATE budget_transactions 
               SET id = $1, status = 'posted', amount = $2, account_id = COALESCE(account_id, $3)
               WHERE id = $4 AND user_id = $5`,
              [id, txAmount, txAccountId, pendingMatch.id, userId]
            );
            // Update in-memory cache
            dbMapById.delete(pendingMatch.id);
            pendingMatch.id = id;
            pendingMatch.status = 'posted';
            pendingMatch.amount = txAmount;
            if (txAccountId) pendingMatch.account_id = txAccountId;
            dbMapById.set(id, pendingMatch);

            imported++;
            continue;
          }
        }
      }

      // 2. Check if transaction already exists by exact ID or matchPlaidId
      let existingTx = dbMapById.get(id);
      if (!existingTx) {
        existingTx = dbRows.find(r => matchPlaidId(r.id, id));
      }
      if (existingTx) {
        if (existingTx.status === 'split_parent' || existingTx.status === 'split_parent_posted') {
          if (isPosted && existingTx.status === 'split_parent') {
            await client.query(
              `UPDATE budget_transactions SET status = 'split_parent_posted' WHERE id = $1 AND user_id = $2`,
              [existingTx.id, userId]
            );
            await client.query(
              `UPDATE budget_transactions SET status = 'posted' WHERE split_parent_id = $1 AND user_id = $2`,
              [existingTx.id, userId]
            );
          }
          skipped++;
          continue;
        }

        if (existingTx.status === 'pending' && isPosted) {
          await client.query(
            `UPDATE budget_transactions 
             SET status = 'posted', amount = $1, account_id = COALESCE(account_id, $2)
             WHERE id = $3 AND user_id = $4`,
            [txAmount, txAccountId, existingTx.id, userId]
          );
          existingTx.status = 'posted';
          existingTx.amount = txAmount;
          if (txAccountId) existingTx.account_id = txAccountId;

          imported++;
          continue;
        } else {
          // Exact ID already exists and is posted; no-op
          skipped++;
          continue;
        }
      }

      // 3. Check for fuzzy duplicate by date, amount, and account_id
      const dupeMatch = dbRows.find(row => {
        if (Math.abs(parseFloat(row.amount) - txAmount) >= 0.001) return false;
        if (txAccountId && row.account_id && row.account_id !== txAccountId) return false;

        const rowDateStr = (row.date || '').substring(0, 10);
        if (rowDateStr === txDate) return true;

        if (row.status === 'pending' || row.status === 'split_parent') {
          const rowTime = new Date(rowDateStr).getTime();
          const txTime = new Date(txDate).getTime();
          const diffDays = Math.abs(rowTime - txTime) / (1000 * 60 * 60 * 24);
          if (diffDays <= 14) return true;
        }
        return false;
      });

      if (dupeMatch) {
        if (dupeMatch.status === 'split_parent' || dupeMatch.status === 'split_parent_posted' || dupeMatch.split_parent_id) {
          if (isPosted && dupeMatch.status === 'split_parent') {
            await client.query(
              `UPDATE budget_transactions SET status = 'split_parent_posted' WHERE id = $1 AND user_id = $2`,
              [dupeMatch.id, userId]
            );
            await client.query(
              `UPDATE budget_transactions SET status = 'posted' WHERE split_parent_id = $1 AND user_id = $2`,
              [dupeMatch.id, userId]
            );
          }
          skipped++;
          continue;
        }

        if (dupeMatch.status === 'pending' && isPosted) {
          await client.query(
            `UPDATE budget_transactions 
             SET id = $1, status = 'posted', amount = $2, account_id = COALESCE(account_id, $3)
             WHERE id = $4 AND user_id = $5`,
            [id, txAmount, txAccountId, dupeMatch.id, userId]
          );
          dbMapById.delete(dupeMatch.id);
          dupeMatch.id = id;
          dupeMatch.status = 'posted';
          dupeMatch.amount = txAmount;
          if (txAccountId) dupeMatch.account_id = txAccountId;
          dbMapById.set(id, dupeMatch);

          imported++;
          continue;
        } else {
          skipped++;
          continue;
        }
      }

      // 4. Insert new transaction
      const res = await client.query(
        `INSERT INTO budget_transactions 
          (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed, cost_basis, net_gain)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         ON CONFLICT (id) DO UPDATE SET
          amount = CASE WHEN budget_transactions.status = 'pending' THEN EXCLUDED.amount ELSE budget_transactions.amount END,
          status = EXCLUDED.status,
          account_id = EXCLUDED.account_id,
          cost_basis = COALESCE(budget_transactions.cost_basis, EXCLUDED.cost_basis),
          net_gain = COALESCE(budget_transactions.net_gain, EXCLUDED.net_gain)
         RETURNING id, (xmax = 0) AS is_new`,
        [
          id,
          userId,
          tx.date,
          tx.name || tx.description || 'Unknown',
          tx.originalDescription || tx.name || tx.description || 'Unknown',
          txAmount,
          tx.status || 'posted',
          tx.categoryId || null,
          tx.category || '',
          tx.excluded || false,
          tx.tags || '',
          tx.type || 'regular',
          txAccountId,
          tx.note || '',
          tx.recurring || false,
          tx.reviewed !== undefined ? tx.reviewed : false,
          tx.costBasis !== undefined && tx.costBasis !== null ? parseFloat(tx.costBasis) : null,
          tx.netGain !== undefined && tx.netGain !== null ? parseFloat(tx.netGain) : null
        ]
      );

      const rowCount = res.rowCount ?? res.rows?.length ?? 0;
      if (rowCount > 0) {
        imported++;
        const newRow = { id, status: tx.status || 'posted', amount: txAmount, account_id: txAccountId, date: tx.date };
        dbMapById.set(id, newRow);
        dbRows.push(newRow);

        if (res.rows[0]?.is_new) {
          newImported++;
          insertedTransactions.push(tx);
        } else {
          skipped++;
        }
      } else {
        skipped++;
      }
    }

    await client.query('COMMIT');
    return new Response(JSON.stringify({ imported, skipped, newImported, insertedTransactions }), { status: 200, headers });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}


async function handleGetCashflow(url, env, pool, headers) {
  const monthsParam = parseInt(url.searchParams.get('months') || '3', 10);
  const yearParam = url.searchParams.get('year');
  const monthParam = url.searchParams.get('month');

  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));
  try {
    let whereDateClause = "date::text <= TO_CHAR(NOW(), 'YYYY-MM-DD')";
    let queryParams = [userId];

    if (yearParam !== null && yearParam !== undefined && (monthParam === null || monthParam === undefined)) {
      const year = parseInt(yearParam, 10);
      const startDate = `${year}-01-01`;
      const endDate = `${year}-12-31`;
      queryParams.push(startDate, endDate);
      whereDateClause = `date >= $${queryParams.length - 1} AND date <= $${queryParams.length}`;
    } else if (yearParam !== null && monthParam !== null && yearParam !== undefined && monthParam !== undefined) {
      const year = parseInt(yearParam, 10);
      const mNum = parseInt(monthParam, 10);
      const mIndex = (mNum >= 0 && mNum <= 11) ? mNum : mNum - 1;
      const endDate = new Date(Date.UTC(year, mIndex + 1, 0)).toISOString().split('T')[0];
      queryParams.push(endDate);
      whereDateClause = `date <= $${queryParams.length}`;
    }

    queryParams.push(monthsParam);

    const res = await client.query(
      `SELECT 
        SUBSTRING(date::text, 1, 7) AS month,
        SUM(
          CASE 
            WHEN (category = 'Investment Income' OR (note IS NOT NULL AND note LIKE '%subtype: sell%') OR cost_basis IS NOT NULL) 
              THEN COALESCE(net_gain, CASE WHEN cost_basis IS NOT NULL THEN (amount - cost_basis) ELSE 0 END)
            WHEN type = 'income' THEN COALESCE(net_gain, ABS(amount))
            ELSE 0 
          END
        )::float AS income,
        ABS(SUM(CASE WHEN (type IS NULL OR (type != 'income' AND type != 'savings outflow' AND type != 'savings_outflow')) THEN amount ELSE 0 END))::float AS expense,
        SUM(CASE WHEN (type = 'savings outflow' OR type = 'savings_outflow') THEN ABS(amount) ELSE 0 END)::float AS savings_outflow
       FROM budget_transactions 
       WHERE user_id = $1 
         AND (excluded = false OR excluded IS NULL)
         AND (type IS NULL OR (type != 'internal transfer' AND type != 'investment_trade'))
         AND ${whereDateClause}
       GROUP BY SUBSTRING(date::text, 1, 7)
       ORDER BY month DESC
       LIMIT $${queryParams.length}`,
      queryParams
    );

    return new Response(JSON.stringify({
      monthlyCashflow: res.rows.reverse()
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}


async function handleGetDashboardAnalytics(url, env, pool, headers) {
  const now = new Date();
  const yearParam = url.searchParams.get('year');
  const monthParam = url.searchParams.get('month');

  const year = yearParam !== null && yearParam !== undefined ? parseInt(yearParam, 10) : now.getFullYear();
  let month = now.getMonth(); // 0-indexed
  if (monthParam !== null && monthParam !== undefined) {
    const mNum = parseInt(monthParam, 10);
    month = (mNum >= 0 && mNum <= 11) ? mNum : mNum - 1;
  }

  const startOfMonth = new Date(Date.UTC(year, month, 1));
  const endOfMonth = new Date(Date.UTC(year, month + 1, 0));
  const daysInMonth = endOfMonth.getUTCDate();
  const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const startDateStr = startOfMonth.toISOString().split('T')[0];
  const endDateStr = endOfMonth.toISOString().split('T')[0];

  const prevMonthStart = new Date(Date.UTC(year, month - 1, 1));
  const prevMonthEnd = new Date(Date.UTC(year, month, 0));
  const prevDaysInMonth = prevMonthEnd.getUTCDate();
  const prevMonthStr = `${prevMonthStart.getUTCFullYear()}-${String(prevMonthStart.getUTCMonth() + 1).padStart(2, '0')}`;

  // 12-month window ending at selected month
  const twelveMonthsStart = new Date(Date.UTC(year, month - 11, 1));
  const twelveMonthsStartStr = twelveMonthsStart.toISOString().split('T')[0];

  // Prior 3 months (excluding selected month) for 3M average comparisons
  const prior3Start = new Date(Date.UTC(year, month - 3, 1));
  const prior3StartStr = prior3Start.toISOString().split('T')[0];
  const prior3EndStr = prevMonthEnd.toISOString().split('T')[0];

  const monthKeys12 = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - i, 1));
    monthKeys12.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  const prior3MonthKeys = monthKeys12.slice(8, 11);

  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));

  try {
    // 1. Fetch all categories
    const catRes = await client.query(
      `SELECT
        id,
        name,
        color,
        icon_id AS "iconId",
        COALESCE(budget, 0)::float AS budget,
        COALESCE(category_type, 'expense') AS "categoryType",
        COALESCE(target_goal_amount, 0)::float AS "targetGoalAmount",
        target_goal_date AS "targetGoalDate"
       FROM budget_categories
       WHERE user_id = $1
       ORDER BY id ASC`,
      [userId]
    );
    const categories = catRes.rows;
    const catById = new Map(categories.map(c => [String(c.id), c]));
    const catByName = new Map(categories.map(c => [c.name.trim().toLowerCase(), c]));

    const resolveCategory = (categoryId, categoryName) => {
      if (categoryId !== null && categoryId !== undefined && catById.has(String(categoryId))) {
        return catById.get(String(categoryId));
      }
      if (categoryName && catByName.has(categoryName.trim().toLowerCase())) {
        return catByName.get(categoryName.trim().toLowerCase());
      }
      return null;
    };

    // 2. Fetch selected month expense transactions (for daily spend, heatmap drilldown, top merchants, patterns)
    const monthTxRes = await client.query(
      `SELECT
        id,
        date::text AS date,
        name AS description,
        amount::float AS amount,
        category_id AS "categoryId",
        category,
        type,
        recurring,
        tags
       FROM budget_transactions
       WHERE user_id = $1
         AND date >= $2
         AND date <= $3
         AND (excluded = false OR excluded IS NULL)
         AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))
         AND (type IS NULL OR (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow'))
       ORDER BY date DESC, id DESC`,
      [userId, startDateStr, endDateStr]
    );

    const dailyMap = {};
    const dailyTransactions = {};
    const merchantMap = {};
    const dowMonthMap = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));
    let recurringTotal = 0;
    let recurringCount = 0;
    let discretionaryTotal = 0;
    let discretionaryCount = 0;

    for (const tx of monthTxRes.rows) {
      const dateStr = (tx.date || '').substring(0, 10);
      const dayNum = parseInt(dateStr.substring(8, 10), 10);
      // Expenses are stored as negative amounts in budget_transactions; negate so spend is positive and refunds reduce spend
      const amt = -(Number(tx.amount) || 0);

      if (!isNaN(dayNum) && dayNum >= 1 && dayNum <= daysInMonth) {
        if (!dailyMap[dayNum]) dailyMap[dayNum] = { amount: 0, count: 0 };
        dailyMap[dayNum].amount += amt;
        dailyMap[dayNum].count += 1;

        if (!dailyTransactions[dateStr]) dailyTransactions[dateStr] = [];
        const matchedCat = resolveCategory(tx.categoryId, tx.category);
        dailyTransactions[dateStr].push({
          id: tx.id,
          date: dateStr,
          description: tx.description || 'Untitled',
          amount: amt,
          category: matchedCat?.name || tx.category || 'Uncategorized',
          categoryId: matchedCat?.id || tx.categoryId || null,
          color: matchedCat?.color || '#9ca3af',
          iconId: matchedCat?.iconId || 0,
          recurring: Boolean(tx.recurring)
        });
      }

      // Day of week (UTC from YYYY-MM-DD so timezone never shifts the day)
      const [y, m, d] = dateStr.split('-').map(Number);
      if (y && m && d) {
        const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
        dowMonthMap[dow].total += amt;
        dowMonthMap[dow].count += 1;
      }

      // Recurring vs Discretionary
      if (tx.recurring) {
        recurringTotal += amt;
        recurringCount += 1;
      } else {
        discretionaryTotal += amt;
        discretionaryCount += 1;
      }

      // Top Merchants (aggregate by trimmed description)
      const merchName = (tx.description || 'Unknown').trim();
      if (!merchantMap[merchName]) {
        const matchedCat = resolveCategory(tx.categoryId, tx.category);
        merchantMap[merchName] = {
          name: merchName,
          total: 0,
          count: 0,
          category: matchedCat?.name || tx.category || 'Uncategorized',
          categoryId: matchedCat?.id || tx.categoryId || null,
          color: matchedCat?.color || '#64748b',
          iconId: matchedCat?.iconId || 0
        };
      }
      merchantMap[merchName].total += amt;
      merchantMap[merchName].count += 1;
    }

    const dailySpending = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${monthStr}-${String(day).padStart(2, '0')}`;
      const entry = dailyMap[day] || { amount: 0, count: 0 };
      dailySpending.push({
        day,
        date: dateStr,
        amount: Math.round(entry.amount * 100) / 100,
        count: entry.count
      });
    }

    const topMerchants = Object.values(merchantMap)
      .filter(m => m.total > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 12)
      .map(m => ({ ...m, total: Math.round(m.total * 100) / 100 }));

    // 3. Prior 3 months daily spending (for last-month shadow line, 3M avg pace line, and 3M day-of-week)
    const prior3DailyRes = await client.query(
      `SELECT
        SUBSTRING(date::text, 1, 7) AS month,
        EXTRACT(DAY FROM date::date)::int AS day,
        EXTRACT(DOW FROM date::date)::int AS dow,
        (-SUM(amount))::float AS amount,
        COUNT(*)::int AS count
       FROM budget_transactions
       WHERE user_id = $1
         AND date >= $2
         AND date <= $3
         AND (excluded = false OR excluded IS NULL)
         AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))
         AND (type IS NULL OR (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow'))
       GROUP BY 1, 2, 3`,
      [userId, prior3StartStr, prior3EndStr]
    );

    const prevDailyMap = {};
    const prior3ByMonthDay = {};
    const dow3MMap = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }));

    for (const row of prior3DailyRes.rows) {
      const amt = Number(row.amount) || 0;
      const day = row.day;
      if (row.month === prevMonthStr) {
        prevDailyMap[day] = (prevDailyMap[day] || 0) + amt;
      }
      if (!prior3ByMonthDay[row.month]) prior3ByMonthDay[row.month] = {};
      prior3ByMonthDay[row.month][day] = (prior3ByMonthDay[row.month][day] || 0) + amt;

      if (row.dow >= 0 && row.dow <= 6) {
        dow3MMap[row.dow].total += amt;
        dow3MMap[row.dow].count += row.count;
      }
    }

    const prevMonthDailySpending = [];
    for (let day = 1; day <= prevDaysInMonth; day++) {
      prevMonthDailySpending.push({
        day,
        amount: Math.round((prevDailyMap[day] || 0) * 100) / 100
      });
    }

    // Compute 3-month average cumulative spending curve for days 1..31
    const activePriorMonths = prior3MonthKeys.filter(mk => prior3ByMonthDay[mk]);
    const avg3MDivisor = activePriorMonths.length || 1;
    const avg3MCumulativeByDay = [];
    const runningPerMonth = {};
    activePriorMonths.forEach(mk => { runningPerMonth[mk] = 0; });
    for (let day = 1; day <= 31; day++) {
      let sumCum = 0;
      for (const mk of activePriorMonths) {
        runningPerMonth[mk] += (prior3ByMonthDay[mk]?.[day] || 0);
        sumCum += runningPerMonth[mk];
      }
      avg3MCumulativeByDay.push({
        day,
        cumulative: activePriorMonths.length > 0 ? Math.round((sumCum / avg3MDivisor) * 100) / 100 : null
      });
    }

    const dowLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const byDayOfWeekMonth = dowLabels.map((label, idx) => ({
      dayIndex: idx,
      label,
      total: Math.round(dowMonthMap[idx].total * 100) / 100,
      count: dowMonthMap[idx].count
    }));
    const byDayOfWeek3M = dowLabels.map((label, idx) => ({
      dayIndex: idx,
      label,
      total: Math.round((dow3MMap[idx].total / avg3MDivisor) * 100) / 100,
      count: Math.round(dow3MMap[idx].count / avg3MDivisor)
    }));

    // 4. 12-month category spending breakdown (powers Category Budget Bars + Category Trend Explorer)
    const catTrendRes = await client.query(
      `SELECT
        SUBSTRING(date::text, 1, 7) AS month,
        category_id AS "categoryId",
        category,
        (-SUM(amount))::float AS amount
       FROM budget_transactions
       WHERE user_id = $1
         AND date >= $2
         AND date <= $3
         AND (excluded = false OR excluded IS NULL)
         AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))
         AND (type IS NULL OR (type != 'income' AND type != 'internal transfer' AND type != 'investment_trade' AND type != 'savings outflow' AND type != 'savings_outflow'))
       GROUP BY 1, 2, 3`,
      [userId, twelveMonthsStartStr, endDateStr]
    );

    // Map spending to resolved category IDs (or 'uncategorized')
    const catMonthTotals = {}; // key -> { monthStr -> amount }
    for (const row of catTrendRes.rows) {
      const matched = resolveCategory(row.categoryId, row.category);
      const key = matched ? String(matched.id) : 'uncategorized';
      if (!catMonthTotals[key]) catMonthTotals[key] = {};
      catMonthTotals[key][row.month] = (catMonthTotals[key][row.month] || 0) + (Number(row.amount) || 0);
    }

    const expenseCategories = categories.filter(c => c.categoryType === 'expense');
    const categoryBudgets = expenseCategories.map(cat => {
      const key = String(cat.id);
      const mTotals = catMonthTotals[key] || {};
      const spent = Math.round((mTotals[monthStr] || 0) * 100) / 100;
      const prevSpent = Math.round((mTotals[prevMonthStr] || 0) * 100) / 100;
      const prior3Sum = prior3MonthKeys.reduce((acc, mk) => acc + (mTotals[mk] || 0), 0);
      const avg3MSpent = Math.round((prior3Sum / 3) * 100) / 100;

      return {
        id: cat.id,
        name: cat.name,
        color: cat.color || '#64748b',
        iconId: cat.iconId || 0,
        budget: Number(cat.budget) || 0,
        spent,
        prevSpent,
        avg3MSpent,
        monthlyTotals: monthKeys12.map(mk => ({
          month: mk,
          amount: Math.round((mTotals[mk] || 0) * 100) / 100
        }))
      };
    });

    // Include Uncategorized if it has any spending in the 12-month window
    if (catMonthTotals['uncategorized']) {
      const mTotals = catMonthTotals['uncategorized'];
      const spent = Math.round((mTotals[monthStr] || 0) * 100) / 100;
      const prevSpent = Math.round((mTotals[prevMonthStr] || 0) * 100) / 100;
      const prior3Sum = prior3MonthKeys.reduce((acc, mk) => acc + (mTotals[mk] || 0), 0);
      const hasAny = Object.values(mTotals).some(v => Math.abs(v) > 0.01);
      if (hasAny) {
        categoryBudgets.push({
          id: 'uncategorized',
          name: 'Uncategorized',
          color: '#9ca3af',
          iconId: 0,
          budget: 0,
          spent,
          prevSpent,
          avg3MSpent: Math.round((prior3Sum / 3) * 100) / 100,
          monthlyTotals: monthKeys12.map(mk => ({
            month: mk,
            amount: Math.round((mTotals[mk] || 0) * 100) / 100
          }))
        });
      }
    }

    // 5. Savings Goals progress (all-time balance for category_type = 'goal')
    const goalCategories = categories.filter(c => c.categoryType === 'goal');
    let goals = [];
    if (goalCategories.length > 0) {
      const goalIds = goalCategories.map(g => g.id);
      const goalNames = goalCategories.map(g => g.name.trim().toLowerCase());
      const goalTxRes = await client.query(
        `SELECT
          category_id AS "categoryId",
          category,
          SUBSTRING(date::text, 1, 7) AS month,
          type,
          amount::float AS amount
         FROM budget_transactions
         WHERE user_id = $1
           AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))
           AND (category_id = ANY($2::int[]) OR LOWER(TRIM(COALESCE(category, ''))) = ANY($3::text[]))`,
        [userId, goalIds, goalNames]
      );

      const goalStats = {};
      goalCategories.forEach(g => {
        goalStats[String(g.id)] = {
          totalSaved: 0,
          thisMonthContributed: 0,
          prior3Net: 0
        };
      });

      const recent3Set = new Set([monthStr, ...prior3MonthKeys.slice(1)]);

      for (const tx of goalTxRes.rows) {
        const matched = resolveCategory(tx.categoryId, tx.category);
        if (!matched || matched.categoryType !== 'goal') continue;
        const stat = goalStats[String(matched.id)];
        if (!stat) continue;

        const amt = Math.abs(Number(tx.amount) || 0);
        const isOutflow = tx.type === 'savings outflow' || tx.type === 'savings_outflow';
        const delta = isOutflow ? -amt : amt;

        stat.totalSaved += delta;
        if (tx.month === monthStr) {
          stat.thisMonthContributed += delta;
        }
        if (recent3Set.has(tx.month)) {
          stat.prior3Net += delta;
        }
      }

      goals = goalCategories.map(g => {
        const stat = goalStats[String(g.id)] || { totalSaved: 0, thisMonthContributed: 0, prior3Net: 0 };
        return {
          id: g.id,
          name: g.name,
          color: g.color || '#8b5cf6',
          iconId: g.iconId || 0,
          monthlyBudget: Number(g.budget) || 0,
          targetGoalAmount: Number(g.targetGoalAmount) || 0,
          targetGoalDate: g.targetGoalDate || null,
          totalSaved: Math.round(stat.totalSaved * 100) / 100,
          thisMonthContributed: Math.round(stat.thisMonthContributed * 100) / 100,
          avgMonthlyContribution3M: Math.round((stat.prior3Net / 3) * 100) / 100
        };
      });
    }

    // 6. 12-month Cashflow + Savings Rate + Cumulative Net Savings
    const cashflowRes = await client.query(
      `SELECT
        SUBSTRING(date::text, 1, 7) AS month,
        SUM(
          CASE
            WHEN (category = 'Investment Income' OR (note IS NOT NULL AND note LIKE '%subtype: sell%') OR cost_basis IS NOT NULL)
              THEN COALESCE(net_gain, CASE WHEN cost_basis IS NOT NULL THEN (amount - cost_basis) ELSE 0 END)
            WHEN type = 'income' THEN COALESCE(net_gain, ABS(amount))
            ELSE 0
          END
        )::float AS income,
        ABS(SUM(CASE WHEN (type IS NULL OR (type != 'income' AND type != 'savings outflow' AND type != 'savings_outflow')) THEN amount ELSE 0 END))::float AS expense,
        SUM(CASE WHEN (type = 'savings outflow' OR type = 'savings_outflow') THEN ABS(amount) ELSE 0 END)::float AS savings_outflow
       FROM budget_transactions
       WHERE user_id = $1
         AND (excluded = false OR excluded IS NULL)
         AND (status IS NULL OR (status != 'split_parent' AND status != 'split_parent_posted'))
         AND (type IS NULL OR (type != 'internal transfer' AND type != 'investment_trade'))
         AND date >= $2
         AND date <= $3
       GROUP BY SUBSTRING(date::text, 1, 7)
       ORDER BY month ASC`,
      [userId, twelveMonthsStartStr, endDateStr]
    );

    const cfMap = {};
    cashflowRes.rows.forEach(r => { cfMap[r.month] = r; });
    let cumulativeNet = 0;
    const cashflow12M = monthKeys12.map(mk => {
      const r = cfMap[mk] || { income: 0, expense: 0, savings_outflow: 0 };
      const income = Math.round((Number(r.income) || 0) * 100) / 100;
      const expense = Math.round((Number(r.expense) || 0) * 100) / 100;
      const savingsOutflow = Math.round((Number(r.savings_outflow) || 0) * 100) / 100;
      const net = Math.round((income - expense) * 100) / 100;
      cumulativeNet = Math.round((cumulativeNet + net) * 100) / 100;
      const savingsRate = income > 0 ? Math.round(((net / income) * 100) * 10) / 10 : null;
      return {
        month: mk,
        income,
        expense,
        savingsOutflow,
        net,
        cumulativeNet,
        savingsRate
      };
    });

    const totalExpenseBudget = Math.round(
      expenseCategories.reduce((sum, c) => sum + (Number(c.budget) || 0), 0) * 100
    ) / 100;

    return new Response(JSON.stringify({
      monthMeta: {
        year,
        month,
        monthStr,
        daysInMonth,
        prevMonthStr,
        prevDaysInMonth
      },
      totalExpenseBudget,
      dailySpending,
      dailyTransactions,
      prevMonthDailySpending,
      avg3MCumulativeByDay,
      categoryBudgets,
      monthKeys12,
      goals,
      topMerchants,
      spendingPatterns: {
        byDayOfWeekMonth,
        byDayOfWeek3M,
        recurringSplit: {
          recurringTotal: Math.round(recurringTotal * 100) / 100,
          recurringCount,
          discretionaryTotal: Math.round(discretionaryTotal * 100) / 100,
          discretionaryCount
        }
      },
      cashflow12M
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}


// ─── Entry Point ─────────────────────────────────────────────────────────────

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const action = url.searchParams.get('action');

  let request = context.request;
  if (request.method === 'GET' && !action) {
    url.searchParams.set('action', 'getAllData');
    request = new Request(url.toString(), context.request);
  }

  return handleOnRequest({ ...context, request }, {
    getActions: {
      getAllData: handleGetAllData,
      getTransactions: handleGetTransactions,
      getCategories: handleGetCategories,
      getPlaidConnections: handleGetPlaidConnections,
      getCashflow: handleGetCashflow,
      getDashboardAnalytics: handleGetDashboardAnalytics,
    },
    postActions: {
      getTransactions: handleGetTransactions,
      addTransaction: handleAddTransaction,
      updateTransaction: handleUpdateTransaction,
      deleteTransaction: handleDeleteTransaction,
      splitTransaction: handleSplitTransaction,
      amortizeTransaction: handleAmortizeTransaction,
      importCSV: handleImportCSV,
      getCategories: handleGetCategories,
      addCategory: handleAddCategory,
      updateCategory: handleUpdateCategory,
      deleteCategory: handleDeleteCategory,
      batchUpdateCategories: handleBatchUpdateCategories,
      getPlaidConnections: handleGetPlaidConnections,
      addPlaidConnection: handleAddPlaidConnection,
      updatePlaidConnection: handleUpdatePlaidConnection,
      deletePlaidConnection: handleDeletePlaidConnection,
      getCashflow: handleGetCashflow,
      getDashboardAnalytics: handleGetDashboardAnalytics,
    }
  });
}

