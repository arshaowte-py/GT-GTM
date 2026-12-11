// Firestore reads and writes for the GT app. Everything else is pure and tested without Firestore.
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { db, app, COL } from './db.js';
import { kvFromFirestore } from './firestore-kv.js';

const FIELDS = ['segment', 'org_name', 'name', 'address', 'city', 'area', 'zone', 'lat', 'lng', 'phones', 'dnc', 'status', 'branches'];
const CACHE_MS = 5 * 60 * 1000;
let cache = null;

export function makeStore() {
  return {
    // The dashboard's KV (default database, collection `kv`): Source keys and monthly usage are shared with it.
    labEnv: () => ({ DASH_KV: kvFromFirestore(getFirestore(app())) }),

    async contacts({ fresh = false } = {}) {
      if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
      const snap = await db().collection(COL.contacts).select(...FIELDS).get();
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      cache = { at: Date.now(), rows };
      return rows;
    },
    dropCache() { cache = null; },

    async contact(id) {
      const s = await db().collection(COL.contacts).doc(id).get();
      return s.exists ? { id: s.id, ...s.data() } : null;
    },

    async visitsSince(day) {
      const s = await db().collection(COL.gtVisits).where('day', '>=', day).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async visitsByRep(repId) {
      const s = await db().collection(COL.gtVisits).where('repId', '==', repId).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async saveVisit(contactId, id, touchpoint, log) {
      const b = db().batch();
      b.set(db().collection(COL.contacts).doc(contactId).collection('touchpoints').doc(id), { ...touchpoint, created_at: FieldValue.serverTimestamp() });
      b.set(db().collection(COL.contacts).doc(contactId), { updated_at: FieldValue.serverTimestamp() }, { merge: true });
      b.set(db().collection(COL.gtVisits).doc(id), log);
      await b.commit();
    },

    async reps() {
      const s = await db().collection(COL.gtUsers).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async saveRep(id, data) {
      await db().collection(COL.gtUsers).doc(id).set({ ...data, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    },

    // Only counts opens for codes that belong to a rep, so the link can't be used to fill the collection.
    async logInviteOpen(code, platform) {
      const rep = await db().collection(COL.gtUsers).where('code', '==', code).limit(1).get();
      if (rep.empty) return;
      const day = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
      await db().collection(COL.gtInvites).doc(code).set({ total: FieldValue.increment(1), [platform]: FieldValue.increment(1), days: { [day]: FieldValue.increment(1) }, last_at: FieldValue.serverTimestamp() }, { merge: true });
    },
    async inviteStats(code) {
      const s = await db().collection(COL.gtInvites).doc(code).get();
      return s.exists ? s.data() : null;
    },

    async runs(limit = 300) {
      const s = await db().collection(COL.runs).orderBy('at', 'desc').limit(limit).get();
      return s.docs.map((d) => d.data());
    },
  };
}
