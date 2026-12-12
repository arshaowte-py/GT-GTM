# GT-GTM: GT field app + Source Lab

Firebase project `founders-office-dashboard` (asia-south1). Firestore database `leads`
is SHARED with the Founders Office Dashboard (repo junedsmMyF/Walkin-dashboard).

## Layout
- `functions/` Cloud Functions codebase `gt` (function `gtApi`, Express). Never touch codebases `app` or `leaddb`.
- `public/rep/` rep web app (phone-first). `public/admin/` admin + Source Lab.
- Hosting target `gt` → site `fridocare-gt`.

## Rules
- Contacts: `contacts/{phoneId}` (digits, no "+") or `nophone:<hash>`. Visits are touchpoints in `contacts/{id}/touchpoints`, so they reach the dashboard funnel through the existing BigQuery sync.
- A rep only ever receives phone numbers of contacts assigned to them. Admin views get counts, not phones or names, unless the screen needs them.
- Never commit customer data or secrets. Secrets live in Secret Manager or the Source keys panel (last 4 chars shown).
- DPDP: respect do-not-contact flags; no WhatsApp/WABA blasts to people who haven't opted in.
- `cd functions && npm test` must pass before any push. Deploying is separate and needs Abdal's OK:
  `firebase deploy --only functions:gt,functions:stf-auth-gt,hosting:gt --project founders-office-dashboard`
- Admin email sign-in is the STF OTP login (portal `gt-admin`, codebase `stf-auth-gt`). Mail only through the central relay (`~/dev/stf-mail-relay`, codebase `stf-mail-relay`); never put the Azure secret, session secret or relay key in code or chat.
- Never change a metric rule without owner sign-off. Big builds: short plan → OK → build.
