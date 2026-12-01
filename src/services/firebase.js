import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, indexedDBLocalPersistence, initializeAuth } from 'firebase/auth';
import { doc, getDoc, getFirestore, setDoc } from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseEnabled = Object.values(config).every(Boolean);
const app = firebaseEnabled
  ? (getApps()[0] ?? initializeApp(config))
  : null;

export const auth = app
  ? (Capacitor.isNativePlatform()
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : getAuth(app))
  : null;
export const db = app ? getFirestore(app) : null;
export const googleProvider = new GoogleAuthProvider();

export async function loadUserLibrary(uid) {
  const snapshot = await getDoc(doc(db, 'users', uid, 'private', 'library'));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function saveUserLibrary(uid, library) {
  await setDoc(doc(db, 'users', uid, 'private', 'library'), library, { merge: true });
}
