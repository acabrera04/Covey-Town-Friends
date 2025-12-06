import React from 'react';
import { ChakraProvider } from '@chakra-ui/react';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TownSelection from './TownSelection';

// Ensure deterministic environment for component behavior
process.env.NEXT_PUBLIC_TOWNS_SERVICE_URL = 'testing';

// Mocks for Login Controller hook
const mockSetTownController = jest.fn();
const mockListTowns = jest.fn();
const mockCreateTown = jest.fn();
const mockGetFriends = jest.fn();
const mockCheckUsername = jest.fn();
const mockCheckAndReserve = jest.fn();
const mockLoginController = {
  setTownController: mockSetTownController,
  townsService: {
    listTowns: mockListTowns,
    createTown: mockCreateTown,
  },
  friendsService: {
    getFriends: mockGetFriends,
  },
  usersService: {
    checkUsername: mockCheckUsername,
    checkAndReserve: mockCheckAndReserve,
  },
};
jest.mock('../../hooks/useLoginController', () => ({
  __esModule: true,
  default: () => mockLoginController,
}));

// Mock Video Context
const mockVideoConnect = jest.fn();
jest.mock('../VideoCall/VideoFrontend/hooks/useVideoContext/useVideoContext', () => ({
  __esModule: true,
  default: () => ({ connect: mockVideoConnect }),
}));

// Mock TownController class
const mockTownControllerConnect = jest.fn();
jest.mock('../../classes/TownController', () => {
  const ctor = jest.fn().mockImplementation(() => ({
    connect: mockTownControllerConnect.mockResolvedValue(undefined),
    providerVideoToken: 'video-token',
  }));
  (
    global as unknown as { __MockTownControllerConstructor__?: jest.Mock }
  ).__MockTownControllerConstructor__ = ctor;
  return {
    __esModule: true,
    default: ctor,
  };
});

function getMockTownControllerCtor(): jest.Mock {
  return (global as unknown as { __MockTownControllerConstructor__?: jest.Mock })
    .__MockTownControllerConstructor__ as jest.Mock;
}

// Mock Firebase auth and firestore
const mockSignOut = jest.fn();
jest.mock('../../lib/firebase', () => ({
  __esModule: true,
  auth: { signOut: (...args: unknown[]) => mockSignOut(...args) },
  db: {},
}));

// onAuthStateChanged / onIdTokenChanged and Firestore helpers
const mockOnAuthStateChanged = jest.fn();
jest.mock('firebase/auth', () => ({
  __esModule: true,
  // Some components use onAuthStateChanged in older code, others use onIdTokenChanged.
  // Route both to the same mock so tests can control authentication callbacks consistently.
  onAuthStateChanged: (...args: unknown[]) => mockOnAuthStateChanged(...args),
  onIdTokenChanged: (...args: unknown[]) => mockOnAuthStateChanged(...args),
  updateProfile: jest.fn().mockResolvedValue(undefined),
}));

const mockDoc = jest.fn();
const mockSetDoc = jest.fn();
const mockGetDoc = jest.fn();
jest.mock('firebase/firestore', () => ({
  __esModule: true,
  doc: (...args: unknown[]) => mockDoc(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  serverTimestamp: () => ({ seconds: Date.now() / 1000 }),
}));

function renderWithChakra(ui: React.ReactElement) {
  return render(
    <ChakraProvider>
      <React.StrictMode>{ui}</React.StrictMode>
    </ChakraProvider>,
  );
}

describe('TownSelection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Default: immediately invoke auth listener with no user
    mockOnAuthStateChanged.mockImplementation((authObj: unknown, cb: (u: unknown) => void) => {
      cb(null);
      return jest.fn(); // unsubscribe
    });

    // Default: some towns for the list
    mockListTowns.mockResolvedValue([
      {
        friendlyName: 'Busy Town',
        townID: 'busy-1',
        currentOccupancy: 10,
        maximumOccupancy: 10,
      },
      {
        friendlyName: 'Open Town',
        townID: 'open-1',
        currentOccupancy: 2,
        maximumOccupancy: 10,
      },
    ]);

    mockCreateTown.mockResolvedValue({ townID: 'new-town-id', townUpdatePassword: 'pw' });
    mockGetFriends.mockResolvedValue([]);
  });

  it('renders GuestView when not authenticated', async () => {
    renderWithChakra(<TownSelection />);
    const selects = await screen.findAllByText('Select a username');
    expect(selects.length).toBeGreaterThan(0);
    const input = screen.getByPlaceholderText('Your name');
    expect(input).toBeInTheDocument();
  });

  it('renders UserView when authenticated and supports logout', async () => {
    const fakeUser = {
      uid: 'user-1',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: 'http://example.com/p.png',
      getIdToken: jest.fn().mockResolvedValue('id-token'),
    };
    mockOnAuthStateChanged.mockImplementation((authObj: unknown, cb: (u: unknown) => void) => {
      cb(fakeUser as unknown);
      return jest.fn();
    });
    mockGetDoc.mockResolvedValue({ exists: () => false });
    mockSetDoc.mockResolvedValue(undefined);

    renderWithChakra(<TownSelection />);

    expect(await screen.findByText(/Welcome Back,/i)).toBeInTheDocument();
    expect(screen.getByText(/Alice!/)).toBeInTheDocument();

    const logout = screen.getByRole('button', { name: /logout/i });
    await userEvent.click(logout);
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('lists public towns and disables full towns', async () => {
    renderWithChakra(<TownSelection />);

    // Table caption ensures table exists
    expect(
      await screen.findByText('Publicly Listed Towns', { selector: 'caption' }),
    ).toBeInTheDocument();

    const rows = await screen.findAllByRole('row');
    // First row is header, so expect at least 3 rows (header + 2 towns)
    expect(rows.length).toBeGreaterThanOrEqual(3);

    const busyRow = rows.find(r => within(r).queryByText('Busy Town'));
    const openRow = rows.find(r => within(r).queryByText('Open Town'));
    if (!busyRow || !openRow) {
      throw new Error('Expected town rows not found');
    }

    const busyConnect = within(busyRow).getByRole('button', { name: /connect/i });
    const openConnect = within(openRow).getByRole('button', { name: /connect/i });

    expect(busyConnect).toBeDisabled();
    expect(openConnect).not.toBeDisabled();
  });

  it('joins an existing town by ID (guest user)', async () => {
    renderWithChakra(<TownSelection />);

    // Enter username (guest view)
    const usernameInput = await screen.findByPlaceholderText('Your name');
    await userEvent.type(usernameInput, 'Bob');

    // Enter town id and connect
    const idInput = screen.getByPlaceholderText('ID of town to join, or select from list');
    fireEvent.change(idInput, { target: { value: 'town-123' } });
    const connectBtn = screen.getByTestId('joinTownByIDButton');
    await userEvent.click(connectBtn);

    await waitFor(() => expect(getMockTownControllerCtor()).toHaveBeenCalled());
    const callArg = getMockTownControllerCtor().mock.calls.at(-1)?.[0];
    expect(callArg.userName).toBe('Bob');
    expect(callArg.townID).toBe('town-123');
    // Not authenticated → undefined
    expect(callArg.idToken).toBeUndefined();

    expect(mockTownControllerConnect).toHaveBeenCalled();
    expect(mockVideoConnect).toHaveBeenCalledWith('video-token');
    expect(mockSetTownController).toHaveBeenCalled();
  });

  it('creates a new town then joins it', async () => {
    renderWithChakra(<TownSelection />);

    // Set username and new town name
    const usernameInput = await screen.findByPlaceholderText('Your name');
    await userEvent.type(usernameInput, 'Charlie');

    const townNameInput = screen.getByPlaceholderText('New Town Name');
    fireEvent.change(townNameInput, { target: { value: 'My Test Town' } });

    const createBtn = screen.getByTestId('newTownButton');
    await userEvent.click(createBtn);

    // createTown called
    await waitFor(() => expect(mockCreateTown).toHaveBeenCalled());
    expect(mockCreateTown).toHaveBeenCalledWith({
      friendlyName: 'My Test Town',
      isPubliclyListed: true,
    });

    // Then join flow kicks in with returned ID
    await waitFor(() => expect(getMockTownControllerCtor()).toHaveBeenCalled());
    const callArg = getMockTownControllerCtor().mock.calls.at(-1)?.[0];
    expect(callArg.userName).toBe('Charlie');
    expect(callArg.townID).toBe('new-town-id');
    expect(callArg.idToken).toBeUndefined();

    expect(mockTownControllerConnect).toHaveBeenCalled();
    expect(mockVideoConnect).toHaveBeenCalledWith('video-token');
    expect(mockSetTownController).toHaveBeenCalled();
  });

  it('displays friends in the town list', async () => {
    const fakeUser = {
      uid: 'user-1',
      displayName: 'Allen',
      email: 'allen@example.com',
      photoURL: 'http://example.com/p.png',
      getIdToken: jest.fn().mockResolvedValue('id-token'),
    };
    mockOnAuthStateChanged.mockImplementation((authObj: unknown, cb: (u: unknown) => void) => {
      cb(fakeUser as unknown);
      return jest.fn();
    });
    mockGetDoc.mockResolvedValue({ exists: () => false });
    mockSetDoc.mockResolvedValue(undefined);
    mockGetFriends.mockResolvedValue([
      { displayName: 'Friend1', username: 'Friend1' },
      { displayName: 'Friend2', username: 'Friend2' },
    ]);
    mockListTowns.mockResolvedValue([
      {
        friendlyName: 'Town With Friends',
        townID: 'town-friends',
        currentOccupancy: 5,
        maximumOccupancy: 10,
        players: ['Friend1', 'Stranger1', 'Friend2'],
      },
    ]);

    renderWithChakra(<TownSelection />);

    // Wait for friends to be fetched
    await waitFor(() => expect(mockGetFriends).toHaveBeenCalled());

    const rows = await screen.findAllByRole('row');
    const townRow = rows.find(r => within(r).queryByText('Town With Friends'));
    if (!townRow) throw new Error('Town row not found');

    const friendsCell = within(townRow).getByText(/Friend1/);
    expect(friendsCell).toBeInTheDocument();
    expect(within(townRow).getByText(/Friend2/)).toBeInTheDocument();
    expect(within(townRow).queryByText(/Stranger1/)).not.toBeInTheDocument();
  });
});
