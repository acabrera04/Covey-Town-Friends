import FriendService from './FriendService';
import { FriendRequest, FriendRequestStatus } from './FriendRequest';
import User from '../UserService/User';
import { Friendship } from './Friendship';

jest.mock('../FirebaseAdmin', () => {
  const mockGet = jest.fn();
  const mockWhere = jest.fn();
  const mockAdd = jest.fn();
  const mockDelete = jest.fn();
  const mockUpdate = jest.fn();
  const mockDoc = jest.fn(() => ({
    get: mockGet,
    delete: mockDelete,
    update: mockUpdate,
  }));
  const mockCollection = jest.fn(() => ({
    doc: mockDoc,
    add: mockAdd,
    where: mockWhere,
    get: mockGet,
  }));

  // Wire up the chainable methods
  mockWhere.mockReturnValue({ where: mockWhere, get: mockGet });

  return {
    __esModule: true,
    default: {
      firestore: {
        FieldPath: {
          documentId: jest.fn().mockReturnValue('__name__'),
        },
      },
    },
    db: {
      collection: mockCollection,
    },
    // Export mocks for test access
    __mocks__: {
      mockGet,
      mockWhere,
      mockCollection,
      mockAdd,
      mockDelete,
      mockUpdate,
      mockDoc,
    },
  };
});

const mocks = jest.requireMock('../FirebaseAdmin').__mocks__;
const { mockGet, mockWhere, mockCollection, mockAdd, mockDelete, mockUpdate, mockDoc } = mocks;

describe('friendFuncs.getFriends', () => {
  const mockUID = 'user123';
  let friendFuncs: FriendService;

  beforeAll(() => {
    process.env.FIREBASE_PROJECT_ID = 'test-project-id';
    process.env.FIREBASE_CLIENT_EMAIL = 'test@example.com';
    process.env.FIREBASE_PRIVATE_KEY = 'test-private-key';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    friendFuncs = new FriendService();
    FriendService.clearCacheForTests();

    // Setup default chain
    mockCollection.mockReturnValue({ where: mockWhere, get: mockGet });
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
        _saveFriendship: (friendship: Friendship) => Promise<void>;
        _deleteFriendRequest: (id: string) => Promise<void>;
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
      extendedFriendFuncs._getFriendRequest = jest
        .fn()
        .mockResolvedValue(new FriendRequest(mockUID, 'friendB', FriendRequestStatus.PENDING));
      // mock _saveFriendship and _deleteFriendRequest to avoid db calls
      extendedFriendFuncs._saveFriendship = jest.fn().mockResolvedValue(undefined);
      extendedFriendFuncs._deleteFriendRequest = jest.fn().mockResolvedValue(undefined);

      await friendFuncs.acceptFriendRequest('request123'); // simulate friendship change

      // third call after simulating friendship change - should refetch
      await friendFuncs.getFriends(mockUID);
      expect(mockGet).toHaveBeenCalledTimes(2);
    });
  });
});

describe('friendFuncs.acceptFriendRequest', () => {
  const requestID = 'request123';
  const senderID = 'sender456';
  const receiverID = 'receiver789';

  let friendFuncs: FriendService;

  beforeEach(() => {
    jest.clearAllMocks();
    FriendService.clearCacheForTests();

    friendFuncs = new FriendService();

    // Setup mocks for database operations
    mockAdd.mockResolvedValue({ id: 'friendship123' });
    mockDelete.mockResolvedValue(undefined);
    mockUpdate.mockResolvedValue(undefined);

    mockCollection.mockReturnValue({
      doc: mockDoc,
      add: mockAdd,
      where: mockWhere,
      get: mockGet,
    });
  });

  it('successfully accepts a friend request and creates friendship', async () => {
    // Mock getting the friend request
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        senderId: senderID,
        receiverId: receiverID,
        status: 'pending',
        createdAt: new Date(),
      }),
    });

    const friendship = await friendFuncs.acceptFriendRequest(requestID);

    // Verify friend request was fetched
    expect(mockCollection).toHaveBeenCalledWith('friend_requests');
    expect(mockDoc).toHaveBeenCalledWith(requestID);

    // Verify friendship was created
    expect(mockCollection).toHaveBeenCalledWith('friendships');
    expect(mockAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        users: expect.arrayContaining([senderID, receiverID]),
      }),
    );

    // Verify friend request was deleted
    expect(mockDelete).toHaveBeenCalled();

    // Verify friendship object is correct
    expect(friendship.users).toContain(senderID);
    expect(friendship.users).toContain(receiverID);
    expect(friendship.users).toHaveLength(2);
  });

  it('throws error when friend request does not exist', async () => {
    mockGet.mockResolvedValueOnce({
      exists: false,
    });

    await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
      `Friend request with id ${requestID} not found`,
    );

    // Verify friendship was not created
    expect(mockAdd).not.toHaveBeenCalled();
    // Verify friend request was not deleted
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('throws error when friend request data is invalid', async () => {
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => undefined,
    });

    await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
      `Invalid friend request data for id ${requestID}`,
    );

    // Verify friendship was not created
    expect(mockAdd).not.toHaveBeenCalled();
    // Verify friend request was not deleted
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('clears cache for both users after accepting friend request', async () => {
    // Mock getting the friend request
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        senderId: senderID,
        receiverId: receiverID,
        status: 'pending',
        createdAt: new Date(),
      }),
    });

    // Pre-populate cache for both users
    const mockFriendDocs = [{ data: () => ({ users: [senderID, 'oldFriend'] }) }];
    mockGet.mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) =>
        mockFriendDocs.forEach(cb),
    });

    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) =>
        ids.map(id => new User('', '', new Date(), new Date(), '', id)),
      );

    // Populate cache
    await friendFuncs.getFriends(senderID);
    await friendFuncs.getFriends(receiverID);
    const initialGetCallCount = mockGet.mock.calls.length;

    // Reset mock for the acceptance flow
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        senderId: senderID,
        receiverId: receiverID,
        status: 'pending',
        createdAt: new Date(),
      }),
    });

    // Accept friend request (should clear cache)
    await friendFuncs.acceptFriendRequest(requestID);

    // Reset mock for subsequent getFriends calls
    mockGet.mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) =>
        mockFriendDocs.forEach(cb),
    });

    // Fetch friends again - should query DB since cache was cleared
    await friendFuncs.getFriends(senderID);
    await friendFuncs.getFriends(receiverID);

    // Verify cache was cleared by checking that get() was called again
    expect(mockGet.mock.calls.length).toBeGreaterThan(initialGetCallCount);
  });

  it('handles database errors during friend request fetch', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockGet.mockRejectedValueOnce(new Error('Database connection failed'));

    await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
      'Database connection failed',
    );

    // Verify friendship was not created
    expect(mockAdd).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('handles database errors during friendship creation', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    // Mock successful friend request fetch
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        senderId: senderID,
        receiverId: receiverID,
        status: 'pending',
        createdAt: new Date(),
      }),
    });

    // Mock failure during friendship creation
    mockAdd.mockRejectedValueOnce(new Error('Failed to create friendship'));

    await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
      'Failed to create friendship',
    );

    // Verify friend request was NOT deleted since friendship creation failed
    expect(mockDelete).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it('handles database errors during friend request deletion', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    // Mock successful friend request fetch
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        senderId: senderID,
        receiverId: receiverID,
        status: 'pending',
        createdAt: new Date(),
      }),
    });

    // Mock successful friendship creation
    mockAdd.mockResolvedValueOnce({ id: 'friendship123' });

    // Mock failure during friend request deletion
    mockDelete.mockRejectedValueOnce(new Error('Failed to delete friend request'));

    await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
      'Failed to delete friend request',
    );

    // Verify friendship was created before delete failed
    expect(mockAdd).toHaveBeenCalled();

    errorSpy.mockRestore();
  });
});

describe('friendFuncs.removeFriend', () => {
  const userID = 'user123';
  const friendID = 'friend456';

  let friendFuncs: FriendService;
  let mockDocRef: { delete: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();
    FriendService.clearCacheForTests();

    friendFuncs = new FriendService();

    // Setup mock doc ref with delete
    mockDocRef = { delete: jest.fn().mockResolvedValue(undefined) };

    mockCollection.mockReturnValue({
      doc: mockDoc,
      add: mockAdd,
      where: mockWhere,
      get: mockGet,
    });
    mockWhere.mockReturnValue({ where: mockWhere, get: mockGet });
  });

  it('successfully removes a friendship between two users', async () => {
    // Mock finding the friendship document
    const mockDocs = [
      {
        data: () => ({ users: [userID, friendID] }),
        ref: mockDocRef,
      },
    ];
    mockGet.mockResolvedValueOnce({
      forEach: (cb: (doc: { data: () => { users: string[] }; ref: typeof mockDocRef }) => void) =>
        mockDocs.forEach(cb),
    });

    await friendFuncs.removeFriend(userID, friendID);

    // Verify we queried friendships collection
    expect(mockCollection).toHaveBeenCalledWith('friendships');
    expect(mockWhere).toHaveBeenCalledWith('users', 'array-contains', userID);

    // Verify the friendship document was deleted
    expect(mockDocRef.delete).toHaveBeenCalled();
  });

  it('throws error when trying to remove yourself', async () => {
    await expect(friendFuncs.removeFriend(userID, userID)).rejects.toThrow(
      'Cannot remove yourself',
    );

    // Verify no database operations were performed
    expect(mockCollection).not.toHaveBeenCalled();
  });

  it('throws error when friendship does not exist', async () => {
    // Mock empty query result (no friendship found)
    mockGet.mockResolvedValueOnce({
      forEach: jest.fn(),
    });

    await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
      `Friendship between ${userID} and ${friendID} not found`,
    );
  });

  it('only deletes friendship with the correct friend (not other friendships)', async () => {
    const otherFriendID = 'otherFriend789';
    const otherDocRef = { delete: jest.fn().mockResolvedValue(undefined) };

    // Mock finding multiple friendship documents, only one matches
    const mockDocs = [
      {
        data: () => ({ users: [userID, otherFriendID] }), // Different friend
        ref: otherDocRef,
      },
      {
        data: () => ({ users: [userID, friendID] }), // Target friend
        ref: mockDocRef,
      },
    ];
    mockGet.mockResolvedValueOnce({
      forEach: (
        cb: (doc: { data: () => { users: string[] }; ref: { delete: jest.Mock } }) => void,
      ) => mockDocs.forEach(cb),
    });

    await friendFuncs.removeFriend(userID, friendID);

    // Verify only the correct friendship was deleted
    expect(mockDocRef.delete).toHaveBeenCalled();
    expect(otherDocRef.delete).not.toHaveBeenCalled();
  });

  it('clears cache for both users after removing friendship', async () => {
    // Setup initial friendship
    const mockFriendDocs = [{ data: () => ({ users: [userID, friendID] }) }];
    mockGet.mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) =>
        mockFriendDocs.forEach(cb),
    });

    const extendedFriendFuncs = friendFuncs as unknown as {
      _getUsersByIds: (ids: string[]) => Promise<User[]>;
    };
    extendedFriendFuncs._getUsersByIds = jest
      .fn()
      .mockImplementation(async (ids: string[]) =>
        ids.map(id => new User('', '', new Date(), new Date(), '', id)),
      );

    // Populate cache for both users
    await friendFuncs.getFriends(userID);
    await friendFuncs.getFriends(friendID);
    const initialGetCallCount = mockGet.mock.calls.length;

    // Mock for removeFriend - finding the friendship to delete
    const mockDocsWithRef = [
      {
        data: () => ({ users: [userID, friendID] }),
        ref: mockDocRef,
      },
    ];
    mockGet.mockResolvedValueOnce({
      forEach: (cb: (doc: { data: () => { users: string[] }; ref: typeof mockDocRef }) => void) =>
        mockDocsWithRef.forEach(cb),
    });

    // Remove friendship (should clear cache)
    await friendFuncs.removeFriend(userID, friendID);

    // Reset mock for getFriends calls
    mockGet.mockResolvedValue({
      forEach: (cb: (doc: { data: () => { users: string[] } }) => void) =>
        mockFriendDocs.forEach(cb),
    });

    // Fetch friends again - should query DB since cache was cleared
    await friendFuncs.getFriends(userID);
    await friendFuncs.getFriends(friendID);

    // Verify cache was cleared by checking that get() was called again
    expect(mockGet.mock.calls.length).toBeGreaterThan(initialGetCallCount);
  });

  it('handles database errors during friendship query', async () => {
    mockGet.mockRejectedValueOnce(new Error('Database query failed'));

    await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
      'Database query failed',
    );
  });

  it('handles database errors during friendship deletion', async () => {
    mockDocRef.delete.mockRejectedValueOnce(new Error('Failed to delete friendship'));

    const mockDocs = [
      {
        data: () => ({ users: [userID, friendID] }),
        ref: mockDocRef,
      },
    ];
    mockGet.mockResolvedValueOnce({
      forEach: (cb: (doc: { data: () => { users: string[] }; ref: typeof mockDocRef }) => void) =>
        mockDocs.forEach(cb),
    });

    await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
      'Failed to delete friendship',
    );
  });

  it('works regardless of user order in the friendship document', async () => {
    // Friendship stored with friendID first, userID second
    const mockDocs = [
      {
        data: () => ({ users: [friendID, userID] }),
        ref: mockDocRef,
      },
    ];
    mockGet.mockResolvedValueOnce({
      forEach: (cb: (doc: { data: () => { users: string[] }; ref: typeof mockDocRef }) => void) =>
        mockDocs.forEach(cb),
    });

    await friendFuncs.removeFriend(userID, friendID);

    expect(mockDocRef.delete).toHaveBeenCalled();
  });
});
