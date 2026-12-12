// Every API call carries a Firebase ID token from phone sign-in (the token's phone must match an active gt_users
// entry), or an STF email session from the admin's email sign-in (the email must be on the gt-admin access list).
import { auth as adminAuth, db, COL } from './db.js';
import { phoneId } from './phone.js';
import { isStfToken, makeStfVerifier } from './stfsession.js';

export function makeRequireUser({ verify, lookup, stf } = {}) {
  const stfVerify = stf || makeStfVerifier();
  const verifyToken = verify || ((t) => adminAuth().verifyIdToken(t, true));
  const findUser = lookup || (async (id) => {
    const snap = await db().collection(COL.gtUsers).doc(id).get();
    return snap.exists ? snap.data() : null;
  });

  return async function requireUser(req, res, next) {
    try {
      const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
      if (!m) return res.status(401).json({ error: 'sign_in_required' });
      // Email sign-in: anyone on the gt-admin list is an admin of this app (the list is the admin list).
      if (isStfToken(m[1])) {
        const s = await stfVerify(m[1]);
        if (!s) return res.status(401).json({ error: 'invalid_token' });
        req.user = { id: 'mail:' + s.email, uid: null, role: 'admin', email: s.email, stfRole: s.role, name: s.name || s.email.split('@')[0], code: '', zones: [], localities: [], targets: {}, calendar: {} };
        return next();
      }
      const tok = await verifyToken(m[1]);
      const id = phoneId(tok.phone_number);
      if (!id) return res.status(403).json({ error: 'phone_sign_in_required' });
      const u = await findUser(id);
      if (!u || u.active === false) return res.status(403).json({ error: 'not_registered' });
      req.user = { id, uid: tok.uid, role: String(u.role || '').trim().toLowerCase() === 'admin' ? 'admin' : 'rep', ...pickUser(u) };
      next();
    } catch (e) {
      res.status(401).json({ error: 'invalid_token' });
    }
  };
}

function pickUser(u) {
  return {
    name: u.name || '',
    code: u.code || '',
    zones: Array.isArray(u.zones) ? u.zones : [],
    localities: Array.isArray(u.localities) ? u.localities : [],
    targets: u.targets || {},
    calendar: u.calendar && typeof u.calendar === 'object' ? u.calendar : {},
  };
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'admin_only' });
  next();
}
