import { FriendRequestStatus } from '../types/FriendRequestStatus';
import { FriendRequest } from '../types/FriendRequest';
import { Friendship } from '../types/Friendship';
import { User } from '../types/User';

// Service class to manage friend operations
export class FriendService {
  // Send a friend request
  async sendFriendRequest(
    senderId: string,
    receiverId: string,
    message?: string,
  ): Promise<FriendRequest> {
    // Validate users exist
    if (senderId === receiverId) {
      throw new Error('Cannot send friend request to yourself');
    }

    // Check for existing friendship or pending request
    // (Implementation depends on your database layer)

    const requestId = this.generateId();
    const request = new FriendRequest(
      requestId,
      senderId,
      receiverId,
      FriendRequestStatus.PENDING,
      message,
    );

    // Save to database
    await this.saveFriendRequest(request);

    return request;
  }

  // Accept a friend request and create friendship
  async acceptFriendRequest(requestId: string): Promise<Friendship> {
    const request = await this.getFriendRequest(requestId);

    if (!request.isPending()) {
      throw new Error('Friend request is not pending');
    }

    request.accept();
    await this.updateFriendRequest(request);

    // Create friendship
    const friendshipId = this.generateId();
    const friendship = new Friendship(friendshipId, request.senderId, request.receiverId);
    await this.saveFriendship(friendship);

    return friendship;
  }

  // Get all friends for a user
  async getFriends(userId: string): Promise<User[]> {
    const friendships = await this.getFriendshipsForUser(userId);
    const friendIds = friendships.map(f => f.getOtherUserId(userId)).filter(id => id !== null);
    return await this.getUsersByIds(friendIds as string[]);
  }

  // Get pending friend requests for a user
  async getPendingRequests(userId: string): Promise<FriendRequest[]> {
    // Implementation depends on your database
    return [];
  }

  // Database interaction methods (implement based on your DB choice)
  private async saveFriendRequest(request: FriendRequest): Promise<void> {
    // TODO: Implement database save
  }

  private async updateFriendRequest(request: FriendRequest): Promise<void> {
    // TODO: Implement database update
  }

  private async getFriendRequest(id: string): Promise<FriendRequest> {
    // TODO: Implement database fetch
    throw new Error('Not implemented');
  }

  private async saveFriendship(friendship: Friendship): Promise<void> {
    // TODO: Implement database save
  }

  private async getFriendshipsForUser(userId: string): Promise<Friendship[]> {
    // TODO: Implement database query
    return [];
  }

  private async getUsersByIds(ids: string[]): Promise<User[]> {
    // TODO: Implement database query
    return [];
  }

  private generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}
