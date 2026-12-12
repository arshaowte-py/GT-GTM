// Cloud Functions entry for codebase `gt` (asia-south1). Hosting sends /api/** here (firebase.json).
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { runAutoPlan } from './src/autoplan.js';
import { createApp } from './src/app.js';
import { makeStore } from './src/store.js';
import { makeRequireUser } from './src/auth.js';

// Checks admin email sign-in sessions (issued by codebase stf-auth-gt). Set by scripts/stf-email-setup.sh.
const STF_SESSION_SECRET = defineSecret('STF_SESSION_SECRET');
const store = makeStore();
const app = createApp({ store, requireUser: makeRequireUser() });

export const gtApi = onRequest(
  { region: 'asia-south1', memory: '512MiB', timeoutSeconds: 60, concurrency: 40, maxInstances: 5, invoker: 'public', secrets: [STF_SESSION_SECRET] },
  app,
);

// 07:00 IST: plan today for every rep without a plan, from their weekly calendar. Only when an admin turned it on
// (Beat plans → Every morning). Reps who already started or were assigned a plan are left alone.
export const gtAutoPlan = onSchedule({ schedule: '0 7 * * *', timeZone: 'Asia/Kolkata', region: 'asia-south1', memory: '512MiB', timeoutSeconds: 300 }, async () => {
  const s = await store.setting('autoplan');
  if (!s?.enabled) return;
  const at = new Date().toISOString(), day = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const since = new Date(Date.now() + 5.5 * 3600000 - 60 * 86400000).toISOString().slice(0, 10);
  const out = await runAutoPlan(store, { day, at, by: 'Auto-plan, every morning', since });
  await store.saveSetting('autoplan', { lastRun: { at, day, assigned: out.plans.length, results: out.results.map(({ repId, ...r }) => r) } });
});
