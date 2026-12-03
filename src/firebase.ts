import { initializeApp, getApps, getApp, FirebaseError } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import rawFirebaseConfig from '../firebase-applet-config.json';

function readEnvOverride(key: string): string | undefined {
  try {
    const val = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.[key];
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  } catch {
    return undefined;
  }
}

const firebaseConfig = {
  ...rawFirebaseConfig,
  apiKey: readEnvOverride('VITE_FIREBASE_API_KEY') ?? rawFirebaseConfig.apiKey,
  authDomain: readEnvOverride('VITE_FIREBASE_AUTH_DOMAIN') ?? rawFirebaseConfig.authDomain,
  projectId: readEnvOverride('VITE_FIREBASE_PROJECT_ID') ?? rawFirebaseConfig.projectId,
  appId: readEnvOverride('VITE_FIREBASE_APP_ID') ?? rawFirebaseConfig.appId,
  storageBucket: readEnvOverride('VITE_FIREBASE_STORAGE_BUCKET') ?? rawFirebaseConfig.storageBucket,
  messagingSenderId:
    readEnvOverride('VITE_FIREBASE_MESSAGING_SENDER_ID') ?? rawFirebaseConfig.messagingSenderId,
  firestoreDatabaseId:
    readEnvOverride('VITE_FIREBASE_DATABASE_ID') ?? rawFirebaseConfig.firestoreDatabaseId,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface AuthEnvironmentDiagnostics {
  hostname: string;
  origin: string;
  projectId: string;
  authDomain: string;
  environmentLabel: 'Google AI Studio' | 'GitHub Pages' | 'Vercel' | 'Localhost' | 'Web';
}

export function getAuthEnvironmentInfo(hostnameOverride?: string): AuthEnvironmentDiagnostics {
  const hostname =
    hostnameOverride ??
    (typeof window !== 'undefined' ? window.location.hostname : '');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const lower = hostname.toLowerCase();

  let environmentLabel: AuthEnvironmentDiagnostics['environmentLabel'] = 'Web';
  if (lower.endsWith('.run.app') || lower.includes('aistudio.google.com')) {
    environmentLabel = 'Google AI Studio';
  } else if (lower.endsWith('.github.io')) {
    environmentLabel = 'GitHub Pages';
  } else if (lower.endsWith('.vercel.app')) {
    environmentLabel = 'Vercel';
  } else if (lower === 'localhost' || lower === '127.0.0.1') {
    environmentLabel = 'Localhost';
  }

  return {
    hostname,
    origin,
    projectId: firebaseConfig.projectId || '',
    authDomain: firebaseConfig.authDomain || '',
    environmentLabel,
  };
}

export function formatFirebaseAuthError(
  error: unknown,
  hostnameOverride?: string
): string {
  const code =
    error instanceof FirebaseError
      ? error.code
      : typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const env = getAuthEnvironmentInfo(hostnameOverride);
  const hostDisplay = env.hostname || 'this domain';

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    return `This ${env.environmentLabel} domain (${hostDisplay}) is not authorized for Google Sign-In yet. Add "${hostDisplay}" in Firebase Console → Authentication → Settings → Authorized domains (Project: ${env.projectId || 'current project'}), then try again.`;
  }
  if (code === 'auth/popup-closed-by-user' || rawMessage.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before finishing. Please try again.';
  }
  if (code === 'auth/cancelled-popup-request' || rawMessage.includes('cancelled-popup-request')) {
    return 'A previous sign-in window was cancelled. Please click Continue with Google once and complete sign-in in the popup.';
  }
  if (code === 'auth/popup-blocked' || rawMessage.includes('popup-blocked')) {
    return `Your browser blocked the Google Sign-In popup on ${hostDisplay}. Allow popups for this site and try again.`;
  }
  if (code === 'auth/network-request-failed' || rawMessage.includes('network-request-failed')) {
    return 'Network error while reaching Google Sign-In. Check your internet connection or privacy/ad-blocker extensions and try again.';
  }
  if (code === 'auth/operation-not-allowed' || rawMessage.includes('operation-not-allowed')) {
    return 'Google Sign-In is not enabled for this Firebase project. Enable the Google provider in Firebase Console → Authentication → Sign-in method.';
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    rawMessage.includes('account-exists-with-different-credential')
  ) {
    return 'An account already exists with this email using a different sign-in provider.';
  }
  if (code === 'auth/user-disabled' || rawMessage.includes('user-disabled')) {
    return 'This account has been disabled. Please contact support.';
  }
  if (code === 'auth/too-many-requests' || rawMessage.includes('too-many-requests')) {
    return 'Too many sign-in attempts in a short time. Please wait a moment and try again.';
  }
  if (code === 'auth/web-storage-unsupported' || rawMessage.includes('web-storage-unsupported')) {
    return 'Browser storage or third-party cookies appear blocked in this environment. Enable site storage and try again.';
  }
  if (
    code === 'auth/invalid-api-key' ||
    code === 'auth/app-not-authorized' ||
    code === 'auth/configuration-not-found'
  ) {
    return 'Firebase Authentication configuration is incomplete or invalid. Verify your Firebase web app settings.';
  }
  if (code === 'auth/internal-error' || rawMessage.includes('auth/internal-error')) {
    return 'Authentication service encountered a temporary error. Please refresh and try again.';
  }

  return rawMessage || 'Sign-in failed. Please try again.';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  void testConnection();
}

export async function completeRedirectSignInIfAny(): Promise<void> {
  try {
    await getRedirectResult(auth);
  } catch {
    // Redirect result errors are non-fatal; user can initiate popup sign-in cleanly
  }
}

export async function signInWithGoogle() {
  if (!firebaseConfig.apiKey || !firebaseConfig.authDomain || !firebaseConfig.projectId) {
    throw new Error('Firebase configuration is missing required project fields.');
  }
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, inMemoryPersistence);
    } catch {
      // Proceed with default Firebase SDK persistence
    }
  }
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

export async function syncUserProfileDoc(user: User): Promise<void> {
  if (!user?.uid || !user?.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Student')
    .trim()
    .slice(0, 120);
  const photoURL = (user.photoURL || '').trim().slice(0, 512);
  const email = user.email.trim().slice(0, 254);

  try {
    const existing = await getDocFromServer(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        memoryEnabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // Non-fatal if offline, otherwise surface structured error info cleanly
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return;
    }
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Logged cleanly by handleFirestoreError; allow app session to continue
    }
  }
}

export async function syncUserProgressToFirestore(
  uid: string,
  payload: {
    cumulativeXp: number;
    level: number;
    levelTitle: string;
    dailyStreak: number;
    topicsCompleted: number;
    quizzesAttempted: number;
    quizAccuracy: number;
    varkVisual: number;
    varkAuditory: number;
    varkReading: number;
    varkKinesthetic: number;
  }
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}/progress/summary`;
  const ref = doc(db, 'users', uid, 'progress', 'summary');
  const clamp = (val: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number(val) || 0)));

  const clean = {
    cumulativeXp: clamp(payload.cumulativeXp, 0, 10000000),
    level: clamp(payload.level, 1, 7),
    levelTitle: (payload.levelTitle || 'Beginner').trim().slice(0, 60) || 'Beginner',
    dailyStreak: clamp(payload.dailyStreak, 0, 36500),
    topicsCompleted: clamp(payload.topicsCompleted, 0, 1000000),
    quizzesAttempted: clamp(payload.quizzesAttempted, 0, 1000000),
    quizAccuracy: clamp(payload.quizAccuracy, 0, 100),
    varkVisual: clamp(payload.varkVisual, 0, 100),
    varkAuditory: clamp(payload.varkAuditory, 0, 100),
    varkReading: clamp(payload.varkReading, 0, 100),
    varkKinesthetic: clamp(payload.varkKinesthetic, 0, 100),
  };

  try {
    const existing = await getDocFromServer(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return;
    }
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Logged cleanly; local SQLite persistence remains authoritative
    }
  }
}
