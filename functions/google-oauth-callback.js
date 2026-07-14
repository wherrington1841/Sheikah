import pg from 'pg';
const { Client } = pg;

function getClient(env) {
  return new Client({
    connectionString: env.DATABASE_URL
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  const stateParam = url.searchParams.get('state') || '';
  const [stateVal, clientOriginVal] = stateParam.split('|');
  const clientOrigin = clientOriginVal || url.origin;
  
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  
  let targetPath = '/calendar/manage';
  if (stateVal === 'journal') {
    targetPath = '/journal';
  } else if (stateVal === 'control') {
    targetPath = '/control';
  }

  if (error) {
    return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=${encodeURIComponent(error)}`, 302);
  }

  if (!code) {
    return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=missing_code`, 302);
  }

  if (!clientId || !clientSecret) {
    return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=missing_env_credentials`, 302);
  }

  const redirectUri = `${url.origin}/google-oauth-callback`;

  let dbClient;
  let pool;
  try {
    // Exchange auth code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=${encodeURIComponent('Token exchange failed: ' + errorText)}`, 302);
    }

    const tokenData = await tokenResponse.json();
    const refreshToken = tokenData.refresh_token;

    if (!refreshToken) {
      // Sometimes if prompt=consent is not fully executed or token already exists Google might not return a refresh token.
      // We can try to see if one already exists in the database.
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => {}
        })
      };
      const client = await pool.connect();
      try {
        const checkRes = await client.query("SELECT refresh_token FROM google_oauth_tokens WHERE id = 'default'");
        if (checkRes.rows.length > 0) {
          // We already have a refresh token, we can just succeed!
          return Response.redirect(`${clientOrigin}${targetPath}?oauth=success`, 302);
        }
      } finally {
        client.release();
      }
      return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=missing_refresh_token_force_consent`, 302);
    }

    // Save refresh token in database
    if (!dbClient) {
      dbClient = getClient(env);
      await dbClient.connect();
      pool = {
        connect: async () => ({
          query: (sql, params) => dbClient.query(sql, params),
          release: () => {}
        })
      };
    }
    const client = await pool.connect();
    try {
      await client.query(`
        INSERT INTO google_oauth_tokens (id, refresh_token)
        VALUES ('default', $1)
        ON CONFLICT (id) DO UPDATE SET
          refresh_token = EXCLUDED.refresh_token,
          created_at = CURRENT_TIMESTAMP
      `, [refreshToken]);
    } finally {
      client.release();
    }

    return Response.redirect(`${clientOrigin}${targetPath}?oauth=success`, 302);
  } catch (err) {
    console.error('OAuth callback error:', err);
    return Response.redirect(`${clientOrigin}${targetPath}?oauth=error&details=${encodeURIComponent(err.message)}`, 302);
  } finally {
    if (dbClient) {
      await dbClient.end().catch(() => {});
    }
  }
}
