export default {
  async scheduled(event, env, ctx) {
    console.log('[Cron 5Min] Executing 5-minute tasks...');
    const isManual = event.cron === 'manual' || event.isManual === true;
    const pushUrl = isManual ? 'http://internal/scheduled?manual=true' : 'http://internal/scheduled';

    const targets = ['Push', 'Stremio', 'Steam', 'Nintendo'];
    const results = await Promise.allSettled([
      env.PUSH_WORKER.fetch(pushUrl)
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Push worker response:', data)),
      env.STREMIO_WORKER.fetch('http://internal/scheduled')
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Stremio worker response:', data)),
      env.STEAM_WORKER ? env.STEAM_WORKER.fetch('http://internal/scheduled')
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Steam worker response:', data)) : Promise.resolve(),
      env.NINTENDO_WORKER ? env.NINTENDO_WORKER.fetch('http://internal/scheduled')
        .then(res => res.json())
        .then(data => console.log('[Cron 5Min] Nintendo worker response:', data)) : Promise.resolve()
    ]);

    results.forEach((res, i) => {
      if (res.status === 'rejected') {
        console.error(`[Cron 5Min] Error calling ${targets[i]} worker:`, res.reason);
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
