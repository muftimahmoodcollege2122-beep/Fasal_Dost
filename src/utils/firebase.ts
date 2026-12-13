// ─────────────────────────────────────────────────────────────────────────────
// src/utils/firebase.ts
// Firebase Authentication (identity verification) & scoped Firestore preferences
// Canonical business data (profiles, farms, diagnoses, subscriptions) lives in PostgreSQL.
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  User,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { apiClient } from '../shared/services/apiClient';

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
/* CRITICAL: Must pass databaseId according to Firebase skill */
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity probe
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client offline check:', error);
    }
  }
}

void testConnection();

export type { User, ConfirmationResult };

export interface FirestoreClientPreferences {
  preferredLanguage: string;
  themeMode: 'light' | 'dark';
  ttsEnabled: boolean;
  notificationsEnabled: boolean;
}

/**
 * Firestore's scoped responsibility: lightweight cross-device client UI preferences ONLY.
 * Business records (farmer profiles, farms, diagnoses, subscriptions, listings) belong in PostgreSQL.
 */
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

// Sign in with Google
export const signInWithGoogle = async (): Promise<User> => {
  const result = await signInWithPopup(auth, googleProvider);
  if (result.user) {
    await syncUserToDatabase(result.user);
  }
  return result.user;
};

// Sign up with Email & Password and send genuine Firebase verification email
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

// Send / Resend genuine verification email to currently signed-in user
export const sendVerificationEmailToUser = async (user: User): Promise<void> => {
  await sendEmailVerification(user);
};

// Sign in with Email & Password
export const signInWithEmail = async (email: string, password: string): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email, password);
  if (result.user) {
    await syncUserToDatabase(result.user);
  }
  return result.user;
};

// Reset Password
export const resetPassword = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email);
};

// Sign out
export const logOutUser = async (): Promise<void> => {
  await fbSignOut(auth);
};

// Setup or reuse RecaptchaVerifier safely without duplicate element errors
export const getOrSetupRecaptcha = (containerId: string): RecaptchaVerifier => {
  if ((window as any).recaptchaVerifier) {
    try {
      (window as any).recaptchaVerifier.clear();
    } catch (e) {
      console.warn('Error clearing existing recaptcha verifier:', e);
    }
    (window as any).recaptchaVerifier = null;
  }

  const container = document.getElementById(containerId);
  if (container) {
    container.innerHTML = '';
  }

  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {},
    'expired-callback': () => {
      console.warn('reCAPTCHA expired');
    },
  });

  (window as any).recaptchaVerifier = verifier;
  return verifier;
};

// Send Phone OTP via SMS
export const sendPhoneOtp = async (
  phoneNumber: string,
  verifier: RecaptchaVerifier
): Promise<ConfirmationResult> => {
  return await signInWithPhoneNumber(auth, phoneNumber, verifier);
};

export { onAuthStateChanged };
