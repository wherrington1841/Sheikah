function base64url(source) {
  const binary = String.fromCharCode(...new Uint8Array(source));
  return btoa(binary)
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function stringToBase64url(str) {
  const encoder = new TextEncoder();
  return base64url(encoder.encode(str));
}

// Convert a PEM private key string to a CryptoKey
async function importPrivateKey(pem) {
  const pemHeader = "-----BEGIN PRIVATE KEY-----";
  const pemFooter = "-----END PRIVATE KEY-----";
  const pemContents = pem
    .replace(pemHeader, "")
    .replace(pemFooter, "")
    .replace(/\s/g, "");
  
  const binaryDerString = atob(pemContents);
  const binaryDer = new Uint8Array(binaryDerString.length);
  for (let i = 0; i < binaryDerString.length; i++) {
    binaryDer[i] = binaryDerString.charCodeAt(i);
  }

  return crypto.subtle.importKey(
    "pkcs8",
    binaryDer.buffer,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );
}

export async function getGoogleAccessToken(privateKeyPem, clientEmail, scopes) {
  const header = {
    alg: "RS256",
    typ: "JWT",
  };

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: clientEmail,
    scope: scopes.join(" "),
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };

  const encodedHeader = stringToBase64url(JSON.stringify(header));
  const encodedPayload = stringToBase64url(JSON.stringify(payload));
  const message = `${encodedHeader}.${encodedPayload}`;

  const privateKey = await importPrivateKey(privateKeyPem);
  
  const encoder = new TextEncoder();
  const signatureBytes = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    encoder.encode(message)
  );

  const encodedSignature = base64url(signatureBytes);
  const jwt = `${message}.${encodedSignature}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to get Google access token: ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  return data.access_token;
}

export async function getUserAccessToken(env, pool) {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET environment variables.');
  }

  const client = await pool.connect();
  let refreshToken;
  try {
    const res = await client.query("SELECT refresh_token FROM google_oauth_tokens WHERE id = 'default'");
    if (res.rows.length === 0) {
      throw new Error('Google OAuth is not connected. Please connect your Google account.');
    }
    refreshToken = res.rows[0].refresh_token;
  } finally {
    client.release();
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Failed to refresh Google access token: ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  return data.access_token;
}

export async function checkOAuthStatus(pool) {
  const client = await pool.connect();
  try {
    const result = await client.query("SELECT created_at FROM google_oauth_tokens WHERE id = 'default'");
    const connected = result.rows.length > 0;
    return { connected, createdAt: connected ? result.rows[0].created_at : null };
  } finally {
    client.release();
  }
}

export async function disconnectOAuth(pool) {
  const client = await pool.connect();
  try {
    await client.query("DELETE FROM google_oauth_tokens WHERE id = 'default'");
    return { success: true };
  } finally {
    client.release();
  }
}

