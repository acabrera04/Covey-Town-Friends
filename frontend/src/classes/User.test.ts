import User from './User';

describe('townService User', () => {
  /**
   * Verify that toJSON returns the expected fields and that dates
   * are converted to ISO strings suitable for storage.
   */
  it('toJSON produces ISO date strings and expected keys', () => {
    const createdAt = new Date('2022-01-01T00:00:00.000Z');
    const lastLoginAt = new Date('2022-02-02T12:34:56.789Z');
    const u = new User('u1', 'a@b.c', 'Display', createdAt, lastLoginAt, 'http://photo');

    const j = u.toJSON();

    // Basic fields are present
    expect(j.id).toBe('u1');
    expect(j.email).toBe('a@b.c');
    expect(j.displayName).toBe('Display');

    // Dates are ISO strings
    expect(typeof j.createdAt).toBe('string');
    expect(j.createdAt).toBe(createdAt.toISOString());
    expect(typeof j.lastLoginAt).toBe('string');
    expect(j.lastLoginAt).toBe(lastLoginAt.toISOString());

    // New implementation includes optional photoURL when provided
    expect(j.photoURL).toBe('http://photo');
  });

  it('toJSON omits photoURL when empty', () => {
    const u = new User('u2', 'b@c.d', 'NoPhoto');
    const j = u.toJSON();
    expect(j.photoURL).toBeUndefined();
  });

  /**
   * fromJSON should accept a stored record (with ISO date strings) and
   * reconstruct a User instance with Date objects for the date fields.
   */
  it('fromJSON reconstructs instance and parses dates', () => {
    const createdAt = new Date('2020-05-05T05:05:05.000Z');
    const lastLoginAt = new Date('2021-06-06T06:06:06.000Z');

    const record = {
      id: 'uid123',
      email: 'user@example.com',
      displayName: 'User Name',
      photoURL: 'http://image',
      createdAt: createdAt.toISOString(),
      lastLoginAt: lastLoginAt.toISOString(),
    } as Record<string, unknown>;

    const u = User.fromJSON(record);

    expect(u.id).toBe('uid123');
    expect(u.email).toBe('user@example.com');
    expect(u.displayName).toBe('User Name');
    expect(u.photoURL).toBe('http://image');
    expect(u.createdAt instanceof Date).toBeTruthy();
    expect(u.lastLoginAt instanceof Date).toBeTruthy();
    expect(u.createdAt.toISOString()).toBe(createdAt.toISOString());
    expect(u.lastLoginAt.toISOString()).toBe(lastLoginAt.toISOString());
  });

  /**
   * Ensure the constructor's defaulting behaviour sets createdAt and lastLoginAt
   * to Date objects when none are supplied.
   */
  it('constructor defaults createdAt and lastLoginAt to now when omitted', () => {
    const u = new User('id-x', 'x@y.z', 'X');
    expect(u.createdAt instanceof Date).toBeTruthy();
    expect(u.lastLoginAt instanceof Date).toBeTruthy();
  });

  /**
   * fromJSON should validate input and throw when passed invalid data
   * or when required fields are missing.
   */
  it('fromJSON throws on invalid input or missing fields', () => {
    // invalid non-object input
    // @ts-expect-error test invalid input
    expect(() => User.fromJSON(null)).toThrow('Invalid user data');

    // missing required fields should throw the specific error
    expect(() => User.fromJSON({} as Record<string, unknown>)).toThrow(
      'Missing required user fields: id, email, displayName',
    );
  });
});
