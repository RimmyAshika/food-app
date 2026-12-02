import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
// https://firebase.google.com/docs/web/setup#available-libraries

//  web app's Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "food-app-f8330.firebaseapp.com",
  projectId: "food-app-f8330",
  storageBucket: "food-app-f8330.firebasestorage.app",
  messagingSenderId: "228176312476",
  appId: "1:228176312476:web:e30d311fdc352fe3911559"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth=getAuth(app);
export {app,auth}