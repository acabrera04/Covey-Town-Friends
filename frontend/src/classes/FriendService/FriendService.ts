// TODO: Implement class methods and remove this linter bypass
/* eslint-disable @typescript-eslint/no-unused-vars */
import { FriendRequestStatus } from './FriendRequestStatus';
import { FriendRequest } from './FriendRequest';
import { Friendship } from './Friendship';
import User from '../User';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

// Service class to manage friend operations
export class FriendService {
  async sendFriendRequest(senderId: string, receiverId: string): Promise<FriendRequest> {
    // TODO: Validate users exist

    if (senderId === receiverId) {
      throw new Error('Cannot send friend request to yourself');
    }

    // TODO: Check for existing friendship or pending request

    const request = new FriendRequest(senderId, receiverId, FriendRequestStatus.PENDING);

    // Save to database
    await this._saveFriendRequest(request);

    return request;
  }

  // Accept a friend request and create friendship
  async acceptFriendRequest(requestId: string): Promise<Friendship> {
    const request = await this._getFriendRequest(requestId);

    if (!request.isPending()) {
      throw new Error('Friend request is not pending');
    }

    request.accept();
    await this._updateFriendRequest(request);

    // Create friendship
    const friendship = new Friendship(request.senderId, request.receiverId);
    await this._saveFriendship(friendship);
    await this._deleteFriendRequest(request);
    return friendship;
  }

  // Get all friends for a user
  async getFriends(userId: string): Promise<User[]> {
    const friendIdList: string[] = [];
    try {
      const friendshipsRef = collection(db, 'friendships');

      // create query where the provided userId is in one of the pairs
      const q = query(friendshipsRef, where('users', 'array-contains', userId));
      const querySnapshot = await getDocs(q);

      querySnapshot.forEach(doc => {
        const data = doc.data();
        const users: string[] = data.users;

        // get friend userIds from the userId pairs, add to array
        const frienduserId = users.find(friendId => friendId !== userId);
        if (frienduserId) {
          friendIdList.push(frienduserId);
        }
      });
      return await this._getUsersByIds(friendIdList);
    } catch (error) {
      console.error('Error fetching friendships:', error);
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
    // TODO: Implement database save
  }

  private async _updateFriendRequest(request: FriendRequest): Promise<void> {
    // TODO: Implement database update
  }

  private async _getFriendRequest(id: string): Promise<FriendRequest> {
    // TODO: Implement database fetch
    throw new Error('Not implemented');
  }

  private async _deleteFriendRequest(request: FriendRequest): Promise<void> {
    // TODO: Replace with actual deletion logic once collection name finalized
  }

  private async _saveFriendship(friendship: Friendship): Promise<void> {
    // TODO: Implement database save
  }

  private async _getFriendshipsForUser(userId: string): Promise<Friendship[]> {
    // TODO: Implement database query
    return [];
  }

  private async _getUsersByIds(userIds: string[]): Promise<User[]> {
    if (!userIds || userIds.length === 0) return [];

    try {
      const usersCollectionRef = collection(db, 'users');
      const usersById = new Map<string, User>();

      // Firestore 'in' queries are limited to 10 items, so process ids in chunks of 10
      for (let startIndex = 0; startIndex < userIds.length; startIndex += 10) {
        const idBatch = userIds.slice(startIndex, startIndex + 10);
        const usersQuery = query(usersCollectionRef, where('__name__', 'in', idBatch));
        const querySnapshot = await getDocs(usersQuery);

        querySnapshot.forEach(userDoc => {
          const userData = userDoc.data();

          const userRecord = {
            id: userDoc.id,
            bio: userData.bio ?? '',
            createdAt: userData.createdAt ?? null,
            displayName: userData.displayName ?? '',
            email: userData.email ?? '',
            lastLoginAt: userData.lastLoginAt ?? null,
            photoURL: userData.photoURL ?? '',
          } as unknown as User;

          usersById.set(userDoc.id, userRecord);
        });
      }

      // Return users in the same order as requested, omitting any missing users
      return userIds.map(id => usersById.get(id)).filter((u): u is User => !!u);
    } catch (err) {
      console.error('Error fetching users by ids:', err);
      return [];
    }
  }
}
