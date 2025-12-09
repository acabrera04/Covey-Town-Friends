import { Box, Button, Heading, Table, Thead, Tr, Th, Td, Tbody } from '@chakra-ui/react';
import React, { useCallback, useEffect, useState /*, { useEffect, useState }*/ } from 'react';
// import { usePlayers } from '../../classes/TownController';
import useLoginController from '../../hooks/useLoginController';
// import PlayerName from './PlayerName';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { UserSerialized } from '../../generated/client';
// import { onAuthStateChanged } from 'firebase/auth';
// import User from '../../classes/User';

// const friendService = new FriendService();

/**
 * A list of the current User's friends
 */
export default function UserFriendslist(): JSX.Element {
  const loginController = useLoginController();
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService } = loginController;
  const [friends, setFriends] = useState<UserSerialized[]>([]);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!!auth.currentUser);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setIsLoggedIn(!!user);
      if (user) {
        const idToken = await user.getIdToken();
        setFirebaseIdToken(idToken);
      } else {
        setFirebaseIdToken('');
      }
    });
    return () => unsubscribe();
  });

  // TODO Continuously grab new friends to update the friends list
  const updateFriendsList = useCallback(() => {
    if (firebaseIdToken) {
      friendsService.getFriends(auth.currentUser?.uid || '').then(friendList => {
        setFriends(friendList);
      });
    } else {
      setFriends([]);
    }
  }, [firebaseIdToken, friendsService]);

  useEffect(() => {
    updateFriendsList();
    const timer = setInterval(updateFriendsList, 5000);
    return () => {
      clearInterval(timer);
    };
  }, [updateFriendsList]);

  // TODO Implement remove button functionality (Delete the eslint disable when done)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleRemoveFriend = async (friendFirebaseUid?: string): Promise<void> => {};

  return (
    <>
      <Heading p='4' as='h4' size='md' alignContent='middle'>
        Friends List
      </Heading>
      <Box overflowY='scroll'>
        <Table>
          <Thead>
            <Tr>
              <Th>Friends</Th>
              <Th>Actions</Th>
            </Tr>
          </Thead>
          <Tbody>
            {friends.map(friend => {
              return (
                // TODO Change key to firebaseUID once those changes are merged
                <Tr key={friend.id}>
                  <Td role='cell'>{friend.displayName}</Td>
                  <Td role='cell'>
                    <Button onClick={() => handleRemoveFriend(friend.id)}>Remove</Button>
                  </Td>
                </Tr>
              );
            })}
          </Tbody>
        </Table>
      </Box>
    </>
  );
}
