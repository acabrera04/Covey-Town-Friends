import { Input, Button, Heading, useToast } from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';

export default function FriendSearch(): JSX.Element {
  const loginController = useLoginController();
  const [nameToSearch, setNameToSearch] = useState<string>('');
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService } = loginController;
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

  const handleSendFriendRequest = async () => {
    console.log(`The nameToSearch is ${nameToSearch}`);
    if (!firebaseIdToken) {
      // Cannot send a friend request without a userId.
      return;
    }
    // TODO: Get newFriendId from user class
    // Temp ID belonging to user "mynamenow":
    const newFriendId = 'temp';

    try {
      await friendsService.sendFriendRequest({
        senderId: firebaseIdToken,
        receiverId: newFriendId,
      });
    } catch (err) {
      toast({
        title: 'Failed to send friend request',
        description: err instanceof Error ? err.message : 'Unkown error',
        status: 'error',
      });
    }
  };

  return (
    <>
      <Heading p='4' as='h4' size='md' alignContent='middle'>
        Search for a Friend
      </Heading>
      <Input placeholder="Friend's name" onChange={e => setNameToSearch(e.target.value)} />
      <Button onClick={handleSendFriendRequest}>Send</Button>
    </>
  );
}
