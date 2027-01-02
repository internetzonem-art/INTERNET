import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Shared app constants and phone normalization helpers.
export const ADMIN_EMAIL = 'mkmannaf2@gmail.com';
export const CONTACT_PHONE = '9354304952';
export const PLAN_PRICE = 30;
export const PLAN_DAYS = 30;

export interface SubscriptionPlanOption {
  id: 'monthly' | 'half-yearly' | 'yearly';
  labelBn: string;
  durationBn: string;
  days: number;
  price: number;
  badge?: string;
  note: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  {
    id: 'monthly',
    labelBn: '১ মাসের প্ল্যান',
    durationBn: '৩০ দিন',
    days: 30,
    price: 30,
    note: '১ মাসের সম্পূর্ণ অ্যাক্সেস',
  },
  {
    id: 'half-yearly',
    labelBn: '৬ মাসের প্ল্যান',
    durationBn: '৬ মাস (১৮০ দিন)',
    days: 180,
    price: 150,
    badge: 'জনপ্রিয় · ₹30 সেভ',
    note: 'মাসে মাত্র ₹25 পড়ে',
  },
  {
    id: 'yearly',
    labelBn: '১ বছরের প্ল্যান',
    durationBn: '১ বছর (৩৬৫ দিন)',
    days: 365,
    price: 250,
    badge: 'সেরা অফার · ₹110 সেভ',
    note: 'মাসে মাত্র ₹21 পড়ে',
  },
];

export function getPlanByPrice(amount: number): SubscriptionPlanOption {
  const rounded = Math.round(Number(amount) || 0);
  const exact = SUBSCRIPTION_PLANS.find((p) => p.price === rounded);
  if (exact) return exact;
  if (rounded >= 240) return SUBSCRIPTION_PLANS[2];
  if (rounded >= 140) return SUBSCRIPTION_PLANS[1];
  return SUBSCRIPTION_PLANS[0];
}

export const APP_LOGO_PATH = '/assets/aistudio/file_0000000099cc9211b9d75e93437d95fd_4c1851b3.png';

// Initialize Firebase Web Modular SDK using the explicit named database ID.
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

export async function testConnection(): Promise<void> {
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

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logOutFirebase(): Promise<void> {
  await signOut(auth);
}

/**
 * Normalizes a customer phone number to a consistent digit string (10 digits for Indian mobiles).
 */
export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}
