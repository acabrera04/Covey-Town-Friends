import { FriendService } from './FriendService';
import { getDocs, collection, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

jest.mock('firebase/firestore', () => ({
  getFirestore: jest.fn(),
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  getDocs: jest.fn(),
}));

describe('friendFuncs.getFriends', () => {
  const mockUID = 'user123';
  let friendFuncs: FriendService;

  beforeEach(() => {
    jest.clearAllMocks();
    friendFuncs = new FriendService();
  });

  it('returns an empty array when no friendships are found', async () => {
    (getDocs as jest.Mock).mockResolvedValue({ forEach: jest.fn() });
    // _getUsersByIds will be called with an empty array; mock it to return []
    (friendFuncs as any)._getUsersByIds = jest.fn().mockResolvedValue([]);

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);
    expect(collection).toHaveBeenCalledWith(db, 'friendships');
    expect(where).toHaveBeenCalledWith('users', 'array-contains', mockUID);
    expect((friendFuncs as any)._getUsersByIds).toHaveBeenCalledWith([]);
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

    // Mock _getUsersByIds to return user objects for the given ids
    (friendFuncs as any)._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) => ids.map(id => ({ id } as any)));

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([{ id: 'friendA' }, { id: 'friendB' }, { id: 'friendC' }]);
    expect((friendFuncs as any)._getUsersByIds).toHaveBeenCalledWith([
      'friendA',
      'friendB',
      'friendC',
    ]);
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
    // Mock _getUsersByIds to echo back user objects for given ids
    (friendFuncs as any)._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) => ids.map(id => ({ id } as any)));

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([{ id: 'friendA' }, { id: 'friendB' }]);
  });

  it('handles errors gracefully and returns an empty array', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (getDocs as jest.Mock).mockRejectedValue(new Error('Firestore error'));
    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);

    errorSpy.mockRestore();
  });
});
