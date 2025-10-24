// Friendship class representing an accepted friendship
export class Friendship {
  id: string;
  userId1: string;
  userId2: string;
  createdAt: Date;

  constructor(id: string, userId1: string, userId2: string, createdAt?: Date) {
    this.id = id;
    // Store user IDs in consistent order for easier querying
    [this.userId1, this.userId2] = [userId1, userId2].sort();
    this.createdAt = createdAt || new Date();
  }

  // Check if a user is part of this friendship
  includesUser(userId: string): boolean {
    return this.userId1 === userId || this.userId2 === userId;
  }

  // Get the other user in the friendship
  getOtherUserId(userId: string): string | null {
    if (this.userId1 === userId) return this.userId2;
    if (this.userId2 === userId) return this.userId1;
    return null;
  }

  toJSON(): Record<string, any> {
    return {
      id: this.id,
      userId1: this.userId1,
      userId2: this.userId2,
      createdAt: this.createdAt.toISOString(),
    };
  }

  static fromJSON(data: Record<string, any>): Friendship {
    return new Friendship(data.id, data.userId1, data.userId2, new Date(data.createdAt));
  }
}
