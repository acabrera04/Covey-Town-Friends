import { Button, useToast } from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import PlayerController from '../../classes/PlayerController';
import useTownController from '../../hooks/useTownController';
import { ApiError } from '../../generated/client';

type PlayerNameProps = {
  player: PlayerController;
};
export default function SendFriendRequest({ player }: PlayerNameProps): JSX.Element {
  const [isSent, setIsSent] = useState<boolean>(false);
  const [friends, setFriends] = useState<string[]>([]);
  const [sentRequests, setRequests] = useState<string[]>([]);
  const coveyTownController = useTownController();
  const ourPlayer = coveyTownController.ourPlayer;

  const toast = useToast();
  // TODO We get friends in 3 seperate places. We should have one organized place where it constantly gets the friends list
  // TODO Refresh this
  useEffect(() => {
    if (ourPlayer.firebaseUID) {
      coveyTownController.getFriends().then(friendList => {
        setFriends(friendList.map(f => f.id));
      });
    } else {
      setFriends([]);
    }
  }, [ourPlayer, coveyTownController]);

  // TODO Check if friend requests already exist

  // Only show these components if the user is logged in or is not our user, the other player is not logged in, or if the users are not friends
  if (
    !ourPlayer.firebaseUID ||
    !player.firebaseUID ||
    player.firebaseUID === ourPlayer.firebaseUID ||
    friends.includes(player.userName)
  )
    return <></>;

  const handleSendFriendRequest = async () => {
    try {
      if (!player.firebaseUID) throw new Error(`${player.userName} is not signed in`);
      // This if statement will never trigger since the button will not won't show if the player isn't logged in
      // Only doing this so that ourplayer.firebaseUID doesn't register as a string? type when sendFriendRequest is called
      if (!ourPlayer.firebaseUID)
        throw new Error('You need to be signed in to send friend requests');
      await coveyTownController.sendFriendRequest(ourPlayer.firebaseUID, player.firebaseUID);
      setIsSent(true);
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
      setIsSent(false);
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
      {!isSent ? (
        <Button onClick={handleSendFriendRequest}>Add</Button>
      ) : (
        <Button onClick={handleCancelFriendRequest}>Cancel</Button>
      )}
    </>
  );
}
