import {
  Box,
  Button,
  Heading,
  useToast,
  OrderedList,
  ListItem,
  HStack,
  Text,
  Stack,
} from '@chakra-ui/react';
import React, { useCallback, useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { UserSerialized } from '../../generated/client';

/**
 * A list of the current User's friends
 */
export default function UserFriendslist(): JSX.Element {
  const loginController = useLoginController();
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService } = loginController;
  const [friends, setFriends] = useState<UserSerialized[]>([]);

  const toast = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      if (user) {
        const idToken = user.uid;
        setFirebaseIdToken(idToken);
      } else {
        setFirebaseIdToken('');
      }
    });
    return () => unsubscribe();
  });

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
    const timer = setInterval(updateFriendsList, 2000);
    return () => {
      clearInterval(timer);
    };
  }, [updateFriendsList]);

  const handleRemoveFriend = async (friendFirebaseUid?: string): Promise<void> => {
    try {
      if (firebaseIdToken && friendFirebaseUid)
        await friendsService.removeFriend(firebaseIdToken, friendFirebaseUid);
      else throw new Error('Users is not logged in');
    } catch (err) {
      toast({
        title: 'Removing friend faied',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  return (
    <Box overflowY='scroll'>
      <Heading as='h2' fontSize='l'>
        Friends
      </Heading>
      <OrderedList>
        {friends.map(friend => {
          return (
            <ListItem key={friend.id}>
              <Stack direction='row' justifyContent='space-between'>
                <Text align='left'> {friend.displayName} </Text>
                <Button size='xs' onClick={() => handleRemoveFriend(friend.id)}>
                  Remove
                </Button>
              </Stack>
            </ListItem>
          );
        })}
      </OrderedList>
    </Box>
  );
}
