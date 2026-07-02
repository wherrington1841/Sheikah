export async function onRequest(context) {
  const { request, env } = context;

  const clientId = env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return new Response(JSON.stringify({ error: 'Missing GOOGLE_CLIENT_ID environment variable' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      }
    });
  }

  // Determine redirect URI back to the same host/port
  const url = new URL(request.url);
  const redirectUri = `${url.origin}/google-oauth-callback`;

  // Google OAuth 2.0 authorization endpoint
  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  googleAuthUrl.searchParams.set('client_id', clientId);
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
  googleAuthUrl.searchParams.set('response_type', 'code');
  // We need calendar, drive, and youtube scopes to read/write calendars, manage files, and fetch liked videos
  googleAuthUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/youtube.readonly');
  // Request offline access to receive a refresh token
  googleAuthUrl.searchParams.set('access_type', 'offline');
  // Force consent screen to guarantee we get a refresh token every time they authenticate
  googleAuthUrl.searchParams.set('prompt', 'consent select_account');
  
  // Forward state parameter if present to preserve location after auth flow
  const state = url.searchParams.get('state');
  if (state) {
    googleAuthUrl.searchParams.set('state', state);
  }
 
  return Response.redirect(googleAuthUrl.toString(), 302);
}
