# Covey.Town

Covey.Town provides a virtual meeting space where different groups of people can have simultaneous video calls, allowing participants to drift between different conversations, just like in real life.
Covey.Town was built for Northeastern's [Spring 2021 software engineering course](https://neu-se.github.io/CS4530-CS5500-Spring-2021/), and is designed to be reused across semesters.
You can view our reference deployment of the app at [app.covey.town](https://app.covey.town/), and our project showcase ([Fall 2022](https://neu-se.github.io/CS4530-Fall-2022/assignments/project-showcase), [Spring 2022](https://neu-se.github.io/CS4530-Spring-2022/assignments/project-showcase), [Spring 2021](https://neu-se.github.io/CS4530-CS5500-Spring-2021/project-showcase)) highlight select student projects.

![Covey.Town Architecture](docs/covey-town-architecture.png)

The figure above depicts the high-level architecture of Covey.Town.
The frontend client (in the `frontend` directory of this repository) uses the [PhaserJS Game Library](https://phaser.io) to create a 2D game interface, using tilemaps and sprites.
The frontend implements video chat using the [Twilio Programmable Video](https://www.twilio.com/docs/video) API, and that aspect of the interface relies heavily on [Twilio's React Starter App](https://github.com/twilio/twilio-video-app-react). Twilio's React Starter App is packaged and reused under the Apache License, 2.0.

A backend service (in the `townService` directory) implements the application logic: 
- Tracking which "towns" are available to be joined
- Tracking the state of each of those towns
- Handling User logic and functionality 
- Handling FriendShip logic and functionality

## Running this app locally

Running the application locally entails running both the backend service and a frontend.

## Running via Docker

1. Make sure you have Docker installed and the .env files set up as below. 
2. Run ``docker-compose up --build`` in the root directory. 
3. Connect to ``localhost:3000``.

### Setting up the backend

To run the backend, you will need a Twilio and Firebase account. 
Twilio provides new accounts with $15 of credit, and Firebase provides new accounts with a free tier, which is more than enough to get started.
To create accounts and configure your local environment:

1. Go to [Twilio](https://www.twilio.com/) and create an account. You do not need to provide a credit card to create a trial account.
2. Create an API key and secret (select "API Keys" on the left under "Settings")
3. Create a `.env` file in the `townService` directory, setting the values as follows:

| Config Value            | Description                               |
| ----------------------- | ----------------------------------------- |
| `TWILIO_ACCOUNT_SID`    | Visible on your twilio account dashboard. |
| `TWILIO_API_KEY_SID`    | The SID of the new API key you created.   |
| `TWILIO_API_KEY_SECRET` | The secret for the API key you created.   |
| `TWILIO_API_AUTH_TOKEN` | Visible on your twilio account dashboard. |

4. Go to [Firebase](https://firebase.google.com/) and create an account. 
5. Create a new project and enter it's console.
6. Under the build tab, enable `Firestore Database`.
7. When setting up `Firestore Database`, select the standard edition and start in test mode.
8. You also need to update the rules. In your database, navigate to `Rules`. In the textbook, copy and paste the rules provided at the bottom of this document. Click publish to update the rules.
8. Click the cog next to `Project Overview` to open project settings. Navigate to `Service Accounts` and under `Firebase Admin SDK`, press `Generate new private key` to download the keys in a json file.
9. Extend the existing `.env` file in the `townService` directory with the `project_id`, `private_key`, and `client_email` fields from the JSON key file. Note to copy everything within the doube quotes from the values, including the newine characters in `private_key`
10. **Additionally, repace `coveytown-g14` on line 17 in `townService/src/lib/FirebaseAdmin.ts` with the correct projectId from the `.env` file you just created. It will not work if you not update this.**

| Config Value            | Description                                  |
| ----------------------- | -------------------------------------------- |
| `TWILIO_ACCOUNT_SID`    | Visible on your twilio account dashboard.    |
| `TWILIO_API_KEY_SID`    | The SID of the new API key you created.      |
| `TWILIO_API_KEY_SECRET` | The secret for the API key you created.      |
| `TWILIO_API_AUTH_TOKEN` | Visible on your twilio account dashboard.    |
| `FIREBASE_PROJECT_ID`   | The project ID of your firebase project.     |
| `FIREBASE_CLIENT_EMAIL` | The email of the service account you created. |
| `FIREBASE_PRIVATE_KEY`  | The private key for the service account you created. |

> [!Note] IMPORTANT:
> Both the frontend and backend for this project were built and tested using:
> 
> node version 18.20.8
>
> npm version 9.9.4

You should be able to quickly switch to these versions using [Node Version Manager](https://github.com/nvm-sh/nvm) and running `nvm use 18`

### Starting the backend

Once your backend is configured, you can start it by running `npm start` in the `townService` directory (the first time you run it, you will also need to run `npm install`).
The backend will automatically restart if you change any of the files in the `townService/src` directory.

### Configuring the frontend

Create a `.env` file in the `frontend` directory, with the line: `NEXT_PUBLIC_TOWNS_SERVICE_URL=http://localhost:8081` (if you deploy the towns service to another location, put that location here instead)

For ease of debugging, you might also set the environmental variable `NEXT_PUBLIC_TOWN_DEV_MODE=true`. When set to `true`, the frontend will
automatically connect to the town with the friendly name "DEBUG_TOWN" (creating one if needed), and will *not* try to connect to the Twilio API. This is useful if you want to quickly test changes to the frontend (reloading the page and re-acquiring video devices can be much slower than re-loading without Twilio).

#### Firebase Frontend Setup
1. Open the firebase console again to the project you created when setting up the backend.
2. Under the build tab, select `Authentication` and enable it. In `Authentication`, enable email/password and Google authentication. For Google authentication, select your support email in the drop down box. 
3. In `Authentication`, go to `Settings` -> `Authorized Domains` to enable the domain you are running Covey.Town on. By default, localhost is already enabled.
4. Click the cog next to `Project Overview` to open the Project Settings. In `General`, scroll down to go to `Your Apps`. Click the icon that looks like `</>` to register a web app. Give the app whatever nickname you like and click `Use npm` to set up the firebase SDK. The firebase package is aready included in the node packages. Cick the `config` option and press `Copy to clipboard` icon on the bottom right corner to copy the `firebaseConfig`
5. Using the `firebaseConfig` block that you just copied, navigate to `frontend/src/lib/firebase.ts`. Repace lines 10-18 with the config that you just copied to setup firebase authentication with your Firebase project. Ensure that there are no lint errors after pasting.


### Running the frontend

In the `frontend` directory, run `npm start` (again, you'll need to run `npm install` the very first time). After several moments (or minutes, depending on the speed of your machine), a browser will open with the frontend running locally.
The frontend will automatically re-compile and reload in your browser if you change any files in the `frontend/src` directory.

# Firestore Rules

```
rules_version='2'

service cloud.firestore {
	match /databases/{database}/documents {
    // Users can read and write their own user document
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }

    // Friend requests rules
    match /friend_requests/{requestId} {
      allow read: if request.auth != null && 
        (resource.data.from == request.auth.uid || resource.data.to == request.auth.uid);
      allow create: if request.auth != null && request.resource.data.from == request.auth.uid;
      allow update: if request.auth != null && resource.data.to == request.auth.uid;
      allow delete: if request.auth != null && 
        (resource.data.from == request.auth.uid || resource.data.to == request.auth.uid);
    }

    // Friendships rules
    match /friendships/{friendshipId} {
      allow read: if request.auth != null && 
        request.auth.uid in resource.data.users;
      allow write: if request.auth != null && 
        request.auth.uid in request.resource.data.users;
    }
    
    match /usernames/{username} {
      // Allow anyone to read (needed to check if name is taken)
      allow read: if true;
      
      // Allow write ONLY if user is logged in AND the userId field matches their Auth ID
      allow write: if request.auth != null && request.resource.data.userId == request.auth.uid;
       allow delete: if true;
       }
    match /{document=**} {
      // This rule allows anyone with your database reference to view, edit,
      // and delete all data in your database. It is useful for getting
      // started, but it is configured to expire after 30 days because it
      // leaves your app open to attackers. At that time, all client
      // requests to your database will be denied.
      //
      // Make sure to write security rules for your app before that time, or
      // else all client requests to your database will be denied until you
      // update your rules.
      //allow read, write: if request.time < timestamp.date(2025, 11, 16);

      // simple read-only config, for testing:
      allow read: if true;
      allow write: if false;
    }
  }
}
```