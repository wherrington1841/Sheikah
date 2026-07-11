import { Pool } from '@neondatabase/serverless';

function getPool(env) {
  return new Pool({
    connectionString: env.DATABASE_URL,
  });
}

// Classify item name using Gemini
async function classifyItemCategory(apiKey, itemName, validCategories) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent?key=${apiKey}`;
  
  const categoryBulletPoints = validCategories.map(c => `- ${c}`).join('\n');
  const systemInstruction = `You are a shopping list categorizer. Classify the grocery/shopping item name provided into exactly one of the following categories:
${categoryBulletPoints}

Respond with ONLY the exact category name from the list. Do not write any markdown, bullet points, introductory text, or closing text. Just the category name.`;

  const requestBody = {
    contents: [
      {
        parts: [{ text: itemName }]
      }
    ],
    systemInstruction: {
      parts: [{ text: systemInstruction }]
    }
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    const result = await response.json();
    if (!response.ok) {
      console.error('Gemini classification error:', result);
      return 'Other';
    }

    const responseText = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!responseText) {
      return 'Other';
    }

    const category = responseText.trim();

    // Case-insensitive match check
    const matched = validCategories.find(c => c.toLowerCase() === category.toLowerCase());
    return matched || 'Other';
  } catch (err) {
    console.error('Gemini category fetch failed:', err);
    return 'Other';
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed. Use POST.' }), {
      status: 405,
      headers,
    });
  }

  if (!env.DATABASE_URL) {
    return new Response(JSON.stringify({
      error: 'Database not configured',
      message: 'DATABASE_URL environment variable is missing on the server.',
    }), {
      status: 500,
      headers,
    });
  }

  const pool = getPool(env);
  const client = await pool.connect();

  try {
    const bodyText = await request.text();
    const body = JSON.parse(bodyText);
    const { action, data } = body;

    switch (action) {
      // --- SHOPPING ITEM ENDPOINTS ---
      case 'get-items': {
        const activeRes = await client.query(
          'SELECT * FROM shopping_items WHERE active = true ORDER BY category ASC, name ASC'
        );
        const inactiveRes = await client.query(
          'SELECT * FROM shopping_items WHERE active = false ORDER BY last_purchased_at DESC NULLS LAST, name ASC LIMIT 50'
        );
        const catRes = await client.query('SELECT * FROM shopping_categories ORDER BY name ASC');

        return new Response(JSON.stringify({
          activeItems: activeRes.rows,
          inactiveItems: inactiveRes.rows,
          categories: catRes.rows
        }), { status: 200, headers });
      }

      case 'add-item': {
        const { name } = data;
        if (!name || !name.trim()) {
          return new Response(JSON.stringify({ error: 'Item name is required' }), { status: 400, headers });
        }
        const trimmedName = name.trim();

        // Check if item already exists in database
        const existRes = await client.query('SELECT * FROM shopping_items WHERE LOWER(name) = LOWER($1)', [trimmedName]);

        if (existRes.rows.length > 0) {
          const existingItem = existRes.rows[0];
          const updateRes = await client.query(
            `UPDATE shopping_items 
             SET active = true, checked = false 
             WHERE id = $1 
             RETURNING *`,
            [existingItem.id]
          );
          return new Response(JSON.stringify({ item: updateRes.rows[0], isNew: false }), { status: 200, headers });
        }

        const insertRes = await client.query(
          `INSERT INTO shopping_items (name, category, active, checked)
           VALUES ($1, 'Other', true, false)
           RETURNING *`,
          [trimmedName]
        );

        return new Response(JSON.stringify({ item: insertRes.rows[0], isNew: true }), { status: 200, headers });
      }

      case 'classify-item': {
        const { id, name } = data;
        if (id === undefined || !name) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
        }

        let category = 'Other';
        if (env.GEMINI_API_KEY) {
          const catRes = await client.query('SELECT name FROM shopping_categories');
          const validCategories = catRes.rows.map(r => r.name);
          category = await classifyItemCategory(env.GEMINI_API_KEY, name, validCategories);
        }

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
      }

      case 'toggle-item-checked': {
        const { id, checked } = data;
        if (id === undefined || checked === undefined) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
        }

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
      }

      case 'update-item-category': {
        const { id, category } = data;
        if (id === undefined || !category) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
        }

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
      }

      case 'clear-completed': {
        const res = await client.query(
          `UPDATE shopping_items 
           SET active = false, checked = false, last_purchased_at = CURRENT_TIMESTAMP 
           WHERE active = true AND checked = true 
           RETURNING *`
        );
        return new Response(JSON.stringify({ clearedCount: res.rowCount, clearedItems: res.rows }), { status: 200, headers });
      }

      case 'deactivate-item': {
        const { id } = data;
        if (id === undefined) {
          return new Response(JSON.stringify({ error: 'Missing item ID' }), { status: 400, headers });
        }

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
      }

      case 'delete-item': {
        const { id } = data;
        if (id === undefined) {
          return new Response(JSON.stringify({ error: 'Missing item ID' }), { status: 400, headers });
        }

        await client.query('DELETE FROM shopping_items WHERE id = $1', [id]);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      // --- CATEGORY ENDPOINTS ---
      case 'get-categories': {
        const res = await client.query('SELECT * FROM shopping_categories ORDER BY name ASC');
        return new Response(JSON.stringify({ categories: res.rows }), { status: 200, headers });
      }

      case 'add-category': {
        const { name, icon, color } = data;
        if (!name || !name.trim()) {
          return new Response(JSON.stringify({ error: 'Category name is required' }), { status: 400, headers });
        }
        const trimmedName = name.trim();
        const iconName = icon || 'Tag';
        const colorValue = color || '#10B981';

        // Check uniqueness case-insensitively
        const existRes = await client.query('SELECT * FROM shopping_categories WHERE LOWER(name) = LOWER($1)', [trimmedName]);
        if (existRes.rows.length > 0) {
          return new Response(JSON.stringify({ error: 'Category already exists' }), { status: 400, headers });
        }

        const res = await client.query(
          'INSERT INTO shopping_categories (name, icon, color) VALUES ($1, $2, $3) RETURNING *',
          [trimmedName, iconName, colorValue]
        );
        return new Response(JSON.stringify({ category: res.rows[0] }), { status: 200, headers });
      }

      case 'update-category': {
        const { id, name, icon, color } = data;
        if (id === undefined || !name || !name.trim()) {
          return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers });
        }
        const trimmedName = name.trim();
        const iconName = icon || 'Tag';
        const colorValue = color || '#10B981';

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
      }

      case 'delete-category': {
        const { id } = data;
        if (id === undefined) {
          return new Response(JSON.stringify({ error: 'Missing category ID' }), { status: 400, headers });
        }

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
      }

      default:
        return new Response(JSON.stringify({ error: `Unknown action: ${action}` }), { status: 400, headers });
    }
  } catch (error) {
    console.error('Shopping API execution failed:', error);
    return new Response(JSON.stringify({
      error: 'Server error',
      message: error.message,
    }), {
      status: 500,
      headers,
    });
  } finally {
    client.release();
    context.waitUntil(pool.end());
  }
}
