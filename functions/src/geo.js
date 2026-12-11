// Pure geo helpers. No I/O, so they are easy to test.

const R = 6371000; // earth radius, metres
const rad = (d) => (d * Math.PI) / 180;

export function isLatLng(p) {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

/** Great-circle distance in metres between {lat,lng} points. */
export function distanceM(a, b) {
  if (!isLatLng(a) || !isLatLng(b)) return NaN;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const CHECKIN_RADIUS_M = 200;

/**
 * Judge a check-in against the clinic's location.
 * Returns { distanceM, flagged, reason }. A check-in is flagged (not refused)
 * when it is too far away, when the clinic has no location, or when the
 * phone's own accuracy is worse than the radius.
 */
export function judgeCheckin(clinic, fix, radiusM = CHECKIN_RADIUS_M) {
  if (!isLatLng(fix)) return { distanceM: null, flagged: true, reason: 'no_gps' };
  if (!isLatLng(clinic)) return { distanceM: null, flagged: true, reason: 'clinic_no_location' };
  const d = Math.round(distanceM(clinic, fix));
  if (d > radiusM) return { distanceM: d, flagged: true, reason: 'too_far' };
  if (Number.isFinite(fix.accuracy) && fix.accuracy > radiusM) {
    return { distanceM: d, flagged: true, reason: 'low_accuracy' };
  }
  return { distanceM: d, flagged: false, reason: null };
}

/**
 * Order stops by nearest-neighbour from a start point. Good enough for
 * 15-20 stops in one area; stops without a location go last, in input order.
 */
export function routeOrder(stops, start) {
  const located = stops.filter((s) => isLatLng(s));
  const rest = stops.filter((s) => !isLatLng(s));
  const out = [];
  let cur = isLatLng(start) ? start : located[0];
  const left = [...located];
  while (left.length) {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < left.length; i++) {
      const d = distanceM(cur, left[i]);
      if (d < bd) { bd = d; bi = i; }
    }
    cur = left.splice(bi, 1)[0];
    out.push(cur);
  }
  return [...out, ...rest];
}

/** Google Maps link: one-tap directions to a stop. */
export function directionsUrl(p) {
  if (isLatLng(p)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  }
  if (p && p.placeId) {
    return `https://www.google.com/maps/search/?api=1&query=Google&query_place_id=${encodeURIComponent(p.placeId)}`;
  }
  return null;
}
