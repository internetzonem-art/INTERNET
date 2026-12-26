import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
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
