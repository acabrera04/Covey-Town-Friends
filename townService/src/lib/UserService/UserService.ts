import { Transaction, DocumentSnapshot } from 'firebase-admin/firestore';
import admin, { db } from '../FirebaseAdmin';
import { logError } from '../../Utils';

export default class UserService {
  /**
   *
   * @param newUsername
   * @param oldUsername
   * @returns
   */
  private async _reserveUsername(
    newUsername: string,
    userId: string,
    oldUsername?: string,
  ): Promise<boolean> {
    await db.runTransaction(async transaction => {
      const usernameRef = db.collection('usernames').doc(newUsername.toLowerCase());
      transaction.set(usernameRef, { userId });
      if (oldUsername) {
        const oldUsernameRef = db.collection('usernames').doc(oldUsername.toLowerCase());
        transaction.delete(oldUsernameRef);
      }
    });
    return true;
  }

  /**
   * Helper function for grabbing usernameDoc from firestore.
   * @param transaction
   * @param username
   * @returns a firebase document if document exists, else undefined.
   */
  private async _getUsernameDoc(
    transaction: Transaction,
    username: string,
  ): Promise<DocumentSnapshot | undefined> {
    const usernameRef = db.collection('usernames').doc(username.toLowerCase());
    const usernameDoc = await transaction.get(usernameRef);
    if (usernameDoc.exists) {
      return usernameDoc;
    }
    return undefined;
  }

  async getUserId(username: string): Promise<string | undefined> {
    let userId;
    try {
      await db.runTransaction(async transaction => {
        const usernameDoc = await this._getUsernameDoc(transaction, username);
        if (!usernameDoc) {
          userId = undefined;
          return;
        }
        const data = usernameDoc.data();
        if (!data) {
          throw new Error(
            'Unable to get userId from the document when checking username availability',
          );
        }
        userId = data.userId;
      });
    } catch (err) {
      userId = undefined;
    }
    return userId;
  }

  /**
   * Check if a username is already taken by another user.
   * @param username The username to check
   * @param excludeUserId (Optional) User ID to exclude from the check (i.e. updating own profile)
   * @returns true if the username is taken, false otherwise
   */
  async isUsernameTaken(username: string, excludeUserId?: string): Promise<boolean> {
    // Start by assuming the username is taken
    let isTaken = true;
    try {
      await db.runTransaction(async transaction => {
        // Get the usernames document, if it exists
        const usernameDoc = await this._getUsernameDoc(transaction, username);
        if (usernameDoc) {
          if (!excludeUserId) {
            // If no userId has been passed, there's no chance
            // that the existing doc already belongs to the requesting user

            // Set isTaken to true, and exit the transaction
            isTaken = true;
            return;
          }

          const data = usernameDoc.data();
          if (data === undefined) {
            // Handle edge case where data for existing doc is somehow undefined
            isTaken = true;
            throw new Error(
              'Unable to get userId from the document when checking username availability',
            );
          }
          if (data.userId !== excludeUserId) {
            // If the userId in the username doc does not match
            // the id of the requesting user, reject them.
            isTaken = true;
            return;
          }
        }
        // If we've made it this far without returning, the username is not taken!
        isTaken = false;
      });
    } catch (err) {
      // If an error is thrown in the transaction, log it and assume the username is taken
      logError(err);
      isTaken = true;
    }
    return isTaken;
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
    if (username.length < 4) {
      return false;
    }
    let isTaken = true;
    try {
      isTaken = await this.isUsernameTaken(username, userId);
      if (!isTaken) return await this._reserveUsername(username, userId, oldUsername);
    } catch {
      return false;
    }
    return false;
  }

  /**
   * Get the username for a given userId
   * @param userId The userId to look up
   * @returns The username if found, otherwise null
   */
  async getUsernameById(userId: string): Promise<string | null> {
    try {
      const snapshot = await db.collection('usernames').where('userId', '==', userId).get();
      if (snapshot.empty) {
        return null;
      }
      return snapshot.docs[0].id;
    } catch (err) {
      logError(err);
      return null;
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
