export default {
  async scheduled(event, env, ctx) {
    console.log('[Cron Hourly] Executing hourly tasks...');
    try {
      const response = await env.SPOTIFY_WORKER.fetch('http://internal/scheduled');
      const data = await response.json();
      console.log('[Cron Hourly] Spotify worker response:', data);
    } catch (err) {
      console.error('[Cron Hourly] Error calling Spotify worker:', err);
    }
  },

  async fetch(request, env, ctx) {
    const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
    await this.scheduled(dummyEvent, env, ctx);
    return new Response(JSON.stringify({ success: true, message: 'Hourly cron triggered manually' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
