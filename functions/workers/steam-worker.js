import { getDbClient } from '../db-client.js';
import { syncSteamHistory, syncSteamOwnedGames, syncSteamWishlist } from '../steam-api.js';
import { sendWorkerErrorNotification } from '../push-api.js';

function formatLogArg(arg) {
  if (arg instanceof Error) return arg.stack || arg.message;
  if (typeof arg === 'object' && arg !== null) {
    try {
      return JSON.stringify(arg);
    } catch (_) {
      return String(arg);
    }
  }
  return String(arg);
}

export default {
  async scheduled(event, env, ctx) {
    const startTime = Date.now();
    const isManual = event.cron === 'manual';
    const triggerType = isManual ? 'Manual' : `Scheduled (${event.cron || 'cron'})`;

    if (!env.DATABASE_URL && !env.SUPABASE_URL) {
      console.error('[Steam Worker] Execution halted: Database connection URL not set.');
      return;
    }

    console.log(`[Steam Worker] Starting run | Trigger: ${triggerType}`);
    console.log('[Steam Worker] Syncing Steam gameplay history...');
    const client = getDbClient(env);
    try {
      await syncSteamHistory(env, client);
      await syncSteamOwnedGames(env, client, { force: isManual });
      await syncSteamWishlist(env, client, { force: isManual });
      const durationMs = Date.now() - startTime;
      console.log(`[Steam Worker] Completed run successfully in ${durationMs}ms.`);
    } catch (err) {
      console.error('[Steam Worker] Execution failed:', err);
      await sendWorkerErrorNotification(env, client, 'Steam Worker', err);
    }
  },

  async fetch(request, env, ctx) {
    let logOutput = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => { logOutput.push(args.map(formatLogArg).join(' ')); originalLog(...args); };
    console.error = (...args) => { logOutput.push('[ERROR] ' + args.map(formatLogArg).join(' ')); originalError(...args); };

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
