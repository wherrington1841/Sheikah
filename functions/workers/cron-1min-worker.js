export default {
  async scheduled(event, env, ctx) {
    console.log('[Cron 1Min] Executing 1-minute tasks...');
    try {
      const response = await env.FORTNITE_WORKER.fetch('http://internal/scheduled');
      const data = await response.json();
      console.log('[Cron 1Min] Fortnite worker response:', data);
    } catch (err) {
      console.error('[Cron 1Min] Error calling Fortnite worker:', err);
    }
  },

  async fetch(request, env, ctx) {
    const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
    await this.scheduled(dummyEvent, env, ctx);
    return new Response(JSON.stringify({ success: true, message: '1min cron triggered manually' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
