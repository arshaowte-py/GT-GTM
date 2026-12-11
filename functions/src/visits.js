// Visit reports. A visit becomes a touchpoint on the contact (channel "visit"), so the dashboard's
// Lead DB funnel picks it up through the existing BigQuery sync, plus a flat gt_visits row (no phones)
// for the leaderboard and live view.
import { judgeCheckin } from './geo.js';
import { stageOf } from './leadmodel.js';

// Status text is chosen so the dashboard's stageOf() puts each outcome in the right funnel stage.
export const OUTCOMES = {
  met:        { label: 'Met',           status: 'Visited - connected' },        // stage 2
  not_met:    { label: 'Not met',       status: 'Visit attempted - not met' },  // stage 1
  interested: { label: 'Interested',    status: 'Interested (visit)' },         // stage 2
  onboarded:  { label: 'Onboarded',     status: 'Onboarded (visit)' },          // stage 4
  revisit:    { label: 'Revisit later', status: 'Follow up (visit)' },          // stage 2
};

// "Anything important" chips on the visit report.
export const TAGS = {
  brochure: 'Brochure shared',
  code: 'Onboarding code shared',
  owner: 'Met the owner',
  callback: 'Wants a call back',
  competitor: 'Uses another brand',
  price: 'Asked about price',
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const SUMMARY_MIN = 10;
export const PHOTO_MAX_BYTES = 2_500_000;
export const PHOTO_STALE_MS = 15 * 60 * 1000;   // photo taken this long before the GPS fix: marked for review

/** The proof photo: a camera JPEG sent as a data URL. Returns { buf, takenAt } or an error code. */
export function readPhoto(p) {
  if (!p || typeof p.data !== 'string') return { error: 'photo' };
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(p.data);
  if (!m) return { error: 'photo' };
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length < 2000 || buf.length > PHOTO_MAX_BYTES) return { error: 'photo_size' };
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return { error: 'photo' };
  const takenAt = Number.isFinite(p.takenAt) ? Math.round(p.takenAt) : null;
  return { buf, takenAt };
}

/** Check a visit report from the rep app. Returns { ok, error?, value? }. */
export function validateVisit(body, today) {
  const b = body || {};
  if (typeof b.stopId !== 'string' || !b.stopId || b.stopId.length > 200) return { ok: false, error: 'stopId' };
  if (!OUTCOMES[b.outcome]) return { ok: false, error: 'outcome' };
  const note = String(b.note || '').trim().slice(0, 500);
  if (note.length < SUMMARY_MIN) return { ok: false, error: 'summary' };
  const photo = readPhoto(b.photo);
  if (photo.error) return { ok: false, error: photo.error };
  const tags = [...new Set((Array.isArray(b.tags) ? b.tags : []).filter((t) => TAGS[t]))];
  let revisitOn = null;
  if (b.outcome === 'revisit' || b.revisitOn) {
    if (!DATE_RE.test(String(b.revisitOn || ''))) return { ok: false, error: 'revisitOn' };
    if (b.revisitOn < today) return { ok: false, error: 'revisitOn_past' };
    revisitOn = b.revisitOn;
  }
  const f = b.fix || {};
  const fix = Number.isFinite(f.lat) && Number.isFinite(f.lng)
    ? { lat: f.lat, lng: f.lng, accuracy: Number.isFinite(f.accuracy) ? Math.round(f.accuracy) : null, at: Number.isFinite(f.at) ? Math.round(f.at) : null }
    : null;
  return { ok: true, value: { stopId: b.stopId, outcome: b.outcome, note, tags, revisitOn, fix, photo } };
}

/** Google Maps link to where the photo was taken. */
export const mapsUrl = (fix) => (fix ? `https://www.google.com/maps?q=${fix.lat},${fix.lng}` : null);

/** Photo taken well before the GPS reading (likely an old photo): kept, shown to admins for review. */
export const photoStale = (photo, fix) => !!(photo?.takenAt && fix?.at && Math.abs(fix.at - photo.takenAt) > PHOTO_STALE_MS);

export const contactIdOfStop = (stopId) => String(stopId).split('#b')[0];

/**
 * Build the two records for one visit.
 * stop: the stop from today's beat ({lat,lng,name,area,zone}); user: req.user; now: ISO time.
 */
export const visitIdOf = (now, user) => `visit-${now.replace(/\D/g, '').slice(0, 14)}-${user.id.slice(-4)}`;
export const photoPathOf = (day, repId, id) => `gt_proofs/${day}/${repId}/${id}.jpg`;

export function buildVisit({ v, stop, user, now, photoPath = null }) {
  const geo = judgeCheckin({ lat: stop.lat, lng: stop.lng }, v.fix);
  const o = OUTCOMES[v.outcome];
  const id = visitIdOf(now, user);
  const proof = { photo: photoPath, photoTakenAt: v.photo?.takenAt ? new Date(v.photo.takenAt).toISOString() : null, photoStale: photoStale(v.photo, v.fix), maps: mapsUrl(v.fix) };
  const touchpoint = {
    channel: 'visit', status: o.status, outcome: v.outcome, called_by: user.name || 'GT rep',
    rep_id: user.id, at: now, note: v.note, revisit_on: v.revisitOn,
    tags: v.tags || [], proof_photo: proof.photo, photo_taken_at: proof.photoTakenAt, photo_stale: proof.photoStale, maps_url: proof.maps,
    stop_id: v.stopId, checkin: v.fix, distance_m: geo.distanceM, flagged: geo.flagged, flag_reason: geo.reason,
  };
  const log = {
    contactId: contactIdOfStop(v.stopId), stopId: v.stopId, repId: user.id, repName: user.name || '',
    at: now, day: new Date(Date.parse(now) + 5.5 * 3600000).toISOString().slice(0, 10), noteLen: v.note.length, outcome: v.outcome, stage: stageOf(o.status), revisitOn: v.revisitOn,
    name: stop.name || '', area: stop.area || '', zone: stop.zone || '',
    lat: v.fix?.lat ?? null, lng: v.fix?.lng ?? null, accuracy: v.fix?.accuracy ?? null, distanceM: geo.distanceM, flagged: geo.flagged, flagReason: geo.reason,
    summary: v.note, tags: v.tags || [], photo: proof.photo, photoStale: proof.photoStale, maps: proof.maps,
  };
  return { id, touchpoint, log, geo };
}

/** Week start (Monday) for an ISO date, in IST. */
export function weekStart(iso) {
  const d = new Date(Date.parse(iso) + 5.5 * 3600000);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Leaderboard from gt_visits rows, against each rep's targets. */
export function leaderboard(visits, reps, { today, week }) {
  const by = new Map(reps.map((r) => [r.id, {
    repId: r.id, name: r.name || '', zones: r.zones || [], localities: r.localities || [],
    targets: { visitsPerDay: r.targets?.visitsPerDay || 15, onboardPerWeek: r.targets?.onboardPerWeek || 5 },
    today: 0, week: 0, onboardedWeek: 0, interestedWeek: 0, flaggedWeek: 0, lastAt: null, lastArea: '',
  }]));
  for (const v of visits) {
    const r = by.get(v.repId); if (!r) continue;
    if (v.day >= week) {
      r.week++;
      if (v.outcome === 'onboarded') r.onboardedWeek++;
      if (v.outcome === 'interested') r.interestedWeek++;
      if (v.flagged) r.flaggedWeek++;
    }
    if (v.day === today) r.today++;
    if (!r.lastAt || v.at > r.lastAt) { r.lastAt = v.at; r.lastArea = v.area || ''; }
  }
  return [...by.values()].sort((a, b) => b.onboardedWeek - a.onboardedWeek || b.week - a.week || a.name.localeCompare(b.name));
}
