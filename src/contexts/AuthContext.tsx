import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { setAuthToken } from '../lib/api';
import {
  auth,
  logOutFirebase,
  signInWithGoogle,
} from '../lib/firebase';
import {
  backupSnapshotToFirestore,
  isFirebaseAdminEmail,
  loadSnapshotFromFirestore,
  scheduleAutoCloudBackup,
  StoreSnapshot,
} from '../lib/cloudVault';
import {
  addWorkLogClient,
  changeLocalAdminCreds,
  exportLocalSnapshot,
  getLocalAdminStatus,
  getSubscriberByIdClient,
  importLocalSnapshot,
  loginCustomerClient,
  setupLocalAdmin,
  verifyLocalAdminLogin,
} from '../lib/clientStore';
import { SubscriberRecord, WorkToolKey, effectiveSubscriberStatus } from '../lib/types';

export interface AppUser {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  role: 'admin' | 'customer';
}

export interface AdminSetupStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'none';
}

interface AuthContextValue {
  user: AppUser | null;
  authReady: boolean;
  isAdmin: boolean;
  subscriber: SubscriberRecord | null;
  hasActiveAccess: boolean;
  authLoading: boolean;
  authError: string | null;
  adminStatus: AdminSetupStatus;
  customerLoginOpen: boolean;
  setCustomerLoginOpen: (open: boolean) => void;
  refreshAdminStatus: () => Promise<AdminSetupStatus>;
  setupAdmin: (id: string, password: string) => Promise<void>;
  loginAdmin: (id: string, password: string) => Promise<void>;
  loginAndRestoreWithGoogle: () => Promise<{
    restoredAdminCred: boolean;
    subscribersCount: number;
    requestsCount: number;
    paymentsCount: number;
    workLogsCount: number;
  }>;
  changeAdminCredentials: (currentPassword: string, newId: string, newPassword: string) => Promise<string>;
  loginCustomerWithPhone: (phone: string, password: string) => Promise<void>;
  trackWork: (tool: WorkToolKey, actionLabel: string, count?: number) => void;
  logout: () => Promise<void>;
  refreshSubscription: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [subscriber, setSubscriber] = useState<SubscriberRecord | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [customerLoginOpen, setCustomerLoginOpen] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminSetupStatus>({
    configured: false,
    source: 'none',
  });

  const refreshAdminStatus = useCallback(async (): Promise<AdminSetupStatus> => {
    const data = getLocalAdminStatus();
    setAdminStatus(data);
    return data;
  }, []);

  useEffect(() => {
    const data = getLocalAdminStatus();
    setAdminStatus(data);
    setAuthReady(true);
  }, []);

  const setupAdmin = async (id: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const adminId = await setupLocalAdmin(id, password);
      setAuthToken(`local-admin:${adminId}`);
      setSubscriber(null);
      setUser({ id: adminId, name: adminId, role: 'admin' });
      setAdminStatus({ configured: true, source: 'claimed' });
      scheduleAutoCloudBackup();
    } finally {
      setAuthLoading(false);
    }
  };

  const loginAdmin = async (id: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const adminId = await verifyLocalAdminLogin(id, password);
      setAuthToken(`local-admin:${adminId}`);
      setSubscriber(null);
      setUser({ id: adminId, name: adminId, role: 'admin' });
    } finally {
      setAuthLoading(false);
    }
  };

  const loginAndRestoreWithGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const fbUser = await signInWithGoogle();
      if (!fbUser.emailVerified || !isFirebaseAdminEmail(fbUser.email)) {
        await logOutFirebase();
        throw new Error('এই Google অ্যাকাউন্টটি অ্যাডমিন মালিকের সাথে মিলছে না।');
      }

      let cloudSnapshot: StoreSnapshot | null = null;
      try {
        cloudSnapshot = await loadSnapshotFromFirestore();
      } catch {
        // Cloud vault may be empty on very first use — still allow admin login & initial push
        cloudSnapshot = null;
      }

      const summary = importLocalSnapshot(cloudSnapshot, 'merge');
      const mergedSnapshot = exportLocalSnapshot();
      const adminId =
        mergedSnapshot.adminCred?.id || fbUser.displayName || fbUser.email || 'ADMIN';

      setAuthToken(`firebase-admin:${fbUser.uid}`);
      setSubscriber(null);
      setUser({ id: adminId, name: adminId, email: fbUser.email || undefined, role: 'admin' });
      setAdminStatus(getLocalAdminStatus());

      // Push merged latest snapshot back to Firestore so both sides stay synced
      if (auth.currentUser?.emailVerified) {
        try {
          await backupSnapshotToFirestore(mergedSnapshot);
        } catch (err) {
          console.warn('Cloud push after restore skipped:', err instanceof Error ? err.message : err);
        }
      }
      return summary;
    } finally {
      setAuthLoading(false);
    }
  };

  const changeAdminCredentials = async (
    currentPassword: string,
    newId: string,
    newPassword: string
  ): Promise<string> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const adminId = await changeLocalAdminCreds(currentPassword, newId, newPassword);
      setAuthToken(`local-admin:${adminId}`);
      setUser({ id: adminId, name: adminId, role: 'admin' });
      setAdminStatus({ configured: true, source: 'claimed' });
      // Immediately back up updated hashed admin password to Firestore if signed in
      if (auth.currentUser?.emailVerified && isFirebaseAdminEmail(auth.currentUser.email)) {
        try {
          await backupSnapshotToFirestore(exportLocalSnapshot());
        } catch (err) {
          console.warn('Immediate admin cred cloud sync skipped:', err instanceof Error ? err.message : err);
        }
      }
      return adminId;
    } finally {
      setAuthLoading(false);
    }
  };

  const loginCustomerWithPhone = async (phone: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const sub = await loginCustomerClient(phone, password);
      setAuthToken(`local-customer:${sub.id}`);
      setSubscriber(sub);
      setUser({
        id: sub.id,
        name: sub.name,
        phone: sub.phone,
        email: sub.email,
        role: 'customer',
      });
      setCustomerLoginOpen(false);
    } finally {
      setAuthLoading(false);
    }
  };

  const trackWork = useCallback(
    (tool: WorkToolKey, actionLabel: string, count = 1) => {
      if (!user || user.role !== 'customer' || !subscriber) return;
      addWorkLogClient({
        uid: user.id,
        subscriberId: subscriber.id,
        userName: subscriber.name,
        phone: subscriber.phone,
        tool,
        actionLabel,
        count,
      });
    },
    [user, subscriber]
  );

  const logout = async () => {
    setAuthToken(null);
    setUser(null);
    setSubscriber(null);
    setAuthError(null);
  };

  const refreshSubscription = useCallback(async () => {
    if (!user) return;
    if (user.role === 'admin') return;
    const latest = getSubscriberByIdClient(user.id);
    if (latest) {
      setSubscriber(latest);
      setUser({
        id: latest.id,
        name: latest.name,
        phone: latest.phone,
        email: latest.email,
        role: 'customer',
      });
    } else {
      setAuthToken(null);
      setUser(null);
      setSubscriber(null);
    }
  }, [user]);

  const isAdmin = user?.role === 'admin';
  const hasActiveAccess =
    isAdmin || (subscriber !== null && effectiveSubscriberStatus(subscriber) === 'active');

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        subscriber,
        hasActiveAccess,
        authLoading,
        authError,
        adminStatus,
        customerLoginOpen,
        setCustomerLoginOpen,
        refreshAdminStatus,
        setupAdmin,
        loginAdmin,
        loginAndRestoreWithGoogle,
        changeAdminCredentials,
        loginCustomerWithPhone,
        trackWork,
        logout,
        refreshSubscription,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
