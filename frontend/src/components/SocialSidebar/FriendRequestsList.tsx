import React, { useCallback, useEffect, useState } from 'react';
import useLoginController from '../../hooks/useLoginController';
import { ApiError, FriendRequestSerialized } from '../../generated/client';
import {
  Box,
  Button,
  Heading,
  useToast,
  Stack,
  OrderedList,
  ListItem,
  Text,
} from '@chakra-ui/react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../../lib/firebase';

export default function UserFriendsRequestslist(): JSX.Element {
  const loginController = useLoginController();
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | undefined>(undefined);
  const { friendsService, usersService } = loginController;
  const [requests, setRequests] = useState<FriendRequestSerialized[]>([]);
  const [usernames, setUsernames] = useState<Record<string, string>>({});

  const toast = useToast();

  const updateRequests = useCallback(() => {
    if (firebaseIdToken) {
      friendsService.getPendingRequests(firebaseIdToken).then(requestList => {
        setRequests(requestList);
      });
    }
  }, [firebaseIdToken, friendsService]);

  useEffect(() => {
    const fetchUsernames = async () => {
      const uniqueSenderIds = Array.from(new Set(requests.map(r => r.senderId)));
      const newUsernames: Record<string, string> = {};

      await Promise.all(
        uniqueSenderIds.map(async senderId => {
          if (usernames[senderId]) return;
          try {
            const name = await usersService.getUsernameById(senderId);
            if (name) {
              newUsernames[senderId] = name;
            }
          } catch (err) {
            // Ignore errors
          }
        }),
      );

      if (Object.keys(newUsernames).length > 0) {
        setUsernames(prev => ({ ...prev, ...newUsernames }));
      }
    };

    fetchUsernames();
  }, [requests, usersService, usernames]);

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
        title: 'Accepting request failed',
        description: errorMessage,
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
        title: 'Declining request failed',
        description: errorMessage,
        status: 'error',
      });
    }
  };

  return (
    <Box overflowY='scroll'>
      <Heading as='h2' fontSize='l'>
        Friend Requests
      </Heading>
      <OrderedList>
        {requests
          .filter(request => request.receiverId === firebaseIdToken)
          .map(request => {
            return (
              <ListItem key={request.id}>
                <Stack direction='row' justifyContent='space-between'>
                  <Text align='left'> {usernames[request.senderId] || 'Loading...'} </Text>
                  <Button size='xs' onClick={() => handleAcceptRequest(request.id)}>
                    Accept
                  </Button>
                  <Button size='xs' onClick={() => handleCancelRequest(request.id)}>
                    Decline
                  </Button>
                </Stack>
              </ListItem>
            );
          })}
      </OrderedList>
    </Box>
  );
}
