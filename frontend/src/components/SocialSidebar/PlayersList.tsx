import { Box, Button, Heading, ListItem, OrderedList, Tooltip } from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import { usePlayers } from '../../classes/TownController';
import useTownController from '../../hooks/useTownController';
import PlayerName from './PlayerName';
import { FriendService } from '../../classes/FriendService/FriendService';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import User from '../../classes/User';

const friendService = new FriendService();
/**
 * Lists the current players in the town, along with the current town's name and ID
 *
 * See relevant hooks: `usePlayersInTown` and `useCoveyAppState`
 *
 */
export default function PlayersInTownList(): JSX.Element {
  const players = usePlayers();
  const { friendlyName, townID } = useTownController();

  const [friendsList, setFriendsList] = useState<User[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      if (!user) {
        setFriendsList([]);
        return;
      }
      friendService
        .getFriends(user.uid)
        .then(users => setFriendsList(users))
        .catch(err => {
          console.error('Failed to load friends:', err);
          setFriendsList([]);
        });
    });

    return () => unsubscribe();
  }, []);

  const sorted = players.concat([]);
  sorted.sort((p1, p2) =>
    p1.userName.localeCompare(p2.userName, undefined, { numeric: true, sensitivity: 'base' }),
  );
  const currentUserId = auth.currentUser?.uid;
  const friendNames: string[] = friendsList.map(friend => friend.displayName);
  const others = sorted.filter(
    player => player.id !== currentUserId && !friendNames.includes(player.userName),
  );

  return (
    <Box>
      <Tooltip label={`Town ID: ${townID}`}>
        <Heading as='h2' fontSize='l'>
          Current town: {friendlyName}
        </Heading>
      </Tooltip>

      <Heading as='h3' fontSize='md' mt={4}>
        Friends in town
      </Heading>
      <OrderedList>
        {friendsList.map(user => (
          <ListItem key={user.id}>{user.displayName}</ListItem>
        ))}
      </OrderedList>

      <Heading as='h3' fontSize='md' mt={4}>
        Other players
      </Heading>
      {/* 
      TODO: Prevent user's own name from appearing in this list.
      Band-aid solution using userName but since we don't enforce unique
      usernames, we should not be using userNames to determine whether or not to show users
       */}
      <OrderedList>
        {others.map(user => (
          <ListItem key={user.id}>
            {user.userName}
            <Button size='sm' ml={4} onClick={() => {}}>
              Add Friend
            </Button>
          </ListItem>
        ))}
      </OrderedList>
    </Box>
  );
}
