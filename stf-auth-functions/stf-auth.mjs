// Firebase (Functions v2): exported as `stfAuth`, hosting rewrites /api/auth/** to it.
// Copied to functions/stf-auth.mjs by inject.py; add to functions/index.js:  export { stfAuth } from './stf-auth.mjs';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { handle, configFromEnv, makeMailer, requireUser } from './stf-core/otp-core.mjs';

const SESSION = defineSecret('STF_SESSION_SECRET');
const RELAY_KEY = defineSecret('STF_MAIL_RELAY_KEY');

if (!getApps().length) initializeApp();

export function firestoreStorage(portalId) {
  const col = getFirestore().collection(`stf_auth_${portalId}`);
  const id = (k) => k.replace(/[/:]/g, '_');
  return {
    get: async (k) => { const d = await col.doc(id(k)).get(); return d.exists ? d.data().v : null; },
    set: (k, v) => col.doc(id(k)).set({ v, at: Date.now() }),
    del: (k) => col.doc(id(k)).delete(),
  };
}

function envAll() {
  return { ...process.env, STF_SESSION_SECRET: SESSION.value(), STF_MAIL_RELAY_KEY: RELAY_KEY.value() };
}

export const stfAuth = onRequest({ region: 'asia-south1', secrets: [SESSION, RELAY_KEY], cors: false }, async (req, res) => {
  const e = envAll();
  const cfg = configFromEnv(e);
  if (!cfg.portalUrl) cfg.portalUrl = `https://${req.get('x-forwarded-host') || req.get('host')}`;
  const action = req.path.split('/').filter(Boolean).pop();
  const out = await handle(
    { method: req.method, action, query: req.query || {}, body: req.body || {}, headers: req.headers },
    { storage: firestoreStorage(cfg.portalId), mailer: makeMailer(e), config: cfg },
  );
  res.status(out.status).set({ ...out.headers, 'cache-control': 'no-store' }).send(out.body);
});

// For a portal's OWN Firebase functions (declare SESSION in their secrets too):
//   const user = await guard(req, 'member'); if (!user) return res.status(401).json({ error: 'signed_out' });
export async function guard(req, minRole = 'member') {
  const cfg = configFromEnv(envAll());
  return requireUser(req.headers, { storage: firestoreStorage(cfg.portalId), config: cfg }, minRole);
}
