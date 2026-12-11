// Cloud Functions entry for codebase `gt` (asia-south1). Hosting sends /api/** here (firebase.json).
import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './src/app.js';
import { makeStore } from './src/store.js';
import { makeRequireUser } from './src/auth.js';

const app = createApp({ store: makeStore(), requireUser: makeRequireUser() });

export const gtApi = onRequest(
  { region: 'asia-south1', memory: '512MiB', timeoutSeconds: 60, concurrency: 40, maxInstances: 5, invoker: 'public' },
  app,
);
