import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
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
import { SubscriberRecord, WorkToolKey, effectiveSubscriberStatus } from '../lib/types';
import { logCustomerWork } from '../lib/workTracker';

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
    try {
      const data = await apiRequest<AdminSetupStatus>('/api/admin/status');
      setAdminStatus(data);
      return data;
    } catch {
      return adminStatus;
    }
  }, [adminStatus]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiRequest<AdminSetupStatus>('/api/admin/status');
        if (active) setAdminStatus(data);
      } catch {
        // ignore transient boot error
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setupAdmin = async (id: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; adminId: string }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ id: id.trim(), password }),
      });
      setAuthToken(res.token);
      setSubscriber(null);
      setUser({ id: res.adminId, name: res.adminId, role: 'admin' });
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
      const res = await apiRequest<{ token: string; adminId: string }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ id: id.trim(), password }),
      });
      setAuthToken(res.token);
      setSubscriber(null);
      setUser({ id: res.adminId, name: res.adminId, role: 'admin' });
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
      const idToken = await fbUser.getIdToken(true);
      let cloudSnapshot: StoreSnapshot | null = null;
      try {
        cloudSnapshot = await loadSnapshotFromFirestore();
      } catch {
        // Cloud vault may be empty on very first use — still allow admin recovery & initial push
        cloudSnapshot = null;
      }

      const res = await apiRequest<{
        ok: boolean;
        token: string;
        adminId: string;
        summary: {
          restoredAdminCred: boolean;
          subscribersCount: number;
          requestsCount: number;
          paymentsCount: number;
          workLogsCount: number;
        };
        snapshot: StoreSnapshot;
      }>('/api/admin/firebase-restore', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          snapshot: cloudSnapshot,
        }),
      });

      setAuthToken(res.token);
      setSubscriber(null);
      setUser({ id: res.adminId, name: res.adminId, role: 'admin' });
      setAdminStatus({ configured: true, source: res.summary.restoredAdminCred ? 'claimed' : 'env' });

      // Push merged latest snapshot back to Firestore so both sides stay 100% synced
      if (auth.currentUser?.emailVerified) {
        try {
          await backupSnapshotToFirestore(res.snapshot);
        } catch (err) {
          console.warn('Cloud push after restore skipped:', err instanceof Error ? err.message : err);
        }
      }
      return res.summary;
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
      const res = await apiRequest<{ ok: boolean; token: string; adminId: string }>(
        '/api/admin/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            currentPassword,
            newId: newId.trim(),
            newPassword,
          }),
        }
      );
      setAuthToken(res.token);
      setUser({ id: res.adminId, name: res.adminId, role: 'admin' });
      setAdminStatus({ configured: true, source: 'claimed' });
      // Immediately back up updated hashed admin password to Firestore if signed in
      if (auth.currentUser?.emailVerified && isFirebaseAdminEmail(auth.currentUser.email)) {
        try {
          const snap = await apiRequest<StoreSnapshot>('/api/admin/export-snapshot');
          await backupSnapshotToFirestore(snap);
        } catch (err) {
          console.warn('Immediate admin cred cloud sync skipped:', err instanceof Error ? err.message : err);
        }
      }
      return res.adminId;
    } finally {
      setAuthLoading(false);
    }
  };

  const loginCustomerWithPhone = async (phone: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiRequest<{ token: string; subscriber: SubscriberRecord }>(
        '/api/auth/customer-login',
        {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim(), password }),
        }
      );
      setAuthToken(res.token);
      setSubscriber(res.subscriber);
      setUser({
        id: res.subscriber.id,
        name: res.subscriber.name,
        phone: res.subscriber.phone,
        email: res.subscriber.email,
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
      void logCustomerWork({ tool, actionLabel, count });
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
    try {
      const res = await apiRequest<
        { role: 'admin'; adminId: string } | { role: 'customer'; subscriber: SubscriberRecord }
      >('/api/auth/me');
      if (res.role === 'admin') {
        setUser({ id: res.adminId, name: res.adminId, role: 'admin' });
        setSubscriber(null);
      } else {
        setSubscriber(res.subscriber);
        setUser({
          id: res.subscriber.id,
          name: res.subscriber.name,
          phone: res.subscriber.phone,
          email: res.subscriber.email,
          role: 'customer',
        });
      }
    } catch {
      // session expired or invalid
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
