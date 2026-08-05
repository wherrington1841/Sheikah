// ─── Categories Handlers ─────────────────────────────────────────────────────

export async function handleGetCategories(url, env, pool, headers) {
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

export async function handleAddCategory(body, env, pool, headers) {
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

export async function handleUpdateCategory(body, env, pool, headers) {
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

export async function handleDeleteCategory(body, env, pool, headers) {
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
