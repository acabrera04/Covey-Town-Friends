import React, { useEffect, useState } from 'react';
import { Tab, Tabs, TabList, TabPanel } from 'react-tabs';
import 'react-tabs/style/react-tabs.css';
import { makeStyles, Theme, Typography } from '@material-ui/core';
import Swoosh from './swoosh';
import VideoLogo from './VideoLogo';
import TwilioLogo from './TwilioLogo';
import { useAppState } from '../../state';
import UserMenu from './UserMenu/UserMenu';
import { useLocation } from 'react-router-dom';
import UserFriendslist from '../../../../SocialSidebar/FriendsList';
import { auth } from '../../../../../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import FriendSearch from '../../../../SocialSidebar/FriendSearch';
import UserFriendsRequestslist from '../../../../SocialSidebar/FriendRequestsList';


const useStyles = makeStyles((theme: Theme) => ({
  background: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgb(40, 42, 43)',
    height: '100%',
  },
  container: {
    position: 'relative',
    // flex: '1',
  },
  friendslistContainer: {
    alignSelf: 'flex-start'
  },
  innerContainer: {
    display: 'block',
    height: 'auto',
    width: 'calc(100% - 40px)',
    margin: '10px auto',
    maxWidth: '700px',

    borderRadius: '8px',
    border: '1px solid #ccc',
    overflow: 'hidden',
    position: 'relative',
  },
  friendslistInnerContainer: {
    width: 'fit-content'
  },
  swooshContainer: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundImage: Swoosh,
    backgroundSize: 'cover',
    width: '296px',
    [theme.breakpoints.down('sm')]: {
      width: '100%',
      height: '100px',
      backgroundPositionY: '140px',
    },
  },
  logoContainer: {
    position: 'absolute',
    width: '210px',
    textAlign: 'center',
    [theme.breakpoints.down('sm')]: {
      display: 'flex',
      alignItems: 'center',
      width: '90%',
      textAlign: 'initial',
      '& svg': {
        height: '64px',
      },
    },
  },
  twilioLogo: {
    position: 'absolute',
    top: 0,
    left: 0,
    margin: '20px',
  },
  content: {
    background: 'white',
    width: '100%',
    padding: '4em',
    flex: 1,
    [theme.breakpoints.down('sm')]: {
      padding: '2em',
    },
  },
  friends_list_content:{
    background: 'white',
    width: '100%',
    padding: '1em',
    flex: 1,
    [theme.breakpoints.down('sm')]: {
        padding: '2em',
    },
  },
  title: {
    color: 'white',
    margin: '1em 0 0',
    [theme.breakpoints.down('sm')]: {
      margin: 0,
      fontSize: '1.1rem',
    },
  },
}));

interface IntroContainerProps {
  children: React.ReactNode;
}

const IntroContainer = (props: IntroContainerProps) => {
  const classes = useStyles();
  const location = useLocation();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(!!auth.currentUser);
  

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async user => {
      setIsLoggedIn(!!user);
    });
    return () => unsubscribe();
  });

  return (
    <div className={classes.background}>
      <div className={classes.container}>
        <div className={classes.innerContainer}>
          <div className={classes.content}>{props.children}</div>
        </div>
      </div>
      {isLoggedIn ? <div className={[classes.container, classes.friendslistContainer].join(' ')}>
        <div className={[classes.innerContainer, classes.friendslistInnerContainer].join(' ')}>
          <div className={classes.friends_list_content}>
            <Tabs>
              <TabList>
                <Tab>Friends List</Tab>
                <Tab>Friend Requests</Tab>
                <Tab>Find Friends</Tab>
              </TabList>
              <TabPanel>
                <UserFriendslist/>
              </TabPanel>
              <TabPanel>
                <UserFriendsRequestslist/>
              </TabPanel>
              <TabPanel>
                <FriendSearch/>
              </TabPanel>
            </Tabs>
          </div>
        </div>
      </div>: <></>}
      
    </div>
  );
};

export default IntroContainer;
