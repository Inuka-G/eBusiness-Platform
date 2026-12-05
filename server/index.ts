// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyB5h25Xtk9FyvRQPSuNwEGlJ6bkIAcoVpc",
  authDomain: "ebusiness-platform.firebaseapp.com",
  projectId: "ebusiness-platform",
  storageBucket: "ebusiness-platform.firebasestorage.app",
  messagingSenderId: "546894075502",
  appId: "1:546894075502:web:3934ea5232cd8d7815387f",
  measurementId: "G-0XXVB8L1ZX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);