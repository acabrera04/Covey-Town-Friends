import UserService from './UserService';

jest.mock('../FirebaseAdmin', () => {
  const mockGet = jest.fn();
  const mockWhere = jest.fn();
  const mockCollection = jest.fn(() => ({
    where: mockWhere,
    get: mockGet,
  }));

  // Wire up the chainable methods
  mockWhere.mockReturnValue({ get: mockGet });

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
    },
  };
});

const mocks = jest.requireMock('../FirebaseAdmin').__mocks__;
const { mockGet, mockWhere, mockCollection } = mocks;

describe('UserService', () => {
  let userService: UserService;

  beforeEach(() => {
    jest.clearAllMocks();
    userService = new UserService();

    // Default mock setup
    mockCollection.mockReturnValue({ where: mockWhere });
    mockWhere.mockReturnValue({ get: mockGet });
  });

  describe('getUsernameById', () => {
    it('returns the username when found', async () => {
      const userId = 'user123';
      const expectedUsername = 'cooluser';

      mockGet.mockResolvedValueOnce({
        empty: false,
        docs: [
          {
            id: expectedUsername,
          },
        ],
      });

      const result = await userService.getUsernameById(userId);

      expect(mockCollection).toHaveBeenCalledWith('usernames');
      expect(mockWhere).toHaveBeenCalledWith('userId', '==', userId);
      expect(result).toBe(expectedUsername);
    });

    it('returns null when no username is found for the userId', async () => {
      const userId = 'unknownUser';

      mockGet.mockResolvedValueOnce({
        empty: true,
        docs: [],
      });

      const result = await userService.getUsernameById(userId);

      expect(result).toBeNull();
    });

    it('returns null on error', async () => {
      const userId = 'errorUser';
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      mockGet.mockRejectedValueOnce(new Error('Firestore error'));

      const result = await userService.getUsernameById(userId);

      expect(result).toBeNull();
      errorSpy.mockRestore();
    });
  });
});
