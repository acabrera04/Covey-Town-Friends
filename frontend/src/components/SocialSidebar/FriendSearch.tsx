import { Box, Button, Heading, Table, Thead, Tr, Th, Td, Tbody, useToast } from '@chakra-ui/react';
import React, { useCallback, useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { UserSerialized } from '../../generated/client';
import { Input } from '@chakra-ui/react';
/**
 * A list of the current User's friends
 */
export default function FriendSearch(): JSX.Element {
  const loginController = useLoginController();
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService } = loginController;
  const toast = useToast();

  const handleSendFriendRequest = async () => {};

  return (
    <>
      <Heading p='4' as='h4' size='md' alignContent='middle'>
        Search for a Friend
      </Heading>
      <Input placeholder="Friend's name" />
      <Button>Send</Button>
    </>
  );
}
