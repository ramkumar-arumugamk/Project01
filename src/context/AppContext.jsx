import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, GoogleAuthProvider } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { auth, firebaseEnabled, googleProvider, loadUserLibrary, saveUserLibrary } from '../services/firebase.js';

const AppContext = createContext(null);
const EMPTY_LIBRARY = { favorites: [], watchLater: [], history: [], likedGenres: [], likedLanguages: [], collections: [] };
const LOCAL_KEY = 'movieverse-library-v1';

function readLocalLibrary() {
  try {
    return { ...EMPTY_LIBRARY, ...JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') };
  } catch {
    return EMPTY_LIBRARY;
  }
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [library, setLibrary] = useState(readLocalLibrary);
  const [libraryReady, setLibraryReady] = useState(!firebaseEnabled);
  const [libraryError, setLibraryError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!auth) return undefined;
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setLibraryReady(false);
      if (!nextUser) {
        setLibrary(readLocalLibrary());
        setLibraryReady(true);
        setIsAdmin(false);
        return;
      }
      try {
        const [remote, token] = await Promise.all([
          loadUserLibrary(nextUser.uid),
          nextUser.getIdTokenResult(),
        ]);
        setLibrary({ ...EMPTY_LIBRARY, ...remote });
        setIsAdmin(token.claims.admin === true);
        setLibraryError('');
      } catch (error) {
        console.error('Could not load your MovieVerse library.', error);
        setLibraryError('Your cloud library could not be loaded. Check your connection and Firestore rules.');
        setLibrary(readLocalLibrary());
      } finally {
        setLibraryReady(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!libraryReady) return;
    localStorage.setItem(LOCAL_KEY, JSON.stringify(library));
    if (user && firebaseEnabled) {
      saveUserLibrary(user.uid, library).catch((error) => {
        console.error('Could not sync your MovieVerse library.', error);
        setLibraryError('Changes are saved on this device but could not sync to Firebase.');
      });
    }
  }, [library, libraryReady, user]);

  const updateLibrary = useCallback((updater) => {
    setLibrary((current) => typeof updater === 'function' ? updater(current) : { ...current, ...updater });
  }, []);

  const toggleItem = useCallback((key, movie) => {
    updateLibrary((current) => {
      const exists = current[key].some((item) => item.id === movie.id);
      return { ...current, [key]: exists ? current[key].filter((item) => item.id !== movie.id) : [movie, ...current[key]] };
    });
  }, [updateLibrary]);

  const addHistory = useCallback((movie) => {
    updateLibrary((current) => ({
      ...current,
      history: [movie, ...current.history.filter((item) => item.id !== movie.id)].slice(0, 40),
    }));
  }, [updateLibrary]);

  const login = useCallback(async () => {
    if (!auth) throw new Error('Firebase is not configured. Add Firebase settings to your .env file.');
    if (Capacitor.isNativePlatform()) {
      const result = await FirebaseAuthentication.signInWithGoogle();
      const idToken = result.credential?.idToken;
      if (!idToken) throw new Error('Google sign-in did not return an ID token. Check Firebase Android OAuth configuration.');
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
      return;
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    if (auth) {
      if (Capacitor.isNativePlatform()) await FirebaseAuthentication.signOut();
      await signOut(auth);
    }
  }, []);

  const value = useMemo(() => ({
    user, library, updateLibrary, toggleItem, addHistory, login, logout,
    firebaseEnabled, libraryReady, libraryError, isAdmin,
  }), [user, library, updateLibrary, toggleItem, addHistory, login, logout, libraryReady, libraryError, isAdmin]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
