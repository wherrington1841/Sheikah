import { handleOnRequest } from './api/_api-utils.js';

const SALT = 'sheikah_auth_v1_salt:';

async function hashPassword(password) {
  if (!password || !password.trim()) return '';
  const encoder = new TextEncoder();
  const data = encoder.encode(SALT + password.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function handleGetUsers(url, env, pool, headers) {
  const client = await pool.connect();
  try {
    const res = await client.query(`
      SELECT 
        id, 
        name, 
        color, 
        avatar, 
        COALESCE(password, '') AS password, 
        is_default AS "isDefault",
        created_at AS "createdAt"
      FROM users 
      ORDER BY created_at ASC, id ASC
    `);

    const users = res.rows.map(u => ({
      id: u.id,
      name: u.name,
      color: u.color,
      avatar: u.avatar,
      isDefault: u.isDefault,
      hasPassword: Boolean(u.password && u.password.trim() !== '')
    }));

    return new Response(JSON.stringify({ users }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleVerifyPassword(body, env, pool, headers) {
  const { userId, password } = body;
  if (!userId) {
    return new Response(JSON.stringify({ success: false, error: 'UserId is required' }), { status: 400, headers });
  }
  if (!password || !password.trim()) {
    return new Response(JSON.stringify({ success: false, error: 'Password is required' }), { status: 400, headers });
  }

  const client = await pool.connect();
  try {
    const res = await client.query(`
      SELECT password FROM users WHERE id = $1
    `, [userId]);

    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ success: false, error: 'User not found' }), { status: 404, headers });
    }

    const storedPassword = res.rows[0].password || '';
    if (!storedPassword) {
      return new Response(JSON.stringify({ success: false, error: 'User has no password configured. Please set a password.' }), { status: 400, headers });
    }

    const inputHash = await hashPassword(password);
    
    // Support legacy plain-text password match if migrated or direct match
    const isMatch = (inputHash === storedPassword) || (password.trim() === storedPassword);

    if (isMatch) {
      // Re-hash if it matched plain text legacy
      if (password.trim() === storedPassword && inputHash !== storedPassword) {
        await client.query(`UPDATE users SET password = $1 WHERE id = $2`, [inputHash, userId]);
      }
      return new Response(JSON.stringify({ success: true }), { status: 200, headers });
    } else {
      return new Response(JSON.stringify({ success: false, error: 'Incorrect password' }), { status: 401, headers });
    }
  } finally {
    client.release();
  }
}

async function handleAddUser(body, env, pool, headers) {
  const { name, color, password } = body;
  if (!name || !name.trim()) {
    return new Response(JSON.stringify({ error: 'Name is required' }), { status: 400, headers });
  }
  if (!password || !password.trim()) {
    return new Response(JSON.stringify({ error: 'Password is required' }), { status: 400, headers });
  }

  const cleanName = name.trim();
  const id = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now().toString(36);
  const avatar = cleanName.charAt(0).toUpperCase();
  const userColor = color || '#3b82f6';
  const hashedPassword = await hashPassword(password);

  const client = await pool.connect();
  try {
    const res = await client.query(`
      INSERT INTO users (id, name, color, avatar, password, is_default)
      VALUES ($1, $2, $3, $4, $5, FALSE)
      RETURNING id, name, color, avatar, is_default AS "isDefault"
    `, [id, cleanName, userColor, avatar, hashedPassword]);

    const createdUser = {
      ...res.rows[0],
      hasPassword: true
    };

    return new Response(JSON.stringify({ user: createdUser }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleSetUserPassword(body, env, pool, headers) {
  const { userId, password } = body;
  if (!userId) {
    return new Response(JSON.stringify({ error: 'UserId is required' }), { status: 400, headers });
  }
  if (!password || !password.trim()) {
    return new Response(JSON.stringify({ error: 'Password is required' }), { status: 400, headers });
  }

  const hashedPassword = await hashPassword(password);

  const client = await pool.connect();
  try {
    await client.query(`
      UPDATE users 
      SET password = $1
      WHERE id = $2
    `, [hashedPassword, userId]);

    return new Response(JSON.stringify({ success: true, userId, hasPassword: true }), { status: 200, headers });
  } finally {
    client.release();
  }
}

async function handleUpdateUser(body, env, pool, headers) {
  const { userId, name, color, password } = body;
  if (!userId) {
    return new Response(JSON.stringify({ error: 'UserId is required' }), { status: 400, headers });
  }

  const updates = [];
  const values = [];
  let paramIdx = 1;

  if (name && name.trim()) {
    const cleanName = name.trim();
    updates.push(`name = $${paramIdx++}`);
    values.push(cleanName);

    updates.push(`avatar = $${paramIdx++}`);
    values.push(cleanName.charAt(0).toUpperCase());
  }

  if (color) {
    updates.push(`color = $${paramIdx++}`);
    values.push(color);
  }

  if (password && password.trim()) {
    const hashedPassword = await hashPassword(password);
    updates.push(`password = $${paramIdx++}`);
    values.push(hashedPassword);
  }

  if (updates.length === 0) {
    return new Response(JSON.stringify({ success: true, message: 'No fields to update' }), { status: 200, headers });
  }

  values.push(userId);
  const query = `
    UPDATE users 
    SET ${updates.join(', ')}
    WHERE id = $${paramIdx}
    RETURNING id, name, color, avatar, is_default AS "isDefault"
  `;

  const client = await pool.connect();
  try {
    const res = await client.query(query, values);
    if (res.rows.length === 0) {
      return new Response(JSON.stringify({ error: 'User not found' }), { status: 404, headers });
    }

    const updatedUser = {
      ...res.rows[0],
      hasPassword: true
    };

    return new Response(JSON.stringify({ success: true, user: updatedUser }), { status: 200, headers });
  } finally {
    client.release();
  }
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const action = url.searchParams.get('action');

  let request = context.request;
  if (request.method === 'GET' && !action) {
    url.searchParams.set('action', 'getUsers');
    request = new Request(url.toString(), context.request);
  }

  return handleOnRequest({ ...context, request }, {
    getActions: {
      getUsers: handleGetUsers,
    },
    postActions: {
      getUsers: handleGetUsers,
      verifyPassword: handleVerifyPassword,
      addUser: handleAddUser,
      setUserPassword: handleSetUserPassword,
      updateUser: handleUpdateUser,
    }
  });
}
