// STF OTP login — platform-neutral core.
// Used by both adapters (Netlify, Firebase). No platform imports here.
//
// handle(req, env) -> { status, headers, body }
//   req = { method, action, query, body, headers }
//   env = { storage, mailer, config }
//     storage: { get(key), set(key, value), del(key) }   (JSON values)
//     mailer:  { mode: 'relay' | 'test', send({ to, subject, html }) }
//     config:  see defaults below

import crypto from 'node:crypto';
import { codeEmail, accessRequestEmail, approvedEmail, rejectedEmail, resultPage, confirmPage } from './templates.mjs';

const DEFAULTS = {
  portalId: 'portal',
  portalName: 'Frido Portal',
  portalUrl: '',
  allowedDomains: ['myfrido.com'],
  codeTtlMin: 10,
  maxAttempts: 5,
  resendGapSec: 60,
  maxCodesPerHour: 5,
  maxRequestsPerDay: 20,
  sessionDays: 7,
  sessionSecret: '',
  seedUsers: [], // [{ email, role: 'super_admin'|'admin'|'member', name }]
};

const ROLES = ['member', 'admin', 'super_admin'];
const now = () => Date.now();
const norm = (e) => String(e || '').trim().toLowerCase();
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const b64u = (b) => Buffer.from(b).toString('base64url');

// ---------- signed tokens (sessions + approve links) ----------
export function sign(payload, secret) {
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function verify(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const want = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (p.exp && p.exp < now()) return null;
    return p;
  } catch { return null; }
}

// Use this in a portal's OWN functions to protect its data endpoints.
export async function requireUser(headers, env, minRole = 'member') {
  const cfg = { ...DEFAULTS, ...env.config };
  const auth = headers.authorization || headers.Authorization || '';
  const p = verify(auth.replace(/^Bearer\s+/i, ''), cfg.sessionSecret);
  if (!p || p.typ !== 'session' || p.portal !== cfg.portalId) return null;
  const users = await loadUsers(env, cfg);
  const u = users[p.email];
  if (!u || u.removed) return null; // removed users lose access at once
  if (ROLES.indexOf(u.role) < ROLES.indexOf(minRole)) return null;
  return { email: p.email, role: u.role, name: u.name || '' };
}

// ---------- users list ----------
async function loadUsers(env, cfg) {
  let users = await env.storage.get('users');
  if (!users) {
    users = {};
    for (const s of cfg.seedUsers || []) {
      const e = norm(s.email);
      if (e) users[e] = { role: ROLES.includes(s.role) ? s.role : 'member', name: s.name || '', added: now(), addedBy: 'seed' };
    }
    await env.storage.set('users', users);
  }
  return users;
}
const saveUsers = (env, users) => env.storage.set('users', users);
const superAdmins = (users) => Object.entries(users).filter(([, u]) => u.role === 'super_admin' && !u.removed).map(([e]) => e);

async function audit(env, entry) {
  const log = (await env.storage.get('audit')) || [];
  log.unshift({ at: now(), ...entry });
  await env.storage.set('audit', log.slice(0, 500));
}

const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const html = (status, body) => ({ status, headers: { 'content-type': 'text/html; charset=utf-8' }, body });

function domainOk(email, cfg) {
  const d = email.split('@')[1] || '';
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && cfg.allowedDomains.map(norm).includes(d);
}

// ---------- main router ----------
export async function handle(req, env) {
  const cfg = { ...DEFAULTS, ...env.config };
  if (!cfg.sessionSecret || cfg.sessionSecret.length < 32) return json(500, { error: 'STF_SESSION_SECRET missing or shorter than 32 characters' });
  const body = req.body || {};
  try {
    switch (req.action) {
      case 'config': return json(200, { portalName: cfg.portalName, mailMode: env.mailer.mode, domains: cfg.allowedDomains });
      case 'request-code': return await requestCode(norm(body.email), body.name, env, cfg);
      case 'verify-code': return await verifyCode(norm(body.email), String(body.code || ''), env, cfg);
      case 'me': {
        const u = await requireUser(req.headers, env);
        return u ? json(200, { user: u }) : json(401, { error: 'signed_out' });
      }
      case 'decide': return await decideFromLink(req.method, req.query.t || body.t, env, cfg);
      case 'admin': return await admin(req, body, env, cfg);
      default: return json(404, { error: 'unknown action' });
    }
  } catch (e) {
    console.error('[stf-otp]', e);
    return json(500, { error: 'server_error', detail: String(e.message || e) });
  }
}

async function requestCode(email, name, env, cfg) {
  if (env.mailer.mode === 'off') return json(503, { error: 'mail_off', message: 'Sign-in email is not set up on this portal yet. Contact the portal owner.' });
  if (!domainOk(email, cfg)) return json(400, { error: 'domain', message: `Use your ${cfg.allowedDomains.map((d) => '@' + d).join(' / ')} email.` });
  const users = await loadUsers(env, cfg);
  const u = users[email];

  // Not on the list -> access request to super admins
  if (!u || u.removed) {
    const pend = (await env.storage.get('pending')) || {};
    const prev = pend[email];
    if (prev && prev.status === 'pending') return json(200, { status: 'pending' });
    if (prev && prev.status === 'rejected' && now() - (prev.decidedAt || 0) < 7 * 864e5) return json(200, { status: 'rejected' });
    // Cap new requests per portal so a script can't flood the super admins' inboxes.
    const recent = Object.values(pend).filter((p) => p.at > now() - 864e5).length;
    if (recent >= cfg.maxRequestsPerDay) return json(429, { error: 'too_many_requests', message: 'Too many access requests today. Try again tomorrow or contact the portal owner.' });
    const id = crypto.randomBytes(9).toString('base64url');
    pend[email] = { id, email, name: String(name || '').slice(0, 80), at: now(), status: 'pending' };
    await env.storage.set('pending', pend);
    const exp = now() + 7 * 864e5;
    const link = (d, by) => `${cfg.portalUrl.replace(/\/$/, '')}/api/auth/decide?t=${encodeURIComponent(sign({ typ: 'decide', id, email, d, by, portal: cfg.portalId, exp }, cfg.sessionSecret))}`;
    // One email per super admin, each with links tied to that admin.
    for (const admin of superAdmins(users)) {
      await env.mailer.send({ to: [admin], subject: `Access request: ${email} → ${cfg.portalName}`, html: accessRequestEmail({ cfg, email, name: pend[email].name, approve: link('approve', admin), reject: link('reject', admin) }) });
    }
    await audit(env, { type: 'access_requested', email });
    const out = { status: 'pending' };
    if (env.mailer.mode === 'test') out.testApproveLink = link('approve', superAdmins(users)[0]);
    return json(200, out);
  }

  // Rate limits
  const rl = (await env.storage.get(`rl:${sha(email)}`)) || { sends: [] };
  rl.sends = rl.sends.filter((t) => t > now() - 3600e3);
  const last = rl.sends[rl.sends.length - 1];
  if (last && now() - last < cfg.resendGapSec * 1000) return json(429, { error: 'wait', retryIn: Math.ceil((cfg.resendGapSec * 1000 - (now() - last)) / 1000) });
  if (rl.sends.length >= cfg.maxCodesPerHour) return json(429, { error: 'too_many', message: 'Too many codes. Try again in an hour.' });
  rl.sends.push(now());
  await env.storage.set(`rl:${sha(email)}`, rl);

  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  const salt = crypto.randomBytes(8).toString('hex');
  await env.storage.set(`otp:${sha(email)}`, { h: sha(salt + code), salt, exp: now() + cfg.codeTtlMin * 60e3, tries: 0 });
  await env.mailer.send({ to: [email], subject: `${code} is your ${cfg.portalName} sign-in code`, html: codeEmail({ cfg, code }) });
  const out = { status: 'code_sent', ttlMin: cfg.codeTtlMin };
  if (env.mailer.mode === 'test') out.testCode = code;
  return json(200, out);
}

async function verifyCode(email, code, env, cfg) {
  const key = `otp:${sha(email)}`;
  const rec = await env.storage.get(key);
  if (!rec) return json(400, { error: 'no_code', message: 'Request a new code.' });
  if (rec.exp < now()) { await env.storage.del(key); return json(400, { error: 'expired', message: 'Code expired. Request a new one.' }); }
  if (rec.tries >= cfg.maxAttempts) { await env.storage.del(key); return json(400, { error: 'locked', message: 'Too many wrong tries. Request a new code.' }); }
  if (!/^\d{6}$/.test(code) || sha(rec.salt + code) !== rec.h) {
    rec.tries += 1; await env.storage.set(key, rec);
    return json(400, { error: 'wrong', left: cfg.maxAttempts - rec.tries });
  }
  await env.storage.del(key);
  const users = await loadUsers(env, cfg);
  const u = users[email];
  if (!u || u.removed) return json(403, { error: 'not_allowed' });
  u.lastLogin = now(); await saveUsers(env, users);
  await audit(env, { type: 'login', email });
  const token = sign({ typ: 'session', email, portal: cfg.portalId, exp: now() + cfg.sessionDays * 864e5 }, cfg.sessionSecret);
  return json(200, { token, user: { email, role: u.role, name: u.name || '' } });
}

async function applyDecision(email, d, by, env, cfg) {
  const pend = (await env.storage.get('pending')) || {};
  const p = pend[email];
  if (!p || p.status !== 'pending') return { ok: false, msg: `This request was already ${p ? p.status : 'handled'}.` };
  p.status = d === 'approve' ? 'approved' : 'rejected'; p.decidedBy = by; p.decidedAt = now();
  await env.storage.set('pending', pend);
  if (d === 'approve') {
    const users = await loadUsers(env, cfg);
    users[email] = { role: 'member', name: p.name || '', added: now(), addedBy: by };
    await saveUsers(env, users);
    await env.mailer.send({ to: [email], subject: `You now have access to ${cfg.portalName}`, html: approvedEmail({ cfg }) });
  } else {
    await env.mailer.send({ to: [email], subject: `${cfg.portalName} access request`, html: rejectedEmail({ cfg }) });
  }
  await audit(env, { type: `access_${p.status}`, email, by });
  return { ok: true, msg: `${email} ${p.status}.` };
}

// GET only shows a confirm button. Outlook Safe Links and other scanners open every link
// in an email, so a GET must never change anything. The button POSTs the same token.
async function decideFromLink(method, t, env, cfg) {
  const p = verify(t, cfg.sessionSecret);
  if (!p || p.typ !== 'decide' || p.portal !== cfg.portalId) return html(400, resultPage(cfg, 'This link is invalid or has expired.'));
  const pend = (await env.storage.get('pending')) || {};
  const req = pend[p.email];
  if (!req || req.id !== p.id) return html(400, resultPage(cfg, 'This request no longer exists.'));
  if (req.status !== 'pending') return html(200, resultPage(cfg, `This request was already ${req.status}.`));
  const users = await loadUsers(env, cfg);
  if (!p.by || users[p.by]?.role !== 'super_admin') return html(403, resultPage(cfg, 'Only a current super admin can decide this request.'));
  if (method !== 'POST') return html(200, confirmPage(cfg, { email: p.email, name: req.name, d: p.d, t }));
  const r = await applyDecision(p.email, p.d, p.by, env, cfg);
  return html(200, resultPage(cfg, r.msg));
}

async function admin(req, body, env, cfg) {
  const me = await requireUser(req.headers, env, 'super_admin');
  if (!me) return json(403, { error: 'super_admin_only' });
  const users = await loadUsers(env, cfg);
  const op = body.op;
  if (op === 'list') {
    const pend = (await env.storage.get('pending')) || {};
    return json(200, { users, pending: Object.values(pend).filter((p) => p.status === 'pending'), audit: ((await env.storage.get('audit')) || []).slice(0, 50) });
  }
  if (op === 'decide') { const r = await applyDecision(norm(body.email), body.d === 'approve' ? 'approve' : 'reject', me.email, env, cfg); return json(r.ok ? 200 : 409, r); }
  const email = norm(body.email);
  if (op === 'add' || op === 'set_role') {
    if (!domainOk(email, cfg)) return json(400, { error: 'domain' });
    const role = ROLES.includes(body.role) ? body.role : 'member';
    if (users[email]?.role === 'super_admin' && role !== 'super_admin') {
      if (email === me.email) return json(400, { error: 'cannot_demote_self' });
      if (superAdmins(users).length <= 1) return json(400, { error: 'last_super_admin' });
    }
    users[email] = { ...(users[email] || { added: now(), addedBy: me.email }), role, name: body.name ?? users[email]?.name ?? '', removed: false };
    await saveUsers(env, users); await audit(env, { type: op, email, role, by: me.email });
    return json(200, { ok: true });
  }
  if (op === 'remove') {
    if (email === me.email) return json(400, { error: 'cannot_remove_self' });
    if (users[email]?.role === 'super_admin' && superAdmins(users).length <= 1) return json(400, { error: 'last_super_admin' });
    delete users[email];
    await saveUsers(env, users); await audit(env, { type: 'remove', email, by: me.email });
    return json(200, { ok: true });
  }
  return json(400, { error: 'unknown op' });
}

// ---------- shared config loader (reads env vars) ----------
export function configFromEnv(e) {
  const list = (v, d) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : d);
  let seed = [];
  try { seed = JSON.parse(e.STF_SEED_USERS || '[]'); } catch { /* ignore */ }
  return {
    portalId: e.STF_PORTAL_ID || 'portal',
    portalName: e.STF_PORTAL_NAME || 'Frido Portal',
    portalUrl: e.STF_PORTAL_URL || '',
    allowedDomains: list(e.STF_ALLOWED_DOMAINS, ['myfrido.com']),
    sessionSecret: e.STF_SESSION_SECRET || '',
    sessionDays: Number(e.STF_SESSION_DAYS || 7),
    seedUsers: seed,
  };
}

// Mailer: relay (central service) or test (codes shown on screen).
export function makeMailer(e) {
  const url = e.STF_MAIL_RELAY_URL, key = e.STF_MAIL_RELAY_KEY;
  // Test mode ONLY when explicitly asked for. It shows codes on screen, so it must never
  // switch on by accident in production because a relay variable is missing.
  if (e.STF_MAIL_MODE === 'test') {
    return { mode: 'test', send: async (m) => console.log('[stf-otp:test-mail]', m.to, m.subject) };
  }
  if (!url || !key || key === 'none') {
    return { mode: 'off', send: async () => { throw new Error('mail relay not configured (set STF_MAIL_RELAY_URL and STF_MAIL_RELAY_KEY, or STF_MAIL_MODE=test for a demo)'); } };
  }
  return {
    mode: 'relay',
    send: async ({ to, subject, html }) => {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-portal-id': e.STF_PORTAL_ID || 'portal', 'x-portal-key': key }, body: JSON.stringify({ to, subject, html }) });
      if (!r.ok) throw new Error(`mail relay ${r.status}: ${await r.text()}`);
    },
  };
}
