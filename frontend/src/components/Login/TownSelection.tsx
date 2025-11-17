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
  Stack,
  Table,
  TableCaption,
  Tbody,
  Td,
  Th,
  Thead,
  ToastId,
  Tr,
  useToast,
} from '@chakra-ui/react';
import { Town } from '../../generated/client';
import useLoginController from '../../hooks/useLoginController';
import TownController from '../../classes/TownController';
import useVideoContext from '../VideoCall/VideoFrontend/hooks/useVideoContext/useVideoContext';
import { auth, db } from '../../lib/firebase';
import { onAuthStateChanged, updateProfile } from 'firebase/auth';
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
  const loginController = useLoginController();
  const { setTownController, townsService } = loginController;
  const { connect: videoConnect } = useVideoContext();

  const toast = useToast();

  useEffect(() => {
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
          setUserName(user.displayName || '');
          setUpdateUserName(userName);
          setFirebaseIdToken(idToken);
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
  }, []);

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
    try {
      if (userName.length < 4) {
        toast({
          title: 'Bad username',
          description: `Username must be at least 4 characters`,
          status: 'error',
        });
        return;
      }
      if (auth.currentUser && userName && userName.length > 0) {
        await updateProfile(auth.currentUser, { displayName: updateUserName });
        setUserName(updateUserName);
      }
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
          userName,
          townID: coveyRoomID,
          loginController,
          idToken: firebaseIdToken ?? 'debug-token',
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

  function GuestView() {
    // Component displayed to user's not logged in
    // Allows user to choose a temporary username, or login with google
    return (
      <Box p='4' borderWidth='1px' borderRadius='lg'>
        <Flex justify='space-between' align='center'>
          <Heading as='h2' size='lg'>
            Select a username
          </Heading>
        </Flex>

        <FormControl>
          <FormLabel htmlFor='name'>Select a username</FormLabel>
          <Input
            autoFocus
            name='name'
            placeholder='Your name'
            value={userName}
            onChange={event => setUserName(event.target.value)}
          />
        </FormControl>
      </Box>
    );
  }

  function UserView() {
    // Component displayed to authenticated users
    // Informs user that they are logged in and provides a logout button
    return (
      <Flex justify='space-between' direction='column' align='center'>
        <Heading as='h2' size='lg' textAlign='center'>
          Welcome Back, <br />
          {userName}!
        </Heading>
        <Button onClick={handleFirebaseLogout} variant='outline' margin='2px'>
          Logout
        </Button>
        <Box p='4' borderWidth='1px' borderRadius='lg' width='100%' margin='10px'>
          <Flex justify='space-between' align='center'>
            <Heading as='h2' size='lg'>
              Update username
            </Heading>
          </Flex>
          <FormControl>
            <Input
              autoFocus
              name='name'
              placeholder='Your name'
              value={updateUserName}
              onChange={event => setUpdateUserName(event.target.value)}
            />
            <Button onClick={handleUpdateUsername} variant='outline' margin='2px'>
              Update
            </Button>
          </FormControl>
        </Box>
      </Flex>
    );
  }

  return (
    <>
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
                    <Th>Activity</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {currentPublicTowns?.map(town => (
                    <Tr key={town.townID}>
                      <Td role='cell'>{town.friendlyName}</Td>
                      <Td role='cell'>{town.townID}</Td>
                      <Td role='cell'>
                        {town.currentOccupancy}/{town.maximumOccupancy}
                        <Button
                          onClick={() => handleJoin(town.townID)}
                          disabled={town.currentOccupancy >= town.maximumOccupancy || isJoining}
                          isLoading={isJoining}>
                          Connect
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </Box>
          </Box>
        </Stack>
      </form>
    </>
  );
}
