// Every API call carries a Firebase ID token from phone sign-in.
// The token's phone number must match an active gt_users entry.
import { auth as adminAuth, db, COL } from './db.js';
import { phoneId } from './phone.js';

export function makeRequireUser({ verify, lookup } = {}) {
  const verifyToken = verify || ((t) => adminAuth().verifyIdToken(t, true));
  const findUser = lookup || (async (id) => {
    const snap = await db().collection(COL.gtUsers).doc(id).get();
    return snap.exists ? snap.data() : null;
  });

  return async function requireUser(req, res, next) {
    try {
      const m = /^Bearer (.+)$/.exec(req.get('authorization') || '');
      if (!m) return res.status(401).json({ error: 'sign_in_required' });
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
