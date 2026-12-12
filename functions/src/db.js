import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

// Same Firestore database the dashboard's Lead DB uses.
export const LEADS_DB = 'leads';

let _db;
export function app() {
  return getApps()[0] || initializeApp();
}
export function db() {
  if (!_db) _db = getFirestore(app(), LEADS_DB);
  return _db;
}
export function auth() {
  return getAuth(app());
}

export const COL = {
  contacts: 'contacts',      // shared with the dashboard
  runs: 'runs',              // shared Source Lab run log
  gtUsers: 'gt_users',       // {phoneId}: role, name, zones, localities, targets, active
  gtVisits: 'gt_visits',     // flat visit log for leaderboard / live view (no phones)
  gtAreas: 'gt_areas',
  gtBeats: 'gt_beats',       // {repId}_{day}: the rep's saved list for the day (no phones)
  gtSends: 'gt_invite_sends', // {id}: one invite to one doctor or clinic, with click counts
  gtInstalls: 'gt_installs', // {CODE}_{day}: installs and sign-ups reported by the Frido Care backend
  gtSettings: 'gt_settings', // {name}: admin switches, e.g. autoplan { enabled }
  gtSessions: 'gt_sessions', // {repId}_{day}: app heartbeats: first/last seen, opens, location on/off (no positions)
  gtInvites: 'gt_invites',   // {CODE}: total, android, ios, other, days.{YYYY-MM-DD} (open counts only)       // locality coverage: lastScoutedAt, counts
};
