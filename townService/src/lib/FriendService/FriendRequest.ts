export enum FriendRequestStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export interface FriendRequestSerialized {
  senderId: string;
  receiverId: string;
  status: FriendRequestStatus;
  createdAt: string;
  id: string;
}

// FriendRequest class representing a friend request
export class FriendRequest {
  id: string;

  senderId: string;

  receiverId: string;

  status: FriendRequestStatus;

  createdAt: Date;

  constructor(
    senderId: string,
    receiverId: string,
    status: FriendRequestStatus,
    createdAt?: Date,
    id?: string,
  ) {
    this.id = id || '';
    this.senderId = senderId;
    this.receiverId = receiverId;
    this.status = status;
    this.createdAt = createdAt || new Date();
  }

  toJSON(): FriendRequestSerialized {
    /*     if (this.id === undefined) {
      throw new Error('Friend Request ID is undefined');
    } */
    return {
      senderId: this.senderId,
      receiverId: this.receiverId,
      status: this.status,
      createdAt: this.createdAt.toISOString(),
      id: this.id,
    };
  }

  static fromJSON(data: FriendRequestSerialized): FriendRequest {
    return new FriendRequest(
      data.senderId,
      data.receiverId,
      data.status,
      new Date(data.createdAt),
      data.id,
    );
  }
}
