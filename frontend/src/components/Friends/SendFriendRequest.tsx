import { Button, useToast } from '@chakra-ui/react';
import React, { useState } from 'react';
import PlayerController from '../../classes/PlayerController';
import useTownController from '../../hooks/useTownController';

type PlayerNameProps = {
  player: PlayerController;
};
export default function SendFriendRequest({ player }: PlayerNameProps): JSX.Element {
  const [isSent, setIsSent] = useState<boolean>(false);
  const coveyTownController = useTownController();
  const ourPlayer = coveyTownController.ourPlayer;

  const toast = useToast();

  // Only show these components if the user is logged in or is not our user, or the other player is not logged in
  if (!ourPlayer.firebaseUID || !player.firebaseUID || player.firebaseUID === ourPlayer.firebaseUID)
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
      toast({
        title: 'Sending Friend Request failed',
        description: err instanceof Error ? err.message : 'Unknown error',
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
