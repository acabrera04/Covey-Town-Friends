import { Filter } from 'firebase-admin/firestore';
import { log } from 'console';
import { receiveMessageOnPort } from 'worker_threads';
import FriendServiceError from '../../FriendServiceError';
import { FriendRequest, FriendRequestStatus } from './FriendRequest';
import { Friendship } from './Friendship';
import User from '../User';
import admin, { db } from '../FirebaseAdmin';
import { logError } from '../../Utils';

// Service class to manage friend operations
export default class FriendService {
  /**
   * Given two firebaseUIDs, save a friend request in firestore
   *
   * @param senderId firebaseUID of the person sending the friend request
   * @param receiverId firebaseUID of the person receiving the request
   * @returns the friend request object
   */
  async sendFriendRequest(senderId: string, receiverId: string): Promise<FriendRequest> {
    if (senderId === receiverId) {
      throw new FriendServiceError(400, 'Cannot send friend request to yourself');
    }

    // TODO: Check for existing friendship or pending request
    await this._checkFriendRequest(senderId, receiverId);

    const request = new FriendRequest(senderId, receiverId, FriendRequestStatus.PENDING);

    // Save to database
    await this._saveFriendRequest(request);

    this._clearRequestsCache(senderId);
    this._clearRequestsCache(receiverId);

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
    this._clearFriendsCache(request.senderId);
    this._clearFriendsCache(request.receiverId);

    this._clearRequestsCache(request.senderId);
    this._clearRequestsCache(request.receiverId);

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
      throw new FriendServiceError(400, 'Cannot remove yourself');
    }

    // Delete friendship
    await this._deleteFriendship(userId, friendId);
    // Clear cache
    this._clearFriendsCache(userId);
    this._clearFriendsCache(friendId);
  }

  private static _friendsCache = new Map<string, { timestamp: number; data: User[] }>();

  private static _requestsCache = new Map<string, { timestamp: number; data: FriendRequest[] }>();

  private static readonly _cacheTtl = 300 * 1000; // 5 minutes - TODO: tune this later

  // Clear the friends list cache for a specific user
  private _clearFriendsCache(userId: string) {
    FriendService._friendsCache.delete(userId);
  }

  private _clearRequestsCache(userId: string) {
    FriendService._requestsCache.delete(userId);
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
    const now = Date.now();
    const cached = FriendService._requestsCache.get(userId);

    if (cached && now - cached.timestamp < FriendService._cacheTtl) {
      return cached.data;
    }

    const friendRequestList: FriendRequest[] = [];
    try {
      const friendRequestsRef = db.collection('friend_requests');

      // create query where the provided userId is in one of the pairs
      const querySnapshot = await friendRequestsRef
        .where(
          Filter.or(
            Filter.where('senderId', '==', userId),
            Filter.where('receiverId', '==', userId),
          ),
        )
        .get();

      querySnapshot.forEach(requestDoc => {
        const requestData = requestDoc.data();
        log(
          `id=${requestDoc.id}, senderId=${requestData.senderId}, receiverId=${requestData.receiverId}, status=${requestData.status}, createdAt=${requestData.createdAt}`,
        );
        const requestRecord = new FriendRequest(
          requestData.senderId ?? '',
          requestData.receiverId ?? '',
          requestData.status ?? '',
          requestData.createdAt.toDate() ?? undefined,
          requestDoc.id,
        );

        friendRequestList.push(requestRecord);
      });

      FriendService._requestsCache.set(userId, { timestamp: now, data: friendRequestList });
      return friendRequestList;
    } catch (error) {
      logError(error);
      return [];
    }
  }

  // Database interaction methods
  private async _saveFriendRequest(request: FriendRequest): Promise<void> {
    const friendRequestsDocRef = db.collection('friend_requests').doc();
    request.id = friendRequestsDocRef.id;
    await friendRequestsDocRef.set({
      senderId: request.senderId,
      receiverId: request.receiverId,
      status: request.status,
      createdAt: request.createdAt,
    });
  }

  private async _updateFriendRequest(id: string, updatedRequestStatus: string): Promise<void> {
    const friendRequestsRef = db.collection('friend_requests');
    await friendRequestsRef.doc(id).update('status', updatedRequestStatus);
  }

  private async _getFriendRequest(id: string): Promise<FriendRequest> {
    const friendRequestsRef = db.collection('friend_requests');
    const docSnapshot = await friendRequestsRef.doc(id).get();

    if (!docSnapshot.exists) {
      throw new FriendServiceError(404, `Friend request with id ${id} not found`);
    }

    const data = docSnapshot.data();
    if (!data) {
      throw new FriendServiceError(400, `Invalid friend request data for id ${id}`);
    }

    return new FriendRequest(data.senderId, data.receiverId, data.status, data.createdAt, id);
  }

  private async _deleteFriendRequest(id: string): Promise<void> {
    const friendRequestsRef = db.collection('friend_requests');
    await friendRequestsRef.doc(id).delete();
  }

  private async _saveFriendship(friendship: Friendship): Promise<void> {
    const friendShipRef = db.collection('friendships');
    await friendShipRef.add({
      createdAt: friendship.createdAt,
      users: friendship.users,
    });
  }

  private async _deleteFriendship(user1Id: string, user2Id: string): Promise<void> {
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
      throw new FriendServiceError(404, `Friendship between ${user1Id} and ${user2Id} not found`);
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

          const userRecord = new User(
            userData.email ?? '',
            userData.displayName ?? '',
            userDoc.id,
            userData.createdAt.toDate() ?? undefined,
            userData.lastLoginAt.toDate() ?? undefined,
            userData.photoURL ?? '',
          );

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

  private async _checkFriendRequest(senderId: string, receiverId: string): Promise<void> {
    const friendsList = await this.getFriends(senderId);
    const alreadyFriends = friendsList.some(user => user.id === receiverId);
    if (alreadyFriends) throw new FriendServiceError(400, 'Users are already friends');
    let friendRequests = await this.getPendingRequests(senderId);
    const existingSenderRequests = friendRequests.some(request => request.senderId === receiverId);
    friendRequests = await this.getPendingRequests(receiverId);
    const existingReceiverRequests = friendRequests.some(
      request => request.senderId === receiverId,
    );
    if (existingSenderRequests || existingReceiverRequests)
      throw new FriendServiceError(400, 'Friend Request has already been sent');
  }
}
