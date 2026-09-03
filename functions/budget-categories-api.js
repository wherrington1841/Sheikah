// ─── Categories Handlers ─────────────────────────────────────────────────────

async function resolveUserId(client, providedUserId) {
  if (providedUserId && String(providedUserId).trim()) return String(providedUserId).trim();
  const res = await client.query(`SELECT id FROM users WHERE is_default = TRUE LIMIT 1`);
  if (res.rows.length > 0) return res.rows[0].id;
  const fallback = await client.query(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`);
  return fallback.rows[0]?.id || '';
}

export async function handleGetCategories(url, env, pool, headers) {
  const yearParam = url.searchParams.get('year');
  const monthParam = url.searchParams.get('month'); // 0-indexed or 1-indexed

  const client = await pool.connect();
  const userId = await resolveUserId(client, url.searchParams.get('userId'));
  try {
    let query;
    let queryParams = [userId];

    if (yearParam !== null && monthParam !== null && yearParam !== undefined && monthParam !== undefined) {
      const year = parseInt(yearParam, 10);
      const mNum = parseInt(monthParam, 10);
      const month = (mNum >= 0 && mNum <= 11) ? mNum : mNum - 1;
      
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
          COALESCE(c.category_type, 'expense') AS "categoryType",
          COALESCE(c.target_goal_amount, 0) AS "targetGoalAmount",
          c.target_goal_date AS "targetGoalDate",
          COALESCE(SUM(
            CASE 
              WHEN COALESCE(c.category_type, 'expense') = 'income' THEN
                CASE 
                  WHEN t.category = 'Investment Income' OR c.name = 'Investment Income' OR t.net_gain IS NOT NULL OR t.cost_basis IS NOT NULL THEN
                    COALESCE(t.net_gain, t.amount - COALESCE(t.cost_basis, 0))
                  ELSE ABS(t.amount)
                END
              ELSE t.amount
            END
          ), 0)::numeric AS spent
        FROM budget_categories c
        LEFT JOIN budget_transactions t ON (
          (
            t.category_id = c.id 
            OR (
              COALESCE(c.category_type, 'expense') = 'income' 
              AND (t.type = 'income' OR t.category = 'Investment Income' OR LOWER(c.name) = 'investment income')
              AND (t.category_id IS NULL OR t.category_id = c.id OR (t.category IS NOT NULL AND LOWER(TRIM(t.category)) = LOWER(TRIM(c.name))))
            )
          )
          AND t.user_id = c.user_id 
          AND (t.excluded = false OR t.excluded IS NULL)
          AND (t.type IS NULL OR (t.type != 'savings outflow' AND t.type != 'savings_outflow' AND t.type != 'internal transfer'))
          AND (t.status IS NULL OR (t.status != 'split_parent' AND t.status != 'split_parent_posted'))
          AND t.date >= $2 
          AND t.date <= $3
        )
        WHERE c.user_id = $1
        GROUP BY c.id, c.name, c.color, c.icon_id, c.budget, c.category_type, c.target_goal_amount, c.target_goal_date
        ORDER BY c.id ASC
      `;
    } else {
      query = `
        SELECT 
          id, 
          name, 
          color, 
          icon_id AS "iconId", 
          budget, 
          COALESCE(category_type, 'expense') AS "categoryType",
          COALESCE(target_goal_amount, 0) AS "targetGoalAmount",
          target_goal_date AS "targetGoalDate"
        FROM budget_categories 
        WHERE user_id = $1 
        ORDER BY id ASC
      `;
    }

    const res = await client.query(query, queryParams);
    const categories = res.rows.map(row => ({
      ...row,
      spent: row.spent !== undefined ? parseFloat(row.spent) : 0,
      targetGoalAmount: row.targetGoalAmount !== undefined ? parseFloat(row.targetGoalAmount) : 0
    }));
    return new Response(JSON.stringify({ categories }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleAddCategory(body, env, pool, headers) {
  const cat = body.data || body.category || {};

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `INSERT INTO budget_categories (user_id, name, color, icon_id, budget, category_type, target_goal_amount, target_goal_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, name, color, icon_id AS "iconId", budget, COALESCE(category_type, 'expense') AS "categoryType", COALESCE(target_goal_amount, 0) AS "targetGoalAmount", target_goal_date AS "targetGoalDate"`,
      [
        userId,
        cat.name || 'New Category',
        cat.color || '#3b82f6',
        cat.iconId || 0,
        cat.budget || 0,
        cat.categoryType || 'expense',
        cat.targetGoalAmount || 0,
        cat.targetGoalDate || null
      ]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleUpdateCategory(body, env, pool, headers) {
  const cat = body.data || body.category || {};

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    const res = await client.query(
      `UPDATE budget_categories 
       SET name = $1, color = $2, icon_id = $3, budget = $4, category_type = $5, target_goal_amount = $6, target_goal_date = $7
       WHERE id = $8 AND user_id = $9
       RETURNING id, name, color, icon_id AS "iconId", budget, COALESCE(category_type, 'expense') AS "categoryType", COALESCE(target_goal_amount, 0) AS "targetGoalAmount", target_goal_date AS "targetGoalDate"`,
      [
        cat.name, 
        cat.color || '#3b82f6', 
        cat.iconId || 0, 
        cat.budget || 0, 
        cat.categoryType || 'expense', 
        cat.targetGoalAmount || 0, 
        cat.targetGoalDate || null, 
        cat.id, 
        userId
      ]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleDeleteCategory(body, env, pool, headers) {
  const id = body.id || body.data?.id;

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query(`DELETE FROM budget_categories WHERE id = $1 AND user_id = $2`, [id, userId]);
    return new Response(JSON.stringify({ success: true, deletedId: id }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function handleBatchUpdateCategories(body, env, pool, headers) {
  const categories = body.categories || body.data || [];

  if (!Array.isArray(categories) || categories.length === 0) {
    return new Response(JSON.stringify({ categories: [], success: true }), { status: 200, headers });
  }

  const client = await pool.connect();
  const userId = await resolveUserId(client, body.userId);
  try {
    await client.query('BEGIN');
    const updatedCategories = [];

    for (const cat of categories) {
      if (!cat || !cat.id) continue;
      const res = await client.query(
        `UPDATE budget_categories 
         SET name = COALESCE($1, name), 
             color = COALESCE($2, color), 
             icon_id = COALESCE($3, icon_id), 
             budget = COALESCE($4, budget), 
             category_type = COALESCE($5, category_type), 
             target_goal_amount = COALESCE($6, target_goal_amount), 
             target_goal_date = $7
         WHERE id = $8 AND user_id = $9
         RETURNING id, name, color, icon_id AS "iconId", budget, COALESCE(category_type, 'expense') AS "categoryType", COALESCE(target_goal_amount, 0) AS "targetGoalAmount", target_goal_date AS "targetGoalDate"`,
        [
          cat.name || null,
          cat.color || null,
          cat.iconId !== undefined ? cat.iconId : null,
          cat.budget !== undefined ? cat.budget : null,
          cat.categoryType || null,
          cat.targetGoalAmount !== undefined ? cat.targetGoalAmount : null,
          cat.targetGoalDate !== undefined ? cat.targetGoalDate : null,
          cat.id,
          userId
        ]
      );
      if (res.rows.length > 0) {
        updatedCategories.push(res.rows[0]);
      }
    }

    await client.query('COMMIT');
    return new Response(JSON.stringify({ categories: updatedCategories, success: true }), { status: 200, headers });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

