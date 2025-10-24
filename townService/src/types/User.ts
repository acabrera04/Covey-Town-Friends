
// User class representing a user in the system
export class User {
  id: string;
  username: string;
  email: string;
  displayName: string;
  createdAt: Date;
  updatedAt: Date;
  
  constructor(
    id: string,
    username: string,
    email: string,
    displayName: string,
    createdAt?: Date,
    updatedAt?: Date
  ) {
    this.id = id;
    this.username = username;
    this.email = email;
    this.displayName = displayName;
    this.createdAt = createdAt || new Date();
    this.updatedAt = updatedAt || new Date();
  }

  // Convert to plain object for database storage
  toJSON(): Record<string, any> {
    return {
      id: this.id,
      username: this.username,
      email: this.email,
      displayName: this.displayName,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString()
    };
  }

  // Create User instance from database record
  static fromJSON(data: Record<string, any>): User {
    return new User(
      data.id,
      data.username,
      data.email,
      data.displayName,
      new Date(data.createdAt),
      new Date(data.updatedAt)
    );
  }
}

