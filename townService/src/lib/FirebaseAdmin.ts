import admin from 'firebase-admin';
import { createRequire } from 'module';

// google recommends using require for service account key, but townService was crashing
// used this workaround to fix the issue
const require = createRequire(import.meta.url);
const serviceAccount = require('../../serviceAccountKey.json');

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: 'coveytown-g14',
  });
}

export default admin;
