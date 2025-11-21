import { FriendRequestStatus } from './FriendRequestStatus';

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
    status: FriendRequestStatus = FriendRequestStatus.PENDING,
    createdAt?: Date,
    id?: string,
  ) {
    this.id = id || '';
    this.senderId = senderId;
    this.receiverId = receiverId;
    this.status = status;
    this.createdAt = createdAt || new Date();
  }

  // Accept the friend request
  accept(): void {
    this.status = FriendRequestStatus.ACCEPTED;
  }

  // Reject the friend request
  reject(): void {
    this.status = FriendRequestStatus.REJECTED;
  }

  // Cancel the friend request (by sender)
  cancel(): void {
    this.status = FriendRequestStatus.CANCELLED;
  }

  // Check if request is still pending
  isPending(): boolean {
    return this.status === FriendRequestStatus.PENDING;
  }

  toJSON(): FriendRequestSerialized {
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
