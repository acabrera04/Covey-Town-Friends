import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';

export async function validateUsername(username: string, userUID: string) {
  if (username.length < 4) {
    throw new Error('Username must be at least 4 characters');
  }
  await runTransaction(db, async transaction => {
    const usernameRef = doc(db, 'usernames', username.toLowerCase());
    const existing = await transaction.get(usernameRef);
    if (existing.exists()) {
      throw new Error('Username already taken');
    }
    // If available, create the claim document atomically within transaction.
    transaction.set(usernameRef, {
      uid: userUID,
      username: username.toLowerCase(),
      createdAt: Date.now(),
    });
  });
}
// User class representing a user in the system
export interface UserSerialized {
  id?: string;
  email: string;
  displayName: string;
  createdAt: string;
  lastLoginAt: string;
  photoURL?: string;
}

export default class User {
  id: string | undefined;

  email: string;

  displayName: string;

  createdAt: Date;

  lastLoginAt: Date;

  photoURL: string;

  constructor(
    email: string,
    displayName: string,
    createdAt?: Date,
    lastLoginAt?: Date,
    photoURL?: string,
    id?: string | undefined,
  ) {
    this.id = id || undefined;
    this.email = email;
    this.displayName = displayName;
    this.createdAt = createdAt || new Date();
    this.lastLoginAt = lastLoginAt || new Date();
    this.photoURL = photoURL || '';
  }

  // Convert to plain object for database storage
  toJSON(): UserSerialized {
    return {
      id: this.id,
      email: this.email,
      displayName: this.displayName,
      createdAt: this.createdAt.toISOString(),
      lastLoginAt: this.lastLoginAt.toISOString(),
      photoURL: this.photoURL || undefined,
    };
  }

  // Used to create a User instance from database record
  static fromJSON(dbData: UserSerialized | Record<string, unknown>): User {
    if (!dbData || typeof dbData !== 'object') {
      throw new Error('Invalid user data');
    }

    const parsedData = dbData as {
      id?: unknown;
      email?: unknown;
      displayName?: unknown;
      photoURL?: unknown;
      createdAt?: unknown;
      lastLoginAt?: unknown;
    };

    // Since we're pulling from the database, all the fields should be available.
    if (
      typeof parsedData.id !== 'string' ||
      typeof parsedData.email !== 'string' ||
      typeof parsedData.displayName !== 'string' ||
      typeof parsedData.createdAt !== 'string' ||
      typeof parsedData.lastLoginAt !== 'string'
    ) {
      throw new Error('Missing required user fields: id, email, displayName');
    }

    const { id } = parsedData;
    const { email } = parsedData;
    const { displayName } = parsedData;
    const photoURL = typeof parsedData.photoURL === 'string' ? parsedData.photoURL : '';
    const createdAt = new Date(parsedData.createdAt);
    const lastLoginAt = new Date(parsedData.lastLoginAt);

    return new User(email, displayName, createdAt, lastLoginAt, photoURL, id);
  }
}
