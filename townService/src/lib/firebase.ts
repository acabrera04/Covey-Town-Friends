// Import the functions you need from the SDKs you need
import { initializeApp } from 'firebase/app';
import { Analytics, getAnalytics, isSupported } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: 'AIzaSyDPdNBSTw3WrvuR1QBBqwdjmzyzz8ekb5s',
  authDomain: 'coveytown-g14.firebaseapp.com',
  projectId: 'coveytown-g14',
  storageBucket: 'coveytown-g14.firebasestorage.app',
  messagingSenderId: '799219320119',
  appId: '1:799219320119:web:10de46a55528873ec3c6b2',
  measurementId: 'G-P1X5ZTD0GV',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// block analytics from initializing in testing environment
export let analytics: Analytics | undefined;
isSupported().then(supported => {
  if (supported) {
    analytics = getAnalytics(app);
  }
});

export const auth = getAuth(app);
export const db = getFirestore(app);
