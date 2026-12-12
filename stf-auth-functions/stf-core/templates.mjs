// Email + page templates. Inline styles only (Outlook-safe).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const shell = (cfg, inner) => `<!doctype html><html><body style="margin:0;background:#f6f6f7;font-family:Inter,Segoe UI,Arial,sans-serif;color:#111">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table width="460" cellpadding="0" cellspacing="0" style="background:#fff;border:1px solid #e5e5e5;border-radius:12px;padding:28px">
<tr><td style="font-size:13px;color:#666;padding-bottom:16px"><b style="color:#111;font-size:15px">frido</b> &nbsp;·&nbsp; ${esc(cfg.portalName)}</td></tr>
<tr><td style="font-size:14px;line-height:1.55">${inner}</td></tr>
<tr><td style="font-size:11px;color:#999;padding-top:22px">Sent by Founders Office STF. If this wasn't you, ignore this email.</td></tr>
</table></td></tr></table></body></html>`;

const btn = (href, label, dark = true) =>
  `<a href="${esc(href)}" style="display:inline-block;padding:10px 18px;margin-right:8px;border-radius:8px;text-decoration:none;font-size:13px;font-weight:600;${dark ? 'background:#111;color:#fff' : 'background:#fff;color:#111;border:1px solid #ccc'}">${esc(label)}</a>`;

export const codeEmail = ({ cfg, code }) => shell(cfg, `Your sign-in code:
<div style="font-size:30px;font-weight:700;letter-spacing:8px;margin:14px 0">${esc(code)}</div>
It expires in ${cfg.codeTtlMin} minutes. Don't share it with anyone.`);

export const accessRequestEmail = ({ cfg, email, name, approve, reject }) => shell(cfg, `<b>${esc(name || email)}</b> (${esc(email)}) is asking for access to <b>${esc(cfg.portalName)}</b>.
<div style="margin:18px 0">${btn(approve, 'Approve')}${btn(reject, 'Reject', false)}</div>
Once you approve, they're added to the portal's list and can sign in. Links work for 7 days.`);

export const approvedEmail = ({ cfg }) => shell(cfg, `Your access to <b>${esc(cfg.portalName)}</b> has been approved.
${cfg.portalUrl ? `<div style="margin:18px 0">${btn(cfg.portalUrl, 'Open portal')}</div>` : ''}Sign in with your email and the code we send you.`);

export const rejectedEmail = ({ cfg }) => shell(cfg, `Your request for access to <b>${esc(cfg.portalName)}</b> wasn't approved. Contact the portal owner if you think this is a mistake.`);

export const resultPage = (cfg, msg) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(cfg.portalName)}</title>
<body style="margin:0;display:grid;place-items:center;height:100vh;background:#f6f6f7;font:13px Inter,Segoe UI,Arial,sans-serif">
<div style="background:#fff;border:1px solid #e5e5e5;border-radius:12px;padding:28px;max-width:380px;text-align:center">
<div style="font-weight:700;font-size:15px;margin-bottom:8px">${esc(cfg.portalName)}</div><div>${esc(msg)}</div></div></body>`;

export const confirmPage = (cfg, { email, name, d, t }) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(cfg.portalName)}</title>
<body style="margin:0;display:grid;place-items:center;height:100vh;background:#f6f6f7;font:13px Inter,Segoe UI,Arial,sans-serif">
<form method="post" style="background:#fff;border:1px solid #e5e5e5;border-radius:12px;padding:28px;max-width:380px;text-align:center">
<div style="font-weight:700;font-size:15px;margin-bottom:8px">${esc(cfg.portalName)}</div>
<div style="margin-bottom:16px">${d === 'approve' ? 'Give' : 'Reject'} access for <b>${esc(name || email)}</b> (${esc(email)})?</div>
<input type="hidden" name="t" value="${esc(t)}">
<button style="border:0;border-radius:8px;padding:10px 18px;font:inherit;font-weight:600;cursor:pointer;${d === 'approve' ? 'background:#111;color:#fff' : 'background:#c4321c;color:#fff'}">${d === 'approve' ? 'Approve access' : 'Reject request'}</button>
</form></body>`;
