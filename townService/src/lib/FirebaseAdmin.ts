import admin from 'firebase-admin';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// google recommends using require for service account key, but townService was crashing
// or jest did not like the require statement used this workaround to fix the issue
const serviceAccount = JSON.parse(readFileSync(resolve('serviceAccountKey.json'), 'utf-8'));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'coveytown-g14',
  });
}

export default admin;
