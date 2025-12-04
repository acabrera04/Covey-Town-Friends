import { Button, useToast } from '@chakra-ui/react';
import React, { useState } from 'react';
import PlayerController from '../../classes/PlayerController';
import { auth } from '../../lib/firebase';
import useTownController from '../../hooks/useTownController';

type PlayerNameProps = {
  player: PlayerController;
};
export default function SendFriendRequest({ player }: PlayerNameProps): JSX.Element {
  const [isSent, setIsSent] = useState<boolean>(false);
  const coveyTownController = useTownController();
  const ourPlayer = coveyTownController.ourPlayer;

  const toast = useToast();

  // Only show these components if the user is logged in
  if (!auth.currentUser) return <></>;

  const handleSendFriendRequest = async () => {
    try {
      await coveyTownController.sendFriendRequest(player.id);
      setIsSent(true);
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
