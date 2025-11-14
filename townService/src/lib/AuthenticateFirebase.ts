import admin from './FirebaseAdmin';

async function verifyFirebaseToken(idToken: string) {
  return admin.auth().verifyIdToken(idToken);
}

export default verifyFirebaseToken;
