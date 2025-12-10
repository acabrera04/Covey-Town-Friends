import { Box, Heading, ListItem, OrderedList, Stack, Tooltip } from '@chakra-ui/react';
import React from 'react';
import { usePlayers } from '../../classes/TownController';
import useTownController from '../../hooks/useTownController';
import PlayerName from './PlayerName';
import SendFriendRequest from '../Friends/SendFriendRequest';

/**
 * Lists the current players in the town, along with the current town's name and ID
 *
 * See relevant hooks: `usePlayersInTown` and `useCoveyAppState`
 *
 */
export default function PlayersInTownList(): JSX.Element {
  const players = usePlayers();
  const { friendlyName, townID } = useTownController();
  const sorted = players.concat([]);
  sorted.sort((p1, p2) =>
    p1.userName.localeCompare(p2.userName, undefined, { numeric: true, sensitivity: 'base' }),
  );

  return (
    <Box>
      <Tooltip label={`Town ID: ${townID}`}>
        <Heading as='h2' fontSize='l'>
          Current town: {friendlyName}
        </Heading>
      </Tooltip>
      <OrderedList>
        {sorted.map(player => (
          <ListItem key={player.id}>
            <Stack direction='row' justifyContent='space-between'>
              <PlayerName player={player} />
              <SendFriendRequest player={player} />
            </Stack>
          </ListItem>
        ))}
      </OrderedList>
    </Box>
  );
}
