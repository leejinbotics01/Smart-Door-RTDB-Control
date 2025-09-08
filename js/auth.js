// js/auth.js

// ---------- IMPORTS ----------
// We import 'auth' from our firebase.js module --> this is the Firebase Auth instance we initialized.
// All authentication functions will use this instance to communicate with Firebase.
import { auth } from './firebase.js';

// These are Firebase Auth functions directly from the Firebase CDN.
// Modular imports (v9+) let us only load what we need, reducing file size.

// createUserWithEmailAndPassword --> used to create a new user account with email and password.
// signInWithEmailAndPassword --> used to log in an existing user with email and password.
// signOut --> used to log out the currently logged-in user.
// onAuthStateChanged --> used to track the authentication state in real-time.
import { 
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// ---------- SIGNUP FUNCTION ----------
// window.signup --> attaches the signup function to the global window object
// so it can be called directly from HTML buttons (onclick="signup()")
window.signup = function () {
  // Get the values entered by the user in the signup form
  const email = document.getElementById("signup-email").value;
  const password = document.getElementById("signup-password").value;

  // Call Firebase function to create a new account
  createUserWithEmailAndPassword(auth, email, password)
    .then(() => {
      // If signup succeeds, show a success message on the page
      document.getElementById("auth-status").innerText = "Signup successful!";
    })
    .catch(error => {
      // If signup fails (weak password, email exists, etc.), show the error message
      document.getElementById("auth-status").innerText = "Error: " + error.message;
    });
};

// ---------- LOGIN FUNCTION ----------
// window.login --> attaches the login function to global window object
// so it can be triggered from HTML buttons (onclick="login()")
window.login = function () {
  // Get the values entered by the user in the login form
  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  // Call Firebase function to sign in the user
  signInWithEmailAndPassword(auth, email, password)
    .then(() => {
      // Login successful
      document.getElementById("auth-status").innerText = "Login successful!";
      // Redirect the user to the dashboard page (index.html)
      window.location.href = "index.html";
    })
    .catch(error => {
      // Login failed (wrong password, user not found, etc.)
      document.getElementById("auth-status").innerText = "Error: " + error.message;
    });
};

// ---------- LOGOUT FUNCTION ----------
// window.logout --> attaches logout to the global window object
// so it can be triggered by a button on the dashboard
window.logout = function () {
  signOut(auth) // Call Firebase function to log out the current user
    .then(() => {
      // Logout successful --> show alert and redirect to login page
      alert("Logged out!");
      window.location.href = "auth.html";
    })
    .catch(error => {
      // If something goes wrong during logout
      console.error("Logout error:", error);
    });
};

// ---------- TRACK LOGIN STATE (OPTIONAL) ----------
// onAuthStateChanged --> monitors the current authentication state in real-time
// This is useful to check if a user is still logged in when opening pages
onAuthStateChanged(auth, user => {
  if (user) {
    // User is logged in --> you can access their email, UID, etc.
    console.log("User logged in:", user.email);
  } else {
    // No user is logged in
    console.log("No user logged in");
  }
});

/* 
NOTES FOR STUDENTS / NOVICES:

1. Firebase Auth keeps track of the user's login session. You do not have to store passwords manually.
2. window.signup, window.login, window.logout --> attaching functions to the window allows HTML buttons to call them.
3. onAuthStateChanged is important if you want to protect pages. You can check if a user is logged in and redirect if not.
4. Analogy:
   - createUserWithEmailAndPassword --> "register a new key for a user"
   - signInWithEmailAndPassword --> "unlock the door using your key"
   - signOut --> "lock the door and remove your key from memory"
   - onAuthStateChanged --> "security camera monitoring if someone is inside the house"
5. Always handle errors gracefully to guide users when login/signup fails.
6. Linking to firebase.js ensures all your pages share the same Firebase project and authentication instance.
*/
