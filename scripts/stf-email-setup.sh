#!/usr/bin/env bash
# One-time setup for email (OTP) sign-in on the GT admin, through the central STF mail relay.
# Run on your Mac, signed in to the Firebase CLI with access to founders-office-dashboard:
#   bash scripts/stf-email-setup.sh
# It never prints a secret. Safe to re-run: existing secrets are kept, and the relay's other portal keys are kept.
set -euo pipefail
P=founders-office-dashboard
ID=gt-admin
cd "$(dirname "$0")/.."
has() { firebase functions:secrets:access "$1" --project "$P" >/dev/null 2>&1; }

# 1. Session secret: signs sign-in sessions. Shared by stfAuthGt (issues them) and gtApi (checks them).
if has STF_SESSION_SECRET; then echo "STF_SESSION_SECRET: already set"; else
  openssl rand -hex 32 | tr -d '\n' | firebase functions:secrets:set STF_SESSION_SECRET --project "$P" --data-file=- >/dev/null
  echo "STF_SESSION_SECRET: created"; fi

# 2. This portal's relay key: the portal sends it, the relay checks it against PORTAL_KEYS.
if has STF_MAIL_RELAY_KEY; then KEY=$(firebase functions:secrets:access STF_MAIL_RELAY_KEY --project "$P"); echo "STF_MAIL_RELAY_KEY: already set"; else
  KEY=$(openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n')
  printf %s "$KEY" | firebase functions:secrets:set STF_MAIL_RELAY_KEY --project "$P" --data-file=- >/dev/null
  echo "STF_MAIL_RELAY_KEY: created"; fi

# 3. Add it to the relay's PORTAL_KEYS, keeping any other portals already there.
EXISTING=$(firebase functions:secrets:access PORTAL_KEYS --project "$P" 2>/dev/null || echo '{}')
MERGED=$(EXISTING="$EXISTING" ID="$ID" KEY="$KEY" node -e 'let o={};try{o=JSON.parse(process.env.EXISTING)}catch{};o[process.env.ID]=process.env.KEY;process.stdout.write(JSON.stringify(o))')
printf %s "$MERGED" | firebase functions:secrets:set PORTAL_KEYS --project "$P" --data-file=- >/dev/null
echo "PORTAL_KEYS: $ID added ($(printf %s "$MERGED" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(Object.keys(JSON.parse(s)).join(", ")))'))"

# 4. The Azure secret is Abdal's to create (Entra → "Founders Office STF" → Certificates & secrets).
if has AZURE_CLIENT_SECRET; then echo "AZURE_CLIENT_SECRET: already set"; else
  echo; echo "AZURE_CLIENT_SECRET is not set yet. Abdal: paste it at the next prompt (it won't be shown)."
  firebase functions:secrets:set AZURE_CLIENT_SECRET --project "$P"; fi

cat <<NEXT

Done. Deploy, in this order:
  1. Relay:   cd ~/dev/stf-mail-relay && (cd functions && npm install) && firebase deploy --only functions:stf-mail-relay
  2. GT:      cd ~/dev/GT-GTM && (cd stf-auth-functions && npm install) && \\
              firebase deploy --only functions:gt,functions:stf-auth-gt,hosting:gt --project $P
Then open https://fridocare-gt.web.app/admin/ → Work email → arsh.a@myfrido.com.
NEXT
