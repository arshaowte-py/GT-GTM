// Workers-KV-shaped wrapper over Cloud Firestore (Firebase), so the app keeps calling env.DASH_KV.get / put / delete / list.
//
// Layout: one document per key in collection `kv` (document id = encodeURIComponent(key)), fields:
//   k    the key as is (for prefix listing)
//   s    the value as text, when it is text and fits in one document (readable in the Firebase console)
//   v    the value as bytes, when it is binary or does not fit (then split into `kv_chunks` documents)
//   n    number of chunks in `kv_chunks` (0 = value is inline in s / v)
//   ver  write id: chunks are `kv_chunks/<id>~<ver>~<i>`, so a reader never mixes two writes
//   meta KV metadata · exp expiry in ms (checked on read, like the Netlify version) · expireAt same as a Timestamp,
//        for an optional Firestore TTL policy that deletes expired keys by itself (see firebase/README.md).
// Firestore caps a document at 1 MiB, so anything over CHUNK bytes is split. Reads are strongly consistent.
import { randomUUID } from 'node:crypto';

export const CHUNK = 900_000;
const toBuf = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8')
  : v instanceof ArrayBuffer ? Buffer.from(v)
  : ArrayBuffer.isView(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength)
  : Buffer.from(String(v), 'utf8'));
const toArrayBuffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const docId = (key) => encodeURIComponent(key).replace(/\./g, '%2E');   // '.' / '..' are not valid ids

export function kvFromFirestore(db, { now = () => Date.now(), collection = 'kv', chunks = 'kv_chunks', Timestamp = null } = {}) {
  const col = db.collection(collection);
  const chunkCol = db.collection(chunks);
  const chunkRefs = (id, d) => Array.from({ length: d.n || 0 }, (_, i) => chunkCol.doc(`${id}~${d.ver}~${i}`));
  const expired = (d) => d.exp && d.exp <= now();

  async function readRaw(key, attempt = 0) {
    const id = docId(key);
    const snap = await col.doc(id).get();
    if (!snap.exists) return null;
    const d = snap.data();
    if (expired(d)) { await del(key).catch(() => {}); return null; }
    let bytes = null;
    if (d.n) {
      const parts = await db.getAll(...chunkRefs(id, d));
      if (parts.some((p) => !p.exists)) return attempt ? null : readRaw(key, 1);   // overwritten while we read: read again once
      bytes = Buffer.concat(parts.map((p) => Buffer.from(p.data().v)));
    }
    return { d, text: d.s ?? null, bytes: bytes ?? (d.v != null ? Buffer.from(d.v) : null) };
  }

  const decode = (r, type) => {
    if (type === 'arrayBuffer') return toArrayBuffer(r.bytes ?? Buffer.from(r.text ?? '', 'utf8'));
    const text = r.text ?? (r.bytes ? r.bytes.toString('utf8') : '');
    if (type === 'json') { try { return JSON.parse(text); } catch { return null; } }
    return text;
  };

  async function del(key) {
    const id = docId(key);
    const ref = col.doc(id);
    const snap = await ref.get();
    const batch = db.batch();
    if (snap.exists) for (const c of chunkRefs(id, snap.data())) batch.delete(c);
    batch.delete(ref);
    await batch.commit();
  }

  return {
    async get(key, opts) {
      const type = typeof opts === 'string' ? opts : opts?.type || 'text';
      const r = await readRaw(key);
      return r ? decode(r, type) : null;
    },
    async getWithMetadata(key, opts) {
      const type = typeof opts === 'string' ? opts : opts?.type || 'text';
      const r = await readRaw(key);
      if (!r) return { value: null, metadata: null };
      const meta = r.d.meta && Object.keys(r.d.meta).length ? r.d.meta : null;
      return { value: decode(r, type), metadata: meta };
    },
    async put(key, value, opts = {}) {
      const id = docId(key);
      const ref = col.doc(id);
      const old = await ref.get();
      const prev = old.exists ? old.data() : null;
      let exp = null;
      if (opts.expirationTtl) exp = now() + Number(opts.expirationTtl) * 1000;
      else if (opts.expiration) exp = Number(opts.expiration) * 1000;
      const doc = { k: key, meta: { ...(opts.metadata || {}) }, exp, expireAt: exp && Timestamp ? Timestamp.fromMillis(exp) : null, s: null, v: null, n: 0, ver: null };
      const bytes = toBuf(value);
      if (typeof value === 'string' && bytes.length <= CHUNK) doc.s = value;
      else if (bytes.length <= CHUNK) doc.v = bytes;
      else {
        doc.ver = randomUUID().slice(0, 8);
        doc.n = Math.ceil(bytes.length / CHUNK);
        // Chunks first (≤ 9 per batch keeps each commit under Firestore's 10 MiB request limit), then the pointer.
        for (let i = 0; i < doc.n; i += 9) {
          const b = db.batch();
          for (let j = i; j < Math.min(i + 9, doc.n); j++) b.set(chunkCol.doc(`${id}~${doc.ver}~${j}`), { v: bytes.subarray(j * CHUNK, (j + 1) * CHUNK) });
          await b.commit();
        }
      }
      await ref.set(doc);
      if (prev?.n) {   // the previous value's chunks
        const b = db.batch(); for (const c of chunkRefs(id, prev)) b.delete(c); await b.commit();
      }
    },
    delete: del,
    // KV-style listing: { keys: [{ name }], list_complete: true } — every match at once, like the Netlify version.
    async list({ prefix = '' } = {}) {
      let q = col.select('k');
      if (prefix) q = q.where('k', '>=', prefix).where('k', '<', prefix + '');
      const snap = await q.get();
      return { keys: snap.docs.map((d) => ({ name: d.get('k') })).filter((k) => k.name != null).sort((a, b) => (a.name < b.name ? -1 : 1)), list_complete: true };
    },
  };
}
