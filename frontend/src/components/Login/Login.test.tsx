import React from 'react';
import { render, fireEvent, waitFor, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ChakraProvider, UseDisclosureReturn } from '@chakra-ui/react';
import { mock } from 'jest-mock-extended';
import Login from './Login';

const mockToast = jest.fn();
const mockUseDisclosure = mock<UseDisclosureReturn>();
mockUseDisclosure.isOpen = true;
mockUseDisclosure.onOpen.mockImplementation(() => {});
mockUseDisclosure.onClose.mockImplementation(() => {});

jest.mock('@chakra-ui/react', () => {
  const ui = jest.requireActual('@chakra-ui/react');
  return {
    ...ui,
    useToast: () => mockToast,
    useDisclosure: () => mockUseDisclosure,
  };
});

const mockSignInWithPopup = jest.fn();
const mockSignInWithEmailAndPassword = jest.fn();
const mockCreateUserWithEmailAndPassword = jest.fn();
const mockUpdateProfile = jest.fn();
const mockSendPasswordResetEmail = jest.fn();
const mockDeleteUser = jest.fn();

jest.mock('firebase/auth', () => {
  return {
    GoogleAuthProvider: jest.fn(),
    signInWithPopup: (...args: any[]) => mockSignInWithPopup(...args),
    signInWithEmailAndPassword: (...args: any[]) => mockSignInWithEmailAndPassword(...args),
    createUserWithEmailAndPassword: (...args: any[]) => mockCreateUserWithEmailAndPassword(...args),
    updateProfile: (...args: any[]) => mockUpdateProfile(...args),
    sendPasswordResetEmail: (...args: any[]) => mockSendPasswordResetEmail(...args),
    deleteUser: (...args: any[]) => mockDeleteUser(...args),

    onAuthStateChanged: jest.fn((_auth, callback) => {
      callback(null);
      return jest.fn();
    }),
  };
});

jest.mock('../../lib/firebase', () => ({
  auth: { currentUser: null },
}));

// Provide a mock implementation for the LoginController hook used by the component.
// The component expects `usersService.checkUsername` during signup flows.
const mockCheckUsername = jest.fn().mockResolvedValue(false);
jest.mock('../../hooks/useLoginController', () => ({
  __esModule: true,
  default: () => ({ usersService: { checkUsername: mockCheckUsername } }),
}));

const renderLogin = () =>
  render(
    <ChakraProvider>
      <Login />
    </ChakraProvider>,
  );

describe('Signup component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    renderLogin();
    fireEvent.click(screen.getByTestId('openSignupButton'));
  });

  describe('input validations', () => {
    it('disables sign up button when no username is provided', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(usernameInput, { target: { value: '' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: 'secret123' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });

    it('disables sign up button when no email is provided', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(usernameInput, { target: { value: 'abc' } });
      fireEvent.change(emailInput, { target: { value: '' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: 'secret123' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });

    it('disables sign up button when no password is provided', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(usernameInput, { target: { value: 'abc' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: '' } });
      fireEvent.change(confirmInput, { target: { value: 'secret123' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });

    it('disables sign up button when no confirm password is provided', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(usernameInput, { target: { value: 'abc' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: '' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });
  });

  describe('handleFirebaseSignup', () => {
    it('validates username length', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');

      fireEvent.change(usernameInput, { target: { value: 'abc' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: 'secret123' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Bad username',
          description: 'Username must be at least 4 characters',
          status: 'error',
        }),
      );
      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
    });

    it('shows error if passwords do not match', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');

      fireEvent.change(usernameInput, { target: { value: 'validname' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: 'different' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Passwords do not match',
          description: 'Ensure that passwords match',
          status: 'error',
        }),
      );
      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
    });

    it('calls createUserWithEmailAndPassword and updateProfile on successful signup', async () => {
      const usernameInput = screen.getByTestId('usernameInput');
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const confirmInput = screen.getByTestId('confirmInput');
      const firebase = jest.requireMock('../../lib/firebase');

      fireEvent.change(usernameInput, { target: { value: 'validname' } });
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });
      fireEvent.change(confirmInput, { target: { value: 'secret123' } });

      mockCreateUserWithEmailAndPassword.mockResolvedValue({});
      (firebase.auth.currentUser as any) = { getIdToken: jest.fn().mockResolvedValue('id-token') };

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() => expect(mockCreateUserWithEmailAndPassword).toBeCalled());
      await waitFor(() => expect(mockUpdateProfile).toBeCalled());
      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Signup successful',
          description: 'Welcome!',
          status: 'success',
        }),
      );
    });
  });
});

describe('Login component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    renderLogin();
    fireEvent.click(screen.getByTestId('openLoginButton'));
  });

  describe('input validations', () => {
    it('disables sign up button when no email is provided', async () => {
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(emailInput, { target: { value: '' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });

    it('disables sign up button when no password is provided', async () => {
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');
      const signupButton = screen.getByTestId('loginButton');

      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: '' } });

      fireEvent.click(screen.getByTestId('loginButton'));

      expect(mockCreateUserWithEmailAndPassword).not.toBeCalled();
      expect(signupButton).toBeDisabled();
    });
  });

  describe('handleFirebaseLogin', () => {
    it('calls signInWithEmailAndPassword on login with email', async () => {
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');

      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });

      mockSignInWithEmailAndPassword.mockResolvedValue({});

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() => expect(mockSignInWithEmailAndPassword).toBeCalled());
      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Login successful',
          description: 'Welcome back!',
          status: 'success',
        }),
      );
    });

    it('does not sign in when no email is provided', async () => {
      const passwordInput = screen.getByTestId('passwordInput');
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });

      mockSignInWithPopup.mockResolvedValue({});

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() => expect(mockSignInWithPopup).not.toBeCalled());
    });

    it('shows toast on login failure', async () => {
      const emailInput = screen.getByTestId('emailInput');
      const passwordInput = screen.getByTestId('passwordInput');

      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'secret123' } });

      mockSignInWithEmailAndPassword.mockRejectedValue(new Error('Bad credentials'));

      fireEvent.click(screen.getByTestId('loginButton'));

      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Login failed',
          description: 'Bad credentials',
          status: 'error',
        }),
      );
    });
  });
});

describe('Reset Password component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    renderLogin();
    fireEvent.click(screen.getByTestId('openLoginButton'));
    fireEvent.click(screen.getByTestId('forgotPasswordSwitcher'));
  });

  describe('input validations', () => {
    it('disables reset button when no email is entered', () => {
      const resetButton = screen.getByTestId('passwordResetButton');
      expect(resetButton).toBeDisabled();
    });
  });

  describe('handleFirebasePasswordReset', () => {
    it('calls sendPasswordResetEmail and shows success toast when email is provided', async () => {
      const emailInput = screen.getByTestId('passwordResetEmailInput');
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });

      mockSendPasswordResetEmail.mockResolvedValue({});

      fireEvent.click(screen.getByTestId('passwordResetButton'));

      await waitFor(() =>
        expect(mockSendPasswordResetEmail).toBeCalledWith(expect.any(Object), 'test@example.com'),
      );

      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Password reset success',
          description:
            'If an account with that email exists, then check that email for a link to reset your password',
          status: 'success',
        }),
      );
    });

    it('shows error toast when sendPasswordResetEmail fails', async () => {
      const emailInput = screen.getByTestId('passwordResetEmailInput');
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });

      mockSendPasswordResetEmail.mockRejectedValue(new Error('Network error'));

      fireEvent.click(screen.getByTestId('passwordResetButton'));

      await waitFor(() =>
        expect(mockToast).toBeCalledWith({
          title: 'Password reset failed',
          description: 'Network error',
          status: 'error',
        }),
      );
    });
  });
});

describe('Modal switching', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    renderLogin();
  });

  it('switches from login mode to signup mode via link button', () => {
    fireEvent.click(screen.getByTestId('openLoginButton'));

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('loginSignupSwitcher'));

    expect(screen.getByRole('heading', { name: /create an account/i })).toBeInTheDocument();

    expect(screen.getByTestId('usernameInput')).toBeInTheDocument();
    expect(screen.getByTestId('emailInput')).toBeInTheDocument();
    expect(screen.getByTestId('passwordInput')).toBeInTheDocument();
    expect(screen.getByTestId('confirmInput')).toBeInTheDocument();
  });

  it('switches from signup mode to login mode via link button', () => {
    fireEvent.click(screen.getByTestId('openSignupButton'));

    expect(screen.getByRole('heading', { name: /create an account/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('loginSignupSwitcher'));

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();

    expect(screen.getByTestId('emailInput')).toBeInTheDocument();
    expect(screen.getByTestId('passwordInput')).toBeInTheDocument();
  });

  it('switches to password reset mode via link button', () => {
    fireEvent.click(screen.getByTestId('openLoginButton'));

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('forgotPasswordSwitcher'));

    expect(screen.getByRole('heading', { name: /reset password/i })).toBeInTheDocument();

    expect(screen.getByTestId('passwordResetEmailInput')).toBeInTheDocument();
  });

  it('switches back to login mode via link button', () => {
    fireEvent.click(screen.getByTestId('openLoginButton'));

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('forgotPasswordSwitcher'));

    expect(screen.getByRole('heading', { name: /reset password/i })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('backToLoginSwitcher'));

    expect(screen.getByRole('heading', { name: /log in/i })).toBeInTheDocument();
  });
});
