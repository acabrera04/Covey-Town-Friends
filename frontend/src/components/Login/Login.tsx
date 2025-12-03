import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  Button,
  Heading,
  Flex,
  FormControl,
  FormLabel,
  Input,
  FormHelperText,
  Spinner,
  useToast,
  ModalFooter,
  ModalHeader,
} from '@chakra-ui/react';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  updateProfile,
  deleteUser,
} from 'firebase/auth';
import { auth } from '../../lib/firebase';
import useLoginController from '../../hooks/useLoginController';
import { ApiError } from '../../generated/client';

export default function Login(): JSX.Element {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!!auth.currentUser);
  const [userName, setUserName] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [userPassword, setUserPassword] = useState<string>('');
  const [userConfirmPassword, setUserConfirmPassword] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [isPasswordResetMode, setIsPasswordResetMode] = useState(false);
  const [showDisplayNameSelection, setShowDisplayNameSelection] = useState(false);

  const loginController = useLoginController();
  const { usersService } = loginController;

  const toast = useToast();
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setIsLoggedIn(!!user);
    });
    return () => unsubscribe();
  });

  if (isLoggedIn) return <></>;

  const clear = () => {
    setUserEmail('');
    setUserName('');
    setUserPassword('');
    setUserConfirmPassword('');
    setLoading(false);
    setIsPasswordResetMode(false);
  };

  const clearAndClose = () => {
    clear();
    onClose();
  };

  const handleGoogleLoginSignup = async () => {
    try {
      const provider = new GoogleAuthProvider();
      const googleUser = await signInWithPopup(auth, provider);
      const googleDisplayName = googleUser.user.displayName;
      const googleUserId = googleUser.user.uid;

      // TODO: Might want to create some function like `isReturningUser` to go here and save some trouble of validating usernames on every login.
      // Google doesn't seem to send any data about whether the ineraction is a first-time signUp or returning logIn, so we would have to check this manually against the data in Firebase

      try {
        if (!googleDisplayName) {
          throw new Error('Unable to retrieve display name from Google Auth');
        }
        await usersService.validateUsername(googleDisplayName, googleUserId);
        await usersService.reserveUsername(googleDisplayName, googleUserId);
      } catch (err) {
        // TODO: If google displayName is invalid, show new modal allowing user to choose a displayname
        setShowDisplayNameSelection(true);
        throw new Error(`Invalid username: ${googleDisplayName}`);
      }
      toast({
        title: 'Login successful',
        description: `Welcome back!`,
        status: 'success',
      });
      clearAndClose();
    } catch (err) {
      toast({
        title: 'Login failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  const handleEmailLogin = async () => {
    try {
      await signInWithEmailAndPassword(auth, userEmail, userPassword);

      toast({
        title: 'Login successful',
        description: `Welcome back!`,
        status: 'success',
      });
      clearAndClose();
    } catch (err) {
      toast({
        title: 'Login failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  const handleEmailSignup = async () => {
    let newAuthUser: Awaited<ReturnType<typeof createUserWithEmailAndPassword>> | null = null;
    const canonicalUsername = userName.trim();
    try {
      if (userPassword != userConfirmPassword) {
        toast({
          title: 'Passwords do not match',
          description: `Ensure that passwords match`,
          status: 'error',
        });
        return;
      }
      // Check that the username is valid and not in use.
      console.log('Attempting to validate username...');
      await usersService.validateUsername(canonicalUsername);
      console.log('Username validation succeeded');
      setLoading(true);
      // If username is okay, create the account & reserve the username
      console.log('Creating account...');
      newAuthUser = await createUserWithEmailAndPassword(auth, userEmail, userPassword);
      const newUserUID = newAuthUser.user.uid;
      await usersService.reserveUsername(canonicalUsername, newUserUID);
      await updateProfile(newAuthUser.user, { displayName: userName });

      toast({
        title: 'Signup successful',
        description: `Welcome!`,
        status: 'success',
      });
      clearAndClose();
    } catch (err) {
      let errorMessage = 'Unknown error';
      // Rollback auth user if username claim failed or other errors occurred after creation.
      if (newAuthUser) {
        await deleteUser(newAuthUser.user);
      }
      if (err instanceof ApiError) {
        const body = err.body;
        if (body && typeof body.message === 'string') {
          errorMessage = body.message;
        } else if (typeof err.message === 'string') {
          errorMessage = err.message;
        }
      } else if (
        err instanceof Error &&
        err.message === 'Firebase: Error (auth/email-already-in-use).'
      ) {
        errorMessage = 'Email is already in use.';
      } else if (
        err instanceof Error &&
        err.message === 'Firebase: Display name too long. (auth/invalid-profile-attribute).'
      ) {
        errorMessage = 'Username is too long.';
      } else if (err instanceof Error && err.message.includes('Username already taken')) {
        errorMessage = 'Username already taken.';
      } else {
        errorMessage = err instanceof Error ? err.message : 'Unknown error';
      }
      toast({
        title: 'Signup failed',
        description: errorMessage,
        status: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFirebasePasswordReset = async () => {
    try {
      if (!userEmail) {
        toast({
          title: 'Password reset failed',
          description: 'No email provided',
          status: 'error',
        });
        return;
      }
      /*
      Firebase automatically sends the email and handles the password reset
      The email tempate can be updated at anytime in the firebase console under Authentication/Templates
      */
      await sendPasswordResetEmail(auth, userEmail);
      clearAndClose();
      toast({
        title: 'Password reset success',
        description:
          'If an account with that email exists, then check that email for a link to reset your password',
        status: 'success',
      });
    } catch (err) {
      toast({
        title: 'Password reset failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  return (
    <>
      <Flex justify='center' align='center' padding='2' margin='2' gap='2'>
        <Button
          data-testid='openSignupButton'
          onClick={() => {
            setIsSignupMode(true);
            onOpen();
          }}>
          Signup
        </Button>
        <Button
          data-testid='openLoginButton'
          onClick={() => {
            setIsSignupMode(false);
            onOpen();
          }}>
          Login
        </Button>
      </Flex>

      <Modal isOpen={isOpen} onClose={clearAndClose} size='xl'>
        <ModalOverlay />
        <ModalContent>
          <ModalCloseButton />
          <ModalBody pb={6} margin='10px' padding='5px'>
            {isPasswordResetMode ? (
              <>
                <Heading p='4' as='h2' size='lg'>
                  Reset Password
                </Heading>
                <Flex p='4' align='center' gap='4' direction='column'>
                  <FormControl isRequired>
                    <FormLabel>Email</FormLabel>
                    <Input
                      name='email'
                      data-testid='passwordResetEmailInput'
                      placeholder='you@example.com'
                      value={userEmail}
                      onChange={e => setUserEmail(e.target.value)}
                      type='email'
                    />
                    <FormHelperText>
                      Enter your email to receive a password reset link
                    </FormHelperText>
                  </FormControl>
                  <Flex gap='2' mt='4' align='center' width='100%'>
                    <Button
                      colorScheme='blue'
                      data-testid='passwordResetButton'
                      onClick={handleFirebasePasswordReset}
                      isDisabled={loading || !userEmail}>
                      {loading ? <Spinner size='sm' /> : 'Send Reset Email'}
                    </Button>
                    <Button
                      variant='link'
                      data-testid='backToLoginSwitcher'
                      onClick={() => clear()}
                      ml='auto'
                      size='sm'>
                      Back to login
                    </Button>
                  </Flex>
                </Flex>
              </>
            ) : (
              <>
                <Heading p='4' as='h2' size='lg'>
                  {isSignupMode ? 'Create an account' : 'Log in'}
                </Heading>
                <Flex p='4' align='center' gap='4' direction='column'>
                  {isSignupMode ? (
                    <FormControl isRequired>
                      <FormLabel>Username</FormLabel>
                      <Input
                        name='username'
                        data-testid='usernameInput'
                        placeholder='username'
                        value={userName}
                        onChange={e => setUserName(e.target.value)}
                        type='username'
                      />
                      <FormHelperText>Username must be at least 4 characters.</FormHelperText>
                    </FormControl>
                  ) : (
                    <></>
                  )}
                  <FormControl isRequired>
                    <FormLabel>Email</FormLabel>
                    <Input
                      name='email'
                      data-testid='emailInput'
                      placeholder='you@example.com'
                      value={userEmail}
                      onChange={e => setUserEmail(e.target.value)}
                      type='email'
                    />
                  </FormControl>

                  <FormControl isRequired>
                    <FormLabel>Password</FormLabel>
                    <Input
                      name='password'
                      data-testid='passwordInput'
                      placeholder='password'
                      value={userPassword}
                      onChange={e => setUserPassword(e.target.value)}
                      type='password'
                    />
                    {isSignupMode ? (
                      <FormHelperText>Minimum 6 characters for signup.</FormHelperText>
                    ) : (
                      <>
                        <Button
                          variant='link'
                          data-testid='forgotPasswordSwitcher'
                          onClick={() => {
                            clear();
                            setIsPasswordResetMode(true);
                          }}
                          size='xs'
                          mt='2'>
                          Forgot password?
                        </Button>
                      </>
                    )}
                  </FormControl>
                  {isSignupMode ? (
                    <FormControl isRequired>
                      <FormLabel>Confirm Password</FormLabel>
                      <Input
                        name='password'
                        data-testid='confirmInput'
                        placeholder='password'
                        value={userConfirmPassword}
                        onChange={e => setUserConfirmPassword(e.target.value)}
                        type='password'
                      />
                      <FormHelperText>Passwords must match</FormHelperText>
                    </FormControl>
                  ) : (
                    <></>
                  )}
                  <Flex gap='2' mt='4' align='center' width='100%'>
                    <Button
                      data-testid='loginButton'
                      colorScheme='blue'
                      onClick={isSignupMode ? handleEmailSignup : handleEmailLogin}
                      isDisabled={
                        loading ||
                        (isSignupMode
                          ? !userName || !userEmail || !userPassword || !userConfirmPassword
                          : !userEmail || !userPassword)
                      }>
                      {loading ? <Spinner size='sm' /> : isSignupMode ? 'Sign up' : 'Log in'}
                    </Button>
                    <Button
                      variant='link'
                      data-testid='loginSignupSwitcher'
                      onClick={() => {
                        clear();
                        setIsSignupMode(s => !s);
                      }}
                      ml='auto'
                      size='sm'>
                      {isSignupMode ? 'Have an account? Log in' : "Don't have an account? Sign up"}
                    </Button>
                  </Flex>

                  <Heading p='3' as='h3' size='md'>
                    Or
                  </Heading>
                  <Button onClick={handleGoogleLoginSignup} variant='outline'>
                    {isSignupMode ? 'Signup' : 'Login'} with Google
                  </Button>
                </Flex>
              </>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
