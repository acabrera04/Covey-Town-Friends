import { Transaction } from 'firebase-admin/firestore';
import admin from '../FirebaseAdmin';

export default class UserService {
  private static async _checkUserNameAvailability(
    transaction: Transaction,
    username: string,
    userId?: string,
  ) {
    const db = admin.firestore();
    const usernameRef = db.collection('usernames').doc(username.toLowerCase());
    const usernameDoc = await transaction.get(usernameRef);

    if (usernameDoc.exists) {
      const data = usernameDoc.data();
      if (data === undefined) {
        throw new Error(
          'Unable to get userId from the document when checking username availability',
        );
      }
      if (userId && data.userId !== userId) {
        throw new Error('Username already taken');
      }
    }

    return usernameRef; // Return the ref to be used by the writer
  }

  /**
   * Used to validate registered usernames.
   * @param username - the username to be tested
   * @param userId - (optional) the user's unique userId
   * @returns - A promise that resolves if the username is valid
   * @throws {Error} If the username length is less than 4 characters
   * @throws {Error} If the username starts with 'guest_'
   * @throws {Error} If the username is already in use
   */
  static async validateUsername(username: string, userId?: string) {
    if (username.length < 4) {
      throw new Error('username must be at least 4 characters');
    }
    if (username.startsWith('guest_')) {
      throw new Error('Registered users cannot use guest username prefix');
    }
    const db = admin.firestore();
    await db.runTransaction(async transaction => {
      await this._checkUserNameAvailability(transaction, username, userId);
    });
    return true;
  }

  static async reserveUsername(username: string, userId: string, oldUsername?: string) {
    const db = admin.firestore();
    await db.runTransaction(async transaction => {
      const usernameRef = await this._checkUserNameAvailability(transaction, username, userId);
      transaction.set(usernameRef, { userId });

      // If an oldUsername is passed, delete its document
      if (oldUsername) {
        const oldUsernameRef = db.collection('usernames').doc(oldUsername.toLowerCase());
        transaction.delete(oldUsernameRef);
      }
    });
  }

  /**
   * A method for updating usernames of EXISTING accounts
   * Checks that the username is valid & not in use.
   * Reserves the username
   * Updates the profile in firebase
   * @param newUsername string of new username
   * @param currentUser firebase Auth user
   * @param oldUsername previous username to delete old doc
   */
  // TODO: Fix this phony type checking workaround for currentUser
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static async updateUsername(newUsername: string, userId: string, oldUsername: string) {
    newUsername = newUsername.trim().toLowerCase();
    await this.validateUsername(newUsername, userId);
    await this.reserveUsername(newUsername, userId, oldUsername);
    await admin.auth().updateUser(userId, {
      displayName: newUsername,
    });
  }
}
