// Phone ids follow the Lead DB rule: digits only, no "+", e.g. 9198xxxxxxxx.

export function phoneId(raw) {
  if (raw == null) return null;
  let d = String(raw).replace(/\D/g, '');
  if (d.length === 10 && /^[6-9]/.test(d)) d = '91' + d; // bare Indian mobile
  if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  return d.length >= 11 && d.length <= 15 ? d : null;
}

/** Indian mobile: 91 + 10 digits starting 6-9. Landlines fail this. */
export function isIndianMobile(id) {
  return /^91[6-9]\d{9}$/.test(String(id || ''));
}

/** For logs and the admin UI: keep the last 4 digits only. */
export function maskPhone(id) {
  const s = String(id || '');
  return s.length > 4 ? '•'.repeat(Math.min(6, s.length - 4)) + s.slice(-4) : '••••';
}
