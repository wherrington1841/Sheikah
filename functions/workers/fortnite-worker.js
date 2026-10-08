import { getDbClient } from '../db-client.js';
import { syncFortniteStats, checkFortniteMatchCountChanged } from '../fortnite-utils.js';
import { sendWorkerErrorNotification } from '../push-api.js';

export default {
  async scheduled(event, env, ctx) {
    const startTime = Date.now();
    const isManual = event.cron === 'manual';
    const triggerType = isManual ? 'Manual' : `Scheduled (${event.cron || 'cron'})`;

    if (!env.DATABASE_URL && !env.SUPABASE_URL) {
      console.error('[Fortnite Worker] Execution halted: Database connection URL not set.');
      return;
    }

    console.log(`[Fortnite Worker] Starting run | Trigger: ${triggerType}`);

    const isMatchCountChanged = await checkFortniteMatchCountChanged(env);
    if (!isMatchCountChanged && !isManual) {
      console.log('[Fortnite Worker] Skipping Fortnite sync: match count unchanged.');
      return;
    }

    console.log('[Fortnite Worker] Syncing Fortnite stats...');
    const client = getDbClient(env);
    try {
      await syncFortniteStats(env, client);
      const durationMs = Date.now() - startTime;
      console.log(`[Fortnite Worker] Fortnite stats sync complete in ${durationMs}ms.`);
    } catch (err) {
      console.error(`[Fortnite Worker] Execution failed: ${err.message}`, err);
      await sendWorkerErrorNotification(env, client, 'Fortnite Worker', err);
    }
  },

  async fetch(request, env, ctx) {
    let logOutput = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => { logOutput.push(args.join(' ')); originalLog(...args); };
    console.error = (...args) => { logOutput.push('[ERROR] ' + args.join(' ')); originalError(...args); };

    try {
      const dummyEvent = { cron: 'manual', scheduledTime: Date.now() };
      await this.scheduled(dummyEvent, env, ctx);
      return new Response(JSON.stringify({ success: true, logs: logOutput }), {
        headers: { 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ success: false, error: err.message, logs: logOutput }), { status: 500 });
    } finally {
      console.log = originalLog;
      console.error = originalError;
    }
  }
};
