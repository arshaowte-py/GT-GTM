// Firestore reads and writes for the GT app. Everything else is pure and tested without Firestore.
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { db, app, COL } from './db.js';
import { kvFromFirestore } from './firestore-kv.js';
import { mergeSession } from './sessions.js';

const FIELDS = ['segment', 'org_name', 'name', 'address', 'city', 'area', 'zone', 'lat', 'lng', 'phones', 'dnc', 'status', 'branches', 'web', 'enriched_at', 'site_searched_at', 'wa_optin'];
const CACHE_MS = 5 * 60 * 1000;
// Sheet imports stored lat/lng as text. Read them as numbers so maps, routes and check-in distances work.
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').trim()); return Number.isFinite(n) ? n : null; };
export const fixContact = (d) => ({ ...d, lat: num(d.lat), lng: num(d.lng),
  ...(Array.isArray(d.branches) ? { branches: d.branches.map((b) => ({ ...b, lat: num(b?.lat), lng: num(b?.lng) })) } : {}) });
let cache = null;

const bucket = () => (process.env.GT_PROOF_BUCKET ? getStorage(app()).bucket(process.env.GT_PROOF_BUCKET) : getStorage(app()).bucket());

export function makeStore() {
  return {
    // The dashboard's KV (default database, collection `kv`): Source keys and monthly usage are shared with it.
    labEnv: () => ({ DASH_KV: kvFromFirestore(getFirestore(app())) }),

    async contacts({ fresh = false } = {}) {
      if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
      const snap = await db().collection(COL.contacts).select(...FIELDS).get();
      const rows = snap.docs.map((d) => fixContact({ id: d.id, ...d.data() }));
      cache = { at: Date.now(), rows };
      return rows;
    },
    dropCache() { cache = null; },

    async contact(id) {
      const s = await db().collection(COL.contacts).doc(id).get();
      return s.exists ? fixContact({ id: s.id, ...s.data() }) : null;
    },

    async visitsSince(day) {
      const s = await db().collection(COL.gtVisits).where('day', '>=', day).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async visitsOn(day) {
      const s = await db().collection(COL.gtVisits).where('day', '==', day).get();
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

    // Day plans: gt_beats/{repId}_{day}
    async plan(repId, day) {
      const s = await db().collection(COL.gtBeats).doc(`${repId}_${day}`).get();
      return s.exists ? s.data() : null;
    },
    async savePlan(plan) { await db().collection(COL.gtBeats).doc(`${plan.repId}_${plan.day}`).set(plan); },
    async plansOn(day) {
      const s = await db().collection(COL.gtBeats).where('day', '==', day).get();
      return s.docs.map((d) => d.data());
    },

    // Proof photos in Cloud Storage (default bucket, or GT_PROOF_BUCKET). Private: admins read them through the API.
    async savePhoto(path, buf) {
      await bucket().file(path).save(buf, { contentType: 'image/jpeg', resumable: false, metadata: { cacheControl: 'private, max-age=0' } });
    },
    async photo(path) {
      const f = bucket().file(path);
      const [ok] = await f.exists();
      return ok ? (await f.download())[0] : null;
    },
    async visit(id) {
      const s = await db().collection(COL.gtVisits).doc(id).get();
      return s.exists ? { id: s.id, ...s.data() } : null;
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

    async createInvite(inv) { await db().collection(COL.gtSends).doc(inv.id).set({ ...inv, created_at: FieldValue.serverTimestamp() }); },
    async getInvite(id) { const s = await db().collection(COL.gtSends).doc(id).get(); return s.exists ? s.data() : null; },
    // Count the tap, and keep when this link was first and last opened.
    async logInviteClick(id, kind) {
      const ref = db().collection(COL.gtSends).doc(id), at = new Date().toISOString();
      await db().runTransaction(async (t) => {
        const d = (await t.get(ref)).data() || {};
        t.set(ref, { clicks: { [kind]: FieldValue.increment(1) }, last: { [kind]: at }, ...(d.first?.[kind] ? {} : { first: { [kind]: at } }), last_click_at: FieldValue.serverTimestamp() }, { merge: true });
      });
    },
    async invitesSince(day) { const s = await db().collection(COL.gtSends).where('day', '>=', day).get(); return s.docs.map((d) => d.data()); },
    async saveInstalls(rows) {
      for (let i = 0; i < rows.length; i += 400) {
        const b = db().batch();
        for (const r of rows.slice(i, i + 400)) b.set(db().collection(COL.gtInstalls).doc(`${r.code}_${r.day}`), { ...r, updated_at: FieldValue.serverTimestamp() });
        await b.commit();
      }
    },
    async installsSince(day) { const s = await db().collection(COL.gtInstalls).where('day', '>=', day).get(); return s.docs.map((d) => d.data()); },
    async setting(name) { const s = await db().collection(COL.gtSettings).doc(name).get(); return s.exists ? s.data() : null; },
    async saveSetting(name, data) { await db().collection(COL.gtSettings).doc(name).set(data, { merge: true }); },
    async invitesByRep(repId) { const s = await db().collection(COL.gtSends).where('repId', '==', repId).get(); return s.docs.map((d) => d.data()); },
    async invitesAll() { const s = await db().collection(COL.gtSends).orderBy('at', 'desc').limit(500).get(); return s.docs.map((d) => d.data()); },

    // Source Lab enrichment: add what a clinic's website or a search turned up. Never removes or overwrites a number.
    async enrichContact(id, { mobiles = [], emails = [], whatsapp = [], web = '', source, at, field, reached }) {
      const ref = db().collection(COL.contacts).doc(id);
      const patch = { [field]: at, updated_at: FieldValue.serverTimestamp() };
      if (mobiles.length) patch.phones = FieldValue.arrayUnion(...mobiles.map((n) => ({ number: n, type: 'mobile', verified: false, source })));
      if (emails.length) patch.emails = FieldValue.arrayUnion(...emails);
      if (whatsapp.length) patch.whatsapp = FieldValue.arrayUnion(...whatsapp);
      if (web) { patch.web = web; patch.web_source = source; }
      if (reached === false) patch.web_unreachable_at = at;
      if (mobiles.length) patch.sources = FieldValue.arrayUnion(`${source}#${at.slice(0, 10)}`);
      await ref.set(patch, { merge: true });
    },
    async saveRun(log) { await db().collection(COL.runs).doc(log.runId).set(log); },

    // App heartbeats: one record per rep per day, merged in a transaction so two pings never lose each other.
    async ping(repId, day, ping, at) {
      const ref = db().collection(COL.gtSessions).doc(`${repId}_${day}`);
      return db().runTransaction(async (t) => {
        const prev = (await t.get(ref)).data() || null;
        const next = mergeSession(prev, ping, { repId, day, at });
        t.set(ref, next);
        return next;
      });
    },
    async sessionsOn(day) { const s = await db().collection(COL.gtSessions).where('day', '==', day).get(); return s.docs.map((d) => d.data()); },

    async runs(limit = 300) {
      const s = await db().collection(COL.runs).orderBy('at', 'desc').limit(limit).get();
      return s.docs.map((d) => d.data());
    },
  };
}
