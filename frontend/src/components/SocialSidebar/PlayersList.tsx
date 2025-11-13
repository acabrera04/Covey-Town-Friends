import { Box, Button, Heading, ListItem, OrderedList, Tooltip } from '@chakra-ui/react';
import React, { useEffect, useState } from 'react';
import { usePlayers } from '../../classes/TownController';
import useTownController from '../../hooks/useTownController';
import PlayerName from './PlayerName';
import { getFriendsOfUser } from '../../lib/friends';
import { auth } from '../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
/**
 * Lists the current players in the town, along with the current town's name and ID
 *
 * See relevant hooks: `usePlayersInTown` and `useCoveyAppState`
 *
 */
export default function PlayersInTownList(): JSX.Element {
  const players = usePlayers();
  const { friendlyName, townID } = useTownController();

  const [friendsList, setFriendsList] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, user => {
      if (!user) {
        setFriendsList([]);
        return;
      }
      console.log(user)
      getFriendsOfUser(user.uid)
        .then(list => setFriendsList(list))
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

  const friends = sorted.filter(player => friendsList.includes(player.userName));
  const others = sorted.filter(player => !friendsList.includes(player.userName));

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
        {friends.map(player => (
          <ListItem key={player.id}>
            <PlayerName player={player} />
          </ListItem>
        ))}
      </OrderedList>

      <Heading as='h3' fontSize='md' mt={4}>
        Other players
      </Heading>
      <OrderedList>
        {others.map(player => (
          <ListItem key={player.id}>
            <PlayerName player={player} />
            <Button size='sm' ml={4} onClick={() => {}}>
              Add Friend
            </Button>
          </ListItem>
        ))}
      </OrderedList>
    </Box>
  );
}
