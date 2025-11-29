export interface FriendRequestSerialized {
  senderId: string;
  receiverId: string;
  createdAt: string;
  id: string;
}

// FriendRequest class representing a friend request
export class FriendRequest {
  id?: string;

  senderId: string;

  receiverId: string;

  createdAt: Date;

  constructor(senderId: string, receiverId: string, createdAt?: Date, id?: string) {
    this.id = id || undefined;
    this.senderId = senderId;
    this.receiverId = receiverId;
    this.createdAt = createdAt || new Date();
  }

  toJSON(): FriendRequestSerialized {
    if (this.id === undefined) {
      throw new Error('Friend Request ID is undefined');
    }
    return {
      senderId: this.senderId,
      receiverId: this.receiverId,
      createdAt: this.createdAt.toISOString(),
      id: this.id,
    };
  }

  static fromJSON(data: FriendRequestSerialized): FriendRequest {
    return new FriendRequest(data.senderId, data.receiverId, new Date(data.createdAt), data.id);
  }
}
