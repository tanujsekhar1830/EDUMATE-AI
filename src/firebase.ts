import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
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
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
void testConnection();

export async function signInWithGoogle() {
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
