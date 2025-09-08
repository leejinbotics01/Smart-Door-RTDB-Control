// js/firebase.js

// ---------- IMPORTS ----------
// These imports are bringing in the Firebase functions we need from Firebase's official CDN.
// Firebase has many modules. In modern Firebase (v9+), each feature is separate.
// This modular approach helps reduce file size and makes code cleaner for beginners.

// initializeApp --> used to initialize your Firebase application with your project configuration.
// It connects your front-end code to your Firebase project.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

// getAuth --> used to access Firebase Authentication services.
// We use this to manage user login, signup, logout, and session tracking.
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// getDatabase --> used to access Firebase Realtime Database services.
// This allows us to read and write real-time data, like events, status, or sensor readings.
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ---------- CONFIGURATION ----------
// firebaseConfig contains all the keys and identifiers needed to connect your front-end to your Firebase project.
// Think of it as your project's ID card for the Firebase platform.
// You get these values from your Firebase Console under Project Settings --> General.
const firebaseConfig = {
  apiKey: "AIzaSyCjtLwMkP0uh9Vsw454W9aO5CejbzA87yg", // Unique key to authorize your app with Firebase
  authDomain: "doorbell-test-6e9a5.firebaseapp.com",  // URL for Firebase Authentication
  databaseURL: "https://doorbell-test-6e9a5-default-rtdb.firebaseio.com", // Realtime DB URL for storing/retrieving live data
  projectId: "doorbell-test-6e9a5",                 // Firebase project ID
  storageBucket: "doorbell-test-6e9a5.appspot.com", // For storing files (images, logs, etc.)
  messagingSenderId: "456911624750",                // For notifications (not used in your current project)
  appId: "1:456911624750:web:085340dfd060107bbc1dbf" // Unique app identifier
};

// ---------- INITIALIZE FIREBASE ----------
// This line connects your front-end code with your Firebase project using the configuration above.
// After this, your app can use Firebase services like Auth and Realtime Database.
const app = initializeApp(firebaseConfig);

// ---------- EXPORT MODULES ----------
// Exporting 'auth' and 'db' allows other JavaScript files (like auth.js or script.js) to import and use them.
// This is important for modular code: we define Firebase here once and share it everywhere we need it.

// auth --> will be used in auth.js for signup, login, logout, and checking login state.
export const auth = getAuth(app);

// db --> will be used in script.js (dashboard) for reading/writing events, LED commands, sensor data, etc.
export const db = getDatabase(app);
