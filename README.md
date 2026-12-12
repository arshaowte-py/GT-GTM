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
- `public/rep/` rep web app. `public/admin/` admin: Field review, Lead map, Source Lab, Team.
- `/i/CODE` public short link: sends a phone to Play Store or App Store with the rep's code, and counts opens.

## Before going live (needs Abdal)
1. Firebase Console → Authentication → turn on Phone sign-in.
2. Create Hosting site `fridocare-gt` and link a Web app to it (the rep app loads its config from `/__/firebase/init.js`).
3. Add the first admin by hand: Firestore `leads` → `gt_users/{91XXXXXXXXXX}` with `role: "admin"`, `name`, `active: true`.
4. Grant the functions service account access to the `leads` database and the Places API (same as the dashboard).
5. Proof photos go to the project's default Cloud Storage bucket (or set `GT_PROOF_BUCKET`), under `gt_proofs/{day}/{rep}/`. Make sure the bucket exists and the functions service account can write to it. The bucket stays private: admins see photos through `/api/admin/proof/{visitId}`.
6. Firestore index: `gt_beats` is queried by `day` (single field, automatic).
7. Deploy: `(cd stf-auth-functions && npm install) && firebase deploy --only functions:gt,functions:stf-auth-gt,hosting:gt --project founders-office-dashboard` (after `scripts/stf-email-setup.sh` has set the secrets once).

## Day plan and visit proof
- **Start my day:** the rep picks 1 to 4 localities from their patch. The app ranks them by revisits due, open clinics and distance. The list is built once from the rep's GPS and saved in `gt_beats/{rep}_{day}` with no phones. Stops held by another rep today are left out.
- During the day the rep can **Change** area (visited and skipped stops stay done), use **Add nearby** (the 5 closest open clinics), and **Skip** a clinic with a reason. Skips stay on the plan, not on the contact.
- **Visit report:** a camera photo stamped with the clinic, time and GPS, plus the GPS fix and a Google Maps link, the status (outcome), a summary of at least 10 characters, and optional tags (brochure shared, code shared, and so on). A photo taken more than 15 minutes before the GPS reading gets `photoStale`. It is shown for review and does not change points.
- Admin **Field** tab (first tab of `/admin`): pick a day (last 14) and a rep. Shows each rep's plan (areas, progress, skips, area changes), every visit as a card (proof photo, status, location check, summary, tags, Google Maps link), a "To review" filter (off-site, no GPS, old photo), and skipped clinics with reasons. Photos are fetched with the admin's sign-in and open full size on click.
- API: `GET /api/admin/plans?day=`, `GET /api/admin/visits?day=` (default today, up to 60 days back), `GET /api/admin/proof/{visitId}`.

## Admin sign-in: work email (STF OTP login) or mobile
- **Work email:** the STF OTP login (skill `stf-otp-login`), portal id `gt-admin`. A @myfrido.com address gets a 6-digit code by email from **foundersoffice-stf@myfrido.com** through the central STF mail relay. Codes last 10 minutes, 5 tries, 1 a minute and 5 an hour; sessions last 7 days and are checked on every call.
- **Access list:** anyone on it is an admin of this app. Someone not on it sees "Access requested", and every super admin gets an email with Approve / Reject. Super admins manage the list on **Setup › Access** (seeded with arsh.a@myfrido.com as super admin). Stored in Firestore (default database) `stf_auth_gt-admin`.
- **Mobile:** Firebase phone sign-in (SMS) against `gt_users`, as before. Reps keep using the phone sign-in in the rep app.
- **Pieces:** `stf-auth-functions/` (codebase `stf-auth-gt`, function `stfAuthGt`, `/api/auth/**`; non-secret settings in `portal-env.mjs`), `functions/src/stfsession.js` (gtApi accepts the email session next to Firebase tokens), and the relay in `~/dev/stf-mail-relay` (codebase `stf-mail-relay`, function `stfMailRelay`, shared by every STF portal).
- **One-time setup:** `bash scripts/stf-email-setup.sh` (creates `STF_SESSION_SECRET` and this portal's relay key, adds it to the relay's `PORTAL_KEYS`, and asks for the Azure client secret if it isn't set). Then deploy the relay, then GT (see Deploy). Until the relay is live, the email tab says email sign-in isn't switched on and the mobile tab still works.

## Weekly calendar, auto-plan and the invite funnel
- **Weekly beat calendar** (Team tab): localities per weekday per rep, up to 4 a day, saved on `gt_users/{id}.calendar`. Once any day is set, an empty day is a day off. Beat plans and the rep's Start my day preselect today's localities from it.
- **Auto-plan** (Beat plans → Auto-plan): builds and assigns the day's route for every rep with no plan yet, one rep after another so no clinic goes to two reps. Reps who started their own day or already have an assigned plan are left alone. `POST /api/admin/beat/auto { day }`.
- **Every morning at 7** (toggle on Beat plans, stored in `gt_settings/autoplan`): the scheduled function `gtAutoPlan` (07:00 IST) runs the same auto-plan for today. It is off until an admin turns it on. Deploying it creates a Cloud Scheduler job.
- **Invites tab**: funnel per rep and per day (sent → opened → brochure → store tapped → installs → sign-ups), time to first open, and how many invites were sent right after a visit. Each tracked link keeps its first and last open time. Invites sent from the visit screen carry the clinic and visit.
- **Installs and sign-ups** come from the Frido Care backend, pasted on the Invites tab as `code, YYYY-MM-DD, installs, sign-ups` (`POST /api/admin/installs`, saved in `gt_installs/{code}_{day}`). `GET /api/admin/funnel?from=&to=` (default the last 14 days, at most 90).

## Source Lab: scouting engine (Phase 2)
- **Sources:** OpenStreetMap, Google Places, Google Maps via Apify, SerpAPI Maps, and now **Justdial** and **Practo** through community Apify actors (billed from the Apify credit). Each directory's actor and input JSON can be changed under Connections, because community actors change; `{q} {city} {citylc} {area} {n}` are filled in per run, and output fields are read tolerantly. Defaults: `themineworks/justdial-business`, `crawlergang/practo-scraper`.
- **Auto-scout:** type a goal, set "Spend up to (₹)", and Plan auto-scout picks the cheapest source per locality: free allowance first (Google Places, then SerpAPI), paid runs only within the budget. Paid plans need a second confirm. Runs stop once the goal's gap is found, then (optional) read the new clinics' websites. `POST /api/lab/autoscout { goal, capInr }`, then `/api/lab/run` per step.
- **Enrich:** "Read clinic websites" fetches the home page plus a contact/about page of clinics with a website and no mobile, and adds mobiles, emails and WhatsApp numbers (unverified, with `source: website`). "Find websites with SerpAPI" runs one Google search per clinic with no website, skipping directories. Each clinic is rechecked at most every 30 days; DNC contacts and corporates are never touched. Logged in `runs` with `enrich: true` (does not count as scouting a locality). `GET/POST /api/lab/enrich { kind: website | findsite, area }`.
- **Databar:** Check key shows the account and credit balance (`/v1/user/me`). Enrichment runs wait until a Databar enrichment is chosen (its REST API is async: run, then poll the task).

## Invite attribution
- Play Store: the link carries `referrer=utm_source=gt_field&utm_medium=whatsapp&utm_campaign=CODE`.
- App Store: the link carries `ct=CODE`. Apple only records it when the provider token `pt` is set: put it in `functions/src/invite.js` (`iosProviderToken`).
- CODE is the rep's onboarding code issued by the Frido Care backend. An admin loads the codes with `POST /api/admin/codes` (`{ codes: [{ phone, code }] }`); a rep with no code sees "not set yet".
