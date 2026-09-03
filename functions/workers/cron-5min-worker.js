export default {
  async scheduled(event, env, ctx) {
    console.log('[Cron 5Min] Executing 5-minute tasks...');

    const results = await Promise.allSettled([
      env.PUSH_WORKER.fetch('http://internal/scheduled')
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Push worker response:', data)),
      env.STREMIO_WORKER.fetch('http://internal/scheduled')
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Stremio worker response:', data))
    ]);

    results.forEach((res, i) => {
      if (res.status === 'rejected') {
        const target = i === 0 ? 'Push' : 'Stremio';
        console.error(`[Cron 5Min] Error calling ${target} worker:`, res.reason);
      }
    });
  },

  async fetch(request, env, ctx) {
    const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
    await this.scheduled(dummyEvent, env, ctx);
    return new Response(JSON.stringify({ success: true, message: '5min cron triggered manually' }), {
      headers: { 'Content-Type': 'application/json' }
    });
  }
};
