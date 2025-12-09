import React, { useCallback, useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { FriendRequestSerialized } from '../../generated/client';
import {
  Box,
  Button,
  Heading,
  Table,
  Thead,
  Tr,
  Th,
  Td,
  Tbody,
  useToast,
  Stack,
  Tooltip,
} from '@chakra-ui/react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../lib/firebase';

export default function UserFriendsRequestslist(): JSX.Element {
  const loginController = useLoginController();
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService } = loginController;
  const [requests, setRequests] = useState<FriendRequestSerialized[]>([]);

  const toast = useToast();

  const updateRequests = useCallback(() => {
    if (firebaseIdToken) {
      friendsService.getPendingRequests(firebaseIdToken).then(requestList => {
        setRequests(requestList);
      });
    }
  }, [firebaseIdToken, friendsService]);

  useEffect(() => {
    updateRequests();
    const timer = setInterval(updateRequests, 2000);
    return () => {
      clearInterval(timer);
    };
  }, [updateRequests]);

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

  const handleAcceptRequest = async (requestId: string): Promise<void> => {
    try {
      await friendsService.acceptFriendRequest(requestId);
      updateRequests();
      toast({
        title: 'Friend request accepted',
        status: 'success',
      });
    } catch (err) {
      toast({
        title: 'Accepting request failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  const handleCancelRequest = async (requestId: string): Promise<void> => {
    try {
      await friendsService.cancelFriendRequest(requestId);
      updateRequests();
      toast({
        title: 'Friend request declined',
        status: 'success',
      });
    } catch (err) {
      toast({
        title: 'Declining request failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };

  return (
    <>
      <Box overflowY='scroll'>
        <Heading as='h2' fontSize='l'>
          Friend Requests
        </Heading>
        <Table variant='unstyled' size='sm'>
          <Tbody>
            {requests
              .filter(request => request.receiverId === firebaseIdToken)
              .map(request => {
                return (
                  <Tr key={request.id}>
                    <Td role='cell'>{request.senderId}</Td>
                    <Td role='cell'>
                      <Stack direction='row' spacing='2'>
                        <Button size='xs' onClick={() => handleAcceptRequest(request.id)}>
                          Accept
                        </Button>
                        <Button size='xs' onClick={() => handleCancelRequest(request.id)}>
                          Decline
                        </Button>
                      </Stack>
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
