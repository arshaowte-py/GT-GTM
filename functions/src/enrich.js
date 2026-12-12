// Source Lab enrichment (GT-GTM Phase 2). Fills gaps on contacts the DB already has:
//  - "website": read a clinic's own website (home, contact, about) for mobiles, emails and WhatsApp numbers.
//  - "findsite": for a clinic with no website, one SerpAPI Google search for its own site (directories are skipped).
// Only business contact details a clinic publishes itself. DNC contacts are never touched; new numbers are
// added unverified, with the source, so callers can tell them apart.
import { normPhone } from './sourcelab.js';
import { placeOf, mobilesOf } from './beat.js';
import { segOf } from './leadmodel.js';

export const RECHECK_DAYS = 30;
const CLINIC_SEGS = ['physio_org', 'physio_network'];
const PAGE_BYTES = 400_000;
// Sites that list many businesses: never taken as a clinic's own website.
export const DIRECTORY_HOSTS = ['justdial.com', 'practo.com', 'lybrate.com', 'facebook.com', 'instagram.com', 'linkedin.com', 'youtube.com', 'google.com',
  'sulekha.com', 'indiamart.com', 'twitter.com', 'x.com', 'wikipedia.org', 'credihealth.com', 'quikr.com', 'tripadvisor.com', 'zomato.com', 'magicpin.in',
  'healthfrog.in', 'medindia.net', 'docprime.com', 'clinicspots.com', 'ziffytech.com', 'vaidam.com', 'apollo247.com', 'mfine.co', 'bajajfinservhealth.in', 'asklaila.com'];
const hostOf = (u) => { try { return new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
export const isDirectory = (u) => { const h = hostOf(u); return !h || DIRECTORY_HOSTS.some((d) => h === d || h.endsWith('.' + d)); };

const JUNK_EMAIL = /(example\.|sentry|wixpress|domain\.com|email\.com|yourname|@2x|\.(png|jpe?g|gif|svg|webp)$)/i;
/** Mobiles, landlines, emails and WhatsApp numbers on one page. Numbers come back normalised (+91…). */
export function extractContacts(html) {
  const raw = String(html || '');
  const text = raw.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ');
  const out = { mobiles: new Set(), landlines: new Set(), emails: new Set(), whatsapp: new Set() };
  const addPhone = (p, wa = false) => { const n = normPhone(p); if (!n) return; (n.type === 'mobile' ? out.mobiles : out.landlines).add(n.number); if (wa && n.type === 'mobile') out.whatsapp.add(n.number); };
  for (const m of raw.matchAll(/(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{10,13})/gi)) addPhone(m[1], true);
  for (const m of raw.matchAll(/href=["']tel:([^"']+)["']/gi)) addPhone(decodeURIComponent(m[1]));
  for (const m of text.matchAll(/(?:\+|00)?(?:91[\s-]?)?0?[6-9]\d{4}[\s-]?\d{5}\b/g)) addPhone(m[0]);
  for (const m of text.matchAll(/\b0?20[\s-]?\d{4}[\s-]?\d{4}\b/g)) addPhone(m[0]); // Pune landlines
  for (const m of (raw.match(/mailto:([^"'?\s>]+)/gi) || []).concat(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])) {
    const e = m.replace(/^mailto:/i, '').trim().toLowerCase();
    if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e) && !JUNK_EMAIL.test(e)) out.emails.add(e);
  }
  return { mobiles: [...out.mobiles], landlines: [...out.landlines], emails: [...out.emails].slice(0, 5), whatsapp: [...out.whatsapp] };
}
/** Same-site links worth a second look (contact, about). */
export function contactLinks(html, base) {
  const b = hostOf(base), out = new Set();
  for (const m of String(html || '').matchAll(/href=["']([^"'#]+)["']/gi)) {
    if (!/contact|about|reach|locat|branch/i.test(m[1])) continue;
    try { const u = new URL(m[1], base); if (hostOf(u.href) === b && /^https?:$/.test(u.protocol)) out.add(u.href.split('#')[0]); } catch { /* bad link */ }
  }
  return [...out].slice(0, 2);
}

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const recent = (iso, now) => iso && days(iso, now) < RECHECK_DAYS;
/** Clinics that could gain a mobile. kind 'website': has a website, no mobile. 'findsite': no website. */
export function enrichTargets(contacts, { kind, area = '', now, limit = 20 }) {
  const out = [];
  for (const c of contacts) {
    if (c.dnc || !CLINIC_SEGS.includes(segOf(c.segment)) || mobilesOf(c).length) continue;
    if (area && placeOf(c).area !== area) continue;
    if (kind === 'website' && (!c.web || isDirectory(c.web) || recent(c.enriched_at, now))) continue;
    if (kind === 'findsite' && (c.web || recent(c.site_searched_at, now))) continue;
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}
/** Counts for the Source Lab panel. */
export function enrichStats(contacts, now) {
  const s = { clinics: 0, noMobile: 0, website: 0, findsite: 0, enriched: 0 };
  for (const c of contacts) {
    if (c.dnc || !CLINIC_SEGS.includes(segOf(c.segment))) continue;
    s.clinics++; if (c.enriched_at) s.enriched++;
    if (mobilesOf(c).length) continue;
    s.noMobile++;
    if (c.web && !isDirectory(c.web)) { if (!recent(c.enriched_at, now)) s.website++; } else if (!c.web && !recent(c.site_searched_at, now)) s.findsite++;
  }
  return s;
}

async function getPage(url, fetchFn) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetchFn(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; FridoCareFieldBot/1.0)', accept: 'text/html' } });
    if (!r.ok || !/html/i.test(r.headers.get('content-type') || 'text/html')) return '';
    return (await r.text()).slice(0, PAGE_BYTES);
  } catch { return ''; } finally { clearTimeout(t); }
}
const withScheme = (u) => (/^https?:\/\//i.test(u) ? u : 'https://' + u);
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } })); return out; }

/** Read up to 3 pages of each clinic's website. Returns per-contact findings; writes through store.enrichContact. */
export async function runWebsiteEnrich(store, { area = '', limit = 20, now, fetchFn = fetch, by = '' }) {
  const contacts = await store.contacts({ fresh: true });
  const targets = enrichTargets(contacts, { kind: 'website', area, now, limit: Math.min(limit, 25) });
  let pages = 0;
  const found = await pool(targets, 5, async (c) => {
    const home = withScheme(c.web), h = await getPage(home, fetchFn); pages++;
    const acc = extractContacts(h);
    for (const u of acc.mobiles.length ? [] : contactLinks(h, home)) { const x = extractContacts(await getPage(u, fetchFn)); pages++; for (const k of Object.keys(acc)) acc[k] = [...new Set([...acc[k], ...x[k]])]; }
    await store.enrichContact(c.id, { mobiles: acc.mobiles.slice(0, 3), emails: acc.emails, whatsapp: acc.whatsapp.slice(0, 2), source: 'website', at: now, field: 'enriched_at', reached: !!h });
    return { id: c.id, reached: !!h, mobiles: acc.mobiles.length, emails: acc.emails.length };
  });
  const sum = { checked: targets.length, reached: found.filter((x) => x.reached).length, gotMobile: found.filter((x) => x.mobiles).length, gotEmail: found.filter((x) => x.emails).length, pages };
  await store.saveRun({ runId: now.replace(/\D/g, '').slice(0, 14) + '-website', at: now, by, seg: 'clinic', city: 'Pune', area, source: 'website', name: 'Clinic websites',
    ok: true, found: sum.checked, unique: sum.checked, mobile: sum.gotMobile, new: sum.gotMobile, known: 0, units: pages, usd: 0, inr: 0, enrich: true });
  store.dropCache?.();
  return sum;
}

/** One SerpAPI Google search per clinic for its own website. Costs SerpAPI searches (tracked with the Maps searches). */
export async function runFindSites(store, env, { area = '', limit = 10, now, fetchFn = fetch, by = '', key, usageKey }) {
  if (!key) throw new Error('Add the SERPAPI_KEY key in Source keys first');
  const contacts = await store.contacts({ fresh: true });
  const targets = enrichTargets(contacts, { kind: 'findsite', area, now, limit: Math.min(limit, 15) });
  let searches = 0, sites = 0;
  await pool(targets, 3, async (c) => {
    const p = placeOf(c), q = `"${(c.org_name || c.name || '').replace(/"/g, '')}" ${p.area || ''} ${p.city}`.trim();
    let site = '';
    try {
      const r = await fetchFn(`https://serpapi.com/search.json?engine=google&gl=in&hl=en&num=10&q=${encodeURIComponent(q)}&api_key=${encodeURIComponent(key)}`); searches++;
      const j = await r.json();
      site = (j.organic_results || []).map((x) => x.link).find((u) => u && !isDirectory(u)) || '';
    } catch { /* counted as searched, nothing found */ }
    if (site) sites++;
    await store.enrichContact(c.id, { web: site ? new URL(site).origin : '', source: 'serpapi-search', at: now, field: 'site_searched_at' });
  });
  const usage = (await env.DASH_KV.get(usageKey, 'json')) || {};
  usage.serpapi = (usage.serpapi || 0) + searches; await env.DASH_KV.put(usageKey, JSON.stringify(usage));
  await store.saveRun({ runId: now.replace(/\D/g, '').slice(0, 14) + '-findsite', at: now, by, seg: 'clinic', city: 'Pune', area, source: 'findsite', name: 'Find websites (SerpAPI)',
    ok: true, found: targets.length, unique: targets.length, mobile: 0, new: sites, known: 0, units: searches, usd: 0, inr: 0, enrich: true });
  store.dropCache?.();
  return { checked: targets.length, searches, sites };
}

/** Databar: check the key and show the credit balance (GET /v1/user/me, header x-apikey). */
export async function databarCheck(key, fetchFn = fetch) {
  if (!key) return { ok: false, error: 'no_key' };
  const r = await fetchFn('https://api.databar.ai/v1/user/me', { headers: { 'x-apikey': key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 403 ? 'key_refused' : 'http_' + r.status };
  return { ok: true, name: [j.first_name, j.last_name].filter(Boolean).join(' '), balance: j.balance ?? null };
}
