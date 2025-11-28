import { FriendRequest } from './FriendRequest';
import { Friendship } from './Friendship';
import User from '../User';
import admin from '../FirebaseAdmin';
import { logError } from '../../Utils';

// Service class to manage friend operations
export default class FriendService {
  async sendFriendRequest(senderId: string, receiverId: string): Promise<FriendRequest> {
    // TODO: Validate users exist

    if (senderId === receiverId) {
      throw new Error('Cannot send friend request to yourself');
    }

    // TODO: Check for existing friendship or pending request

    const request = new FriendRequest(senderId, receiverId);

    // Save to database
    await this._saveFriendRequest(request);

    return request;
  }

  // Accept a friend request and create friendship
  async acceptFriendRequest(requestId: string): Promise<Friendship> {
    const request = await this._getFriendRequest(requestId);

    // Create friendship
    const friendship = new Friendship(request.senderId, request.receiverId);
    await this._saveFriendship(friendship);
    await this._deleteFriendRequest(request);

    // Clear friendship cache for these users
    this._clearCache(request.senderId);
    this._clearCache(request.receiverId);

    return friendship;
  }

  async rejectFriendRequest(requestId: string): Promise<void> {
    const request = await this._getFriendRequest(requestId);
    await this._deleteFriendRequest(request);
  }

  async cancelFriendRequest(requestId: string): Promise<void> {
    const request = await this._getFriendRequest(requestId);
    await this._deleteFriendRequest(request);
  }

  private static _friendsCache = new Map<string, { timestamp: number; data: User[] }>();

  private static readonly _cacheTtl = 300 * 1000; // 5 minutes - TODO: tune this later

  // Clear the friends list cache for a specific user
  private _clearCache(userId: string) {
    FriendService._friendsCache.delete(userId);
  }

  // Clear the entire cache (workaround for unit testing)
  static clearCacheForTests() {
    FriendService._friendsCache.clear();
  }

  // Get all friends for a user
  async getFriends(userId: string): Promise<User[]> {
    const now = Date.now();
    const cached = FriendService._friendsCache.get(userId);

    if (cached && now - cached.timestamp < FriendService._cacheTtl) {
      return cached.data;
    }

    const friendIdList: string[] = [];
    try {
      const db = admin.firestore();
      const friendshipsRef = db.collection('friendships');

      // create query where the provided userId is in one of the pairs
      const querySnapshot = await friendshipsRef.where('users', 'array-contains', userId).get();

      querySnapshot.forEach(doc => {
        const data = doc.data();
        const { users } = data;

        // get friend userIds from the userId pairs, add to array
        const frienduserId = users.find((friendId: string) => friendId !== userId);
        if (frienduserId) {
          friendIdList.push(frienduserId);
        }
      });
      const friends = await this._getUsersByIds(friendIdList);
      FriendService._friendsCache.set(userId, { timestamp: now, data: friends });
      return friends;
    } catch (error) {
      logError(error);
      return [];
    }
  }

  // Get pending friend requests for a user
  async getPendingRequests(userId: string): Promise<FriendRequest[]> {
    try {
      const db = admin.firestore();
      const friendRequestsRef = db.collection('friendRequests');

      // Get requests where user is the receiver
      const receivedSnapshot = await friendRequestsRef.where('receiverId', '==', userId).get();

      const requests: FriendRequest[] = [];
      receivedSnapshot.forEach(doc => {
        const data = doc.data();
        requests.push(
          new FriendRequest(data.senderId, data.receiverId, new Date(data.createdAt), doc.id),
        );
      });

      return requests;
    } catch (error) {
      logError(error);
      return [];
    }
  }

  // Database interaction methods
  private async _saveFriendRequest(request: FriendRequest): Promise<void> {
    const db = admin.firestore();
    const docRef = await db.collection('friendRequests').add({
      senderId: request.senderId,
      receiverId: request.receiverId,
      createdAt: request.createdAt.toISOString(),
    });
    request.id = docRef.id;
  }

  private async _updateFriendRequest(request: FriendRequest): Promise<void> {
    if (!request.id) {
      throw new Error('Friend request ID is required for update');
    }
    const db = admin.firestore();
    await db.collection('friendRequests').doc(request.id).update({
      senderId: request.senderId,
      receiverId: request.receiverId,
      createdAt: request.createdAt.toISOString(),
    });
  }

  private async _getFriendRequest(id: string): Promise<FriendRequest> {
    const db = admin.firestore();
    const doc = await db.collection('friendRequests').doc(id).get();

    if (!doc.exists) {
      throw new Error('Friend request not found');
    }

    const data = doc.data();
    if (!data) {
      throw new Error('Friend request data is empty');
    }

    return new FriendRequest(data.senderId, data.receiverId, new Date(data.createdAt), doc.id);
  }

  private async _deleteFriendRequest(request: FriendRequest): Promise<void> {
    if (!request.id) {
      throw new Error('Friend request ID is required for deletion');
    }
    const db = admin.firestore();
    await db.collection('friendRequests').doc(request.id).delete();
  }

  private async _saveFriendship(friendship: Friendship): Promise<void> {
    const db = admin.firestore();
    const docRef = await db.collection('friendships').add({
      users: friendship.users,
      createdAt: friendship.createdAt.toISOString(),
    });
    friendship.id = docRef.id;

    // Invalidate the friends list cache for both users
    this._clearCache(friendship.users[0]);
    this._clearCache(friendship.users[1]);
  }

  private async _getUsersByIds(userIds: string[]): Promise<User[]> {
    if (!userIds || userIds.length === 0) return [];

    try {
      const db = admin.firestore();
      const usersCollectionRef = db.collection('users');
      const usersById = new Map<string, User>();

      // Firestore 'in' queries are limited to 10 items, so process ids in chunks of 10
      const promises = [];
      for (let startIndex = 0; startIndex < userIds.length; startIndex += 10) {
        const idBatch = userIds.slice(startIndex, startIndex + 10);
        promises.push(
          usersCollectionRef.where(admin.firestore.FieldPath.documentId(), 'in', idBatch).get(),
        );
      }

      const querySnapshots = await Promise.all(promises);

      querySnapshots.forEach(querySnapshot => {
        querySnapshot.forEach(userDoc => {
          const userData = userDoc.data();

          const userRecord = {
            id: userDoc.id,
            createdAt: userData.createdAt ?? null,
            displayName: userData.displayName ?? '',
            email: userData.email ?? '',
            lastLoginAt: userData.lastLoginAt ?? null,
            photoURL: userData.photoURL ?? '',
          } as unknown as User;

          usersById.set(userDoc.id, userRecord);
        });
      });

      // Return users in the same order as requested, omitting any missing users
      return userIds.map(id => usersById.get(id)).filter((u): u is User => !!u);
    } catch (err) {
      logError(err);
      return [];
    }
  }
}
