// Invite links: a rep shares the Frido Care app with a doctor on WhatsApp, with the rep's Frido Care onboarding code.
// One short link per rep (/i/<CODE>) sends the phone to the right store with that rep's campaign tags.
export const APP = {
  ios: 'https://apps.apple.com/in/app/frido-care/id6839940116',
  play: 'https://play.google.com/store/apps/details?id=com.frido.care',
  host: 'https://fridocare-gt.web.app',
  brochure: { solo: '/brochure/frido-care-for-physiotherapists.pdf', clinic: '/brochure/frido-care-for-clinics.pdf' },
  // App Store Connect provider token. Apple only records the campaign (`ct`) when `pt` is present. Set once known.
  iosProviderToken: '',
};
const UTM = { source: 'gt_field', medium: 'whatsapp' };
// Onboarding codes are issued by the Frido Care backend, one per rep. An admin loads them here; this app never makes one up.
export const CODE_RE = /^[A-Za-z0-9_-]{3,32}$/;
export const cleanCode = (c) => { const v = String(c ?? '').trim(); return CODE_RE.test(v) ? v : null; };

export function storeLinks(code, inviteId = '') {
  const c = encodeURIComponent(code);
  const ref = `utm_source=${UTM.source}&utm_medium=${UTM.medium}&utm_campaign=${c}&utm_content=${encodeURIComponent(inviteId || code)}`;
  const ios = new URL(APP.ios);
  if (APP.iosProviderToken) { ios.searchParams.set('pt', APP.iosProviderToken); ios.searchParams.set('mt', '8'); }
  ios.searchParams.set('ct', code);
  return { play: `${APP.play}&referrer=${encodeURIComponent(ref)}`, ios: ios.toString() };
}

export const shortLink = (code) => `${APP.host}/i/${code}`;

export function inviteMessage(code) {
  return `Hello Doctor, here is the Frido Care app for physiotherapists:\n${shortLink(code)}\n\nOnboarding code: ${code}`;
}

/** WhatsApp link. With a number it opens that chat; without, the rep picks the contact. */
export function whatsappUrl(code, phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return `https://wa.me/${d}?text=${encodeURIComponent(inviteMessage(code))}`;
}

export function platformOf(ua) {
  const u = String(ua || '');
  if (/iPhone|iPad|iPod/i.test(u)) return 'ios';
  if (/Android/i.test(u)) return 'android';
  return 'other';
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Shown on a laptop, where we can't tell which store to open. */
export function landingHtml(code) {
  const l = storeLinks(code);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Get the Frido Care app</title>
<style>body{font:16px/1.4 Outfit,system-ui,sans-serif;margin:0;background:#F4F4F4;color:#131313;display:grid;place-items:center;min-height:100vh}main{background:#fff;border-radius:16px;padding:28px;max-width:340px;text-align:center}h1{font-size:22px;margin:0 0 8px}a{display:block;margin-top:12px;padding:14px;border-radius:12px;background:#FFD100;color:#131313;text-decoration:none;font-weight:600}p{color:#555;margin:0}</style>
<main><h1>Get the Frido Care app</h1><p>Sign-up code: <b>${esc(code)}</b></p><a href="${esc(l.play)}">Google Play</a><a href="${esc(l.ios)}">App Store</a></main></html>`;
}

// ---------- one invite per doctor or clinic, so every tap can be traced to who it was sent to ----------
export const AUDIENCES = { solo: 'Individual physio', clinic: 'Clinic' };
export const KINDS = { p: 'play', a: 'ios', b: 'brochure' };
export const INVITE_ID_RE = /^[a-z0-9]{6,12}$/;
export const cleanName = (n) => String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

/** Links in one invite: Android, iPhone and the brochure, each counted when opened. */
export const inviteLinks = (id) => ({ play: `${APP.host}/p/${id}`, ios: `${APP.host}/a/${id}`, brochure: `${APP.host}/b/${id}` });

/** Where each tracked link goes. */
export function inviteTarget(kind, inv) {
  const l = storeLinks(inv.code, inv.id);
  return kind === 'play' ? l.play : kind === 'ios' ? l.ios : APP.brochure[inv.audience === 'clinic' ? 'clinic' : 'solo'];
}

/** The WhatsApp message. Wording follows the two brochures (physiotherapist / clinic owner). */
export function inviteText({ id, code, audience, name }) {
  const l = inviteLinks(id), n = cleanName(name), clinic = audience === 'clinic';
  const hello = n ? (clinic ? `Hello ${n} team,` : `Hello ${/^dr\.?\s/i.test(n) ? n : 'Dr. ' + n},`) : (clinic ? 'Hello,' : 'Hello Doctor,');
  const pitch = clinic
    ? 'Frido Care is a free app for your clinic. Your physios assess patients, recommend Frido products and earn on every order, and the clinic earns too. No stock, no upfront cost.'
    : 'Frido Care is a free app for physiotherapists. Assess your patients, recommend Frido products and earn on every order. No stock, no upfront cost.';
  return `${hello}\n\n${pitch}\n\nDownload the app\nAndroid: ${l.play}\niPhone: ${l.ios}\n\nBrochure: ${l.brochure}\n\nOnboarding code: ${code}`;
}
export function inviteWhatsapp(inv, phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return `https://wa.me/${d}?text=${encodeURIComponent(inviteText(inv))}`;
}
