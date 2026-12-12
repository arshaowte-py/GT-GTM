// STF OTP login for the GT admin (portal id gt-admin). Exported as stfAuthGt so it can't clash with another
// portal's stfAuth in the same Firebase project. Hosting sends /api/auth/** here (firebase.json).
import './portal-env.mjs';
export { stfAuth as stfAuthGt } from './stf-auth.mjs';
