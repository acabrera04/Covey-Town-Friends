import React, { useCallback, useEffect, useState } from 'react';
import assert from 'assert';
import {
  Box,
  Button,
  Checkbox,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Stack,
  Table,
  TableCaption,
  Tbody,
  Td,
  Th,
  Thead,
  ToastId,
  Tr,
  useDisclosure,
  useToast,
} from '@chakra-ui/react';
import { Town } from '../../generated/client';
import useLoginController from '../../hooks/useLoginController';
import TownController from '../../classes/TownController';
import useVideoContext from '../VideoCall/VideoFrontend/hooks/useVideoContext/useVideoContext';
import { auth, db } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, getDoc } from 'firebase/firestore';

export default function TownSelection(): JSX.Element {
  const [userName, setUserName] = useState<string>('');
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [newTownName, setNewTownName] = useState<string>('');
  const [newTownIsPublic, setNewTownIsPublic] = useState<boolean>(true);
  const [townIDToJoin, setTownIDToJoin] = useState<string>('');
  const [currentPublicTowns, setCurrentPublicTowns] = useState<Town[]>();
  const [isJoining, setIsJoining] = useState<boolean>(false);
  const [updateUserName, setUpdateUserName] = useState<string>('');
  const [usernameError, setUsernameError] = useState<string | undefined>(undefined);
  const { isOpen, onOpen, onClose } = useDisclosure();

  const loginController = useLoginController();
  const { setTownController, townsService, friendsService, usersService } = loginController;
  const { connect: videoConnect } = useVideoContext();
  const [friends, setFriends] = useState<string[]>([]);

  useEffect(() => {
    if (firebaseIdToken) {
      friendsService.getFriends(auth.currentUser?.uid || '').then(friendList => {
        setFriends(friendList.map(f => f.displayName));
      });
    } else {
      setFriends([]);
    }
  }, [firebaseIdToken, friendsService]);

  const toast = useToast();

  useEffect(() => {
    // Make sure usersService is defined
    if (!usersService) {
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setIsAuthLoading(true);
      if (user) {
        try {
          const idToken = await user.getIdToken();

          // Check if user document exists
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (!userDocSnap.exists()) {
            // Create new user document
            await setDoc(userDocRef, {
              displayName: user.displayName || '',
              email: user.email || '',
              photoURL: user.photoURL || '',
              createdAt: serverTimestamp(),
              lastLoginAt: serverTimestamp(),
            });
          } else {
            // Update lastLoginAt for existing users
            await setDoc(
              userDocRef,
              {
                displayName: user.displayName || '',
                email: user.email || '',
                photoURL: user.photoURL || '',
                lastLoginAt: serverTimestamp(),
              },
              { merge: true },
            );
          }

          /*
          TODO:
          Come up with a better solution for a scenario where we're unable to grab username
          Perhaps this can be handled when implementing other login methods?
          */
          const currentUserName = user.displayName || '';
          setUserName(currentUserName);
          setUpdateUserName(currentUserName);
          setFirebaseIdToken(idToken);

          try {
            console.log('Checking username validity');
            await usersService.validateUsername(currentUserName, idToken);
          } catch (err) {
            console.log('It appears the username is invalid');
            if (err instanceof Error && err.message.includes('username')) {
              setUsernameError(err.message);
              onOpen();
            }
          }
        } catch (error) {
          console.error('Error syncing user data:', error);
        }
      } else {
        setUserName('');
        setFirebaseIdToken(undefined);
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, [onOpen, usersService]);

  const updateTownListings = useCallback(() => {
    townsService.listTowns().then(towns => {
      setCurrentPublicTowns(towns.sort((a, b) => b.currentOccupancy - a.currentOccupancy));
    });
  }, [townsService]);

  useEffect(() => {
    updateTownListings();
    const timer = setInterval(updateTownListings, 2000);
    return () => {
      clearInterval(timer);
    };
  }, [updateTownListings]);

  const handleFirebaseLogout = async () => {
    try {
      await auth.signOut();
      await setFirebaseIdToken(undefined);

      toast({
        title: 'Logged out successfully',
        description: 'Goodbye!',
        status: 'success',
      });
    } catch (err) {
      toast({
        title: 'Logout failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  const handleUpdateUsername = async () => {
    setUpdateUserName(updateUserName.trim().toLowerCase());
    try {
      if (!auth.currentUser) {
        throw new Error('Error getting current user!');
      }
      usersService.updateUsername(auth.currentUser.uid, updateUserName, userName);
      setUserName(updateUserName);
      onClose();
    } catch (err) {
      toast({
        title: 'Updating username failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  const handleJoin = useCallback(
    async (coveyRoomID: string) => {
      let connectWatchdog: NodeJS.Timeout | undefined = undefined;
      let loadingToast: ToastId | undefined = undefined;
      try {
        if (!userName || userName.length === 0) {
          toast({
            title: 'Unable to join town',
            description: 'Please select a username',
            status: 'error',
          });
          return;
        }
        const townUserName: string = firebaseIdToken ? userName : 'guest_' + userName.trim();
        if (!coveyRoomID || coveyRoomID.length === 0) {
          toast({
            title: 'Unable to join town',
            description: 'Please enter a town ID',
            status: 'error',
          });
          return;
        }
        const isHighLatencyTownService =
          process.env.NEXT_PUBLIC_TOWNS_SERVICE_URL?.includes('onrender.com');
        connectWatchdog = setTimeout(() => {
          if (isHighLatencyTownService) {
            loadingToast = toast({
              title: 'Please be patient...',
              description:
                "The TownService is starting up - this may take 15-30 seconds, because it is hosted on a free Render.com service. Render.com's free tier automatically puts the TownService to sleep when it is inactive for 15 minutes.",
              status: 'info',
              isClosable: false,
              duration: null,
            });
          } else {
            loadingToast = toast({
              title: 'Connecting to town...',
              description: 'This is taking a bit longer than normal - please be patient...',
              status: 'info',
              isClosable: false,
              duration: null,
            });
          }
        }, 1000);
        setIsJoining(true);
        const newController = new TownController({
          userName: townUserName,
          townID: coveyRoomID,
          loginController,
          idToken: firebaseIdToken,
          firebaseUID: auth.currentUser?.uid,
        });
        await newController.connect();
        const videoToken = newController.providerVideoToken;
        assert(videoToken);
        await videoConnect(videoToken);
        setIsJoining(false);
        if (loadingToast) {
          toast.close(loadingToast);
        }
        clearTimeout(connectWatchdog);
        setTownController(newController);
      } catch (err) {
        setIsJoining(false);
        if (loadingToast) {
          toast.close(loadingToast);
        }
        if (connectWatchdog) {
          clearTimeout(connectWatchdog);
        }
        if (err instanceof Error) {
          toast({
            title: 'Unable to connect to Towns Service',
            description: err.toString(),
            status: 'error',
          });
        } else {
          console.trace(err);
          toast({
            title: 'Unexpected error, see browser console for details.',
            status: 'error',
          });
        }
      }
    },
    [userName, loginController, firebaseIdToken, videoConnect, setTownController, toast],
  );

  const handleCreate = async () => {
    if (!userName || userName.length === 0) {
      toast({
        title: 'Unable to create town',
        description: 'Please select a username before creating a town',
        status: 'error',
      });
      return;
    }
    if (!newTownName || newTownName.length === 0) {
      toast({
        title: 'Unable to create town',
        description: 'Please enter a town name',
        status: 'error',
      });
      return;
    }
    const isHighLatencyTownService =
      process.env.NEXT_PUBLIC_TOWNS_SERVICE_URL?.includes('onrender.com');
    let loadingToast: ToastId | undefined = undefined;
    const connectWatchdog = setTimeout(() => {
      if (isHighLatencyTownService) {
        loadingToast = toast({
          title: 'Please be patient...',
          description:
            "The TownService is starting up - this may take 15-30 seconds, because it is hosted on a free Render.com service. Render.com's free tier automatically puts the TownService to sleep when it is inactive for 15 minutes.",
          status: 'info',
          isClosable: false,
          duration: null,
        });
      } else {
        loadingToast = toast({
          title: 'Connecting to town...',
          description: 'This is taking a bit longer than normal - please be patient...',
          status: 'info',
          isClosable: false,
          duration: null,
        });
      }
    }, 2000);
    setIsJoining(true);
    try {
      const newTownInfo = await townsService.createTown({
        friendlyName: newTownName,
        isPubliclyListed: newTownIsPublic,
      });
      clearTimeout(connectWatchdog);
      setIsJoining(false);
      if (loadingToast) {
        toast.close(loadingToast);
      }
      let privateMessage = <></>;
      if (!newTownIsPublic) {
        privateMessage = (
          <p>
            This town will NOT be publicly listed. To re-enter it, you will need to use this ID:{' '}
            {newTownInfo.townID}
          </p>
        );
      }
      toast({
        title: `Town ${newTownName} is ready to go!`,
        description: (
          <>
            {privateMessage}Please record these values in case you need to change the town:
            <br />
            Town ID: {newTownInfo.townID}
            <br />
            Town Editing Password: {newTownInfo.townUpdatePassword}
          </>
        ),
        status: 'success',
        isClosable: true,
        duration: null,
      });
      await handleJoin(newTownInfo.townID);
    } catch (err) {
      clearTimeout(connectWatchdog);
      setIsJoining(false);
      if (loadingToast) {
        toast.close(loadingToast);
      }
      if (err instanceof Error) {
        toast({
          title: 'Unable to connect to Towns Service',
          description: err.toString(),
          status: 'error',
        });
      } else {
        console.trace(err);
        toast({
          title: 'Unexpected error, see browser console for details.',
          status: 'error',
        });
      }
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={() => {
          /*This modal should not be closeable*/
        }}
        closeOnOverlayClick={false}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Invalid Username</ModalHeader>
          <ModalBody>
            <p>
              {usernameError}
              <br /> Sorry about that!
              <br />
            </p>
            <br></br>
            <FormControl>
              <FormLabel htmlFor='newUsername'>Enter a New Username:</FormLabel>
              <Input
                id='newUsername'
                name='newUsername'
                value={updateUserName}
                onChange={event => setUpdateUserName(event.target.value)}
              />
            </FormControl>
          </ModalBody>
          <ModalFooter>
            <Button colorScheme='blue' mr={3} onClick={handleUpdateUsername}>
              Update
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <form>
        <Stack>
          {isAuthLoading ? (
            <Button isLoading variant='outline'>
              Loading...
            </Button>
          ) : (
            /*
            We have to statically display content using conditonals.
            Previously we used two methods to return seperate html content, however it caused an autofocus bug
            We selectively display content whether a user is logged in or not using firebaseIdToken
            */
            <Flex justify='space-between' direction='column' align='center'>
              {firebaseIdToken ? (
                <>
                  <Heading as='h2' size='lg' textAlign='center'>
                    Welcome Back, <br />
                    {userName}!
                  </Heading>
                  <Button onClick={handleFirebaseLogout} variant='outline' margin='2px'>
                    Logout
                  </Button>{' '}
                </>
              ) : (
                <></>
              )}

              <Box p='4' borderWidth='1px' borderRadius='lg' width='100%' margin='10px'>
                <Flex justify='space-between' align='center'>
                  <Heading as='h2' size='lg'>
                    {firebaseIdToken ? 'Update' : 'Select a'} username
                  </Heading>
                </Flex>
                <FormControl>
                  <Input
                    autoFocus
                    name='name'
                    placeholder='Your name'
                    value={firebaseIdToken ? updateUserName : userName}
                    onChange={event =>
                      firebaseIdToken
                        ? setUpdateUserName(event.target.value)
                        : setUserName(event.target.value)
                    }
                  />
                  {firebaseIdToken ? (
                    <Button onClick={handleUpdateUsername} variant='outline' margin='2px'>
                      Update
                    </Button>
                  ) : (
                    <></>
                  )}
                </FormControl>
              </Box>
            </Flex>
          )}
          <Box borderWidth='1px' borderRadius='lg'>
            <Heading p='4' as='h2' size='lg'>
              Create a New Town
            </Heading>
            <Flex p='4' align='flex-end' gap='4'>
              <Box flex='1'>
                <FormControl>
                  <FormLabel htmlFor='townName'>New Town Name</FormLabel>
                  <Input
                    name='townName'
                    placeholder='New Town Name'
                    value={newTownName}
                    onChange={event => setNewTownName(event.target.value)}
                  />
                </FormControl>
              </Box>
              <Box>
                <FormControl>
                  <FormLabel htmlFor='isPublic'>Publicly Listed</FormLabel>
                  <Checkbox
                    id='isPublic'
                    name='isPublic'
                    isChecked={newTownIsPublic}
                    onChange={e => {
                      setNewTownIsPublic(e.target.checked);
                    }}
                  />
                </FormControl>
              </Box>
              <Box>
                <Button
                  data-testid='newTownButton'
                  onClick={handleCreate}
                  isLoading={isJoining}
                  disabled={isJoining}>
                  Create
                </Button>
              </Box>
            </Flex>
          </Box>
          <Heading p='4' as='h2' size='lg'>
            -or-
          </Heading>

          <Box borderWidth='1px' borderRadius='lg'>
            <Heading p='4' as='h2' size='lg'>
              Join an Existing Town
            </Heading>
            <Box borderWidth='1px' borderRadius='lg' p='4' width='100%'>
              <Flex align='flex-end' gap='4'>
                <FormControl flex='1'>
                  <FormLabel htmlFor='townIDToJoin'>Town ID</FormLabel>
                  <Input
                    name='townIDToJoin'
                    placeholder='ID of town to join, or select from list'
                    value={townIDToJoin}
                    onChange={event => setTownIDToJoin(event.target.value)}
                  />
                </FormControl>
                <Button
                  data-testid='joinTownByIDButton'
                  onClick={() => handleJoin(townIDToJoin)}
                  isLoading={isJoining}
                  disabled={isJoining}>
                  Connect
                </Button>
              </Flex>
            </Box>

            <Heading p='4' as='h4' size='md'>
              Select a public town to join
            </Heading>
            <Box maxH='500px' overflowY='scroll'>
              <Table>
                <TableCaption placement='bottom'>Publicly Listed Towns</TableCaption>
                <Thead>
                  <Tr>
                    <Th>Town Name</Th>
                    <Th>Town ID</Th>
                    <Th>Friends Online</Th>
                    <Th>Activity</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {currentPublicTowns?.map(town => {
                    const currentPlayers = town.players ?? [];
                    const friendList = currentPlayers.filter(player => friends.includes(player));
                    return (
                      <Tr key={town.townID}>
                        <Td role='cell'>{town.friendlyName}</Td>
                        <Td role='cell'>{town.townID}</Td>
                        <Td role='cell'>
                          <Box whiteSpace='pre-line'>{friendList.join('\n')}</Box>
                        </Td>
                        <Td role='cell'>
                          <Flex align='center' gap={4}>
                            <Box>
                              {town.currentOccupancy}/{town.maximumOccupancy}
                            </Box>
                            <Button
                              onClick={() => handleJoin(town.townID)}
                              disabled={town.currentOccupancy >= town.maximumOccupancy || isJoining}
                              isLoading={isJoining}>
                              Connect
                            </Button>
                          </Flex>
                        </Td>
                      </Tr>
                    );
                  })}
                </Tbody>
              </Table>
            </Box>
          </Box>
        </Stack>
      </form>
    </>
  );
}
