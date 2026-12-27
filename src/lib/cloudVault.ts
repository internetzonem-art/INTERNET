import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { apiRequest } from './api';
import {
  HomeAdBanner,
  PaymentLedgerRecord,
  SiteBannerConfig,
  SubscriberRecord,
  SubscriptionRequestRecord,
  WorkLogRecord,
} from './types';

export interface StoredAdminCredential {
  id: string;
  salt: string;
  hash: string;
  updatedAt: string;
}

export interface StoredSubscriberSnapshot extends SubscriberRecord {
  passwordSalt?: string;
  passwordHash?: string;
}

export interface StoreSnapshot {
  version: number;
  exportedAt: string;
  adminCred: StoredAdminCredential | null;
  subscribers: StoredSubscriberSnapshot[];
  requests: SubscriptionRequestRecord[];
  payments: PaymentLedgerRecord[];
  workLogs: WorkLogRecord[];
  banner: SiteBannerConfig | null;
  adBanners: HomeAdBanner[];
  customPortals: unknown[] | null;
  customForms: unknown[] | null;
  customGuides: unknown[] | null;
}

export interface CloudVaultSummary {
  hasAdminCred: boolean;
  adminId: string | null;
  subscribersCount: number;
  requestsCount: number;
  paymentsCount: number;
  workLogsCount: number;
  adBannersCount: number;
  lastBackupAt: string | null;
}

const VAULT_DOC_ADMIN = 'adminCred';
const VAULT_DOC_SETTINGS = 'siteSettings';
const VAULT_DOC_META = 'meta';
const COL_SUBSCRIBERS = 'vaultSubscribers';
const COL_REQUESTS = 'vaultRequests';
const COL_PAYMENTS = 'vaultPayments';
const COL_WORK_LOGS = 'vaultWorkLogs';
const COL_AD_BANNERS = 'vaultAdBanners';
const COL_APP_VAULT = 'appVault';

const MAX_SUBSCRIBERS = 500;
const MAX_REQUESTS = 500;
const MAX_PAYMENTS = 1000;
const MAX_WORK_LOGS = 500;
const MAX_AD_BANNERS = 20;

export function isFirebaseAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export function isCurrentUserVerifiedAdmin(): boolean {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  return isFirebaseAdminEmail(user.email);
}

/**
 * Verifies whether the currently signed-in Google user is an authorized Firestore admin
 * (either the bootstrapped owner email or present in /admins/{uid}).
 */
export async function checkIsCloudAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (isFirebaseAdminEmail(user.email)) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function sanitizeForFirestore<T>(value: T): T {
  // Strip undefined properties recursively (Firestore rejects undefined values)
  return JSON.parse(JSON.stringify(value)) as T;
}

function safeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

export async function getCloudSummary(): Promise<CloudVaultSummary> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('প্রথমে অ্যাডমিন Google অ্যাকাউন্টে সাইন ইন করুন।');
  }

  let hasAdminCred = false;
  let adminId: string | null = null;
  let lastBackupAt: string | null = null;

  try {
    const adminSnap = await getDoc(doc(db, COL_APP_VAULT, VAULT_DOC_ADMIN));
    if (adminSnap.exists()) {
      const data = adminSnap.data();
      hasAdminCred = typeof data.hash === 'string' && typeof data.salt === 'string';
      adminId = typeof data.id === 'string' ? data.id : null;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${COL_APP_VAULT}/${VAULT_DOC_ADMIN}`);
  }

  try {
    const metaSnap = await getDoc(doc(db, COL_APP_VAULT, VAULT_DOC_META));
    if (metaSnap.exists()) {
      const data = metaSnap.data();
      if (typeof data.lastBackupAt === 'string') {
        lastBackupAt = data.lastBackupAt;
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${COL_APP_VAULT}/${VAULT_DOC_META}`);
  }

  let subscribersCount = 0;
  let requestsCount = 0;
  let paymentsCount = 0;
  let workLogsCount = 0;
  let adBannersCount = 0;

  try {
    const s = await getDocs(query(collection(db, COL_SUBSCRIBERS), limit(MAX_SUBSCRIBERS)));
    subscribersCount = s.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_SUBSCRIBERS);
  }
  try {
    const s = await getDocs(query(collection(db, COL_REQUESTS), limit(MAX_REQUESTS)));
    requestsCount = s.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_REQUESTS);
  }
  try {
    const s = await getDocs(query(collection(db, COL_PAYMENTS), limit(MAX_PAYMENTS)));
    paymentsCount = s.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_PAYMENTS);
  }
  try {
    const s = await getDocs(query(collection(db, COL_WORK_LOGS), limit(MAX_WORK_LOGS)));
    workLogsCount = s.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_WORK_LOGS);
  }
  try {
    const s = await getDocs(query(collection(db, COL_AD_BANNERS), limit(MAX_AD_BANNERS)));
    adBannersCount = s.size;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_AD_BANNERS);
  }

  return {
    hasAdminCred,
    adminId,
    subscribersCount,
    requestsCount,
    paymentsCount,
    workLogsCount,
    adBannersCount,
    lastBackupAt,
  };
}

async function commitInChunks(
  operations: Array<{ col: string; id: string; data: Record<string, unknown> }>
): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const slice = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of slice) {
      batch.set(doc(db, op.col, op.id), op.data, { merge: true });
    }
    try {
      await batch.commit();
    } catch (err) {
      const samplePath = slice[0] ? `${slice[0].col}/${slice[0].id}` : 'batch';
      handleFirestoreError(err, OperationType.WRITE, samplePath);
    }
  }
}

/**
 * Safely backs up the entire hashed server snapshot into Firestore.
 * Uses additive per-doc merges so existing cloud records are never silently wiped.
 */
export async function backupSnapshotToFirestore(snapshot: StoreSnapshot): Promise<CloudVaultSummary> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('প্রথমে অ্যাডমিন Google অ্যাকাউন্টে সাইন ইন করুন।');
  }

  const nowIso = new Date().toISOString();

  // 1. Admin credentials (hashed only — zero plaintext password)
  if (snapshot.adminCred && snapshot.adminCred.id && snapshot.adminCred.salt && snapshot.adminCred.hash) {
    const path = `${COL_APP_VAULT}/${VAULT_DOC_ADMIN}`;
    try {
      await setDoc(
        doc(db, COL_APP_VAULT, VAULT_DOC_ADMIN),
        {
          id: snapshot.adminCred.id,
          salt: snapshot.adminCred.salt,
          hash: snapshot.adminCred.hash,
          updatedAt: snapshot.adminCred.updatedAt || nowIso,
          syncedBy: user.uid,
          syncedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  // 2. Site settings (banner, portals, forms, guides)
  const settingsPath = `${COL_APP_VAULT}/${VAULT_DOC_SETTINGS}`;
  try {
    await setDoc(
      doc(db, COL_APP_VAULT, VAULT_DOC_SETTINGS),
      sanitizeForFirestore({
        banner: snapshot.banner ?? null,
        customPortals: snapshot.customPortals ?? null,
        customForms: snapshot.customForms ?? null,
        customGuides: snapshot.customGuides ?? null,
        updatedAt: nowIso,
        syncedBy: user.uid,
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, settingsPath);
  }

  // 3. Collection records (chunked batches)
  const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];

  for (const sub of snapshot.subscribers.slice(0, MAX_SUBSCRIBERS)) {
    const id = safeDocId(sub.id, 'sub');
    ops.push({
      col: COL_SUBSCRIBERS,
      id,
      data: sanitizeForFirestore({ ...sub, id, syncedBy: user.uid }),
    });
  }

  for (const req of snapshot.requests.slice(0, MAX_REQUESTS)) {
    const id = safeDocId(req.id, 'req');
    ops.push({
      col: COL_REQUESTS,
      id,
      data: sanitizeForFirestore({ ...req, id, syncedBy: user.uid }),
    });
  }

  for (const pay of snapshot.payments.slice(0, MAX_PAYMENTS)) {
    const id = safeDocId(pay.id, 'pay');
    const subscriberId = safeDocId(pay.subscriberId, 'sub');
    ops.push({
      col: COL_PAYMENTS,
      id,
      data: sanitizeForFirestore({ ...pay, id, subscriberId, syncedBy: user.uid }),
    });
  }

  for (const log of snapshot.workLogs.slice(0, MAX_WORK_LOGS)) {
    const id = safeDocId(log.id, 'wrk');
    const subscriberId = safeDocId(log.subscriberId, 'sub');
    ops.push({
      col: COL_WORK_LOGS,
      id,
      data: sanitizeForFirestore({ ...log, id, subscriberId, syncedBy: user.uid }),
    });
  }

  for (const ad of snapshot.adBanners.slice(0, MAX_AD_BANNERS)) {
    const id = safeDocId(ad.id, 'ad');
    ops.push({
      col: COL_AD_BANNERS,
      id,
      data: sanitizeForFirestore({ ...ad, id, syncedBy: user.uid }),
    });
  }

  if (ops.length > 0) {
    await commitInChunks(ops);
  }

  // 4. Meta doc with summary timestamp
  const metaPath = `${COL_APP_VAULT}/${VAULT_DOC_META}`;
  try {
    await setDoc(
      doc(db, COL_APP_VAULT, VAULT_DOC_META),
      {
        lastBackupAt: nowIso,
        subscribersCount: snapshot.subscribers.length,
        requestsCount: snapshot.requests.length,
        paymentsCount: snapshot.payments.length,
        workLogsCount: Math.min(snapshot.workLogs.length, MAX_WORK_LOGS),
        adBannersCount: snapshot.adBanners.length,
        hasAdminCred: Boolean(snapshot.adminCred),
        syncedBy: user.uid,
        syncedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, metaPath);
  }

  return {
    hasAdminCred: Boolean(snapshot.adminCred),
    adminId: snapshot.adminCred?.id ?? null,
    subscribersCount: snapshot.subscribers.length,
    requestsCount: snapshot.requests.length,
    paymentsCount: snapshot.payments.length,
    workLogsCount: Math.min(snapshot.workLogs.length, MAX_WORK_LOGS),
    adBannersCount: snapshot.adBanners.length,
    lastBackupAt: nowIso,
  };
}

export async function deleteCloudSubscriber(subscriberId: string): Promise<void> {
  if (!isCurrentUserVerifiedAdmin()) return;
  const id = safeDocId(subscriberId, 'sub');
  const path = `${COL_SUBSCRIBERS}/${id}`;
  try {
    await deleteDoc(doc(db, COL_SUBSCRIBERS, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadSnapshotFromFirestore(): Promise<StoreSnapshot> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('প্রথমে অ্যাডমিন Google অ্যাকাউন্টে সাইন ইন করুন।');
  }

  let adminCred: StoredAdminCredential | null = null;
  try {
    const snap = await getDoc(doc(db, COL_APP_VAULT, VAULT_DOC_ADMIN));
    if (snap.exists()) {
      const d = snap.data();
      if (typeof d.id === 'string' && typeof d.salt === 'string' && typeof d.hash === 'string') {
        adminCred = {
          id: d.id,
          salt: d.salt,
          hash: d.hash,
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${COL_APP_VAULT}/${VAULT_DOC_ADMIN}`);
  }

  let banner: SiteBannerConfig | null = null;
  let customPortals: unknown[] | null = null;
  let customForms: unknown[] | null = null;
  let customGuides: unknown[] | null = null;

  try {
    const snap = await getDoc(doc(db, COL_APP_VAULT, VAULT_DOC_SETTINGS));
    if (snap.exists()) {
      const d = snap.data();
      banner = (d.banner as SiteBannerConfig | null) ?? null;
      customPortals = Array.isArray(d.customPortals) ? d.customPortals : null;
      customForms = Array.isArray(d.customForms) ? d.customForms : null;
      customGuides = Array.isArray(d.customGuides) ? d.customGuides : null;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${COL_APP_VAULT}/${VAULT_DOC_SETTINGS}`);
  }

  const stripSyncMeta = <T extends Record<string, unknown>>(obj: T): T => {
    const { syncedBy: _sb, syncedAt: _sa, ...rest } = obj;
    return rest as T;
  };

  let subscribers: StoredSubscriberSnapshot[] = [];
  try {
    const snap = await getDocs(query(collection(db, COL_SUBSCRIBERS), limit(MAX_SUBSCRIBERS)));
    subscribers = snap.docs.map((d) =>
      stripSyncMeta({ ...(d.data() as StoredSubscriberSnapshot), id: d.data().id || d.id })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_SUBSCRIBERS);
  }

  let requests: SubscriptionRequestRecord[] = [];
  try {
    const snap = await getDocs(query(collection(db, COL_REQUESTS), limit(MAX_REQUESTS)));
    requests = snap.docs.map((d) =>
      stripSyncMeta({ ...(d.data() as SubscriptionRequestRecord), id: d.data().id || d.id })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_REQUESTS);
  }

  let payments: PaymentLedgerRecord[] = [];
  try {
    const snap = await getDocs(query(collection(db, COL_PAYMENTS), limit(MAX_PAYMENTS)));
    payments = snap.docs.map((d) =>
      stripSyncMeta({ ...(d.data() as PaymentLedgerRecord), id: d.data().id || d.id })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_PAYMENTS);
  }

  let workLogs: WorkLogRecord[] = [];
  try {
    const snap = await getDocs(query(collection(db, COL_WORK_LOGS), limit(MAX_WORK_LOGS)));
    workLogs = snap.docs.map((d) =>
      stripSyncMeta({ ...(d.data() as WorkLogRecord), id: d.data().id || d.id })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_WORK_LOGS);
  }

  let adBanners: HomeAdBanner[] = [];
  try {
    const snap = await getDocs(query(collection(db, COL_AD_BANNERS), limit(MAX_AD_BANNERS)));
    adBanners = snap.docs.map((d) =>
      stripSyncMeta({ ...(d.data() as HomeAdBanner), id: d.data().id || d.id })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, COL_AD_BANNERS);
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    adminCred,
    subscribers,
    requests,
    payments,
    workLogs,
    banner,
    adBanners,
    customPortals,
    customForms,
    customGuides,
  };
}

let autoSyncTimer: number | null = null;

/**
 * Quietly pushes the latest hashed server snapshot to Firestore shortly after an admin mutation,
 * ONLY if the admin is currently signed in with verified Google Cloud Sync.
 */
export function scheduleAutoCloudBackup(): void {
  if (typeof window === 'undefined') return;
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  if (!isFirebaseAdminEmail(auth.currentUser.email)) return;

  if (autoSyncTimer !== null) {
    window.clearTimeout(autoSyncTimer);
  }
  autoSyncTimer = window.setTimeout(async () => {
    autoSyncTimer = null;
    try {
      const snapshot = await apiRequest<StoreSnapshot>('/api/admin/export-snapshot');
      await backupSnapshotToFirestore(snapshot);
    } catch (err) {
      console.warn('Auto cloud backup skipped:', err instanceof Error ? err.message : err);
    }
  }, 900);
}

/**
 * Downloads a local JSON backup file as an extra offline safety net.
 */
export function downloadBackupJson(snapshot: StoreSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `internetzone-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
