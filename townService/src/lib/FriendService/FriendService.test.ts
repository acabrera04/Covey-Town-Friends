import FriendService from './FriendService';
import { FriendRequest, FriendRequestStatus } from './FriendRequest';
import User from '../User';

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
  const mockCollection = jest.fn(name => ({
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

// Helper to mock _getUsersByIds
const mockGetUsersByIds = (
  service: FriendService,
  implementation?: (ids: string[]) => Promise<User[]>,
) => {
  const extendedService = service as unknown as {
    _getUsersByIds: (ids: string[]) => Promise<User[]>;
    _getFriendRequest: (id: string) => Promise<FriendRequest>;
    _saveFriendship: (friendship: unknown) => Promise<void>;
    _deleteFriendRequest: (id: string) => Promise<void>;
  };
  extendedService._getUsersByIds = jest
    .fn()
    .mockImplementation(
      implementation ||
        (async (ids: string[]) => ids.map(id => new User('', '', id, new Date(), new Date(), ''))),
    );
  return extendedService;
};

// Helper to mock Firestore get results
const mockFirestoreGet = (docs: unknown[]) => {
  mockGet.mockResolvedValue({
    forEach: (cb: (doc: unknown) => void) => docs.forEach(cb),
    exists: docs.length > 0,
    data: docs.length > 0 ? (docs[0] as { data: unknown }).data : undefined,
  });
};

describe('FriendService', () => {
  let friendFuncs: FriendService;
  const mockUID = 'user123';

  beforeAll(() => {
    process.env.FIREBASE_PROJECT_ID = 'test-project-id';
    process.env.FIREBASE_CLIENT_EMAIL = 'test@example.com';
    process.env.FIREBASE_PRIVATE_KEY = 'test-private-key';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    friendFuncs = new FriendService();
    FriendService.clearCacheForTests();

    // Default chain setup
    mockCollection.mockReturnValue({
      where: mockWhere,
      get: mockGet,
      doc: mockDoc,
      add: mockAdd,
      set: jest.fn(),
    });
    mockWhere.mockReturnValue({ where: mockWhere, get: mockGet });
    mockDoc.mockReturnValue({
      set: jest.fn(),
      update: mockUpdate,
      delete: mockDelete,
      get: mockGet,
      id: 'mockDocId',
    });
  });

  describe('getFriends', () => {
    it('returns an empty array when no friendships are found', async () => {
      mockGet.mockResolvedValue({ forEach: jest.fn() });
      const extendedFriendFuncs = mockGetUsersByIds(friendFuncs, async () => []);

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
      mockFirestoreGet(mockDocs);
      const extendedFriendFuncs = mockGetUsersByIds(friendFuncs);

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
      mockFirestoreGet(mockDocs);
      mockGetUsersByIds(friendFuncs);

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
        mockFirestoreGet(mockDocs);
        mockGetUsersByIds(friendFuncs);

        // initial call - should query Firestore
        await friendFuncs.getFriends(mockUID);
        expect(mockGet).toHaveBeenCalledTimes(1);

        // second call - should use cache
        const friends = await friendFuncs.getFriends(mockUID);
        expect(friends.map(f => f.id)).toEqual(['friendA']);
        expect(mockGet).toHaveBeenCalledTimes(1);
      });

      it('refetches friends after cache TTL expires', async () => {
        const mockDocs = [{ data: () => ({ users: [mockUID, 'friendA'] }) }];
        mockFirestoreGet(mockDocs);
        mockGetUsersByIds(friendFuncs);

        // Mock Date.now
        const realDateNow = Date.now.bind(global.Date);
        const dateNowStub = jest.fn(() => 1000);
        global.Date.now = dateNowStub;

        try {
          // initial call
          await friendFuncs.getFriends(mockUID);
          expect(mockGet).toHaveBeenCalledTimes(1);

          // jump to the future check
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
        mockFirestoreGet(mockDocs);

        const extendedFriendFuncs = mockGetUsersByIds(friendFuncs);

        await friendFuncs.getFriends(mockUID);
        expect(mockGet).toHaveBeenCalledTimes(1);

        // second call - use cache
        await friendFuncs.getFriends(mockUID);
        expect(mockGet).toHaveBeenCalledTimes(1);

        // mock internals to clear cache via acceptFriendRequest
        extendedFriendFuncs._getFriendRequest = jest
          .fn()
          .mockResolvedValue(new FriendRequest(mockUID, 'friendB', FriendRequestStatus.PENDING));
        extendedFriendFuncs._saveFriendship = jest.fn().mockResolvedValue(undefined);
        extendedFriendFuncs._deleteFriendRequest = jest.fn().mockResolvedValue(undefined);

        await friendFuncs.acceptFriendRequest('request123');

        // third call - refetch
        await friendFuncs.getFriends(mockUID);
        expect(mockGet).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('acceptFriendRequest', () => {
    const requestID = 'request123';
    const senderID = 'sender456';
    const receiverID = 'receiver789';

    beforeEach(() => {
      mockAdd.mockResolvedValue({ id: 'friendship123' });
      mockDelete.mockResolvedValue(undefined);
      mockUpdate.mockResolvedValue(undefined);
    });

    it('successfully accepts a friend request and creates friendship', async () => {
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

      expect(mockCollection).toHaveBeenCalledWith('friend_requests');
      expect(mockDoc).toHaveBeenCalledWith(requestID);
      expect(mockCollection).toHaveBeenCalledWith('friendships');
      expect(mockAdd).toHaveBeenCalledWith(
        expect.objectContaining({ users: expect.arrayContaining([senderID, receiverID]) }),
      );
      expect(mockDelete).toHaveBeenCalled();
      expect(friendship.users).toHaveLength(2);
      expect(friendship.users).toContain(senderID);
      expect(friendship.users).toContain(receiverID);
    });

    it('throws error when friend request does not exist', async () => {
      mockGet.mockResolvedValueOnce({ exists: false });
      await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
        `Friend request with id ${requestID} not found`,
      );
      expect(mockAdd).not.toHaveBeenCalled();
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('throws error when friend request data is invalid', async () => {
      mockGet.mockResolvedValueOnce({ exists: true, data: () => undefined });
      await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
        `Invalid friend request data for id ${requestID}`,
      );
      expect(mockAdd).not.toHaveBeenCalled();
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('clears cache for both users after accepting friend request', async () => {
      // Mock retrieving request
      mockGet.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          senderId: senderID,
          receiverId: receiverID,
          status: 'pending',
          createdAt: new Date(),
        }),
      });

      // Pre-populate cache
      const mockFriendDocs = [{ data: () => ({ users: [senderID, 'oldFriend'] }) }];
      mockFirestoreGet(mockFriendDocs);
      mockGetUsersByIds(friendFuncs);

      await friendFuncs.getFriends(senderID);
      await friendFuncs.getFriends(receiverID);
      const initialGetCallCount = mockGet.mock.calls.length;

      // Reset mock for acceptance
      mockGet.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          senderId: senderID,
          receiverId: receiverID,
          status: 'pending',
          createdAt: new Date(),
        }),
      });

      await friendFuncs.acceptFriendRequest(requestID);

      // Reset mock for getFriends
      mockFirestoreGet(mockFriendDocs);

      await friendFuncs.getFriends(senderID);
      await friendFuncs.getFriends(receiverID);

      expect(mockGet.mock.calls.length).toBeGreaterThan(initialGetCallCount);
    });

    describe('database errors', () => {
      it('handles database errors during friend request fetch', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        mockGet.mockRejectedValueOnce(new Error('Database connection failed'));
        await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
          'Database connection failed',
        );
        expect(mockAdd).not.toHaveBeenCalled();
        errorSpy.mockRestore();
      });

      it('handles database errors during friendship creation', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        mockGet.mockResolvedValueOnce({
          exists: true,
          data: () => ({
            senderId: senderID,
            receiverId: receiverID,
            status: 'pending',
            createdAt: new Date(),
          }),
        });
        mockAdd.mockRejectedValueOnce(new Error('Failed to create friendship'));
        await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
          'Failed to create friendship',
        );
        expect(mockDelete).not.toHaveBeenCalled();
        errorSpy.mockRestore();
      });

      it('handles database errors during friend request deletion', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        mockGet.mockResolvedValueOnce({
          exists: true,
          data: () => ({
            senderId: senderID,
            receiverId: receiverID,
            status: 'pending',
            createdAt: new Date(),
          }),
        });
        mockAdd.mockResolvedValueOnce({ id: 'friendship123' });
        mockDelete.mockRejectedValueOnce(new Error('Failed to delete friend request'));
        await expect(friendFuncs.acceptFriendRequest(requestID)).rejects.toThrow(
          'Failed to delete friend request',
        );
        expect(mockAdd).toHaveBeenCalled();
        errorSpy.mockRestore();
      });
    });
  });

  describe('removeFriend', () => {
    const userID = 'user123';
    const friendID = 'friend456';
    let mockDocRef: any; // eslint-disable-line @typescript-eslint/no-explicit-any

    beforeEach(() => {
      mockDocRef = { delete: jest.fn().mockResolvedValue(undefined) };
    });

    it('successfully removes a friendship between two users', async () => {
      const mockDocs = [{ data: () => ({ users: [userID, friendID] }), ref: mockDocRef }];
      mockFirestoreGet(mockDocs);

      await friendFuncs.removeFriend(userID, friendID);

      expect(mockCollection).toHaveBeenCalledWith('friendships');
      expect(mockWhere).toHaveBeenCalledWith('users', 'array-contains', userID);
      expect(mockDocRef.delete).toHaveBeenCalled();
    });

    it('throws error when trying to remove yourself', async () => {
      await expect(friendFuncs.removeFriend(userID, userID)).rejects.toThrow(
        'Cannot remove yourself',
      );
      expect(mockCollection).not.toHaveBeenCalled();
    });

    it('throws error when friendship does not exist', async () => {
      mockGet.mockResolvedValueOnce({ forEach: jest.fn() });
      await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
        `Friendship between ${userID} and ${friendID} not found`,
      );
    });

    it('only deletes friendship with the correct friend', async () => {
      const otherDocRef = { delete: jest.fn().mockResolvedValue(undefined) };
      const mockDocs = [
        { data: () => ({ users: [userID, 'other'] }), ref: otherDocRef },
        { data: () => ({ users: [userID, friendID] }), ref: mockDocRef },
      ];
      mockFirestoreGet(mockDocs);

      await friendFuncs.removeFriend(userID, friendID);

      expect(mockDocRef.delete).toHaveBeenCalled();
      expect(otherDocRef.delete).not.toHaveBeenCalled();
    });

    it('clears cache for both users after removing friendship', async () => {
      const mockFriendDocs = [{ data: () => ({ users: [userID, friendID] }) }];
      mockFirestoreGet(mockFriendDocs);
      mockGetUsersByIds(friendFuncs);

      await friendFuncs.getFriends(userID);
      await friendFuncs.getFriends(friendID);
      const initialGetCallCount = mockGet.mock.calls.length;

      // Mock finding friendship to delete
      const mockDocsWithRef = [{ data: () => ({ users: [userID, friendID] }), ref: mockDocRef }];
      mockFirestoreGet(mockDocsWithRef);

      await friendFuncs.removeFriend(userID, friendID);

      // Reset mock for subsequent calls
      mockFirestoreGet(mockFriendDocs);

      await friendFuncs.getFriends(userID);
      await friendFuncs.getFriends(friendID);

      expect(mockGet.mock.calls.length).toBeGreaterThan(initialGetCallCount);
    });

    it('works regardless of user order in the friendship document', async () => {
      const mockDocs = [{ data: () => ({ users: [friendID, userID] }), ref: mockDocRef }];
      mockFirestoreGet(mockDocs);

      await friendFuncs.removeFriend(userID, friendID);
      expect(mockDocRef.delete).toHaveBeenCalled();
    });

    describe('database errors', () => {
      it('handles database errors during friendship query', async () => {
        mockGet.mockRejectedValueOnce(new Error('Database query failed'));
        await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
          'Database query failed',
        );
      });

      it('handles database errors during friendship deletion', async () => {
        mockDocRef.delete.mockRejectedValueOnce(new Error('Failed to delete friendship'));
        const mockDocs = [{ data: () => ({ users: [userID, friendID] }), ref: mockDocRef }];
        mockFirestoreGet(mockDocs);
        await expect(friendFuncs.removeFriend(userID, friendID)).rejects.toThrow(
          'Failed to delete friendship',
        );
      });
    });
  });

  describe('sendFriendRequest', () => {
    const senderID = 'sender123';
    const receiverID = 'receiver456';

    it('throws error when sending request to self', async () => {
      await expect(friendFuncs.sendFriendRequest(senderID, senderID)).rejects.toThrow(
        'Cannot send friend request to yourself',
      );
    });

    it('throws error when users are already friends', async () => {
      jest
        .spyOn(friendFuncs, 'getFriends')
        .mockResolvedValue([new User('', '', receiverID, new Date(), new Date(), '')]);
      await expect(friendFuncs.sendFriendRequest(senderID, receiverID)).rejects.toThrow(
        'Users are already friends',
      );
    });

    it('throws error when friend request already exists', async () => {
      jest.spyOn(friendFuncs, 'getFriends').mockResolvedValue([]);
      jest
        .spyOn(friendFuncs, 'getPendingRequests')
        .mockResolvedValue([new FriendRequest(receiverID, senderID, FriendRequestStatus.PENDING)]);
      await expect(friendFuncs.sendFriendRequest(senderID, receiverID)).rejects.toThrow(
        'Friend Request has already been sent',
      );
    });

    it('successfully sends a friend request', async () => {
      jest.spyOn(friendFuncs, 'getFriends').mockResolvedValue([]);
      jest.spyOn(friendFuncs, 'getPendingRequests').mockResolvedValue([]);

      const mockSet = jest.fn();
      mockDoc.mockReturnValue({
        set: mockSet,
        id: 'newrequest123',
        // other defaults from beforeEach are still here if needed
      });

      const request = await friendFuncs.sendFriendRequest(senderID, receiverID);

      expect(request.senderId).toBe(senderID);
      expect(request.receiverId).toBe(receiverID);
      expect(request.status).toBe(FriendRequestStatus.PENDING);
      expect(mockCollection).toHaveBeenCalledWith('friend_requests');
      expect(mockSet).toHaveBeenCalledWith(
        expect.objectContaining({
          senderId: senderID,
          receiverId: receiverID,
          status: 'pending',
        }),
      );
    });
  });

  describe('cancelFriendRequest', () => {
    const requestID = 'request123';
    const senderID = 'sender123';
    const receiverID = 'receiver456';

    it('successfully cancels a friend request', async () => {
      mockGet.mockResolvedValueOnce({
        exists: true,
        data: () => ({
          senderId: senderID,
          receiverId: receiverID,
          status: 'pending',
          createdAt: new Date(),
        }),
      });

      await friendFuncs.cancelFriendRequest(requestID);

      expect(mockCollection).toHaveBeenCalledWith('friend_requests');
      expect(mockDoc).toHaveBeenCalledWith(requestID);
      expect(mockDelete).toHaveBeenCalled();
    });

    it('throws error when request to cancel does not exist', async () => {
      mockGet.mockResolvedValueOnce({ exists: false });
      await expect(friendFuncs.cancelFriendRequest(requestID)).rejects.toThrow(
        `Friend request with id ${requestID} not found`,
      );
      expect(mockDelete).not.toHaveBeenCalled();
    });
  });

  describe('getPendingRequests', () => {
    const userID = 'user123';

    it('returns empty array when no requests found', async () => {
      mockGet.mockResolvedValueOnce({ forEach: jest.fn() });
      const requests = await friendFuncs.getPendingRequests(userID);
      expect(requests).toEqual([]);
      expect(mockCollection).toHaveBeenCalledWith('friend_requests');
    });

    it('returns pending requests for the user', async () => {
      const mockDocs = [
        {
          id: 'req1',
          data: () => ({
            senderId: userID,
            receiverId: 'other1',
            status: 'pending',
            createdAt: { toDate: () => new Date() },
          }),
        },
        {
          id: 'req2',
          data: () => ({
            senderId: 'other2',
            receiverId: userID,
            status: 'pending',
            createdAt: { toDate: () => new Date() },
          }),
        },
      ];
      mockFirestoreGet(mockDocs);

      const requests = await friendFuncs.getPendingRequests(userID);
      expect(requests).toHaveLength(2);
      expect(requests[0].id).toBe('req1');
      expect(requests[1].id).toBe('req2');
    });

    it('handles database errors gracefully', async () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockGet.mockRejectedValue(new Error('Firestore error'));
      const requests = await friendFuncs.getPendingRequests(userID);
      expect(requests).toEqual([]);
      errorSpy.mockRestore();
    });
  });
});
