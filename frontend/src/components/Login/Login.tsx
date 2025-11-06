import React, { useState } from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  Button,
  Box,
  Heading,
  Flex,
  Text,
  FormControl,
  FormLabel,
  Input,
  FormHelperText,
  Spinner,
} from '@chakra-ui/react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../lib/firebase';

export default function Login(): JSX.Element {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [userEmail, setUserEmail] = useState<string>('');
  const [userPassword, setUserPassword] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSignupMode, setIsSignupMode] = useState(false);

  const clearAndClose = () => {
    setUserEmail('');
    setUserPassword('');
    setError(null);
    setLoading(false);
    onClose();
  };

  const handleAuthError = (err: unknown) => {
    setLoading(false);
    if (err && typeof err === 'object' && 'message' in err) {
      // @ts-ignore access message
      setError((err as any).message);
    } else {
      setError('Authentication failed');
    }
  };

  const handleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, userEmail, userPassword);
      clearAndClose();
    } catch (err) {
      handleAuthError(err);
    }
  };

  const handleSignup = async () => {
    setError(null);
    setLoading(true);
    try {
      await createUserWithEmailAndPassword(auth, userEmail, userPassword);
      clearAndClose();
    } catch (err) {
      handleAuthError(err);
    }
  };

  return (
    <>
      <Button
        onClick={() => {
          setIsSignupMode(true);
          onOpen();
        }}>
        Signup
      </Button>
      <Button
        onClick={() => {
          setIsSignupMode(false);
          onOpen();
        }}>
        Login
      </Button>

      <Modal isOpen={isOpen} onClose={onClose} size='xl'>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>{isSignupMode ? 'Signup' : 'Login'}</ModalHeader>
          <ModalCloseButton />
          <ModalBody pb={6}>
            <Box borderWidth='1px' borderRadius='lg'>
              <Heading p='4' as='h2' size='lg'>
                {isSignupMode ? 'Create an account' : 'Log in'}
              </Heading>
              <Flex p='4' align='flex-end' gap='4' direction='column'>
                <FormControl isRequired>
                  <FormLabel>Email</FormLabel>
                  <Input
                    name='email'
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
                    placeholder='password'
                    value={userPassword}
                    onChange={e => setUserPassword(e.target.value)}
                    type='password'
                  />
                  <FormHelperText>Minimum 6 characters for signup.</FormHelperText>
                </FormControl>

                {error && (
                  <Text color='red.500' fontSize='sm'>
                    {error}
                  </Text>
                )}

                <Flex gap='2' mt='4' align='center'>
                  <Button
                    colorScheme='blue'
                    onClick={isSignupMode ? handleSignup : handleLogin}
                    isDisabled={loading || !userEmail || !userPassword}>
                    {loading ? <Spinner size='sm' /> : isSignupMode ? 'Sign up' : 'Log in'}
                  </Button>
                  <Button variant='ghost' onClick={onClose} isDisabled={loading}>
                    Cancel
                  </Button>
                  <Button
                    variant='link'
                    onClick={() => setIsSignupMode(s => !s)}
                    ml='auto'
                    size='sm'>
                    {isSignupMode ? 'Have an account? Log in' : "Don't have an account? Sign up"}
                  </Button>
                </Flex>
              </Flex>
            </Box>
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
