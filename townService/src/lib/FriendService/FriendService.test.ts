import FriendService from './FriendService';
import { FriendRequest } from './FriendRequest';
import User from '../User';

// Mock firebase-admin
const mockGet = jest.fn();
const mockWhere = jest.fn();
const mockCollection = jest.fn();
const mockAdd = jest.fn();
const mockDelete = jest.fn();
const mockDoc = jest.fn();

jest.mock('../FirebaseAdmin', () => ({
  firestore: Object.assign(
    () => ({
      collection: mockCollection,
    }),
    {
      FieldPath: {
        documentId: jest.fn().mockReturnValue('__name__'),
      },
    },
  ),
}));

describe('friendFuncs.getFriends', () => {
  const mockUID = 'user123';
  let friendFuncs: FriendService;

  beforeEach(() => {
    jest.clearAllMocks();
    friendFuncs = new FriendService();
    FriendService.clearCacheForTests();

    // Setup default chain
    mockAdd.mockResolvedValue({ id: 'mock-doc-id' });
    mockDelete.mockResolvedValue(undefined);
    mockDoc.mockReturnValue({ get: mockGet, delete: mockDelete });
    mockCollection.mockReturnValue({ where: mockWhere, get: mockGet, add: mockAdd, doc: mockDoc });
    mockWhere.mockReturnValue({ where: mockWhere, get: mockGet });
  });

  it('returns an empty array when no friendships are found', async () => {
    mockGet.mockResolvedValue({ forEach: jest.fn() });

    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest.fn().mockResolvedValue([]);

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);
    expect(mockCollection).toHaveBeenCalledWith('friendships');
    expect(mockWhere).toHaveBeenCalledWith('users', 'array-contains', mockUID);
    expect(extendedFriendFuncs._getUsersByIds).toHaveBeenCalledWith([]);
  });

  it('returns a list of friend UIDs excluding the current user', async () => {
    const mockDocs = [
      { data: () => ({ users: [mockUID, 'friendA'] }) },
      { data: () => ({ users: ['friendB', mockUID] }) },
      { data: () => ({ users: ['friendC', mockUID] }) },
    ];

    // We need to handle multiple calls to get() if _getUsersByIds calls it too.
    // But here we are mocking _getUsersByIds, so get() is only called for friendships.
    mockGet.mockResolvedValue({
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

    mockGet.mockResolvedValue({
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
    mockGet.mockRejectedValue(new Error('Firestore error'));

    const friends = await friendFuncs.getFriends(mockUID);
    expect(friends).toEqual([]);

    errorSpy.mockRestore();
  });

  describe('caching', () => {
    it('returns cached friends without querying Firestore on subsequent calls', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      mockGet.mockResolvedValue({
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
      expect(mockGet).toHaveBeenCalledTimes(1);

      // second call - should use cache
      const friends = await friendFuncs.getFriends(mockUID);
      expect(friends.map(f => f.id)).toEqual(['friendA']);
      expect(mockGet).toHaveBeenCalledTimes(1); // Call count should remain 1
    });

    it('refetches friends after cache TTL expires', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      mockGet.mockResolvedValue({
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
        expect(mockGet).toHaveBeenCalledTimes(1);

        // jump to the future beyond cache TTL
        dateNowStub.mockReturnValue(1000 + 300001);

        // second call - should refetch
        const friends = await friendFuncs.getFriends(mockUID);
        expect(friends.map(f => f.id)).toEqual(['friendA']);
        expect(mockGet).toHaveBeenCalledTimes(2);
      } finally {
        global.Date.now = realDateNow;
      }
    });

    it('clears cache when a friendship is added or removed', async () => {
      const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
      mockGet.mockResolvedValue({
        forEach: (cb: (doc: { data: () => { users: string[] } }) => void) => mockDocs.forEach(cb),
      });

      const extendedFriendFuncs = friendFuncs as unknown as {
        _getUsersByIds: (ids: string[]) => Promise<User[]>;
        _getFriendRequest: (id: string) => Promise<FriendRequest>;
        _deleteFriendRequest: (request: FriendRequest) => Promise<void>;
      };
      extendedFriendFuncs._getUsersByIds = jest
        .fn()
        .mockImplementation(async (ids: string[]) =>
          ids.map(id => new User('', '', new Date(), new Date(), '', id)),
        );

      // initial call - should query Firestore
      await friendFuncs.getFriends(mockUID);
      expect(mockGet).toHaveBeenCalledTimes(1);

      // second call - should use cache
      const friends = await friendFuncs.getFriends(mockUID);
      expect(friends.map(f => f.id)).toEqual(['friendA']);
      expect(mockGet).toHaveBeenCalledTimes(1); // Call count should remain 1

      // mock _getFriendRequest to return a request involving mockUID so cache is cleared
      const mockRequest = new FriendRequest(mockUID, 'friendB');
      mockRequest.id = 'request123';
      extendedFriendFuncs._getFriendRequest = jest.fn().mockResolvedValue(mockRequest);
      extendedFriendFuncs._deleteFriendRequest = jest.fn().mockResolvedValue(undefined);

      await friendFuncs.acceptFriendRequest('request123'); // simulate friendship change

      // third call after simulating friendship change - should refetch
      await friendFuncs.getFriends(mockUID);
      expect(mockGet).toHaveBeenCalledTimes(2);
    });
  });
});

describe('FriendService friend request methods', () => {
  const mockUID = 'user123';
  const mockReceiverId = 'user456';
  let friendService: FriendService;

  beforeEach(() => {
    jest.clearAllMocks();
    friendService = new FriendService();
    FriendService.clearCacheForTests();

    // Setup default chain
    mockAdd.mockResolvedValue({ id: 'mock-doc-id' });
    mockDelete.mockResolvedValue(undefined);
    mockDoc.mockReturnValue({ get: mockGet, delete: mockDelete, update: jest.fn() });
    mockCollection.mockReturnValue({ where: mockWhere, get: mockGet, add: mockAdd, doc: mockDoc });
    mockWhere.mockReturnValue({ where: mockWhere, get: mockGet });
  });

  describe('sendFriendRequest', () => {
    it('creates a friend request and saves it to the database', async () => {
      const request = await friendService.sendFriendRequest(mockUID, mockReceiverId);

      expect(request.senderId).toBe(mockUID);
      expect(request.receiverId).toBe(mockReceiverId);
      expect(request.id).toBe('mock-doc-id');
      expect(mockCollection).toHaveBeenCalledWith('friendRequests');
      expect(mockAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          senderId: mockUID,
          receiverId: mockReceiverId,
        }),
      );
    });

    it('throws an error when sending a request to yourself', async () => {
      await expect(friendService.sendFriendRequest(mockUID, mockUID)).rejects.toThrow(
        'Cannot send friend request to yourself',
      );
    });
  });

  describe('rejectFriendRequest', () => {
    it('deletes the friend request from the database', async () => {
      const mockRequest = new FriendRequest(mockUID, mockReceiverId);
      mockRequest.id = 'request123';

      mockGet.mockResolvedValue({
        exists: true,
        id: 'request123',
        data: () => ({
          senderId: mockUID,
          receiverId: mockReceiverId,
          createdAt: new Date().toISOString(),
        }),
      });

      await friendService.rejectFriendRequest('request123');

      expect(mockCollection).toHaveBeenCalledWith('friendRequests');
      expect(mockDoc).toHaveBeenCalledWith('request123');
      expect(mockDelete).toHaveBeenCalled();
    });
  });

  describe('cancelFriendRequest', () => {
    it('deletes the friend request from the database', async () => {
      mockGet.mockResolvedValue({
        exists: true,
        id: 'request123',
        data: () => ({
          senderId: mockUID,
          receiverId: mockReceiverId,
          createdAt: new Date().toISOString(),
        }),
      });

      await friendService.cancelFriendRequest('request123');

      expect(mockCollection).toHaveBeenCalledWith('friendRequests');
      expect(mockDoc).toHaveBeenCalledWith('request123');
      expect(mockDelete).toHaveBeenCalled();
    });
  });

  describe('getPendingRequests', () => {
    it('returns pending friend requests for a user', async () => {
      const mockDocs = [
        {
          id: 'request1',
          data: () => ({
            senderId: 'sender1',
            receiverId: mockUID,
            createdAt: new Date().toISOString(),
          }),
        },
        {
          id: 'request2',
          data: () => ({
            senderId: 'sender2',
            receiverId: mockUID,
            createdAt: new Date().toISOString(),
          }),
        },
      ];

      mockGet.mockResolvedValue({
        forEach: (
          cb: (doc: {
            id: string;
            data: () => { senderId: string; receiverId: string; createdAt: string };
          }) => void,
        ) => mockDocs.forEach(cb),
      });

      const requests = await friendService.getPendingRequests(mockUID);

      expect(requests).toHaveLength(2);
      expect(requests[0].senderId).toBe('sender1');
      expect(requests[0].receiverId).toBe(mockUID);
      expect(requests[1].senderId).toBe('sender2');
      expect(mockCollection).toHaveBeenCalledWith('friendRequests');
      expect(mockWhere).toHaveBeenCalledWith('receiverId', '==', mockUID);
    });

    it('returns empty array when no pending requests', async () => {
      mockGet.mockResolvedValue({ forEach: jest.fn() });

      const requests = await friendService.getPendingRequests(mockUID);

      expect(requests).toEqual([]);
    });

    it('handles errors gracefully and returns an empty array', async () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockGet.mockRejectedValue(new Error('Firestore error'));

      const requests = await friendService.getPendingRequests(mockUID);

      expect(requests).toEqual([]);
      errorSpy.mockRestore();
    });
  });

  describe('_getFriendRequest', () => {
    it('throws error when request not found', async () => {
      mockGet.mockResolvedValue({ exists: false });

      const extendedFriendService = friendService as unknown as {
        _getFriendRequest: (id: string) => Promise<FriendRequest>;
      };

      await expect(extendedFriendService._getFriendRequest('nonexistent')).rejects.toThrow(
        'Friend request not found',
      );
    });

    it('returns a friend request when found', async () => {
      const createdAt = new Date().toISOString();
      mockGet.mockResolvedValue({
        exists: true,
        id: 'request123',
        data: () => ({
          senderId: mockUID,
          receiverId: mockReceiverId,
          createdAt,
        }),
      });

      const extendedFriendService = friendService as unknown as {
        _getFriendRequest: (id: string) => Promise<FriendRequest>;
      };

      const request = await extendedFriendService._getFriendRequest('request123');

      expect(request.id).toBe('request123');
      expect(request.senderId).toBe(mockUID);
      expect(request.receiverId).toBe(mockReceiverId);
    });
  });

  describe('_deleteFriendRequest', () => {
    it('throws error when request has no id', async () => {
      const request = new FriendRequest(mockUID, mockReceiverId);
      // id is undefined

      const extendedFriendService = friendService as unknown as {
        _deleteFriendRequest: (req: FriendRequest) => Promise<void>;
      };

      await expect(extendedFriendService._deleteFriendRequest(request)).rejects.toThrow(
        'Friend request ID is required for deletion',
      );
    });
  });
});
