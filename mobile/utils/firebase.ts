// Firebase (React Native) — Identity verification via Firebase Auth, scoped UI preferences in Firestore,
// and canonical business persistence in PostgreSQL via backend APIs.
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  // @ts-ignore - exported from the react-native build of firebase/auth
  getReactNativePersistence,
  signOut as fbSignOut,
  onAuthStateChanged,
  User,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  ConfirmationResult,
} from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import firebaseConfig from '../firebase-applet-config.json';
import { apiClient } from '../shared/apiClient';

const isNew = !getApps().length;
const app = isNew ? initializeApp(firebaseConfig) : getApp();

export const auth = isNew
  ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
  : getAuth(app);
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);

export type { User, ConfirmationResult };

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreClientPreferences {
  preferredLanguage: string;
  themeMode: 'light' | 'dark';
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function saveClientPreferencesToFirestore(
  prefs: FirestoreClientPreferences
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const docPath = `client_preferences/${uid}`;
  try {
    await setDoc(
      doc(db, 'client_preferences', uid),
      {
        uid,
        preferredLanguage: String(prefs.preferredLanguage || 'en').slice(0, 16),
        themeMode: prefs.themeMode === 'dark' ? 'dark' : 'light',
        ttsEnabled: Boolean(prefs.ttsEnabled),
        notificationsEnabled: Boolean(prefs.notificationsEnabled),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function getClientPreferencesFromFirestore(): Promise<FirestoreClientPreferences | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const docPath = `client_preferences/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'client_preferences', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      preferredLanguage: String(data.preferredLanguage || 'en'),
      themeMode: data.themeMode === 'dark' ? 'dark' : 'light',
      ttsEnabled: Boolean(data.ttsEnabled),
      notificationsEnabled: Boolean(data.notificationsEnabled),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

/**
 * Sync verified Firebase identity into PostgreSQL (canonical source of truth).
 * Does NOT dual-write business records to Firestore.
 */
export const syncUserToDatabase = async (
  user: User,
  additionalData?: { name?: string; phone?: string; province?: string; password?: string }
) => {
  try {
    const displayName = additionalData?.name || user.displayName || 'Farmer';
    const phone = additionalData?.phone || user.phoneNumber || '';
    const email = user.email || '';

    await apiClient.auth.syncUser({
      uid: user.uid,
      email: email || undefined,
      phone: phone || undefined,
      displayName: displayName || undefined,
      photoUrl: user.photoURL || undefined,
    });

    if (additionalData?.name || additionalData?.phone || additionalData?.province) {
      await apiClient.farmers.updateProfile(user.uid, {
        fullName: displayName,
        phoneNumber: phone,
        province: additionalData.province ?? null,
      });
    }
  } catch (e) {
    console.warn('[Auth] PostgreSQL user sync warning:', e);
  }
};

/** @deprecated Kept as alias for PostgreSQL sync; no longer writes business records to Firestore. */
export const syncUserToFirestore = syncUserToDatabase;

export const signUpWithEmail = async (
  email: string,
  password: string,
  name?: string,
  phone?: string
): Promise<User> => {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  if (result.user) {
    if (name) {
      try {
        await updateProfile(result.user, { displayName: name });
      } catch (e) {
        console.warn('Update profile error:', e);
      }
    }
    try {
      await sendEmailVerification(result.user);
    } catch (e) {
      console.warn('Email verification send error:', e);
    }
    await syncUserToDatabase(result.user, { name, phone });
  }
  return result.user;
};

export const sendVerificationEmailToUser = async (user: User): Promise<void> => {
  await sendEmailVerification(user);
};

export const signInWithEmail = async (email: string, password: string): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email, password);
  if (result.user) await syncUserToDatabase(result.user);
  return result.user;
};

export const resetPassword = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email);
};

export const logOutUser = async (): Promise<void> => {
  await fbSignOut(auth);
};

// Google popup and web reCAPTCHA phone-OTP are browser-only flows.
export const signInWithGoogle = async (): Promise<User> => {
  throw new Error('Google sign-in is not available in the mobile app yet. Please use email.');
};
export const getOrSetupRecaptcha = (_containerId: string): any => ({ clear() {} });
export const sendPhoneOtp = async (): Promise<ConfirmationResult> => {
  throw new Error('Phone OTP is not available in the mobile app yet. Please use email.');
};

export { onAuthStateChanged };
