// Email (OTP) sign-in sessions for the admin, issued by the STF OTP login (codebase stf-auth-gt, portal gt-admin).
// gtApi accepts them next to Firebase phone sign-in. Checked on every call against the portal's access list in
// Firestore (default database, collection stf_auth_gt-admin), so removing someone cuts their access at once.
import { getFirestore } from 'firebase-admin/firestore';
import { app } from './db.js';
import { requireUser } from './stf-core/otp-core.mjs';

export const STF_PORTAL_ID = 'gt-admin';
/** STF tokens are body.signature (one dot); Firebase ID tokens are JWTs (two dots). */
export const isStfToken = (t) => typeof t === 'string' && t.split('.').length === 2;

export function firestoreStorage(portalId = STF_PORTAL_ID, db = () => getFirestore(app())) {
  const col = () => db().collection(`stf_auth_${portalId}`);
  const id = (k) => k.replace(/[/:]/g, '_');
  return {
    get: async (k) => { const d = await col().doc(id(k)).get(); return d.exists ? d.data().v : null; },
    set: (k, v) => col().doc(id(k)).set({ v, at: Date.now() }),
    del: (k) => col().doc(id(k)).delete(),
  };
}

/** (token) → { email, role, name } or null. secret() is read per call (Secret Manager env at runtime). */
export function makeStfVerifier({ storage = firestoreStorage(), secret = () => process.env.STF_SESSION_SECRET || '' } = {}) {
  return async (token) => {
    const s = secret();
    if (!s || s.length < 32) return null;
    return requireUser({ authorization: 'Bearer ' + token }, { storage, config: { portalId: STF_PORTAL_ID, sessionSecret: s } }, 'member');
  };
}
