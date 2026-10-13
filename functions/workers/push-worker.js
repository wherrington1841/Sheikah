import { getDbClient } from '../db-client.js';
import { sendDailyDigestReminders, sendDueTimeAlerts, sendFlexibleTaskReminders, sendWorkerErrorNotification } from '../push-api.js';

function formatLogArg(arg) {
  if (arg instanceof Error) return arg.stack || arg.message;
  if (typeof arg === 'object' && arg !== null) {
    try { return JSON.stringify(arg); } catch (_) { return String(arg); }
  }
  return String(arg);
}

export default {
  async scheduled(event, env, ctx) {
    const startTime = Date.now();
    const isManualPush = event.cron === 'manual' || event.cron === 'force-push';
    const triggerType = isManualPush ? 'Manual' : `Scheduled (${event.cron || 'cron'})`;

    if (!env.DATABASE_URL && !env.SUPABASE_URL) {
      console.error('[Push Worker] Execution halted: Database connection URL not set.');
      return;
    }

    const timezoneOffset = parseInt(env.TIMEZONE_OFFSET || '360', 10);
    const offsetMs = timezoneOffset * 60 * 1000;
    const localNow = new Date(Date.now() - offsetMs);
    const localTimeStr = localNow.toISOString().replace('T', ' ').substring(0, 19);

    console.log(`[Push Worker] Starting run | Trigger: ${triggerType} | Local Time: ${localTimeStr} (UTC offset: -${timezoneOffset}m)`);

    const client = getDbClient(env);
    try {
      console.log('[Push Worker] Checking due time alerts...');
      await sendDueTimeAlerts(env, client, localNow);

      console.log('[Push Worker] Checking daily digest reminders...');
      await sendDailyDigestReminders(env, client, localNow, isManualPush);

      console.log('[Push Worker] Checking flexible task reminders...');
      await sendFlexibleTaskReminders(env, client, localNow, isManualPush);

      const durationMs = Date.now() - startTime;
      console.log(`[Push Worker] Completed run successfully in ${durationMs}ms.`);
    } catch (err) {
      console.error('[Push Worker] Execution failed:', err);
      await sendWorkerErrorNotification(env, client, 'Push Worker', err);
    }
  },

  async fetch(request, env, ctx) {
    let logOutput = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args) => { logOutput.push(args.map(formatLogArg).join(' ')); originalLog(...args); };
    console.error = (...args) => { logOutput.push('[ERROR] ' + args.map(formatLogArg).join(' ')); originalError(...args); };

    try {
      const url = new URL(request.url);
      const isManual = url.pathname.includes('/manual') || 
                       url.pathname.includes('/force') || 
                       url.pathname.includes('/test') || 
                       url.searchParams.has('manual') || 
                       url.searchParams.has('force') || 
                       url.searchParams.has('test');
      const dummyEvent = {
        cron: isManual ? 'manual' : '*/5 * * * *',
        scheduledTime: Date.now()
      };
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
