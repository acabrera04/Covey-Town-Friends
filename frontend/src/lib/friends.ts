import { db } from './firebase';
import { collection, query, where, getDocs } from 'firebase/firestore';

/**
 * Fetches a list of friend UIDs for a given user UID.
 * @param uid - The Firebase UID of the current user.
 * @returns A list of friend UIDs.
 */
export async function getFriendsOfUser(uid: string): Promise<string[]> {
  try {
    const friendshipsRef = collection(db, 'friendships');

    // create query where the provided UID is in one of the pairs
    const q = query(friendshipsRef, where('users', 'array-contains', uid));
    const querySnapshot = await getDocs(q);

    const friendUIDs: string[] = [];

    querySnapshot.forEach(doc => {
      const data = doc.data();
      const users: string[] = data.users;

      // get friend UIDs from the UID pairs, add to array
      const friendUID = users.find(userId => userId !== uid);
      if (friendUID) {
        friendUIDs.push(friendUID);
      }
    });

    return friendUIDs;
  } catch (error) {
    console.error('Error fetching friendships:', error);
    return [];
  }
}
