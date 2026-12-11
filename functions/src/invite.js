// Invite links: a rep shares the Frido Care app with a doctor on WhatsApp, with the rep's own code for attribution.
// One short link per rep (/i/<CODE>) sends the phone to the right store with that rep's campaign tags.
export const APP = {
  ios: 'https://apps.apple.com/in/app/frido-care/id6839940116',
  play: 'https://play.google.com/store/apps/details?id=com.frido.care',
  host: 'https://fridogt.web.app',
  // App Store Connect provider token. Apple only records the campaign (`ct`) when `pt` is present. Set once known.
  iosProviderToken: '',
};
const UTM = { source: 'gt_field', medium: 'whatsapp' };
export const CODE_RE = /^[A-Z0-9]{4,10}$/;

/** A rep's code: first name (up to 4 letters) + last 3 digits of their number; a letter is added if it is taken. */
export function makeCode(name, id, taken = []) {
  const n = String(name || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4).padEnd(2, 'X');
  const base = (n.length < 4 ? n.padEnd(4, 'X') : n) + String(id || '').replace(/\D/g, '').slice(-3).padStart(3, '0');
  if (!taken.includes(base)) return base;
  for (const c of 'ABCDEFGHJKLMNPQRSTUVWXYZ') if (!taken.includes(base + c)) return base + c;
  return base + Date.now().toString(36).slice(-2).toUpperCase();
}

export function storeLinks(code) {
  const c = encodeURIComponent(code);
  const ref = `utm_source=${UTM.source}&utm_medium=${UTM.medium}&utm_campaign=${c}&utm_content=${c}`;
  const ios = new URL(APP.ios);
  if (APP.iosProviderToken) { ios.searchParams.set('pt', APP.iosProviderToken); ios.searchParams.set('mt', '8'); }
  ios.searchParams.set('ct', code);
  return { play: `${APP.play}&referrer=${encodeURIComponent(ref)}`, ios: ios.toString() };
}

export const shortLink = (code) => `${APP.host}/i/${code}`;

export function inviteMessage(code) {
  return `Hello Doctor, here is the Frido Care app for physiotherapists:\n${shortLink(code)}\n\nUse my code ${code} when you sign up.`;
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
