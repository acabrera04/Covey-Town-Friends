// Friendship class representing an accepted friendship
export class Friendship {
  id: string;

  users: string[];

  createdAt: Date;

  constructor(userId1: string, userId2: string, createdAt?: Date, id?: string) {
    this.id = id || '';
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

  toJSON(): Record<string, unknown> {
    return {
      id: this.id,
      users: this.users,
      createdAt: this.createdAt.toISOString(),
    };
  }

  static fromJSON(data: Record<string, any>): Friendship {
    return new Friendship(data.userId1, data.userId2, new Date(data.createdAt), data.id);
  }
}
