import { getFriendsOfUser } from './friends';
import { getDocs, collection, where } from 'firebase/firestore';
import { db } from './firebase';

jest.mock('firebase/firestore', () => ({
  getFirestore: jest.fn(),
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  getDocs: jest.fn(),
}));

describe('getFriendsOfUser', () => {
  const mockUID = 'user123';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns an empty array when no friendships are found', async () => {
    (getDocs as jest.Mock).mockResolvedValue({ forEach: jest.fn() });

    const friends = await getFriendsOfUser(mockUID);
    expect(friends).toEqual([]);
    expect(collection).toHaveBeenCalledWith(db, 'friendships');
    expect(where).toHaveBeenCalledWith('users', 'array-contains', mockUID);
  });

  it('returns a list of friend UIDs excluding the current user', async () => {
    const mockDocs = [
      { data: () => ({ users: [mockUID, 'friendA'] }) },
      { data: () => ({ users: ['friendB', mockUID] }) },
      { data: () => ({ users: ['friendC', mockUID] }) },
    ];

    (getDocs as jest.Mock).mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
    });

    const friends = await getFriendsOfUser(mockUID);
    expect(friends).toEqual(['friendA', 'friendB', 'friendC']);
  });

  it('ignores malformed friendship documents without valid users array', async () => {
    const mockDocs = [
      { data: () => ({ users: [mockUID, 'friendA'] }) },
      { data: () => ({ users: [mockUID] }) }, // malformed
      { data: () => ({ users: ['friendB', mockUID] }) },
    ];

    (getDocs as jest.Mock).mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
    });

    const friends = await getFriendsOfUser(mockUID);
    expect(friends).toEqual(['friendA', 'friendB']);
  });

  it('handles errors gracefully and returns an empty array', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (getDocs as jest.Mock).mockRejectedValue(new Error('Firestore error'));

    const friends = await getFriendsOfUser(mockUID);
    expect(friends).toEqual([]);

    errorSpy.mockRestore();
  });
});
