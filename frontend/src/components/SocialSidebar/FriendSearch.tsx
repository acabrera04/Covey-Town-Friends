import { Input, Button, Heading, useToast } from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { ApiError } from '../../generated/client';

export default function FriendSearch(): JSX.Element {
  const loginController = useLoginController();
  const [nameToSearch, setNameToSearch] = useState<string>('');
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const [currentUserName, setCurrentUserName] = useState<string | undefined>(undefined);
  const { friendsService, usersService } = loginController;
  const toast = useToast();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      if (user) {
        const idToken = user.uid;
        const username = user.displayName || undefined;
        setCurrentUserName(username);
        setFirebaseIdToken(idToken);
      } else {
        setFirebaseIdToken('');
      }
    });
    return () => unsubscribe();
  });

  const handleSendFriendRequest = async () => {
    if (!firebaseIdToken) {
      // Cannot send a friend request without a userId.
      return;
    }
    if (currentUserName && nameToSearch.toLowerCase() === currentUserName.toLowerCase()) {
      toast({
        title: 'Failed to send friend request',
        description: `You can't send a friend request to yourself, sorry!`,
        status: 'error',
      });
      return;
    }
    const newFriendId = await usersService.getUserId(nameToSearch);
    if (!newFriendId) {
      toast({
        title: 'Failed to send friend request',
        description: 'Unable to find user with that username',
        status: 'error',
      });
      return;
    }
    try {
      await friendsService.sendFriendRequest({
        senderId: firebaseIdToken,
        receiverId: newFriendId,
      });
      toast({
        title: 'Friend Request Sent!',
        description: `I'm sure ${nameToSearch} will get back to you soon...`,
        status: 'success',
      });
    } catch (err) {
      console.log(err);
      let errorMessage;
      if (err instanceof ApiError) {
        const body = err.body;
        if (body && typeof body.message === 'string') {
          errorMessage = body.message;
        } else if (typeof err.message === 'string') {
          errorMessage = err.message;
        }
      } else {
        errorMessage = err instanceof Error ? err.message : 'Unknown error';
      }
      toast({
        title: 'Failed to send friend request',
        description: errorMessage,
        status: 'error',
      });
    } finally {
      setNameToSearch('');
    }
  };

  return (
    <>
      <Heading p='4' as='h4' size='md' alignContent='middle'>
        Search for a Friend
      </Heading>
      <Input
        placeholder="Friend's name"
        value={nameToSearch}
        onChange={e => setNameToSearch(e.target.value)}
      />
      <Button
        onClick={() => {
          handleSendFriendRequest();
        }}>
        Send
      </Button>
    </>
  );
}
