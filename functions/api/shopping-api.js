import { classifyShoppingItem } from '../gemini-utils.js';
import { handleOnRequest } from './_api-utils.js';

// --- SHOPPING ITEM ENDPOINTS ---

async function handleGetItems(body, env, pool, headers) {
  const client = await pool.connect();
  try {

    const activeRes = await client.query(
      'SELECT * FROM shopping_items WHERE active = true ORDER BY category ASC, name ASC'
    );
    const inactiveRes = await client.query(
      'SELECT * FROM shopping_items WHERE active = false ORDER BY last_purchased_at DESC NULLS LAST, name ASC LIMIT 50'
    );
    const catRes = await client.query('SELECT * FROM shopping_categories ORDER BY display_order ASC, name ASC');

    return new Response(JSON.stringify({
      activeItems: activeRes.rows,
      inactiveItems: inactiveRes.rows,
      categories: catRes.rows
    }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddItem(body, env, pool, headers) {
  const { data } = body;
  const name = data?.name;
  const initialAmount = data?.amount || null;
  if (!name || !name.trim()) {
    return new Response(JSON.stringify({ error: 'Item name is required' }), { status: 400, headers });
  }
  const trimmedName = name.trim();

  const client = await pool.connect();
  try {
    // Check if item already exists in database
    const existRes = await client.query('SELECT * FROM shopping_items WHERE LOWER(name) = LOWER($1)', [trimmedName]);

    if (existRes.rows.length > 0) {
      const existingItem = existRes.rows[0];
      const updateRes = await client.query(
        `UPDATE shopping_items 
         SET active = true, checked = false, amount = COALESCE($2, amount)
         WHERE id = $1 
         RETURNING *`,
        [existingItem.id, initialAmount]
      );
      return new Response(JSON.stringify({ item: updateRes.rows[0], isNew: false }), { status: 200, headers });
    }

    const insertRes = await client.query(
      `INSERT INTO shopping_items (name, amount, category, active, checked)
       VALUES ($1, $2, 'Other', true, false)
       RETURNING *`,
      [trimmedName, initialAmount]
    );

    return new Response(JSON.stringify({ item: insertRes.rows[0], isNew: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleClassifyItem(body, env, pool, headers) {
  const { data } = body;
  const { id, name, rawInput } = data || {};
  const queryText = rawInput || name;
  if (id === undefined || !queryText) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    let category = 'Other';
    let parsedName = null;
    let parsedAmount = null;

    if (env.GEMINI_API_KEY) {
      const catRes = await client.query('SELECT name FROM shopping_categories');
      const validCategories = catRes.rows.map(r => r.name);
      const res = await classifyShoppingItem(env, queryText, validCategories);
      category = res.category || 'Other';
      parsedName = res.name;
      parsedAmount = res.amount;
    }

    let res;
    try {
      res = await client.query(
        `UPDATE shopping_items 
         SET category = $1,
             name = COALESCE($2, name),
             amount = COALESCE($3, amount)
         WHERE id = $4 
         RETURNING *`,
        [category, parsedName, parsedAmount, id]
      );
    } catch (err) {
      // 23505 = unique_violation. If parsedName conflicts with an existing item name, merge into the existing item!
      const isDuplicateKey = err.code === '23505' || err.message?.includes('duplicate key') || err.message?.includes('23505');
      if (isDuplicateKey && parsedName) {
        const existRes = await client.query('SELECT * FROM shopping_items WHERE LOWER(TRIM(name)) = LOWER(TRIM($1))', [parsedName]);
        if (existRes.rows.length > 0) {
          const existingItem = existRes.rows[0];
          // Delete the temporary new row created with raw input
          await client.query('DELETE FROM shopping_items WHERE id = $1', [id]);
          // Activate existing item with newly classified category and amount, keeping last_purchased_at intact
          res = await client.query(
            `UPDATE shopping_items 
             SET active = true, 
                 checked = false, 
                 category = $1, 
                 amount = COALESCE($2, amount) 
             WHERE id = $3 
             RETURNING *`,
            [category, parsedAmount, existingItem.id]
          );
          return new Response(JSON.stringify({ item: res.rows[0], mergedFromId: id }), { status: 200, headers });
        }
      }
      throw err;
    }

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }

    return new Response(JSON.stringify({ item: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateItemAmount(body, env, pool, headers) {
  const { data } = body;
  const { id, amount } = data || {};
  if (id === undefined) {
    return new Response(JSON.stringify({ error: 'Missing item ID' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET amount = $1 
       WHERE id = $2 
       RETURNING *`,
      [amount ? amount.trim() : null, id]
    );

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }

    return new Response(JSON.stringify({ item: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}


async function handleUpdateItemName(body, env, pool, headers) {
  const { data } = body;
  const { id, name } = data || {};
  if (id === undefined || !name || !name.trim()) {
    return new Response(JSON.stringify({ error: 'Item name cannot be empty' }), { status: 400, headers });
  }
  const trimmedName = name.trim();

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET name = $1 
       WHERE id = $2 
       RETURNING *`,
      [trimmedName, id]
    );

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }

    return new Response(JSON.stringify({ item: res.rows[0] }), { status: 200, headers });
  } catch (err) {
    const isDuplicateKey = err.code === '23505' || err.message?.includes('duplicate key') || err.message?.includes('23505');
    if (isDuplicateKey) {
      return new Response(JSON.stringify({ error: 'An item with this name already exists' }), { status: 400, headers });
    }
    throw err;
  } finally {
    client.release();
  }
}

async function handleToggleItemChecked(body, env, pool, headers) {
  const { data } = body;
  const { id, checked } = data || {};
  if (id === undefined || checked === undefined) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET checked = $1 
       WHERE id = $2 
       RETURNING *`,
      [checked, id]
    );

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }

    return new Response(JSON.stringify({ item: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateItemCategory(body, env, pool, headers) {
  const { data } = body;
  const { id, category } = data || {};
  if (id === undefined || !category) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET category = $1 
       WHERE id = $2 
       RETURNING *`,
      [category, id]
    );

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }

    return new Response(JSON.stringify({ item: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleClearCompleted(body, env, pool, headers) {
  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET active = false, checked = false, last_purchased_at = CURRENT_TIMESTAMP 
       WHERE active = true AND checked = true 
       RETURNING *`
    );
    return new Response(JSON.stringify({ clearedCount: res.rowCount, clearedItems: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeactivateItem(body, env, pool, headers) {
  const { data } = body;
  const { id } = data || {};
  if (id === undefined) {
    return new Response(JSON.stringify({ error: 'Missing item ID' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(
      `UPDATE shopping_items 
       SET active = false, checked = false 
       WHERE id = $1 
       RETURNING *`,
      [id]
    );
    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Item not found' }), { status: 404, headers });
    }
    return new Response(JSON.stringify({ success: true, item: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteItem(body, env, pool, headers) {
  const { data } = body;
  const { id } = data || {};
  if (id === undefined) {
    return new Response(JSON.stringify({ error: 'Missing item ID' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    await client.query('DELETE FROM shopping_items WHERE id = $1', [id]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

// --- CATEGORY ENDPOINTS ---

async function handleGetCategories(body, env, pool, headers) {
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT * FROM shopping_categories ORDER BY display_order ASC, name ASC');
    return new Response(JSON.stringify({ categories: res.rows }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleAddCategory(body, env, pool, headers) {
  const { data } = body;
  const { name, icon, color } = data || {};
  if (!name || !name.trim()) {
    return new Response(JSON.stringify({ error: 'Category name is required' }), { status: 400, headers });
  }
  const trimmedName = name.trim();
  const iconName = icon || 'Tag';
  const colorValue = color || '#10B981';

  const client = await pool.connect();
  try {
    // Check uniqueness case-insensitively
    const existRes = await client.query('SELECT * FROM shopping_categories WHERE LOWER(name) = LOWER($1)', [trimmedName]);
    if (existRes.rows.length > 0) {
      return new Response(JSON.stringify({ error: 'Category already exists' }), { status: 400, headers });
    }

    const maxRes = await client.query('SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order FROM shopping_categories');
    const nextOrder = maxRes.rows[0]?.next_order || 1;

    const res = await client.query(
      'INSERT INTO shopping_categories (name, icon, color, display_order) VALUES ($1, $2, $3, $4) RETURNING *',
      [trimmedName, iconName, colorValue, nextOrder]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleReorderCategories(body, env, pool, headers) {
  const { data } = body;
  const { categories } = data || {}; // Array of { id, display_order } or category IDs in order
  if (!Array.isArray(categories)) {
    return new Response(JSON.stringify({ error: 'Invalid categories payload' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < categories.length; i++) {
      const item = categories[i];
      const catId = typeof item === 'object' ? item.id : item;
      const order = typeof item === 'object' && item.display_order !== undefined ? item.display_order : i;
      await client.query('UPDATE shopping_categories SET display_order = $1 WHERE id = $2', [order, catId]);
    }
    await client.query('COMMIT');

    const res = await client.query('SELECT * FROM shopping_categories ORDER BY display_order ASC, name ASC');
    return new Response(JSON.stringify({ success: true, categories: res.rows }), { status: 200, headers });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function handleUpdateCategory(body, env, pool, headers) {
  const { data } = body;
  const { id, name, icon, color } = data || {};
  if (id === undefined || !name || !name.trim()) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
  }
  const trimmedName = name.trim();
  const iconName = icon || 'Tag';
  const colorValue = color || '#10B981';

  const client = await pool.connect();
  try {
    // Prevent renaming 'Other'
    const currentRes = await client.query('SELECT name FROM shopping_categories WHERE id = $1', [id]);
    if (currentRes.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Category not found' }), { status: 404, headers });
    }
    if (currentRes.rows[0].name === 'Other' && trimmedName !== 'Other') {
      return new Response(JSON.stringify({ error: 'The default category "Other" cannot be renamed' }), { status: 400, headers });
    }

    // Check if destination name already exists
    const existRes = await client.query('SELECT * FROM shopping_categories WHERE LOWER(name) = LOWER($1) AND id != $2', [trimmedName, id]);
    if (existRes.rows.length > 0) {
      return new Response(JSON.stringify({ error: 'Another category with this name already exists' }), { status: 400, headers });
    }

    const res = await client.query(
      'UPDATE shopping_categories SET name = $1, icon = $2, color = $3 WHERE id = $4 RETURNING *',
      [trimmedName, iconName, colorValue, id]
    );
    return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleDeleteCategory(body, env, pool, headers) {
  const { data } = body;
  const { id } = data || {};
  if (id === undefined) {
    return new Response(JSON.stringify({ error: 'Missing category ID' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    // Prevent deleting 'Other'
    const currentRes = await client.query('SELECT name FROM shopping_categories WHERE id = $1', [id]);
    if (currentRes.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'Category not found' }), { status: 404, headers });
    }
    if (currentRes.rows[0].name === 'Other') {
      return new Response(JSON.stringify({ error: 'The default category "Other" cannot be deleted' }), { status: 400, headers });
    }

    // Ensure default 'Other' exists in categories table to satisfy FK SET DEFAULT
    await client.query("INSERT INTO shopping_categories (name) VALUES ('Other') ON CONFLICT (name) DO NOTHING");

    await client.query('DELETE FROM shopping_categories WHERE id = $1', [id]);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function onRequest(context) {
  return handleOnRequest(context, {
    postActions: {
      'get-items': handleGetItems,
      'add-item': handleAddItem,
      'classify-item': handleClassifyItem,
      'update-item-name': handleUpdateItemName,
      'update-item-amount': handleUpdateItemAmount,
      'toggle-item-checked': handleToggleItemChecked,
      'update-item-category': handleUpdateItemCategory,
      'clear-completed': handleClearCompleted,
      'deactivate-item': handleDeactivateItem,
      'delete-item': handleDeleteItem,
      'get-categories': handleGetCategories,
      'add-category': handleAddCategory,
      'update-category': handleUpdateCategory,
      'reorder-categories': handleReorderCategories,
      'delete-category': handleDeleteCategory,
    }
  });
}
