import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  KeyRound,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  ADMIN_EMAIL,
  CONTACT_PHONE,
  PLAN_DAYS,
  PLAN_PRICE,
  SUBSCRIPTION_PLANS,
  auth,
  getPlanByPrice,
  logOutFirebase,
  normalizePhoneDigits,
  signInWithGoogle,
} from '../../lib/firebase';
import {
  CloudVaultSummary,
  StoreSnapshot,
  backupSnapshotToFirestore,
  deleteCloudSubscriber,
  downloadBackupJson,
  getCloudSummary,
  isFirebaseAdminEmail,
  loadSnapshotFromFirestore,
  scheduleAutoCloudBackup,
} from '../../lib/cloudVault';
import {
  approveRequestClient,
  checkCustomerCloudLoginStatus,
  createCustomerClient,
  deleteCustomerClient,
  exportLocalSnapshot,
  fetchCloudRequestsForAdmin,
  getDashboardDataClient,
  importLocalSnapshot,
  isCloudAdminConnected,
  rejectRequestClient,
  renewCustomerClient,
  saveBannerClient,
  updateCustomerClient,
} from '../../lib/clientStore';
import { useAuth } from '../../contexts/AuthContext';
import { BANNER_STYLE_MAP, NoticeBannerBar } from '../TopNoticeBanner';
import { HomeAdBannerManager } from '../HomeAdBannerManager';
import { SchemeFormsManager } from '../SchemeFormsManager';
import {
  PaymentLedgerRecord,
  PaymentMethod,
  SiteBannerConfig,
  SiteBannerType,
  SubscriberRecord,
  SubscriptionRequestRecord,
  SubscriptionStatus,
  WORK_TOOL_LABELS,
  WorkLogRecord,
  WorkToolKey,
  addDaysIso,
  cleanWhatsAppPhone,
  daysRemaining,
  effectiveSubscriberStatus,
  formatDateBn,
  isSafeBannerUrl,
  isValidEmailAddress,
  isValidPhoneNumber,
  todayIso,
} from '../../lib/types';

type AdminTab = 'users' | 'work-report' | 'requests' | 'payments' | 'notice' | 'scheme-forms' | 'settings';
type StatusFilter = 'all' | 'active' | 'expiring' | 'pending' | 'expired' | 'suspended';

interface CreatedCustomerSummary {
  name: string;
  phone: string;
  expiryDate: string;
  passwordChanged?: boolean;
  cloudSynced?: boolean;
  cloudError?: string;
}

export function AdminDashboard() {
  const { user, isAdmin, logout, refreshAdminStatus } = useAuth();
  const [tab, setTab] = useState<AdminTab>('users');
  const [subscribers, setSubscribers] = useState<SubscriberRecord[]>([]);
  const [requests, setRequests] = useState<SubscriptionRequestRecord[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerRecord[]>([]);
  const [workLogs, setWorkLogs] = useState<WorkLogRecord[]>([]);
  const [banner, setBanner] = useState<SiteBannerConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [actionError, setActionError] = useState('');

  // Modal state for manual registration / edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriberRecord | null>(null);
  const [lastCreated, setLastCreated] = useState<CreatedCustomerSummary | null>(null);
  const [cloudStatusMap, setCloudStatusMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!user) {
      void refreshAdminStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const sortRequestsList = useCallback((list: SubscriptionRequestRecord[]) => {
    return [...list].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      const at = typeof a.createdAt === 'string' ? a.createdAt : '';
      const bt = typeof b.createdAt === 'string' ? b.createdAt : '';
      return bt > at ? 1 : bt < at ? -1 : 0;
    });
  }, []);

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setActionError('');
    try {
      const data = getDashboardDataClient();

      const subs = [...data.subscribers].sort((a, b) => (a.expiryDate > b.expiryDate ? 1 : -1));
      setSubscribers(subs);

      setRequests(sortRequestsList(data.requests));

      const pays = [...data.payments].sort((a, b) => (b.paidOn > a.paidOn ? 1 : -1));
      setPayments(pays);

      setWorkLogs(data.workLogs);
      setBanner(data.banner);

      // Pull live registration/activation requests submitted from any customer device
      void (async () => {
        const cloudReqs = await fetchCloudRequestsForAdmin();
        setRequests(sortRequestsList(cloudReqs));
      })();

      // Verify live cross-device login presence in Firestore (bounded to 60 users)
      void (async () => {
        const subset = subs.slice(0, 60);
        const entries = await Promise.all(
          subset.map(async (s) => {
            const ok = await checkCustomerCloudLoginStatus(s.phone);
            return [s.id, ok] as const;
          })
        );
        setCloudStatusMap(Object.fromEntries(entries));
      })();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'ডেটা লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, sortRequestsList]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isAdmin || tab !== 'requests') return;
    void (async () => {
      const cloudReqs = await fetchCloudRequestsForAdmin();
      setRequests(sortRequestsList(cloudReqs));
    })();
  }, [isAdmin, tab, sortRequestsList]);

  // Aggregate work counts per subscriberId
  const workBySubscriber = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        today: number;
        lastDate: string;
        tools: Record<string, number>;
      }
    >();
    const today = todayIso();
    for (const log of workLogs) {
      const prev = map.get(log.subscriberId) ?? { total: 0, today: 0, lastDate: '', tools: {} };
      const c = Number(log.count) || 1;
      prev.total += c;
      if (log.workedOn === today) prev.today += c;
      if (log.workedOn > prev.lastDate) prev.lastDate = log.workedOn;
      prev.tools[log.tool] = (prev.tools[log.tool] ?? 0) + c;
      map.set(log.subscriberId, prev);
    }
    return map;
  }, [workLogs]);

  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let pending = 0;
    let expired = 0;
    let suspended = 0;
    subscribers.forEach((s) => {
      const st = effectiveSubscriberStatus(s);
      if (st === 'active') {
        active++;
        const left = daysRemaining(s.expiryDate);
        if (left >= 0 && left <= 5) expiring++;
      } else if (st === 'pending') pending++;
      else if (st === 'expired') expired++;
      else if (st === 'suspended') suspended++;
    });
    const pendingReqs = requests.filter((r) => r.status === 'pending').length;
    const totalRevenue = payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const totalWorks = workLogs.reduce((sum, l) => sum + (Number(l.count) || 1), 0);
    const today = todayIso();
    const todayWorks = workLogs
      .filter((l) => l.workedOn === today)
      .reduce((sum, l) => sum + (Number(l.count) || 1), 0);

    return {
      total: subscribers.length,
      active,
      expiring,
      pending,
      expired,
      suspended,
      pendingReqs,
      totalRevenue,
      totalWorks,
      todayWorks,
    };
  }, [subscribers, requests, payments, workLogs]);

  const filteredSubs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscribers.filter((s) => {
      const st = effectiveSubscriberStatus(s);
      if (statusFilter === 'active' && st !== 'active') return false;
      if (statusFilter === 'expiring' && !(st === 'active' && daysRemaining(s.expiryDate) <= 5)) return false;
      if (statusFilter === 'pending' && st !== 'pending') return false;
      if (statusFilter === 'expired' && st !== 'expired') return false;
      if (statusFilter === 'suspended' && st !== 'suspended') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.centerName.toLowerCase().includes(q)
      );
    });
  }, [subscribers, search, statusFilter]);

  const renewPlan = async (sub: SubscriberRecord, days: number, amount: number) => {
    setActionError('');
    try {
      renewCustomerClient(sub.id, user?.id || 'ADMIN', days, amount);
      scheduleAutoCloudBackup();
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'রিনিউ করা যায়নি।');
    }
  };

  const setSubStatus = async (sub: SubscriberRecord, status: SubscriptionStatus) => {
    setActionError('');
    try {
      await updateCustomerClient(sub.id, { status });
      scheduleAutoCloudBackup();
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'স্ট্যাটাস আপডেট করা যায়নি।');
    }
  };

  const removeSub = async (sub: SubscriberRecord) => {
    setActionError('');
    try {
      deleteCustomerClient(sub.id);
      void deleteCloudSubscriber(sub.id).catch(() => {});
      scheduleAutoCloudBackup();
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'ইউজার ডিলিট করা যায়নি।');
    }
  };

  const approveRequest = async (req: SubscriptionRequestRecord) => {
    setActionError('');
    try {
      approveRequestClient(req.id, user?.id || 'ADMIN');
      scheduleAutoCloudBackup();
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'রিকোয়েস্ট Approve করা যায়নি।');
    }
  };

  const rejectRequest = async (req: SubscriptionRequestRecord) => {
    setActionError('');
    try {
      rejectRequestClient(req.id);
      scheduleAutoCloudBackup();
      await loadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'রিকোয়েস্ট Reject করা যায়নি।');
    }
  };

  if (!user) {
    return <AdminPasswordLogin />;
  }

  if (!isAdmin) {
    return (
      <div className="bg-white border border-green-200 rounded-xl p-8 sm:p-10 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 mx-auto flex items-center justify-center">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">শুধুমাত্র অ্যাডমিনের জন্য</h2>
        <p className="text-sm text-slate-600">
          আপনি <strong>{user.phone || user.name}</strong> হিসেবে লগইন আছেন। অ্যাডমিন প্যানেলে ঢুকতে লগআউট করে অ্যাডমিন আইডি ও পাসওয়ার্ড দিন।
        </p>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
        >
          <LogOut className="w-3.5 h-3.5" />
          লগআউট করে অ্যাডমিন আইডি দিন
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">অ্যাডমিন ড্যাশবোর্ড</h1>
          <p className="text-sm text-slate-600 mt-1">
            কাস্টমার আইডি তৈরি, Active / Deactive নিয়ন্ত্রণ, কাজের হিসাব ও টপ ব্যানার (Firebase লগইন ছাড়াই)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            রিফ্রেশ
          </button>
          <button
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            নতুন কাস্টমার আইডি দিন
          </button>
        </div>
      </div>

      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-2.5 text-xs">
          {actionError}
        </div>
      )}

      {/* Created/updated customer confirmation bar */}
      {lastCreated && (
        <div className="bg-green-50 border border-green-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-green-950">
            <strong>{lastCreated.name}</strong> ({lastCreated.phone})-এর{' '}
            {lastCreated.passwordChanged ? 'পাসওয়ার্ড আপডেট হয়েছে!' : 'লগইন আইডি তৈরি ও চালু হয়েছে!'}{' '}
            মেয়াদ শেষ: <span className="font-mono font-semibold">{formatDateBn(lastCreated.expiryDate)}</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/${cleanWhatsAppPhone(lastCreated.phone)}?text=${encodeURIComponent(
                `নমস্কার ${lastCreated.name}, আপনার Internetzone আইডি চালু করা হয়েছে!\nমোবাইল নম্বর (User ID): ${lastCreated.phone}\nপ্ল্যান মেয়াদ শেষ: ${formatDateBn(lastCreated.expiryDate)}\nলগইন করতে উপরের "কাস্টমার লগইন" বাটনে আপনার মোবাইল নম্বর ও দেওয়া পাসওয়ার্ড দিন।`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp-এ জানান
            </a>
            <button
              type="button"
              onClick={() => setLastCreated(null)}
              className="p-1 text-green-800 hover:bg-green-200 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <StatCard label="মোট ইউজার" value={String(stats.total)} />
        <StatCard label="সক্রিয় (Active)" value={String(stats.active)} tone="green" />
        <StatCard label="নিষ্ক্রিয় / মেয়াদ শেষ" value={String(stats.expired + stats.suspended)} tone="red" />
        <StatCard label="মোট কাজ (সব ইউজার)" value={String(stats.totalWorks)} tone="green" />
        <StatCard label="আজকের কাজ" value={String(stats.todayWorks)} tone="amber" />
        <StatCard label="মোট সংগ্রহ (₹)" value={`₹${stats.totalRevenue}`} tone="green" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-green-50 border border-green-200 rounded-xl w-fit">
        <button
          onClick={() => setTab('users')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'users' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ইউজার তালিকা ({subscribers.length})
        </button>
        <button
          onClick={() => setTab('work-report')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'work-report' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          কাজের রিপোর্ট ({stats.totalWorks})
        </button>
        <button
          onClick={() => setTab('requests')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'requests' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          রিকোয়েস্ট ({stats.pendingReqs})
        </button>
        <button
          onClick={() => setTab('payments')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'payments' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          পেমেন্ট লেজার ({payments.length})
        </button>
        <button
          onClick={() => setTab('notice')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'notice' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          ব্যানার / নোটিশ
        </button>
        <button
          onClick={() => setTab('scheme-forms')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'scheme-forms' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileDown className="w-3.5 h-3.5" />
          সরকারি ফর্ম
        </button>
        <button
          onClick={() => setTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
            tab === 'settings' ? 'bg-white text-green-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5" />
          পাসওয়ার্ড ও সেটিংস
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          ডেটা লোড হচ্ছে...
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!isCloudAdminConnected() && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <span>
                <strong>নোট:</strong> গ্রাহকরা যাতে যেকোনো মোবাইল/কম্পিউটার থেকে লগইন করতে পারেন, তার জন্য একবার Google ক্লাউড সিঙ্ক চালু করুন এবং পুরনো ইউজারের Edit → পাসওয়ার্ড সেভ করুন।
              </span>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                Google সিঙ্ক চালু করুন
              </button>
            </div>
          )}
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, ফোন বা দোকান দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'সব'],
                  ['active', 'সক্রিয়'],
                  ['expiring', 'শীঘ্রই শেষ'],
                  ['pending', 'পেন্ডিং'],
                  ['expired', 'মেয়াদ শেষ'],
                  ['suspended', 'নিষ্ক্রিয়'],
                ] as [StatusFilter, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setStatusFilter(id)}
                  className={`px-2.5 py-1 text-xs rounded-md border ${
                    statusFilter === id
                      ? 'bg-green-600 text-white border-green-600'
                      : 'border-slate-200 text-slate-600 hover:bg-green-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredSubs.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">এখনও কোনো ইউজার পাওয়া যায়নি।</p>
              <button
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                <Plus className="w-3.5 h-3.5" />
                প্রথম কাস্টমার আইডি তৈরি করুন
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-green-50/70 text-xs text-slate-700 border-b border-green-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">ইউজার / সেন্টার</th>
                    <th className="py-3 px-4 font-semibold">মোবাইল (Login ID)</th>
                    <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                    <th className="py-3 px-4 font-semibold text-right">মোট কাজ</th>
                    <th className="py-3 px-4 font-semibold">মেয়াদ শেষ</th>
                    <th className="py-3 px-4 font-semibold text-right">বাকি দিন</th>
                    <th className="py-3 px-4 font-semibold text-right">অ্যাকশন (Active / Deactive)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubs.map((sub) => {
                    const st = effectiveSubscriberStatus(sub);
                    const left = daysRemaining(sub.expiryDate);
                    const work = workBySubscriber.get(sub.id);
                    const waRemind = `https://wa.me/${cleanWhatsAppPhone(sub.phone)}?text=${encodeURIComponent(
                      `নমস্কার ${sub.name}, আপনার Internetzone সাবস্ক্রিপশন স্ট্যাটাস: ${st.toUpperCase()} (মেয়াদ শেষ: ${formatDateBn(
                        sub.expiryDate
                      )})। রিনিউ করতে ${CONTACT_PHONE} নম্বরে পেমেন্ট করুন (₹30/মাস · ₹150/৬মাস · ₹250/বছর)।`
                    )}`;
                    return (
                      <tr key={sub.id} className="hover:bg-green-50/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{sub.name}</div>
                          {sub.centerName && <div className="text-xs text-slate-500">{sub.centerName}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-semibold text-slate-900">{sub.phone}</div>
                          <div className="text-[11px] font-medium">
                            {cloudStatusMap[sub.id] === true ? (
                              <span className="text-green-700">✓ ক্লাউডে চালু (সব ডিভাইস)</span>
                            ) : cloudStatusMap[sub.id] === false ? (
                              <span className="text-amber-700">⚠ ক্লাউডে নেই · Edit করুন</span>
                            ) : (
                              <span className="text-slate-400">যাচাই হচ্ছে...</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              st === 'active'
                                ? 'text-green-800'
                                : st === 'pending'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                st === 'active'
                                  ? 'bg-green-500'
                                  : st === 'pending'
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                              }`}
                            />
                            {st === 'active'
                              ? 'Active'
                              : st === 'pending'
                              ? 'Pending'
                              : st === 'suspended'
                              ? 'Deactive'
                              : 'Expired'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          <span className="font-bold text-green-900">{work?.total ?? 0}</span>
                          {work && work.today > 0 && (
                            <span className="block text-[10px] text-slate-500">আজ: {work.today}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                          {formatDateBn(sub.expiryDate)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                          {left >= 0 ? `${left} দিন` : '0 দিন'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => void renewPlan(sub, 30, 30)}
                              title="+30 দিন রিনিউ ও ₹30 লগ"
                              className="px-2 py-1 text-[11px] font-semibold bg-green-600 text-white rounded hover:bg-green-700 whitespace-nowrap"
                            >
                              +30 দিন
                            </button>
                            <button
                              onClick={() => void renewPlan(sub, 180, 150)}
                              title="+6 মাস (180 দিন) রিনিউ ও ₹150 লগ"
                              className="px-2 py-1 text-[11px] font-semibold bg-emerald-700 text-white rounded hover:bg-emerald-800 whitespace-nowrap"
                            >
                              +6 মাস
                            </button>
                            <button
                              onClick={() => void renewPlan(sub, 365, 250)}
                              title="+1 বছর (365 দিন) রিনিউ ও ₹250 লগ"
                              className="px-2 py-1 text-[11px] font-semibold bg-slate-800 text-white rounded hover:bg-slate-900 whitespace-nowrap"
                            >
                              +1 বছর
                            </button>
                            {st === 'suspended' ? (
                              <button
                                onClick={() => void setSubStatus(sub, 'active')}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-green-100 text-green-900 border border-green-300 rounded hover:bg-green-200 whitespace-nowrap"
                              >
                                Active করুন
                              </button>
                            ) : (
                              <button
                                onClick={() => void setSubStatus(sub, 'suspended')}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded hover:bg-red-100 whitespace-nowrap"
                              >
                                Deactive
                              </button>
                            )}
                            <a
                              href={waRemind}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="WhatsApp রিমাইন্ডার"
                              className="p-1.5 text-green-700 hover:bg-green-100 rounded"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            <button
                              onClick={() => {
                                setEditing(sub);
                                setModalOpen(true);
                              }}
                              title="এডিট / পাসওয়ার্ড বদল"
                              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => void removeSub(sub)}
                              title="ডিলিট"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === 'work-report' ? (
        <WorkReportPanel subscribers={subscribers} workLogs={workLogs} workBySubscriber={workBySubscriber} />
      ) : tab === 'requests' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">অ্যাক্টিভেশন ও রেজিস্ট্রেশন রিকোয়েস্ট</h2>
              <p className="text-xs text-slate-500">
                মোট {requests.length} টি · অপেক্ষমাণ {stats.pendingReqs} টি
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              রিফ্রেশ
            </button>
          </div>

          {!isCloudAdminConnected() && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <span>
                <strong>নোট:</strong> অন্য ডিভাইস থেকে আসা কাস্টমার রিকোয়েস্ট দেখতে Google ক্লাউড সিঙ্ক চালু করুন।
              </span>
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="inline-flex items-center gap-1 px-3 py-1.5 font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                Google সিঙ্ক চালু করুন
              </button>
            </div>
          )}

          {requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">কোনো অ্যাক্টিভেশন রিকোয়েস্ট নেই।</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {requests.map((r) => {
                const reqDateLabel =
                  typeof r.createdAt === 'string' && r.createdAt
                    ? new Date(r.createdAt).toLocaleString('bn-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : '';
                const waReply = `https://wa.me/${cleanWhatsAppPhone(r.phone)}?text=${encodeURIComponent(
                  `নমস্কার ${r.name}, আপনার Internetzone রিকোয়েস্ট (₹${r.amount} / ${r.paymentMethod}) আমরা পেয়েছি।`
                )}`;
                return (
                  <div
                    key={r.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1 text-sm">
                      <div className="font-semibold text-slate-900">
                        {r.name}{' '}
                        <span className="text-xs font-mono font-normal text-slate-500">
                          · {r.phone}
                        </span>
                        {r.centerName && (
                          <span className="text-xs font-normal text-slate-600">
                            {' '}
                            · {r.centerName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        {r.paymentMethod} · ₹{r.amount} · Ref:{' '}
                        <span className="font-mono">{r.transactionRef || '—'}</span>
                        {reqDateLabel && <span className="text-slate-400"> · {reqDateLabel}</span>}
                      </div>
                      {r.email && (
                        <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Mail className="w-3 h-3" />
                          {r.email}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href={waReply}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                      {r.status === 'pending' ? (
                        <>
                          <button
                            onClick={() => void approveRequest(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve (+{getPlanByPrice(r.amount).days} দিন)
                          </button>
                          <button
                            onClick={() => void rejectRequest(r)}
                            className="px-3 py-1.5 text-xs border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-semibold ${
                            r.status === 'approved' ? 'text-green-700' : 'text-red-600'
                          }`}
                        >
                          {r.status}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'notice' ? (
        <div className="space-y-6">
          <NoticeBannerManager initialBanner={banner} onSaved={(b) => setBanner(b)} />
          <HomeAdBannerManager />
        </div>
      ) : tab === 'scheme-forms' ? (
        <SchemeFormsManager onOpenSettings={() => setTab('settings')} />
      ) : tab === 'settings' ? (
        <AdminSecuritySettings onRestored={() => void loadAll()} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {payments.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">এখনও কোনো ম্যানুয়াল পেমেন্ট লগ করা হয়নি।</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-green-50/70 text-xs text-slate-700 border-b border-green-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">তারিখ</th>
                    <th className="py-3 px-4 font-semibold">ইউজার</th>
                    <th className="py-3 px-4 font-semibold">ফোন</th>
                    <th className="py-3 px-4 font-semibold">মাধ্যম</th>
                    <th className="py-3 px-4 font-semibold text-right">দিন</th>
                    <th className="py-3 px-4 font-semibold text-right">পরিমাণ (₹)</th>
                    <th className="py-3 px-4 font-semibold">নোট</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-xs tabular-nums">{formatDateBn(p.paidOn)}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{p.subscriberName}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{p.phone}</td>
                      <td className="py-2.5 px-4 text-xs">{p.paymentMethod}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">+{p.daysAdded}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-semibold text-green-800">₹{p.amount}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{p.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {modalOpen && (
        <SubscriberFormModal
          editing={editing}
          onClose={() => setModalOpen(false)}
          onSaved={async (summary) => {
            setModalOpen(false);
            await loadAll();
            if (summary) {
              if (summary.cloudSynced === false) {
                setLastCreated(null);
                setActionError(
                  summary.cloudError ||
                    'ইউজার শুধু এই ব্রাউজারে সেভ হয়েছে। অন্য মোবাইল থেকে লগইনের জন্য Google ক্লাউড সিঙ্ক চালু করে Edit → পাসওয়ার্ডটি আবার সেভ করুন।'
                );
              } else {
                setLastCreated(summary);
              }
            }
          }}
        />
      )}
    </div>
  );
}

function AdminPasswordLogin() {
  const { loginAdmin, loginAndRestoreWithGoogle, authLoading } = useAuth();
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const id = userId.trim();
    if (!id) {
      setErrorMsg('অ্যাডমিন আইডি দিন।');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('পাসওয়ার্ড দিন।');
      return;
    }
    try {
      await loginAdmin(id, password);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'লগইন করা যায়নি। আইডি ও পাসওয়ার্ড চেক করুন।'
      );
    }
  };

  const handleGoogleRecover = async () => {
    setErrorMsg('');
    try {
      await loginAndRestoreWithGoogle();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Google দিয়ে সাইন ইন করা যায়নি।'
      );
    }
  };

  return (
    <div className="bg-white border border-green-200 rounded-2xl p-6 sm:p-8 max-w-md mx-auto space-y-5 shadow-sm">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-xl bg-green-100 border border-green-300 text-green-800 mx-auto flex items-center justify-center">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">অ্যাডমিন প্যানেল লগইন</h2>
        <p className="text-xs sm:text-sm text-slate-600">
          কাস্টমার আইডি, কাজের হিসাব ও নোটিশ ব্যানার পরিচালনা করতে লগইন করুন।
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">অ্যাডমিন আইডি</label>
          <input
            type="text"
            autoComplete="username"
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="অ্যাডমিন আইডি লিখুন"
            className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">পাসওয়ার্ড</label>
          <div className="relative">
            <input
              type={showPwd ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="আপনার অ্যাডমিন পাসওয়ার্ড দিন"
              className="w-full pl-3 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label={showPwd ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
            >
              {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={authLoading}
          className="w-full py-2.5 text-sm font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
        >
          {authLoading ? 'যাচাই হচ্ছে...' : 'অ্যাডমিন লগইন'}
        </button>
      </form>

      <div className="pt-4 border-t border-slate-100 space-y-2 text-center">
        <button
          type="button"
          onClick={() => void handleGoogleRecover()}
          disabled={authLoading}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold bg-green-50 text-green-900 border border-green-300 rounded-lg hover:bg-green-100 disabled:opacity-60 transition-colors"
        >
          <Cloud className="w-4 h-4 text-green-700" />
          Google দিয়ে লগইন ও ক্লাউড ডেটা ফেরত আনুন
        </button>
        <p className="text-[11px] text-slate-500">
          মালিকের ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে সরাসরি সাইন ইন করুন।
        </p>
      </div>
    </div>
  );
}

function WorkReportPanel({
  subscribers,
  workLogs,
  workBySubscriber,
}: {
  subscribers: SubscriberRecord[];
  workLogs: WorkLogRecord[];
  workBySubscriber: Map<
    string,
    { total: number; today: number; lastDate: string; tools: Record<string, number> }
  >;
}) {
  const toolTotals = useMemo(() => {
    const counts: Record<string, number> = {};
    let grand = 0;
    for (const log of workLogs) {
      const c = Number(log.count) || 1;
      counts[log.tool] = (counts[log.tool] ?? 0) + c;
      grand += c;
    }
    const entries = (Object.keys(WORK_TOOL_LABELS) as WorkToolKey[])
      .map((key) => ({ key, label: WORK_TOOL_LABELS[key], count: counts[key] ?? 0 }))
      .sort((a, b) => b.count - a.count);
    return { entries, grand };
  }, [workLogs]);

  const userRows = useMemo(() => {
    return subscribers
      .map((sub) => {
        const w = workBySubscriber.get(sub.id) ?? { total: 0, today: 0, lastDate: '', tools: {} };
        return { sub, ...w };
      })
      .sort((a, b) => b.total - a.total);
  }, [subscribers, workBySubscriber]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">টুল অনুযায়ী মোট কাজের হিসাব</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            কোনো PDF বা ফটো সেভ হয় না — শুধুমাত্র কতটি কাজ সম্পন্ন হয়েছে তার সংখ্যা রাখা হয়।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {toolTotals.entries.map((item) => {
            const pct = toolTotals.grand > 0 ? Math.round((item.count / toolTotals.grand) * 100) : 0;
            return (
              <div key={item.key} className="border border-green-200 bg-green-50/50 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 truncate">{item.label}</span>
                  <span className="font-mono font-bold text-green-900 tabular-nums">{item.count}</span>
                </div>
                <div className="h-2 bg-white rounded-full overflow-hidden border border-green-200">
                  <div className="h-full bg-green-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">ইউজার অনুযায়ী কাজের রিপোর্ট</h3>
        </div>
        {userRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">এখনও কোনো ইউজার নেই।</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-green-50/70 text-xs text-slate-700 border-b border-green-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">ইউজার</th>
                  <th className="py-3 px-4 font-semibold">মোবাইল</th>
                  <th className="py-3 px-4 font-semibold text-right">মোট কাজ</th>
                  <th className="py-3 px-4 font-semibold text-right">আজকের কাজ</th>
                  <th className="py-3 px-4 font-semibold">শেষ কাজ</th>
                  <th className="py-3 px-4 font-semibold">বিস্তারিত (টুল ভিত্তিক)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {userRows.map(({ sub, total, today, lastDate, tools }) => (
                  <tr key={sub.id} className="hover:bg-green-50/30">
                    <td className="py-3 px-4 font-semibold text-slate-900">{sub.name}</td>
                    <td className="py-3 px-4 font-mono text-xs">{sub.phone}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-green-900 tabular-nums">{total}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">{today}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {lastDate ? formatDateBn(lastDate) : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(tools).length === 0 ? (
                          <span className="text-xs text-slate-400">এখনও কোনো কাজ নেই</span>
                        ) : (
                          Object.entries(tools).map(([k, v]) => (
                            <span
                              key={k}
                              className="text-[11px] bg-green-100 text-green-950 px-2 py-0.5 rounded font-medium"
                            >
                              {WORK_TOOL_LABELS[k as WorkToolKey] ?? k}: <span className="font-mono font-bold">{v}</span>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">সাম্প্রতিক কাজের তালিকা (সর্বশেষ ৩০টি)</h3>
        </div>
        {workLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            কোনো কাস্টমার কাজ ডাউনলোড বা প্রসেস করলে এখানে দেখা যাবে।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {workLogs.slice(0, 30).map((log) => (
              <div key={log.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900">{log.userName}</span>
                  <span className="font-mono text-slate-500">({log.phone})</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-green-900 font-medium">{WORK_TOOL_LABELS[log.tool] ?? log.tool}</span>
                  <span className="text-slate-500 truncate">{log.actionLabel}</span>
                </div>
                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                  {formatDateBn(log.workedOn)} · ×{log.count}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NoticeBannerManager({
  initialBanner,
  onSaved,
}: {
  initialBanner: SiteBannerConfig | null;
  onSaved: (b: SiteBannerConfig) => void;
}) {
  const [enabled, setEnabled] = useState(initialBanner?.enabled ?? true);
  const [message, setMessage] = useState(initialBanner?.message ?? '');
  const [type, setType] = useState<SiteBannerType>(initialBanner?.type ?? 'info');
  const [marquee, setMarquee] = useState(initialBanner?.marquee ?? false);
  const [linkLabel, setLinkLabel] = useState(initialBanner?.linkLabel ?? '');
  const [linkUrl, setLinkUrl] = useState(initialBanner?.linkUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const saveBanner = async (nextEnabled = enabled, nextMessage = message) => {
    setStatusMsg(null);
    const trimmedMsg = nextMessage.trim().slice(0, 300);
    const trimmedLabel = linkLabel.trim().slice(0, 40);
    const trimmedUrl = linkUrl.trim().slice(0, 250);

    if (nextEnabled && !trimmedMsg) {
      setStatusMsg({ kind: 'err', text: 'ব্যানার চালু রাখতে নোটিশ বার্তা লিখুন।' });
      return;
    }
    if (!isSafeBannerUrl(trimmedUrl)) {
      setStatusMsg({
        kind: 'err',
        text: 'সঠিক লিংক দিন (https://..., http://..., tel:... অথবা mailto:...)।',
      });
      return;
    }

    setSaving(true);
    try {
      const savedBanner = await saveBannerClient({
        enabled: nextEnabled,
        message: trimmedMsg,
        type,
        marquee,
        linkLabel: trimmedLabel,
        linkUrl: trimmedUrl,
      });
      setEnabled(nextEnabled);
      setMessage(trimmedMsg);
      onSaved(savedBanner);
      window.dispatchEvent(new Event('iz-banner-updated'));
      scheduleAutoCloudBackup();
      setStatusMsg({
        kind: 'ok',
        text: nextEnabled
          ? 'নোটিশ ব্যানার সেভ হয়েছে! এখন সবার স্ক্রিনের উপরে দেখা যাবে।'
          : 'নোটিশ ব্যানার বন্ধ করা হয়েছে।',
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'নোটিশ সেভ করা যায়নি।',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-bold text-slate-900">টপ ব্যানার ও নোটিশ সেটিংস</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            এখান থেকে যা সেট করবেন তা অ্যাপের একদম উপরে সব ইউজার দেখতে পাবে।
          </p>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 accent-green-600"
          />
          <span className="text-xs font-semibold text-slate-800">
            {enabled ? 'ব্যানার চালু আছে' : 'ব্যানার বন্ধ'}
          </span>
        </label>
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-slate-500">লাইভ প্রিভিউ:</div>
        {message.trim() ? (
          <NoticeBannerBar
            compact
            banner={{
              enabled,
              message: message.trim(),
              type,
              marquee,
              linkLabel,
              linkUrl,
            }}
          />
        ) : (
          <div className="border border-dashed border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-400">
            নিচে নোটিশ লিখলে এখানে প্রিভিউ দেখাবে...
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-medium text-slate-700">নোটিশ / ঘোষণা বার্তা</label>
          <span className="text-[11px] font-mono text-slate-400">{message.length}/300</span>
        </div>
        <textarea
          rows={3}
          maxLength={300}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="যেমন: আজ নতুন ফার্মার PVC কার্ড মেকার চালু হয়েছে! ৩০ দিনে মাত্র ₹৩০ প্ল্যানে সব টুল আনলক করতে কল করুন 9354304952"
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-y"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">ব্যানারের ধরন ও রঙ</label>
          <div className="grid grid-cols-2 gap-2">
            {(['info', 'success', 'warning', 'urgent'] as SiteBannerType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors ${
                  type === t
                    ? 'border-green-600 bg-green-50 text-green-950 font-semibold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {BANNER_STYLE_MAP[t].label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 h-fit">
          <input
            type="checkbox"
            checked={marquee}
            onChange={(e) => setMarquee(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-green-600"
          />
          <div>
            <div className="text-xs font-semibold text-slate-800">চলমান লেখা (Scrolling Notice)</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              চালু করলে নোটিশটি ডান থেকে বামে ধীরে ধীরে চলবে।
            </div>
          </div>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">বাটন লেখা (ঐচ্ছিক)</label>
          <input
            type="text"
            maxLength={40}
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="যেমন: কল করুন / বিস্তারিত"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">লিংক / ফোন URL (ঐচ্ছিক)</label>
          <input
            type="text"
            maxLength={250}
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder={`যেমন: tel:${CONTACT_PHONE} অথবা https://...`}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono text-xs"
          />
        </div>
      </div>

      {statusMsg && (
        <div
          className={`text-xs rounded-lg px-3 py-2 border ${
            statusMsg.kind === 'ok'
              ? 'text-green-900 bg-green-50 border-green-300'
              : 'text-red-700 bg-red-50 border-red-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
        <button
          type="button"
          disabled={saving}
          onClick={() => void saveBanner(false, message)}
          className="px-4 py-2 text-xs font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-50"
        >
          ব্যানার লুকিয়ে রাখুন
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void saveBanner(enabled, message)}
          className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
        >
          {saving ? 'সেভ হচ্ছে...' : 'নোটিশ সেভ ও প্রকাশ করুন'}
        </button>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'green' | 'amber' | 'red';
}) {
  const valClass =
    tone === 'green'
      ? 'text-green-800'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : 'text-slate-900';

  return (
    <div className="bg-white border border-green-200/80 rounded-xl p-4">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${valClass}`}>{value}</div>
    </div>
  );
}

function SubscriberFormModal({
  editing,
  onClose,
  onSaved,
}: {
  editing: SubscriberRecord | null;
  onClose: () => void;
  onSaved: (summary?: CreatedCustomerSummary) => Promise<void>;
}) {
  const today = todayIso();
  const [name, setName] = useState(editing?.name ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [email, setEmail] = useState(editing?.email ?? '');
  const [centerName, setCenterName] = useState(editing?.centerName ?? '');
  const [status, setStatus] = useState<SubscriptionStatus>(editing?.status ?? 'active');
  const [planDays, setPlanDays] = useState(editing?.planDays ?? PLAN_DAYS);
  const [amountPaid, setAmountPaid] = useState(editing?.amountPaid ?? PLAN_PRICE);
  const [startDate, setStartDate] = useState(editing?.startDate ?? today);
  const [expiryDate, setExpiryDate] = useState(editing?.expiryDate ?? addDaysIso(today, PLAN_DAYS));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(editing?.paymentMethod ?? 'PhonePe');
  const [paymentNote, setPaymentNote] = useState(editing?.paymentNote ?? '');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(() => isCloudAdminConnected());
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const connectGoogleInsideModal = async () => {
    setErr('');
    setConnectingGoogle(true);
    try {
      const u = await signInWithGoogle();
      if (!u.emailVerified || !isFirebaseAdminEmail(u.email)) {
        await logOutFirebase();
        setErr(`শুধুমাত্র অ্যাডমিন মালিক (${ADMIN_EMAIL}) কানেক্ট করতে পারবেন।`);
        return;
      }
      setCloudConnected(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Google সাইন ইন ব্যর্থ হয়েছে।');
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!name.trim()) {
      setErr('কাস্টমারের নাম দিন।');
      return;
    }
    if (!isValidPhoneNumber(phone)) {
      setErr('সঠিক মোবাইল নম্বর দিন (যেমন: 9876543210)।');
      return;
    }
    if (!isValidEmailAddress(email)) {
      setErr('সঠিক ইমেইল দিন বা খালি রাখুন।');
      return;
    }
    if ((!editing || loginPassword.length > 0) && loginPassword.length < 6) {
      setErr('কাস্টমার লগইন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    setSaving(true);
    try {
      const normalizedPhone = normalizePhoneDigits(phone);
      if (editing) {
        const res = await updateCustomerClient(editing.id, {
          name: name.trim().slice(0, 100),
          phone: normalizedPhone,
          email: email.trim().toLowerCase().slice(0, 120),
          centerName: centerName.trim().slice(0, 120),
          status,
          planDays: Math.max(1, Math.min(3650, Number(planDays))),
          amountPaid: Math.max(0, Math.min(100000, Number(amountPaid))),
          startDate,
          expiryDate,
          paymentMethod,
          paymentNote: paymentNote.trim().slice(0, 250),
          ...(loginPassword ? { newPassword: loginPassword } : {}),
        });
        await onSaved(
          loginPassword
            ? {
                name: name.trim(),
                phone: normalizedPhone,
                expiryDate,
                passwordChanged: true,
                cloudSynced: res.cloudSynced,
                cloudError: res.cloudError,
              }
            : undefined
        );
        scheduleAutoCloudBackup();
      } else {
        const res = await createCustomerClient({
          name: name.trim().slice(0, 100),
          phone: normalizedPhone,
          password: loginPassword,
          email: email.trim().toLowerCase().slice(0, 120),
          centerName: centerName.trim().slice(0, 120),
          status,
          planDays: Math.max(1, Math.min(3650, Number(planDays))),
          amountPaid: Math.max(0, Math.min(100000, Number(amountPaid))),
          startDate,
          expiryDate,
          paymentMethod,
          paymentNote: paymentNote.trim().slice(0, 250),
          recordedBy: 'ADMIN',
        });
        await onSaved({
          name: name.trim(),
          phone: normalizedPhone,
          expiryDate,
          cloudSynced: res.cloudSynced,
          cloudError: res.cloudError,
        });
        scheduleAutoCloudBackup();
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'সেভ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-green-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-900">
            {editing ? 'ইউজার তথ্য ও পাসওয়ার্ড আপডেট' : 'নতুন কাস্টমার আইডি ও পাসওয়ার্ড দিন'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-500 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>

        {!cloudConnected && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 text-xs rounded-xl px-3.5 py-3 space-y-2 leading-relaxed">
            <div>
              <strong>গুরুত্বপূর্ণ:</strong> Google ক্লাউড সিঙ্ক চালু না থাকলে অন্য মোবাইল/কম্পিউটার থেকে ইউজার লগইন করতে পারবে না।
            </div>
            <button
              type="button"
              disabled={connectingGoogle}
              onClick={() => void connectGoogleInsideModal()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg disabled:bg-slate-300"
            >
              <Cloud className="w-3.5 h-3.5" />
              {connectingGoogle ? 'কানেক্ট হচ্ছে...' : 'এখনই Google কানেক্ট করুন'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">কাস্টমারের নাম *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">মোবাইল নম্বর (Login ID) *</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono focus:border-green-600 outline-none" placeholder="9876543210" />
          </div>

          <div className="sm:col-span-2 bg-green-50 border border-green-200 rounded-xl p-3 space-y-1.5">
            <label className="block text-xs font-bold text-green-950">
              {editing ? 'নতুন পাসওয়ার্ড (বদলাতে চাইলে লিখুন)' : 'কাস্টমার লগইন পাসওয়ার্ড (৬+ অক্ষর) *'}
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required={!editing}
                minLength={editing ? undefined : 6}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full pl-3 pr-10 py-2 text-sm font-mono bg-white border border-green-300 rounded-lg focus:border-green-600 outline-none"
                placeholder={editing ? 'খালি রাখলে আগের পাসওয়ার্ড থাকবে' : 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড লিখুন'}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-green-900/80">
              পাসওয়ার্ড সার্ভারে এনক্রিপ্টেড (hashed) অবস্থায় সুরক্ষিত থাকে।
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">দোকান / সেন্টারের নাম</label>
            <input value={centerName} onChange={(e) => setCenterName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">ইমেইল (ঐচ্ছিক)</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="ঐচ্ছিক" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">স্ট্যাটাস</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as SubscriptionStatus)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              <option value="active">Active (সক্রিয়)</option>
              <option value="suspended">Deactive (নিষ্ক্রিয় / বন্ধ)</option>
              <option value="pending">Pending (অপেক্ষমাণ)</option>
              <option value="expired">Expired (মেয়াদ শেষ)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {['PhonePe', 'GPay', 'Paytm', 'UPI', 'Cash', 'Bank'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">দ্রুত প্ল্যান বাছাই করুন</label>
            <div className="grid grid-cols-3 gap-2">
              {SUBSCRIPTION_PLANS.map((p) => {
                const selected = planDays === p.days && amountPaid === p.price;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPlanDays(p.days);
                      setAmountPaid(p.price);
                      setExpiryDate(addDaysIso(startDate, p.days));
                    }}
                    className={`px-2 py-2 rounded-lg border text-center transition-colors ${
                      selected
                        ? 'bg-green-700 text-white border-green-700 font-bold'
                        : 'bg-green-50/50 text-slate-800 border-green-200 hover:bg-green-100 font-semibold'
                    }`}
                  >
                    <div className="text-xs font-mono">₹{p.price}</div>
                    <div className="text-[10px] opacity-90">{p.durationBn}</div>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">প্ল্যান দিন (30 / 180 / 365)</label>
            <input
              type="number"
              min={1}
              value={planDays}
              onChange={(e) => {
                const days = Number(e.target.value);
                setPlanDays(days);
                if (!editing && days >= 1) setExpiryDate(addDaysIso(startDate, days));
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">পেমেন্ট পরিমাণ (₹)</label>
            <input type="number" min={0} value={amountPaid} onChange={(e) => setAmountPaid(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">শুরুর তারিখ</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (!editing) setExpiryDate(addDaysIso(e.target.value, planDays));
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">মেয়াদ শেষের তারিখ</label>
            <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">পেমেন্ট নোট / রেফারেন্স</label>
          <input value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="যেমন: PhonePe Ref / Cash received" />
        </div>

        {err && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50">
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            {saving ? 'সেভ হচ্ছে...' : editing ? 'আপডেট করুন' : 'আইডি তৈরি ও চালু করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}

function AdminSecuritySettings({ onRestored }: { onRestored: () => void }) {
  const { user, changeAdminCredentials, authLoading } = useAuth();
  const [newId, setNewId] = useState(user?.id || 'INTERNETZONE');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (user?.id) setNewId(user.id);
  }, [user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanId = newId.trim().toUpperCase();
    if (cleanId.length < 2 || !/^[A-Z0-9_.-]+$/.test(cleanId)) {
      setErrorMsg('সঠিক অ্যাডমিন আইডি দিন (ইংরেজি অক্ষর, সংখ্যা, _ বা -)।');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('বর্তমান পাসওয়ার্ড দিন।');
      return;
    }
    if (newPassword) {
      if (newPassword.length < 6) {
        setErrorMsg('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('দুইবার দেওয়া নতুন পাসওয়ার্ড মিলছে না।');
        return;
      }
    }

    try {
      const updatedId = await changeAdminCredentials(currentPassword, cleanId, newPassword);
      setNewId(updatedId);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setSuccessMsg(
        newPassword
          ? `সফল হয়েছে! আপনার অ্যাডমিন আইডি (${updatedId}) ও পাসওয়ার্ড আপডেট করা হয়েছে।`
          : `সফল হয়েছে! আপনার অ্যাডমিন আইডি (${updatedId}) আপডেট করা হয়েছে।`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'পরিবর্তন সেভ করা যায়নি। বর্তমান পাসওয়ার্ড চেক করুন।'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
      <div className="bg-white border border-green-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-green-100 border border-green-300 text-green-800 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">অ্যাডমিন আইডি ও পাসওয়ার্ড পরিবর্তন</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              বর্তমান লগইন আইডি:{' '}
              <span className="font-mono font-semibold text-green-900">{user?.id || '—'}</span>
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              নতুন অ্যাডমিন আইডি
            </label>
            <input
              type="text"
              required
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="INTERNETZONE"
              className="w-full px-3 py-2.5 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              ইংরেজি বড় হাতের অক্ষর, সংখ্যা, _ বা - ব্যবহার করুন (যেমন: INTERNETZONE)।
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              বর্তমান পাসওয়ার্ড *
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="আপনার বর্তমান পাসওয়ার্ড লিখুন"
                className="w-full pl-3 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                নতুন পাসওয়ার্ড (৬+ অক্ষর)
              </label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={newPassword ? 6 : undefined}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="বদলাতে চাইলে লিখুন"
                  className="w-full pl-3 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                নতুন পাসওয়ার্ড নিশ্চিত করুন
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="একই পাসওয়ার্ড আবার লিখুন"
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            শুধু অ্যাডমিন আইডি বদলাতে চাইলে নতুন পাসওয়ার্ড ঘরগুলো খালি রেখে সেভ করুন। সব পাসওয়ার্ড এনক্রিপ্টেড (hashed) অবস্থায় সুরক্ষিত থাকে।
          </p>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="text-xs text-green-900 bg-green-50 border border-green-300 rounded-lg px-3 py-2 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={authLoading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              {authLoading ? 'সেভ হচ্ছে...' : 'আইডি / পাসওয়ার্ড সেভ করুন'}
            </button>
          </div>
        </form>
      </div>

      <CloudBackupVaultCard onRestored={onRestored} />
    </div>
  );
}

function CloudBackupVaultCard({ onRestored }: { onRestored: () => void }) {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [summary, setSummary] = useState<CloudVaultSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFbUser(u);
    });
    return unsub;
  }, []);

  const isVerifiedOwner = Boolean(fbUser?.emailVerified && isFirebaseAdminEmail(fbUser.email));

  const refreshCloudSummary = useCallback(async () => {
    if (!isVerifiedOwner) {
      setSummary(null);
      return;
    }
    try {
      const s = await getCloudSummary();
      setSummary(s);
    } catch {
      // ignore transient summary read error
    }
  }, [isVerifiedOwner]);

  useEffect(() => {
    void refreshCloudSummary();
  }, [refreshCloudSummary]);

  const connectGoogle = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const u = await signInWithGoogle();
      if (!u.emailVerified || !isFirebaseAdminEmail(u.email)) {
        await logOutFirebase();
        setMsg({ kind: 'err', text: `শুধুমাত্র অ্যাডমিন মালিক (${ADMIN_EMAIL}) কানেক্ট করতে পারবেন।` });
        return;
      }
      setFbUser(u);
      const s = await getCloudSummary();
      setSummary(s);
      setMsg({ kind: 'ok', text: 'Google ক্লাউড সিঙ্ক চালু হয়েছে! এখন সব পরিবর্তন স্থায়ীভাবে সেভ থাকবে।' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Google সাইন ইন ব্যর্থ হয়েছে।' });
    } finally {
      setBusy(false);
    }
  };

  const backupNow = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const snapshot = exportLocalSnapshot();
      const s = await backupSnapshotToFirestore(snapshot);
      setSummary(s);
      setMsg({
        kind: 'ok',
        text: `ক্লাউড ব্যাকআপ সফল! (${s.subscribersCount} জন ইউজার, ${s.paymentsCount}টি পেমেন্ট ও অ্যাডমিন পাসওয়ার্ড সেভ হয়েছে)`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'ক্লাউড ব্যাকআপ ব্যর্থ হয়েছে।' });
    } finally {
      setBusy(false);
    }
  };

  const restoreFromCloud = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const snapshot = await loadSnapshotFromFirestore();
      const summary = importLocalSnapshot(snapshot, 'merge');
      onRestored();
      setMsg({
        kind: 'ok',
        text: `ক্লাউড থেকে সফলভাবে ফেরত আনা হয়েছে! (মোট ${summary.subscribersCount} জন ইউজার, ${summary.paymentsCount}টি পেমেন্ট${summary.restoredAdminCred ? ' ও অ্যাডমিন পাসওয়ার্ড' : ''})`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'ক্লাউড থেকে রিস্টোর ব্যর্থ হয়েছে।' });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJson = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const snapshot = exportLocalSnapshot();
      downloadBackupJson(snapshot);
      setMsg({ kind: 'ok', text: 'ব্যাকআপ JSON ফাইল ডাউনলোড হয়েছে।' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'ফাইল ডাউনলোড ব্যর্থ হয়েছে।' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const text = await file.text();
      const snapshot = JSON.parse(text) as StoreSnapshot;
      const summary = importLocalSnapshot(snapshot, 'merge');
      onRestored();
      setMsg({
        kind: 'ok',
        text: `ফাইল থেকে রিস্টোর সফল! (${summary.subscribersCount} জন ইউজার, ${summary.paymentsCount}টি পেমেন্ট)`,
      });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'সঠিক ব্যাকআপ JSON ফাইল দিন।' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-green-200 rounded-2xl p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-green-100 border border-green-300 text-green-800 flex items-center justify-center shrink-0">
            {isVerifiedOwner ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">স্থায়ী ক্লাউড ডেটাবেস ব্যাকআপ</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              অ্যাপ আপডেট বা রিস্টার্ট হলেও অ্যাডমিন পাসওয়ার্ড ও সব ইউজার ডেটা সুরক্ষিত থাকবে।
            </p>
          </div>
        </div>
      </div>

      {!isVerifiedOwner ? (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 space-y-3">
          <p className="text-xs text-green-950 leading-relaxed">
            অ্যাডমিন পাসওয়ার্ড, ইউজার তালিকা, পেমেন্ট ও নোটিশ স্থায়ীভাবে <strong>Firebase Firestore</strong>-এ সেভ রাখতে আপনার ভেরিফায়েড Google অ্যাকাউন্ট দিয়ে একবার কানেক্ট করুন।
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void connectGoogle()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            <Cloud className="w-4 h-4" />
            {busy ? 'কানেক্ট হচ্ছে...' : 'Google ক্লাউড সিঙ্ক চালু করুন'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-xl px-3.5 py-2.5 text-xs">
            <span className="text-green-950 font-semibold">
              কানেক্টেড: <span className="font-mono">{fbUser?.email}</span>
            </span>
            <button
              type="button"
              onClick={() => void logOutFirebase()}
              className="text-green-800 hover:underline font-medium"
            >
              ডিসকানেক্ট
            </button>
          </div>

          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="border border-slate-200 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-500">ক্লাউড ইউজার</div>
                <div className="text-lg font-bold font-mono text-green-800">{summary.subscribersCount}</div>
              </div>
              <div className="border border-slate-200 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-500">পেমেন্ট</div>
                <div className="text-lg font-bold font-mono text-green-800">{summary.paymentsCount}</div>
              </div>
              <div className="border border-slate-200 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-500">কাজের লগ</div>
                <div className="text-lg font-bold font-mono text-green-800">{summary.workLogsCount}</div>
              </div>
              <div className="border border-slate-200 rounded-xl p-2.5">
                <div className="text-[11px] text-slate-500">পাসওয়ার্ড</div>
                <div className="text-xs font-bold text-green-800 mt-1.5">
                  {summary.hasAdminCred ? 'সেভ আছে' : 'নেই'}
                </div>
              </div>
            </div>
          )}

          {summary?.lastBackupAt && (
            <p className="text-[11px] text-slate-500">
              শেষ ব্যাকআপ: <span className="font-mono">{new Date(summary.lastBackupAt).toLocaleString('en-IN')}</span>
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void backupNow()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Cloud className="w-4 h-4" />
              {busy ? 'কাজ চলছে...' : 'এখনই ক্লাউডে সেভ করুন'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void restoreFromCloud()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white text-green-900 border border-green-300 rounded-lg hover:bg-green-50 disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              ক্লাউড থেকে ফেরত আনুন
            </button>
          </div>
        </div>
      )}

      <div className="pt-4 border-t border-slate-100 space-y-2.5">
        <div className="text-xs font-semibold text-slate-700">অতিরিক্ত ফাইল ব্যাকআপ (অফলাইন)</div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDownloadJson()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            ব্যাকআপ ফাইল ডাউনলোড
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            ফাইল থেকে রিস্টোর
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleUploadJson(e)}
            />
          </label>
        </div>
      </div>

      {msg && (
        <div
          className={`text-xs rounded-lg px-3 py-2 border ${
            msg.kind === 'ok'
              ? 'bg-green-50 border-green-300 text-green-900'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}
    </div>
  );
}
