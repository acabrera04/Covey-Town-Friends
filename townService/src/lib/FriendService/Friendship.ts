export interface FriendshipSerialized {
  id?: string;
  users: string[];
  createdAt: string;
}

// Friendship class representing an accepted friendship
export class Friendship {
  id: string | undefined;

  users: string[];

  createdAt: Date;

  constructor(userId1: string, userId2: string, createdAt?: Date, id?: string | undefined) {
    this.id = id || undefined;
    // Store user IDs in consistent order for easier querying
    this.users = [userId1, userId2].sort();
    this.createdAt = createdAt || new Date();
  }

  // Check if a user is part of this friendship
  includesUser(userId: string): boolean {
    return this.users.includes(userId);
  }

  // Get the other user in the friendship
  getOtherUserId(userId: string): string | null {
    if (!this.includesUser(userId)) return null;
    return this.users[0] === userId ? this.users[1] : this.users[0];
  }

  toJSON(): FriendshipSerialized {
    return {
      id: this.id,
      users: this.users,
      createdAt: this.createdAt.toISOString(),
    };
  }

  static fromJSON(data: FriendshipSerialized): Friendship {
    if (!Array.isArray(data.users) || data.users.length < 2) {
      throw new Error('Invalid friendship data: users array must contain two user IDs');
    }
    return new Friendship(data.users[0], data.users[1], new Date(data.createdAt), data.id);
  }
}
