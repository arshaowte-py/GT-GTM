# GT-GTM: Frido Care Field app + Source Lab

Field app for GT reps (daily clinic list, geo-tagged check-in, points, app invite links) and the Source Lab API.
Uses Firebase project `founders-office-dashboard` and the shared `leads` Firestore database. Read `CLAUDE.md` first.

## Run
```
cd functions && npm ci && npm test
```
Try the rep app without sign-in: serve `public/` and open `/rep/index.html?demo=1` (made-up clinics).

## What is built
- `functions/` API (`gtApi`): rep day list, visit report, ranks, invite link; admin team and overview; Source Lab (plan, quote, run, areas, keys).
- `public/rep/` rep web app. Admin pages are not built yet.
- `/i/CODE` public short link: sends a phone to Play Store or App Store with the rep's code, and counts opens.

## Before going live (needs Abdal)
1. Firebase Console → Authentication → turn on Phone sign-in.
2. Create Hosting site `fridogt` and link a Web app to it (the rep app loads its config from `/__/firebase/init.js`).
3. Add the first admin by hand: Firestore `leads` → `gt_users/{91XXXXXXXXXX}` with `role: "admin"`, `name`, `active: true`.
4. Grant the functions service account access to the `leads` database and the Places API (same as the dashboard).
5. Deploy: `firebase deploy --only functions:gt,hosting:gt --project founders-office-dashboard`

## Invite attribution
- Play Store: the link carries `referrer=utm_source=gt_field&utm_medium=whatsapp&utm_campaign=CODE`.
- App Store: the link carries `ct=CODE`. Apple only records it when the provider token `pt` is set: put it in `functions/src/invite.js` (`iosProviderToken`).
- The sign-up code is the same CODE. The Frido Care app has to accept and store it for install-to-partner attribution.
