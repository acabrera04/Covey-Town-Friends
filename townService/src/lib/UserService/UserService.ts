import admin, { db } from '../FirebaseAdmin';
import { logError } from '../../Utils';

export default class UserService {
  /**
   * Check if a username is already taken by another user.
   * @param username The username to check
   * @param excludeUserId (Optional) User ID to exclude from the check (i.e. updating own profile)
   * @returns true if the username is taken, false otherwise
   */
  async isUsernameTaken(username: string, excludeUserId?: string): Promise<boolean> {
    try {
      const usersRef = db.collection('users');
      const query = usersRef.where('displayName', '==', username);
      const snapshot = await query.get();
      if (snapshot.empty) {
        return false;
      }

      // if we find a match make sure its not the user we are updating
      // as in we don't want to mark our own username as taken
      if (excludeUserId) {
        return snapshot.docs.some(doc => doc.id !== excludeUserId);
      }

      return true;
    } catch (err) {
      logError(err);
      throw new Error('Failed to check username availability');
    }
  }

  /**
   * Create or update a user profile in Firestore.
   * @param userId The Firebase UID of the user
   * @param data The user data to save
   */
  async saveUserProfile(
    userId: string,
    data: {
      displayName: string;
      email: string;
      photoURL?: string;
    },
  ): Promise<void> {
    try {
      // set displayName, email, photoURL, lastLoginAt
      const userRef = db.collection('users').doc(userId);
      await userRef.set(
        {
          ...data,
          lastLoginAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      // set createdAt if it doesn't exist
      const docSnap = await userRef.get();
      if (!docSnap.exists || !docSnap.data()?.createdAt) {
        await userRef.set(
          { createdAt: admin.firestore.FieldValue.serverTimestamp() },
          { merge: true },
        );
      }
    } catch (err) {
      logError(err);
      throw new Error('Failed to save user profile');
    }
  }
}
