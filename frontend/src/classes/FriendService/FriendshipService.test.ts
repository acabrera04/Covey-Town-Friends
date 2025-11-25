import { FriendService } from './FriendService';
import { FriendRequest } from './FriendRequest';
import { getDocs, collection, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import User from '../User';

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
    FriendService.clearCacheForTests();
  });

  it('returns an empty array when no friendships are found', async () => {
    (getDocs as jest.Mock).mockResolvedValue({ forEach: jest.fn() });

    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest.fn().mockResolvedValue([]);

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);
    expect(collection).toHaveBeenCalledWith(db, 'friendships');
    expect(where).toHaveBeenCalledWith('users', 'array-contains', mockUID);
    expect(extendedFriendFuncs._getUsersByIds).toHaveBeenCalledWith([]);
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
    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) =>
        ids.map(id => new User('', '', new Date(), new Date(), '', id)),
      );

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends.map(f => f.id)).toEqual(['friendA', 'friendB', 'friendC']);
    expect(extendedFriendFuncs._getUsersByIds).toHaveBeenCalledWith([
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
    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) =>
        ids.map(id => new User('', '', new Date(), new Date(), '', id)),
      );

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends.map(f => f.id)).toEqual(['friendA', 'friendB']);
  });

  it('handles errors gracefully and returns an empty array', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    (getDocs as jest.Mock).mockRejectedValue(new Error('Firestore error'));
    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);

    errorSpy.mockRestore();
  });

  describe('caching', () => {
    it('returns cached friends without querying Firestore on subsequent calls', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      (getDocs as jest.Mock).mockResolvedValue({
        forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
      });
      const extendedFriendFuncs = friendFuncs as unknown as {
        _getUsersByIds: (ids: string[]) => Promise<User[]>;
      };
      extendedFriendFuncs._getUsersByIds = jest
        .fn()
        .mockImplementation(async (ids: string[]) =>
          ids.map(id => new User('', '', new Date(), new Date(), '', id)),
        );

      // initial call - should query Firestore
      await friendFuncs.getFriends(mockUID);
      expect(getDocs).toHaveBeenCalledTimes(1);

      // second call - should use cache
      const friends = await friendFuncs.getFriends(mockUID);
      expect(friends.map(f => f.id)).toEqual(['friendA']);
      expect(getDocs).toHaveBeenCalledTimes(1); // Call count should remain 1
    });

    it('refetches friends after cache TTL expires', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      (getDocs as jest.Mock).mockResolvedValue({
        forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
      });
      const extendedFriendFuncs = friendFuncs as unknown as {
        _getUsersByIds: (ids: string[]) => Promise<User[]>;
      };
      extendedFriendFuncs._getUsersByIds = jest
        .fn()
        .mockImplementation(async (ids: string[]) =>
          ids.map(id => new User('', '', new Date(), new Date(), '', id)),
        );

      // Mock Date.now
      const realDateNow = Date.now.bind(global.Date);
      const dateNowStub = jest.fn(() => 1000);
      global.Date.now = dateNowStub;

      try {
        // initial call - should query Firestore
        await friendFuncs.getFriends(mockUID);
        expect(getDocs).toHaveBeenCalledTimes(1);

        // jump to the future beyond cache TTL
        dateNowStub.mockReturnValue(1000 + 300001);

        // second call - should refetch
        const friends = await friendFuncs.getFriends(mockUID);
        expect(friends.map(f => f.id)).toEqual(['friendA']);
        expect(getDocs).toHaveBeenCalledTimes(2);
      } finally {
        global.Date.now = realDateNow;
      }
    });

    it('clears cache when a friendship is added or removed', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      (getDocs as jest.Mock).mockResolvedValue({
        forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
      });
      const extendedFriendFuncs = friendFuncs as unknown as {
        _getUsersByIds: (ids: string[]) => Promise<User[]>;
        _getFriendRequest: (id: string) => Promise<FriendRequest>;
      };
      extendedFriendFuncs._getUsersByIds = jest
        .fn()
        .mockImplementation(async (ids: string[]) =>
          ids.map(id => new User('', '', new Date(), new Date(), '', id)),
        );

      // initial call - should query Firestore
      await friendFuncs.getFriends(mockUID);
      expect(getDocs).toHaveBeenCalledTimes(1);

      // second call - should use cache
      const friends = await friendFuncs.getFriends(mockUID);
      expect(friends.map(f => f.id)).toEqual(['friendA']);
      expect(getDocs).toHaveBeenCalledTimes(1); // Call count should remain 1

      // mock _getFriendRequest to return a request involving mockUID so cache is cleared
      extendedFriendFuncs._getFriendRequest = jest
        .fn()
        .mockResolvedValue(new FriendRequest(mockUID, 'friendB'));

      await friendFuncs.acceptFriendRequest('request123'); // simulate friendship change

      // third call after simulating friendship change - should refetch
      await friendFuncs.getFriends(mockUID);
      expect(getDocs).toHaveBeenCalledTimes(2);
    });
  });
});
