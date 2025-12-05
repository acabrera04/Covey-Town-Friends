import admin from 'firebase-admin';

// google recommends using require for service account key, but townService was crashing
// or jest did not like the require statement. used this workaround to fix the issue
import dotenv from 'dotenv';

dotenv.config();

// Initialize & authenticate townService's Firebase & Firestore connection.
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    }),
    projectId: 'coveytown-g14',
  });
}
export const db = admin.firestore();
export default admin;
