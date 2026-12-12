// Non-secret settings for the GT admin's STF OTP login (kept here instead of .env so they're in git).
// Secrets (STF_SESSION_SECRET, STF_MAIL_RELAY_KEY) come from Secret Manager, never from this file.
const SETTINGS = {
  STF_PORTAL_ID: 'gt-admin',
  STF_PORTAL_NAME: 'Frido Care Field Admin',
  STF_PORTAL_URL: 'https://fridocare-gt.web.app',
  // Used only on the very first sign-in; after that the access list lives in Firestore (stf_auth_gt-admin).
  STF_SEED_USERS: JSON.stringify([{ email: 'arsh.a@myfrido.com', role: 'super_admin' }]),
  STF_MAIL_RELAY_URL: 'https://asia-south1-founders-office-dashboard.cloudfunctions.net/stfMailRelay',
};
for (const [k, v] of Object.entries(SETTINGS)) if (process.env[k] === undefined) process.env[k] = v;
