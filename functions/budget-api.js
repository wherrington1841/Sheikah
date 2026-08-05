import { handleOnRequest } from './api/_api-utils.js';

// ─── Transactions Handlers ───────────────────────────────────────────────────

async function handleGetAllData(url, env, pool, headers) {
  const userId = url.searchParams.get('userId') || 'default_user';
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');
  const searchParam = url.searchParams.get('search');
  const categoryIdParam = url.searchParams.get('categoryId');
  const typeParam = url.searchParams.get('type');
  const client = await pool.connect();
  try {
    let whereClauses = ['user_id = $1'];
    const queryParams = [userId];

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
        whereClauses.push("(type = 'income' OR amount > 0)");
      } else if (typeParam === 'expense') {
        whereClauses.push("(type = 'expense' OR (amount < 0 AND (type IS NULL OR type != 'internal transfer')))");
      } else if (typeParam === 'internal transfer') {
        whereClauses.push("type = 'internal transfer'");
      } else {
        queryParams.push(typeParam);
        whereClauses.push(`type = $${queryParams.length}`);
      }
    } else {
      // By default, exclude investment trades from standard budget transaction lists
      whereClauses.push("(type IS NULL OR type != 'investment_trade')");
    }

    const reviewedParam = url.searchParams.get('reviewed');
    if (reviewedParam === 'false') {
      whereClauses.push('(reviewed = false OR reviewed IS NULL)');
    } else if (reviewedParam === 'true') {
      whereClauses.push('reviewed = true');
    }

    const unreviewedFirstParam = url.searchParams.get('unreviewedFirst');
    let orderByClause = 'ORDER BY date DESC, created_at DESC';
    if (unreviewedFirstParam === 'true') {
      orderByClause = 'ORDER BY (CASE WHEN (reviewed = false OR reviewed IS NULL) THEN 0 ELSE 1 END) ASC, date DESC, created_at DESC';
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
        COUNT(*) OVER()::int AS total
       FROM budget_transactions 
       WHERE ${whereClauses.join(' AND ')} 
       ${orderByClause}`;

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
      `SELECT COUNT(*)::int AS count FROM budget_transactions WHERE user_id = $1 AND (reviewed = false OR reviewed IS NULL) AND (type IS NULL OR type != 'investment_trade')`,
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

    const total = txRes.rows.length > 0 ? txRes.rows[0].total : 0;
    const unreviewedCount = parseInt(unreviewedRes.rows[0]?.count || 0, 10);
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const cleanTxs = txRes.rows.map(({ total: _, ...rest }) => rest);

    return new Response(JSON.stringify({
      transactions: cleanTxs,
      categories: catRes.rows,
      plaidConnections: plaidConnRes.rows,
      total,
      unreviewedCount,
      hasMore: offset + cleanTxs.length < total
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleGetTransactions(url, env, pool, headers) {
  const userId = url.searchParams.get('userId') || 'default_user';
  const limitParam = url.searchParams.get('limit');
  const offsetParam = url.searchParams.get('offset');
  const searchParam = url.searchParams.get('search');
  const categoryIdParam = url.searchParams.get('categoryId');
  const typeParam = url.searchParams.get('type');
  const client = await pool.connect();
  try {
    let whereClauses = ['user_id = $1'];
    const queryParams = [userId];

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
        whereClauses.push("(type = 'income' OR amount > 0)");
      } else if (typeParam === 'expense') {
        whereClauses.push("(type = 'expense' OR (amount < 0 AND (type IS NULL OR type != 'internal transfer')))");
      } else if (typeParam === 'internal transfer') {
        whereClauses.push("type = 'internal transfer'");
      } else {
        queryParams.push(typeParam);
        whereClauses.push(`type = $${queryParams.length}`);
      }
    }

    const reviewedParam = url.searchParams.get('reviewed');
    if (reviewedParam === 'false') {
      whereClauses.push('(reviewed = false OR reviewed IS NULL)');
    } else if (reviewedParam === 'true') {
      whereClauses.push('reviewed = true');
    }

    const unreviewedFirstParam = url.searchParams.get('unreviewedFirst');
    let orderByClause = 'ORDER BY date DESC, created_at DESC';
    if (unreviewedFirstParam === 'true') {
      orderByClause = 'ORDER BY (CASE WHEN (reviewed = false OR reviewed IS NULL) THEN 0 ELSE 1 END) ASC, date DESC, created_at DESC';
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
        COUNT(*) OVER()::int AS total
       FROM budget_transactions 
       WHERE ${whereClauses.join(' AND ')} 
       ${orderByClause}`;

    if (limitParam) {
      const limit = parseInt(limitParam, 10);
      const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
      queryParams.push(limit, offset);
      queryText += ` LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}`;
    }

    const res = await client.query(queryText, queryParams);
    const unreviewedRes = await client.query(
      `SELECT COUNT(*)::int AS count FROM budget_transactions WHERE user_id = $1 AND (reviewed = false OR reviewed IS NULL) AND (type IS NULL OR type != 'investment_trade')`,
      [userId]
    );

    const total = res.rows.length > 0 ? res.rows[0].total : 0;
    const unreviewedCount = parseInt(unreviewedRes.rows[0]?.count || 0, 10);
    const offset = offsetParam ? parseInt(offsetParam, 10) : 0;
    const cleanTxs = res.rows.map(({ total: _, ...rest }) => rest);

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
  const userId = body.userId || 'default_user';
  const tx = body.data || body.transaction || {};
  const id = tx.id || `txn_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  const client = await pool.connect();
  try {
    const res = await client.query(
      `INSERT INTO budget_transactions 
        (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed`,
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
        tx.reviewed !== undefined ? tx.reviewed : true
      ]
    );
    return new Response(JSON.stringify({ transaction: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateTransaction(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const tx = body.data || body.transaction || {};
  if (!tx.id) {
    return new Response(JSON.stringify({ error: 'Missing transaction id' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE budget_transactions 
       SET date = $1, name = $2, original_description = COALESCE(original_description, $3), amount = $4, status = $5, category_id = $6, category = $7, 
           excluded = $8, tags = $9, type = $10, account_id = $11, note = $12, 
           recurring = $13, reviewed = $14
       WHERE id = $15 AND user_id = $16
       RETURNING id, date::text, name AS description, original_description AS "originalDescription", amount, status, category_id AS "categoryId", category, excluded, tags, type, account_id AS "accountId", note, recurring, reviewed`,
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
  const userId = body.userId || 'default_user';
  const id = body.id || body.data?.id;
  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing transaction id' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM budget_transactions WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleImportCSV(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const transactions = body.data || [];
  if (!Array.isArray(transactions)) {
    return new Response(JSON.stringify({ error: 'Data must be an array of transactions' }), { status: 400, headers });
  }

  const client = await pool.connect();
  let imported = 0;
  let skipped = 0;
  let newImported = 0;

  try {
    await client.query('BEGIN');
    const insertedTransactions = [];
    for (const tx of transactions) {
      const id = tx.id || `plaid_${tx.transaction_id || tx.id}`;

      // If this posted transaction references a pending transaction ID, update the existing pending row to posted in-place
      if (tx.pendingTransactionId) {
        const pendingDbId = `plaid_${tx.pendingTransactionId}`;
        const pendingCheck = await client.query(
          `SELECT id FROM budget_transactions WHERE (id = $1 OR id LIKE $2) AND user_id = $3 AND status = 'pending'`,
          [pendingDbId, `%_${tx.pendingTransactionId}_%`, userId]
        );
        if (pendingCheck.rows.length > 0) {
          const targetPendingId = pendingCheck.rows[0].id;
          await client.query(
            `UPDATE budget_transactions 
             SET id = $1,
                 status = 'posted',
                 amount = $2,
                 account_id = COALESCE(account_id, $3)
             WHERE id = $4 AND user_id = $5`,
            [id, tx.amount || 0, tx.accountId || null, targetPendingId, userId]
          );
          imported++;
          continue;
        }
      }

      // Check if transaction already exists by exact ID
      const existingIdCheck = await client.query(
        `SELECT id, status FROM budget_transactions WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );

      if (existingIdCheck.rows.length > 0) {
        const existingTx = existingIdCheck.rows[0];
        if (existingTx.status === 'pending' && (tx.status || 'posted') === 'posted') {
          await client.query(
            `UPDATE budget_transactions 
             SET status = 'posted',
                 amount = $1,
                 account_id = COALESCE(account_id, $2)
             WHERE id = $3 AND user_id = $4`,
            [tx.amount || 0, tx.accountId || null, existingTx.id, userId]
          );
          imported++;
          continue;
        }
      }

      if (existingIdCheck.rows.length === 0) {
        // Check for duplicate by date (first 10 chars), amount, and account_id
        const txDate = (tx.date || '').substring(0, 10);
        const txAmount = parseFloat(tx.amount || 0);
        const txAccountId = tx.accountId;

        const dupeCheck = await client.query(
          `SELECT id, status FROM budget_transactions 
           WHERE user_id = $1 
             AND ABS(amount - $2) < 0.001 
             AND ($3::text IS NULL OR $3::text = '' OR account_id = $3)
             AND (
               date::text LIKE $4
               OR (status = 'pending' AND ABS(EXTRACT(EPOCH FROM (SUBSTRING(date::text FROM 1 FOR 10)::date - $5::date)) / 86400) <= 14)
             )`,
          [userId, txAmount, txAccountId, `${txDate}%`, txDate]
        );

        if (dupeCheck.rows.length > 0) {
          // Check if any matching duplicate is pending
          const pendingDupe = dupeCheck.rows.find(row => row.status === 'pending');
          if (pendingDupe && (tx.status || 'posted') === 'posted') {
            // Update existing pending transaction to 'posted' status and set Plaid ID while keeping original date and user edits
            await client.query(
              `UPDATE budget_transactions 
               SET id = $1,
                   status = 'posted',
                   amount = $2,
                   account_id = COALESCE(account_id, $3)
               WHERE id = $4 AND user_id = $5`,
              [id, tx.amount || 0, tx.accountId || null, pendingDupe.id, userId]
            );
            imported++;
            continue;
          } else {
            skipped++;
            continue; // Skip inserting this duplicate transaction
          }
        }
      }

      const res = await client.query(
        `INSERT INTO budget_transactions 
          (id, user_id, date, name, original_description, amount, status, category_id, category, excluded, tags, type, account_id, note, recurring, reviewed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (id) DO UPDATE SET
          amount = CASE WHEN budget_transactions.status = 'pending' THEN EXCLUDED.amount ELSE budget_transactions.amount END,
          status = EXCLUDED.status,
          account_id = EXCLUDED.account_id
         RETURNING id, (xmax = 0) AS is_new`,
        [
          id,
          userId,
          tx.date,
          tx.name || tx.description || 'Unknown',
          tx.originalDescription || tx.name || tx.description || 'Unknown',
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
          tx.reviewed !== undefined ? tx.reviewed : false
        ]
      );

      if (res.rowCount > 0) {
        imported++;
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

// ─── Categories Handlers ─────────────────────────────────────────────────────

async function handleGetCategories(url, env, pool, headers) {
  const userId = url.searchParams.get('userId') || 'default_user';
  const yearParam = url.searchParams.get('year');
  const monthParam = url.searchParams.get('month'); // 0-indexed or 1-indexed

  const client = await pool.connect();
  try {
    let query;
    let queryParams = [userId];

    if (yearParam !== null && monthParam !== null && yearParam !== undefined && monthParam !== undefined) {
      const year = parseInt(yearParam, 10);
      const month = parseInt(monthParam, 10); // 0-indexed month (0 = Jan, 11 = Dec)
      
      const startDate = new Date(Date.UTC(year, month, 1)).toISOString().split('T')[0];
      const endDate = new Date(Date.UTC(year, month + 1, 0)).toISOString().split('T')[0];

      queryParams.push(startDate, endDate);

      query = `
        SELECT 
          c.id, 
          c.name, 
          c.color, 
          c.icon_id AS "iconId", 
          c.budget,
          COALESCE(SUM(t.amount), 0)::numeric AS spent
        FROM budget_categories c
        LEFT JOIN budget_transactions t ON (
          t.category_id = c.id 
          AND t.user_id = c.user_id 
          AND (t.excluded = false OR t.excluded IS NULL)
          AND t.date >= $2 
          AND t.date <= $3
        )
        WHERE c.user_id = $1
        GROUP BY c.id, c.name, c.color, c.icon_id, c.budget
        ORDER BY c.id ASC
      `;
    } else {
      query = `
        SELECT id, name, color, icon_id AS "iconId", budget 
        FROM budget_categories 
        WHERE user_id = $1 
        ORDER BY id ASC
      `;
    }

    const res = await client.query(query, queryParams);
    const categories = res.rows.map(row => ({
      ...row,
      spent: row.spent !== undefined ? parseFloat(row.spent) : 0
    }));
    return new Response(JSON.stringify({ categories }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddCategory(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const cat = body.data || body.category || {};

  const client = await pool.connect();
  try {
    const res = await client.query(
      `INSERT INTO budget_categories (user_id, name, color, icon_id, budget)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, color, icon_id AS "iconId", budget`,
      [
        userId,
        cat.name || 'New Category',
        cat.color || '#3b82f6',
        cat.iconId || 0,
        cat.budget || 0
      ]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateCategory(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const cat = body.data || body.category || {};

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE budget_categories 
       SET name = $1, color = $2, icon_id = $3, budget = $4
       WHERE id = $5 AND user_id = $6
       RETURNING id, name, color, icon_id AS "iconId", budget`,
      [cat.name, cat.color || '#3b82f6', cat.iconId || 0, cat.budget || 0, cat.id, userId]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteCategory(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const id = body.id || body.data?.id;

  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM budget_categories WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}

// ─── Plaid Connections Handlers ──────────────────────────────────────────────

async function handleGetPlaidConnections(url, env, pool, headers) {
  const userId = url.searchParams.get('userId') || 'default_user';
  const client = await pool.connect();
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
    return new Response(JSON.stringify({ plaidConnections: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddPlaidConnection(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const conn = body.data || body.connection || {};
  const id = conn.id ? String(conn.id) : `conn_${Date.now()}`;

  const client = await pool.connect();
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
        Array.isArray(conn.accountIds) ? conn.accountIds : (conn.accountIds ? conn.accountIds.split(',') : []),
        JSON.stringify(conn.accountNames || {}),
        JSON.stringify(conn.accountColors || {}),
        conn.createdDate || new Date().toISOString()
      ]
    );
    return new Response(JSON.stringify(res.rows[0]), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdatePlaidConnection(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const conn = body.data || body.connection || {};

  const client = await pool.connect();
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
        Array.isArray(conn.accountIds) ? conn.accountIds : (conn.accountIds ? conn.accountIds.split(',') : []),
        JSON.stringify(conn.accountNames || {}),
        JSON.stringify(conn.accountColors || {}),
        String(conn.id),
        userId
      ]
    );
    return new Response(JSON.stringify(res.rows[0]), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeletePlaidConnection(body, env, pool, headers) {
  const userId = body.userId || 'default_user';
  const id = String(body.id || body.data?.id);

  const client = await pool.connect();
  try {
    await client.query(`DELETE FROM budget_plaid_connections WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}

// ─── Entry Point ─────────────────────────────────────────────────────────────

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const action = url.searchParams.get('action');

  if (context.request.method === 'GET' && !action) {
    url.searchParams.set('action', 'getAllData');
    context.request = new Request(url.toString(), context.request);
  }

  return handleOnRequest(context, {
    getActions: {
      getAllData: handleGetAllData,
      getTransactions: handleGetTransactions,
      getCategories: handleGetCategories,
      getPlaidConnections: handleGetPlaidConnections,
    },
    postActions: {
      getTransactions: handleGetTransactions,
      addTransaction: handleAddTransaction,
      updateTransaction: handleUpdateTransaction,
      deleteTransaction: handleDeleteTransaction,
      importCSV: handleImportCSV,
      getCategories: handleGetCategories,
      addCategory: handleAddCategory,
      updateCategory: handleUpdateCategory,
      deleteCategory: handleDeleteCategory,
      getPlaidConnections: handleGetPlaidConnections,
      addPlaidConnection: handleAddPlaidConnection,
      updatePlaidConnection: handleUpdatePlaidConnection,
      deletePlaidConnection: handleDeletePlaidConnection,
    }
  });
}
