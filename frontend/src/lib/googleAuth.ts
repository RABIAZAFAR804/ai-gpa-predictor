import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  Auth,
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;

// Strictly in-memory OAuth token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

function getFirebaseAuth(): Auth {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!authInstance) {
    authInstance = getAuth(appInstance);
    onAuthStateChanged(authInstance, (user) => {
      if (!user) {
        cachedAccessToken = null;
      }
    });
  }
  return authInstance;
}

export interface GoogleSignInResult {
  accessToken: string;
  email: string | null;
  displayName: string | null;
}

export async function googleSignIn(): Promise<GoogleSignInResult> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken || null;

  if (!accessToken) {
    throw new Error('Google sign-in completed, but no OAuth access token was returned.');
  }

  cachedAccessToken = accessToken;
  return {
    accessToken,
    email: result.user.email,
    displayName: result.user.displayName,
  };
}

export function getCachedGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export async function googleSignOut(): Promise<void> {
  cachedAccessToken = null;
  try {
    const auth = getFirebaseAuth();
    await signOut(auth);
  } catch {
    // Ignore if Firebase auth wasn't initialized
  }
}
