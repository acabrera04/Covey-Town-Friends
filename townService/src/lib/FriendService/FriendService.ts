// TODO: Implement class methods and remove this linter bypass
/* eslint-disable @typescript-eslint/no-unused-vars */
import { LocalList } from 'twilio/lib/rest/api/v2010/account/availablePhoneNumber/local';
import { FriendRequest } from './FriendRequest';
import { Friendship } from './Friendship';
import User from '../User';
import admin, { db } from '../FirebaseAdmin';
import { logError } from '../../Utils';

// Service class to manage friend operations
export default class FriendService {
  async sendFriendRequest(senderId: string, receiverId: string): Promise<FriendRequest> {
    // TODO: Validate users exist

    if (senderId === receiverId) {
      throw new Error('Cannot send friend request to yourself');
    }

    // TODO: Check for existing friendship or pending request

    const request = new FriendRequest(senderId, receiverId, 'pending');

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
    await this._deleteFriendRequest(requestId);

    // Clear friendship cache for these users
    this._clearCache(request.senderId);
    this._clearCache(request.receiverId);

    return friendship;
  }

  async rejectFriendRequest(requestId: string) {
    // TODO: Implement me
  }

  async cancelFriendRequest(requestId: string) {
    // TODO: Implement me
  }

  async removeFriend(userId: string, friendId: string): Promise<void> {
    // TODO: Validate users exist
    if (userId === friendId) {
      throw new Error('Cannot remove yourself');
    }

    // Delete friendship
    await this._deleteFriendship(userId, friendId);
    // Clear cache
    this._clearCache(userId);
    this._clearCache(friendId);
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
    // TODO: Implement get
    return [];
  }

  // Database interaction methods
  private async _saveFriendRequest(request: FriendRequest): Promise<void> {
    const friendRequestsRef = db.collection('friend_requests');
    await friendRequestsRef.add(request);
  }

  private async _updateFriendRequest(id: string, updatedRequestStatus: string): Promise<void> {
    const friendRequestsRef = db.collection('friend_requests');
    await friendRequestsRef.doc(id).update('status', updatedRequestStatus);
  }

  private async _getFriendRequest(id: string): Promise<FriendRequest> {
    const friendRequestsRef = db.collection('friend_requests');
    const docSnapshot = await friendRequestsRef.doc(id).get();

    if (!docSnapshot.exists) {
      throw new Error(`Friend request with id ${id} not found`);
    }

    const data = docSnapshot.data();
    if (!data) {
      throw new Error(`Invalid friend request data for id ${id}`);
    }

    return new FriendRequest(data.senderId, data.receiverId, data.status, data.createdAt, id);
  }

  private async _deleteFriendRequest(id: string): Promise<void> {
    const friendRequestsRef = db.collection('friend_requests');
    await friendRequestsRef.doc(id).delete();
  }

  private async _saveFriendship(friendship: Friendship): Promise<void> {
    const friendShipRef = db.collection('friendships');
    await friendShipRef.add(friendship);
  }

  private async _deleteFriendship(user1Id: string, user2Id: string): Promise<void> {
    // TODO: Implement database delete
    const friendShipRef = db.collection('friendships');
    const querySnapshot = await friendShipRef.where('users', 'array-contains', user1Id).get();

    const deletePromises: Promise<FirebaseFirestore.WriteResult>[] = [];
    querySnapshot.forEach(doc => {
      const data = doc.data();
      const { users } = data;

      const frienduserId = users.find((friendId: string) => friendId !== user1Id);
      if (frienduserId === user2Id) {
        deletePromises.push(doc.ref.delete());
      }
    });
    if (deletePromises.length === 0) {
      throw new Error(`Friendship between ${user1Id} and ${user2Id} not found`);
    }
    await Promise.all(deletePromises);
  }

  private async _getUsersByIds(userIds: string[]): Promise<User[]> {
    if (!userIds || userIds.length === 0) return [];

    try {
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
