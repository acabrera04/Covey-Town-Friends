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

export default function Login(): JSX.Element {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!!auth.currentUser);
  const [invalidName, setInvalidName] = useState(false);
  const [newUserName, setNewUsername] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [userPassword, setUserPassword] = useState<string>('');
  const [userConfirmPassword, setUserConfirmPassword] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [isSignupMode, setIsSignupMode] = useState(false);
  const [isPasswordResetMode, setIsPasswordResetMode] = useState(false);

  const toast = useToast();
  const { usersService } = useLoginController();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      setIsLoggedIn(!!user);
    });
    return () => unsubscribe();
  });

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

  const checkUsername = async (newUsername?: string) => {
    if (!auth.currentUser?.displayName) {
      console.log('No current user logged in, unable to update username');
      return;
    }
    const currentUsername =
      newUsername?.toLowerCase() || auth.currentUser?.displayName.toLowerCase();
    console.log(`Validating username... ${currentUsername}`);
    try {
      const reservedUsername = await usersService.checkAndReserve(
        currentUsername,
        auth.currentUser.uid,
      );

      if (reservedUsername) {
        setInvalidName(false);
        await updateProfile(auth.currentUser, { displayName: newUsername });
        await auth.currentUser?.getIdToken(true);
        return;
      } else {
        setInvalidName(true);
      }
    } catch (err) {
      console.log(`Failed to check & reserve username: ${currentUsername}`);
      console.log(err);
      setInvalidName(true);
      toast({
        title: 'Unable to verify username',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  // Run initial username check only when the user becomes logged in (not on every render)
  useEffect(() => {
    if (isLoggedIn) {
      checkUsername();
    }
    // intentionally run when isLoggedIn changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  if (isLoggedIn) {
    // Display this modal if the current username is not valid
    return (
      <>
        <Modal isOpen={invalidName} onClose={onClose}>
          <ModalOverlay />
          <ModalContent>
            <ModalBody pb={6} margin='10px' padding='5px'>
              Woah! Your current username appears to be in use by someone else, or does not meet the
              username requirements. No worries - you can update it here!
              <Input
                autoFocus
                placeholder='New Username'
                value={newUserName}
                onChange={event => setNewUsername(event.target.value)}
              />
              <Button
                onClick={() => {
                  checkUsername(newUserName);
                }}>
                Update Username
              </Button>
            </ModalBody>
          </ModalContent>
        </Modal>
      </>
    );
  }

  const handleGoogleLoginSignup = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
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
    let user = null;
    try {
      if (userPassword != userConfirmPassword) {
        toast({
          title: 'Passwords do not match',
          description: `Ensure that passwords match`,
          status: 'error',
        });
        return;
      }
      if (userName.length < 4) {
        toast({
          title: 'Bad username',
          description: `Username must be at least 4 characters`,
          status: 'error',
        });
        return;
      }

      const isTaken = await usersService.checkUsername(userName);
      if (isTaken) {
        toast({
          title: 'Username is already taken',
          description: `Please choose a different username`,
          status: 'error',
        });
        return;
      }

      user = await createUserWithEmailAndPassword(auth, userEmail, userPassword);
      if (auth.currentUser && userName && userName.length > 0) {
        await updateProfile(auth.currentUser, { displayName: userName });
        await usersService.saveUserProfile({
          userId: auth.currentUser.uid,
          displayName: userName,
          email: userEmail,
          photoURL: '',
        });
        await auth.currentUser?.getIdToken(true);
      }

      toast({
        title: 'Signup successful',
        description: `Welcome!`,
        status: 'success',
      });
      clearAndClose();
    } catch (err) {
      let errorMessage;
      // Undos signup if there were any errors
      if (user) {
        await deleteUser(user.user);
      }
      if (err instanceof Error && err.message === 'Firebase: Error (auth/email-already-in-use).') {
        errorMessage = 'Email is already in use.';
      } else if (
        err instanceof Error &&
        err.message === 'Firebase: Display name too long. (auth/invalid-profile-attribute).'
      ) {
        errorMessage = 'Username is too long.';
      } else {
        errorMessage = err instanceof Error ? err.message : 'Unknown error';
      }
      toast({
        title: 'Signup failed',
        description: errorMessage,
        status: 'error',
      });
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
