export default {
  async scheduled(event, env, ctx) {
    console.log('[Cron 6Hr] Executing 6-hour tasks...');
    try {
      const response = await env.PLAID_WORKER.fetch('http://internal/scheduled');
      const data = await response.json();
      console.log('[Cron 6Hr] Plaid worker response:', data);
    } catch (err) {
      console.error('[Cron 6Hr] Error calling Plaid worker:', err);
    }
  },

  async fetch(request, env, ctx) {
    const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
    await this.scheduled(dummyEvent, env, ctx);
    return new Response(JSON.stringify({ success: true, message: '6-hour cron triggered manually' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
