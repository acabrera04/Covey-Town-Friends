import { Button, useToast } from '@chakra-ui/react';
import React, { useCallback, useEffect, useState } from 'react';
import PlayerController from '../../classes/PlayerController';
import useTownController from '../../hooks/useTownController';
import { ApiError } from '../../generated/client';

type PlayerNameProps = {
  player: PlayerController;
};
export default function SendFriendRequest({ player }: PlayerNameProps): JSX.Element {
  const [sentRequestid, setSentRequestid] = useState<string>('');
  const [receivedRequestId, setReceivedRequestId] = useState<string>('');
  const [friends, setFriends] = useState<string[]>([]);
  const coveyTownController = useTownController();
  const ourPlayer = coveyTownController.ourPlayer;

  const toast = useToast();
  // TODO We get friends in 3 seperate places. We should have one organized place where it constantly gets the friends list
  const updateFriends = useCallback(() => {
    if (ourPlayer.firebaseUID) {
      coveyTownController.getFriends().then(friendList => {
        setFriends(friendList.map(f => f.id));
      });
    } else {
      setFriends([]);
    }
  }, [ourPlayer, coveyTownController]);

  const updateRequests = useCallback(() => {
    if (ourPlayer.firebaseUID) {
      coveyTownController.getFriendRequests().then(requestList => {
        for (const request of requestList) {
          if (request.status === 'pending') {
            if (
              request.senderId === ourPlayer.firebaseUID &&
              request.receiverId === player.firebaseUID
            ) {
              setSentRequestid(request.id);
              return;
            } else if (
              request.senderId === player.firebaseUID &&
              request.receiverId === ourPlayer.firebaseUID
            ) {
              setReceivedRequestId(request.id);
              return;
            }
          }
        }
        setSentRequestid('');
        setReceivedRequestId('');
      });
    }
  }, [ourPlayer, player, coveyTownController]);

  useEffect(() => {
    updateRequests();
    updateFriends();
    const timer1 = setInterval(updateRequests, 2000);
    const timer2 = setInterval(updateFriends, 2000);
    return () => {
      clearInterval(timer1);
      clearInterval(timer2);
    };
  }, [updateRequests, updateFriends]);

  // Only show these components if the user is logged in or is not our user, the other player is not logged in, or if the users are not friends
  if (
    !ourPlayer.firebaseUID ||
    !player.firebaseUID ||
    player.firebaseUID === ourPlayer.firebaseUID ||
    friends.includes(player.firebaseUID)
  ) {
    if (player.firebaseUID && friends.includes(player.firebaseUID) && sentRequestid) {
      toast({
        title: 'Friendship Accepted!',
        description: `${player.userName} accepted your friend request! You are now friends!`,
        status: 'success',
      });
      setSentRequestid('');
    }
    return <></>;
  }

  // Note that if you send a friend request immediately after the other player sends you one, it will error before the system updates and allows you to accept
  const handleSendFriendRequest = async () => {
    try {
      if (!player.firebaseUID) throw new Error(`${player.userName} is not signed in`);
      // This if statement will never trigger since the button will not won't show if the player isn't logged in
      // Only doing this so that ourplayer.firebaseUID doesn't register as a string? type when sendFriendRequest is called
      if (!ourPlayer.firebaseUID)
        throw new Error('You need to be signed in to send friend requests');
      if (receivedRequestId) {
        await coveyTownController.acceptFriendRequest(receivedRequestId);
        toast({
          title: 'Friendship Accepted!',
          description: `${player.userName} already sent you a friend request! You are now friends!`,
          status: 'success',
        });
        setReceivedRequestId('');
        return;
      }
      const request = await coveyTownController.sendFriendRequest(
        ourPlayer.firebaseUID,
        player.firebaseUID,
      );
      setSentRequestid(request.id);
      toast({
        title: 'Sending Friend Request Succeeded!',
        description: `You sent a friend request to ${player.userName}`,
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
        title: 'Sending Friend Request failed',
        description: errorMessage,
        status: 'error',
      });
    }
  };
  const handleCancelFriendRequest = async () => {
    try {
      await coveyTownController.cancelFriendRequest(sentRequestid);
      setSentRequestid('');
    } catch (err) {
      toast({
        title: 'Cancelling Friend Request failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        status: 'error',
      });
    }
  };
  return (
    <>
      {!sentRequestid ? (
        <Button size='xs' onClick={handleSendFriendRequest}>
          Add
        </Button>
      ) : (
        <Button size='xs' onClick={handleCancelFriendRequest}>
          Cancel
        </Button>
      )}
    </>
  );
}
