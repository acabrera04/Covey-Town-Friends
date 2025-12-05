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
      await db.runTransaction(async transaction => {
        const usernameRef = db.collection('usernames').doc(username.toLowerCase());
        const usernameDoc = await transaction.get(usernameRef);
        if (usernameDoc.exists) {
          const data = usernameDoc.data();
          if (data === undefined) {
            throw new Error(
              'Unable to get userId from the document when checking username availability',
            );
          }
          if (data.userId !== excludeUserId) {
            throw new Error('Username already taken');
          }
        }
      });
      return true;
    } catch (err) {
      logError(err);
      throw new Error('Failed to check username availability');
    }
  }

  /**
   * Checks the availability of a username, reserves it if it's available, and deleted the oldUsername if one is passed.
   * Rturns true if the username is successfully reserved, or if it is already owned by the specified userId
   * @param username
   * @param userId
   * @param oldUsername
   * @returns
   */
  async checkAndReserve(username: string, userId: string, oldUsername?: string): Promise<boolean> {
    try {
      await db.runTransaction(async transaction => {
        console.log(`Checking for doc with username ${username}`);
        const usernameRef = db.collection('usernames').doc(username.toLowerCase());
        const usernameDoc = await transaction.get(usernameRef);
        if (usernameDoc.exists) {
          console.log(`Doc with username ${username} was found`);
          const data = usernameDoc.data();
          if (data === undefined || data.userId !== userId) {
            console.log(`userId does not match existing username record!`);
            throw new Error('userId does not match existing username record!');
          }
        } else {
          console.log(`Doc with username ${username} was NOT found, reserving now`);
          transaction.set(usernameRef, { userId });
        }
        // If an oldUsername is passed, delete its document
        if (oldUsername) {
          const oldUsernameRef = db.collection('usernames').doc(oldUsername.toLowerCase());
          transaction.delete(oldUsernameRef);
        }
        return true;
      });
    } catch {
      return false;
    }
    return true;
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
