import { FriendRequestStatus } from '../classes/FriendRequestStatus';
import { FriendRequest } from '../classes/FriendRequest';
import { Friendship } from '../classes/Friendship';
import User from '../classes/User';

// Service class to manage friend operations
export class FriendService {
  async sendFriendRequest(
    senderId: string,
    receiverId: string,
    message?: string,
  ): Promise<FriendRequest> {
    // TODO: Validate users exist

    if (senderId === receiverId) {
      throw new Error('Cannot send friend request to yourself');
    }

    // TODO: Check for existing friendship or pending request

    const requestId = this._generateId();
    const request = new FriendRequest(
      requestId,
      senderId,
      receiverId,
      FriendRequestStatus.PENDING,
      message,
    );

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
    const friendshipId = this._generateId();
    const friendship = new Friendship(friendshipId, request.senderId, request.receiverId);
    await this._saveFriendship(friendship);

    return friendship;
  }

  // Get all friends for a user
  async getFriends(userId: string): Promise<User[]> {
    const friendships = await this._getFriendshipsForUser(userId);
    const friendIds = friendships.map(f => f.getOtherUserId(userId)).filter(id => id !== null);
    return this._getUsersByIds(friendIds as string[]);
  }

  // Get pending friend requests for a user
  async getPendingRequests(userId: string): Promise<FriendRequest[]> {
    // Implementation depends on your database
    return [];
  }

  // Database interaction methods (implement based on your DB choice)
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

  private async _saveFriendship(friendship: Friendship): Promise<void> {
    // TODO: Implement database save
  }

  private async _getFriendshipsForUser(userId: string): Promise<Friendship[]> {
    // TODO: Implement database query
    return [];
  }

  private async _getUsersByIds(ids: string[]): Promise<User[]> {
    // TODO: Implement database query
    return [];
  }

  private _generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}
