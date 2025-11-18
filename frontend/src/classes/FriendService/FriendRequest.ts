import { FriendRequestStatus } from './FriendRequestStatus';

export interface FriendRequestSerialized {
  senderId: string;
  receiverId: string;
  status: FriendRequestStatus;
  message?: string;
  createdAt: string;
  updatedAt: string;
  id: string;
}

// FriendRequest class representing a friend request
export class FriendRequest {
  id: string;

  senderId: string;

  receiverId: string;

  status: FriendRequestStatus;

  message?: string;

  createdAt: Date;

  updatedAt: Date;

  constructor(
    senderId: string,
    receiverId: string,
    status: FriendRequestStatus = FriendRequestStatus.PENDING,
    message?: string,
    createdAt?: Date,
    updatedAt?: Date,
    id?: string,
  ) {
    this.id = id || '';
    this.senderId = senderId;
    this.receiverId = receiverId;
    this.status = status;
    this.message = message;
    this.createdAt = createdAt || new Date();
    this.updatedAt = updatedAt || new Date();
  }

  // Accept the friend request
  accept(): void {
    this.status = FriendRequestStatus.ACCEPTED;
    this.updatedAt = new Date();
  }

  // Reject the friend request
  reject(): void {
    this.status = FriendRequestStatus.REJECTED;
    this.updatedAt = new Date();
  }

  // Cancel the friend request (by sender)
  cancel(): void {
    this.status = FriendRequestStatus.CANCELLED;
    this.updatedAt = new Date();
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
      message: this.message,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
      id: this.id,
    };
  }

  static fromJSON(data: FriendRequestSerialized): FriendRequest {
    return new FriendRequest(
      data.senderId,
      data.receiverId,
      data.status,
      data.message,
      new Date(data.createdAt),
      new Date(data.updatedAt),
      data.id,
    );
  }
}
