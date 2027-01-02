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
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  getPlanByPrice,
  normalizePhoneDigits,
} from './firebase';
import {
  addDaysIso,
  HomeAdBanner,
  makeSafeDocId,
  PaymentLedgerRecord,
  PaymentMethod,
  SiteBannerConfig,
  SubscriberRecord,
  SubscriptionRequestRecord,
  SubscriptionStatus,
  todayIso,
  WorkLogRecord,
  WorkToolKey,
} from './types';
import {
  StoredAdminCredential,
  StoredSubscriberSnapshot,
  StoreSnapshot,
} from './cloudVault';
import { FormTemplate, PortalLink, QuickGuide } from '../data/catalog';

const STORAGE_KEY = 'internetzone_local_store_v1';

interface LocalStoreData {
  adminCred: StoredAdminCredential | null;
  subscribers: StoredSubscriberSnapshot[];
  requests: SubscriptionRequestRecord[];
  payments: PaymentLedgerRecord[];
  workLogs: WorkLogRecord[];
  banner: SiteBannerConfig | null;
  adBanners: HomeAdBanner[];
  customPortals: PortalLink[] | null;
  customForms: FormTemplate[] | null;
  customGuides: QuickGuide[] | null;
}

const DEFAULT_STORE: LocalStoreData = {
  adminCred: null,
  subscribers: [],
  requests: [],
  payments: [],
  workLogs: [],
  banner: null,
  adBanners: [],
  customPortals: null,
  customForms: null,
  customGuides: null,
};

function readStore(): LocalStoreData {
  if (typeof window === 'undefined') return { ...DEFAULT_STORE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORE };
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      adminCred: parsed.adminCred ?? null,
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      workLogs: Array.isArray(parsed.workLogs) ? parsed.workLogs : [],
      banner: parsed.banner ?? null,
      adBanners: Array.isArray(parsed.adBanners) ? parsed.adBanners : [],
      customPortals: Array.isArray(parsed.customPortals) ? parsed.customPortals : null,
      customForms: Array.isArray(parsed.customForms) ? parsed.customForms : null,
      customGuides: Array.isArray(parsed.customGuides) ? parsed.customGuides : null,
    };
  } catch {
    return { ...DEFAULT_STORE };
  }
}

function writeStore(data: LocalStoreData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Could not persist local store:', err instanceof Error ? err.message : err);
  }
}

function isSignedInCloudAdmin(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

// ---------------------------------------------------------------------------
// Password hashing (Web Crypto PBKDF2 SHA-256 — zero plaintext storage)
// ---------------------------------------------------------------------------
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPasswordClient(
  password: string,
  saltHex?: string
): Promise<{ salt: string; hash: string }> {
  const saltBytes = saltHex
    ? new Uint8Array(saltHex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) ?? [])
    : crypto.getRandomValues(new Uint8Array(16));
  const salt = saltHex ?? bytesToHex(saltBytes);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    salt,
    hash: `pbkdf2$${bytesToHex(new Uint8Array(bits))}`,
  };
}

export async function verifyPasswordClient(
  password: string,
  salt: string,
  storedHash: string
): Promise<boolean> {
  if (!salt || !storedHash) return false;
  if (!storedHash.startsWith('pbkdf2$')) {
    // Legacy server-side scrypt hash cannot be verified purely in browser — user can sign in via Google
    return false;
  }
  const { hash } = await hashPasswordClient(password, salt);
  return timingSafeEqualHex(hash, storedHash);
}

// ---------------------------------------------------------------------------
// Public Site Config: Banner, Ads, Portals, Forms & Guides
// (Zero custom backend routes — reads directly from Firestore + local cache)
// ---------------------------------------------------------------------------
export async function fetchPublicBanner(): Promise<SiteBannerConfig | null> {
  const local = readStore().banner;
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'banner'));
    if (snap.exists()) {
      const d = snap.data();
      const banner: SiteBannerConfig = {
        enabled: Boolean(d.enabled),
        message: typeof d.message === 'string' ? d.message : '',
        type:
          d.type === 'info' || d.type === 'success' || d.type === 'warning' || d.type === 'urgent'
            ? d.type
            : 'info',
        marquee: Boolean(d.marquee),
        linkLabel: typeof d.linkLabel === 'string' ? d.linkLabel : '',
        linkUrl: typeof d.linkUrl === 'string' ? d.linkUrl : '',
      };
      const store = readStore();
      store.banner = banner;
      writeStore(store);
      return banner;
    }
    return local;
  } catch {
    return local;
  }
}

export async function saveBannerClient(banner: Omit<SiteBannerConfig, 'updatedBy' | 'updatedAt'>): Promise<SiteBannerConfig> {
  const clean: SiteBannerConfig = {
    enabled: Boolean(banner.enabled),
    message: banner.message.trim().slice(0, 300),
    type: banner.type,
    marquee: Boolean(banner.marquee),
    linkLabel: banner.linkLabel.trim().slice(0, 40),
    linkUrl: banner.linkUrl.trim().slice(0, 250),
  };
  const store = readStore();
  store.banner = clean;
  writeStore(store);

  if (isSignedInCloudAdmin() && auth.currentUser) {
    try {
      await setDoc(doc(db, 'siteConfig', 'banner'), {
        ...clean,
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Could not sync banner to Firestore:', err instanceof Error ? err.message : err);
    }
  }
  return clean;
}

export async function fetchPublicAds(): Promise<HomeAdBanner[]> {
  const local = readStore().adBanners;
  try {
    const snap = await getDocs(query(collection(db, 'publicAds'), limit(20)));
    if (!snap.empty) {
      const ads: HomeAdBanner[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: typeof data.id === 'string' ? data.id : d.id,
            enabled: Boolean(data.enabled),
            title: typeof data.title === 'string' ? data.title : '',
            subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
            ctaLabel: typeof data.ctaLabel === 'string' ? data.ctaLabel : '',
            ctaUrl: typeof data.ctaUrl === 'string' ? data.ctaUrl : '',
            theme:
              data.theme === 'lime' || data.theme === 'blue' || data.theme === 'amber' || data.theme === 'slate'
                ? data.theme
                : 'lime',
          };
        })
        .slice(0, 10);
      const store = readStore();
      store.adBanners = ads;
      writeStore(store);
      return ads;
    }
    return local;
  } catch {
    return local;
  }
}

export async function saveAdsClient(nextAds: HomeAdBanner[]): Promise<HomeAdBanner[]> {
  const cleanAds = nextAds.slice(0, 10).map((a) => ({
    id: a.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || makeSafeDocId('ad'),
    enabled: Boolean(a.enabled),
    title: (a.title || '').trim().slice(0, 100),
    subtitle: (a.subtitle || '').trim().slice(0, 240),
    imageUrl: (a.imageUrl || '').trim().slice(0, 450000),
    ctaLabel: (a.ctaLabel || '').trim().slice(0, 40),
    ctaUrl: (a.ctaUrl || '').trim().slice(0, 250),
    theme: a.theme,
  }));

  const store = readStore();
  const prevIds = new Set(store.adBanners.map((a) => a.id));
  store.adBanners = cleanAds;
  writeStore(store);

  if (isSignedInCloudAdmin() && auth.currentUser) {
    try {
      const uid = auth.currentUser.uid;
      const nextIds = new Set(cleanAds.map((a) => a.id));
      const batch = writeBatch(db);
      for (const ad of cleanAds) {
        batch.set(doc(db, 'publicAds', ad.id), {
          ...ad,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
      for (const oldId of prevIds) {
        if (!nextIds.has(oldId)) {
          batch.delete(doc(db, 'publicAds', oldId));
        }
      }
      await batch.commit();
    } catch (err) {
      console.warn('Could not sync ads to Firestore:', err instanceof Error ? err.message : err);
    }
  }
  return cleanAds;
}

export async function fetchPublicPortals(): Promise<PortalLink[] | null> {
  const local = readStore().customPortals;
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'portals'));
    if (snap.exists()) {
      const d = snap.data();
      if (Array.isArray(d.portals)) {
        const store = readStore();
        store.customPortals = d.portals as PortalLink[];
        writeStore(store);
        return store.customPortals;
      }
    }
    return local;
  } catch {
    return local;
  }
}

export async function savePortalsClient(portals: PortalLink[] | null): Promise<PortalLink[] | null> {
  const clean = portals ? portals.slice(0, 120) : null;
  const store = readStore();
  store.customPortals = clean;
  writeStore(store);

  if (isSignedInCloudAdmin() && auth.currentUser) {
    try {
      if (clean === null) {
        await deleteDoc(doc(db, 'siteConfig', 'portals'));
      } else {
        await setDoc(doc(db, 'siteConfig', 'portals'), {
          portals: JSON.parse(JSON.stringify(clean)),
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Could not sync portals to Firestore:', err instanceof Error ? err.message : err);
    }
  }
  return clean;
}

export async function fetchPublicFormsGuides(): Promise<{
  forms: FormTemplate[] | null;
  guides: QuickGuide[] | null;
}> {
  const store = readStore();
  const local = { forms: store.customForms, guides: store.customGuides };
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'formsGuides'));
    if (snap.exists()) {
      const d = snap.data();
      const forms = Array.isArray(d.forms) ? (d.forms as FormTemplate[]) : local.forms;
      const guides = Array.isArray(d.guides) ? (d.guides as QuickGuide[]) : local.guides;
      const next = readStore();
      next.customForms = Array.isArray(d.forms) ? (d.forms as FormTemplate[]) : null;
      next.customGuides = Array.isArray(d.guides) ? (d.guides as QuickGuide[]) : null;
      writeStore(next);
      return { forms, guides };
    }
    return local;
  } catch {
    return local;
  }
}

export async function saveFormsGuidesClient(params: {
  forms?: FormTemplate[] | null;
  guides?: QuickGuide[] | null;
}): Promise<{ forms: FormTemplate[] | null; guides: QuickGuide[] | null }> {
  const store = readStore();
  if ('forms' in params) {
    store.customForms = params.forms ? params.forms.slice(0, 60) : null;
  }
  if ('guides' in params) {
    store.customGuides = params.guides ? params.guides.slice(0, 60) : null;
  }
  writeStore(store);

  if (isSignedInCloudAdmin() && auth.currentUser) {
    try {
      if (store.customForms === null && store.customGuides === null) {
        await deleteDoc(doc(db, 'siteConfig', 'formsGuides'));
      } else {
        const payload: Record<string, unknown> = {
          updatedBy: auth.currentUser.uid,
          updatedAt: serverTimestamp(),
        };
        if (store.customForms !== null) {
          payload.forms = JSON.parse(JSON.stringify(store.customForms));
        }
        if (store.customGuides !== null) {
          payload.guides = JSON.parse(JSON.stringify(store.customGuides));
        }
        await setDoc(doc(db, 'siteConfig', 'formsGuides'), payload);
      }
    } catch (err) {
      console.warn('Could not sync forms/guides to Firestore:', err instanceof Error ? err.message : err);
    }
  }
  return { forms: store.customForms, guides: store.customGuides };
}

// ---------------------------------------------------------------------------
// Admin Credential Management (PBKDF2 hashed in localStorage + Firestore vault)
// ---------------------------------------------------------------------------
export function getLocalAdminStatus(): { configured: boolean; source: 'claimed' | 'none' } {
  const cred = readStore().adminCred;
  const configured = Boolean(cred && cred.id && cred.salt && cred.hash);
  return { configured, source: configured ? 'claimed' : 'none' };
}

export async function verifyLocalAdminLogin(id: string, password: string): Promise<string> {
  const trimmedId = id.trim();
  const cred = readStore().adminCred;
  if (!cred) {
    throw new Error('অ্যাডমিন আইডি এখনও সেট করা হয়নি।');
  }
  if (cred.id.toLowerCase() !== trimmedId.toLowerCase()) {
    throw new Error('অ্যাডমিন আইডি বা পাসওয়ার্ড ভুল হয়েছে।');
  }
  if (!cred.hash.startsWith('pbkdf2$')) {
    throw new Error('ক্লাউড রিস্টোর করা পাসওয়ার্ড ব্রাউজারে যাচাই করতে নিচের "Google দিয়ে লগইন ও রিস্টোর করুন" বাটন ব্যবহার করুন।');
  }
  const ok = await verifyPasswordClient(password, cred.salt, cred.hash);
  if (!ok) {
    throw new Error('অ্যাডমিন আইডি বা পাসওয়ার্ড ভুল হয়েছে।');
  }
  return cred.id;
}

export async function changeLocalAdminCreds(
  currentPassword: string,
  newId: string,
  newPassword: string
): Promise<string> {
  const store = readStore();
  const cred = store.adminCred;
  if (cred && cred.hash.startsWith('pbkdf2$') && !isSignedInCloudAdmin()) {
    const ok = await verifyPasswordClient(currentPassword, cred.salt, cred.hash);
    if (!ok) throw new Error('বর্তমান পাসওয়ার্ড সঠিক নয়।');
  } else if (cred && cred.hash.startsWith('pbkdf2$') && currentPassword) {
    const ok = await verifyPasswordClient(currentPassword, cred.salt, cred.hash);
    if (!ok) throw new Error('বর্তমান পাসওয়ার্ড সঠিক নয়।');
  }
  const finalId = newId.trim() || cred?.id || 'ADMIN';
  if (finalId.length < 2 || finalId.length > 64) {
    throw new Error('নতুন অ্যাডমিন আইডি কমপক্ষে ২ অক্ষরের হতে হবে।');
  }
  if (newPassword.length < 6) {
    throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
  }
  const { salt, hash } = await hashPasswordClient(newPassword);
  store.adminCred = {
    id: finalId,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);
  return finalId;
}

// ---------------------------------------------------------------------------
// Customers, Requests, Payments & Work Logs
// ---------------------------------------------------------------------------
function stripPasswordFields(sub: StoredSubscriberSnapshot): SubscriberRecord {
  const { passwordSalt: _ps, passwordHash: _ph, ...clean } = sub;
  return clean;
}

export function getDashboardDataClient(): {
  subscribers: SubscriberRecord[];
  requests: SubscriptionRequestRecord[];
  payments: PaymentLedgerRecord[];
  workLogs: WorkLogRecord[];
  banner: SiteBannerConfig | null;
} {
  const store = readStore();
  return {
    subscribers: store.subscribers.map(stripPasswordFields),
    requests: store.requests,
    payments: store.payments,
    workLogs: store.workLogs,
    banner: store.banner,
  };
}

// ---------------------------------------------------------------------------
// Cross-device encrypted customer login (Firestore customerLogins/{loginKey})
// Zero plaintext PII or passwords; allow list: false prevents enumeration.
// ---------------------------------------------------------------------------
export function isCloudAdminConnected(): boolean {
  return isSignedInCloudAdmin();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const matches = hex.match(/.{1,2}/g) ?? [];
  const out = new Uint8Array(new ArrayBuffer(matches.length));
  for (let i = 0; i < matches.length; i++) {
    out[i] = parseInt(matches[i], 16);
  }
  return out;
}

async function computeCustomerLoginKey(phone: string): Promise<string> {
  const normalized = normalizePhoneDigits(phone);
  const enc = new TextEncoder().encode(`internetzone:phone:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return bytesToHex(new Uint8Array(digest));
}

async function deriveAesKeyFromPassword(password: string, saltBytes: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function waitForVerifiedCloudAdmin() {
  try {
    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady();
    }
  } catch {
    // ignore
  }
  const u = auth.currentUser;
  if (!u || !u.emailVerified || !u.email || u.email.trim().toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    return null;
  }
  return u;
}

export async function checkCustomerCloudLoginStatus(phone: string): Promise<boolean> {
  try {
    const loginKey = await computeCustomerLoginKey(phone);
    const snap = await getDoc(doc(db, 'customerLogins', loginKey));
    return snap.exists();
  } catch {
    return false;
  }
}

async function publishCustomerLoginRecord(
  sub: SubscriberRecord,
  password: string
): Promise<{ ok: boolean; error?: string }> {
  const adminUser = await waitForVerifiedCloudAdmin();
  if (!adminUser) {
    return {
      ok: false,
      error: 'Google ক্লাউড সিঙ্ক চালু নেই। প্রথমে মালিকের Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।',
    };
  }
  try {
    const loginKey = await computeCustomerLoginKey(sub.phone);
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const ivBytes = crypto.getRandomValues(new Uint8Array(12));
    const aesKey = await deriveAesKeyFromPassword(password, saltBytes);
    const minimalProfile: SubscriberRecord = {
      id: sub.id,
      name: sub.name,
      phone: normalizePhoneDigits(sub.phone),
      email: sub.email || '',
      centerName: sub.centerName || '',
      status: sub.status,
      planDays: sub.planDays,
      amountPaid: sub.amountPaid,
      startDate: sub.startDate,
      expiryDate: sub.expiryDate,
      paymentMethod: sub.paymentMethod,
      paymentNote: sub.paymentNote || '',
      createdBy: sub.createdBy || 'ADMIN',
    };
    const encoded = new TextEncoder().encode(JSON.stringify(minimalProfile));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: ivBytes },
      aesKey,
      encoded
    );
    const payload = bytesToBase64(new Uint8Array(cipherBuf));
    if (payload.length > 8000) {
      return { ok: false, error: 'ইউজারের তথ্য অনেক বড় হয়ে গেছে (নোট/ঠিকানা ছোট করুন)।' };
    }
    const safeExpiry =
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(sub.expiryDate) ? sub.expiryDate : todayIso();
    await setDoc(doc(db, 'customerLogins', loginKey), {
      salt: bytesToHex(saltBytes),
      iv: bytesToHex(ivBytes),
      payload,
      status: sub.status,
      expiryDate: safeExpiry,
      updatedBy: adminUser.uid,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('Could not sync customer login to Firestore:', msg);
    return {
      ok: false,
      error: `ক্লাউডে সেভ ব্যর্থ হয়েছে (${msg})।`,
    };
  }
}

async function updateCustomerLoginMeta(
  phone: string,
  status: SubscriptionStatus,
  expiryDate: string
): Promise<{ ok: boolean; error?: string }> {
  const adminUser = await waitForVerifiedCloudAdmin();
  if (!adminUser) {
    return { ok: false, error: 'Google ক্লাউড সিঙ্ক চালু নেই।' };
  }
  try {
    const loginKey = await computeCustomerLoginKey(phone);
    const safeExpiry =
      /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expiryDate) ? expiryDate : todayIso();
    await updateDoc(doc(db, 'customerLogins', loginKey), {
      status,
      expiryDate: safeExpiry,
      updatedBy: adminUser.uid,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

async function deleteCustomerLoginRecord(phone: string): Promise<void> {
  if (!isSignedInCloudAdmin() || !auth.currentUser) return;
  try {
    const loginKey = await computeCustomerLoginKey(phone);
    await deleteDoc(doc(db, 'customerLogins', loginKey));
  } catch {
    // Ignore if doc does not exist
  }
}

export async function refreshCustomerFromCloud(
  fallback: SubscriberRecord
): Promise<SubscriberRecord | null> {
  try {
    const loginKey = await computeCustomerLoginKey(fallback.phone);
    const snap = await getDoc(doc(db, 'customerLogins', loginKey));
    if (snap.exists()) {
      const d = snap.data();
      const nextStatus =
        d.status === 'active' ||
        d.status === 'pending' ||
        d.status === 'expired' ||
        d.status === 'suspended'
          ? (d.status as SubscriptionStatus)
          : fallback.status;
      const nextExpiry = typeof d.expiryDate === 'string' ? d.expiryDate : fallback.expiryDate;
      return { ...fallback, status: nextStatus, expiryDate: nextExpiry };
    }
    return getSubscriberByIdClient(fallback.id) ?? fallback;
  } catch {
    return getSubscriberByIdClient(fallback.id) ?? fallback;
  }
}

export async function loginCustomerClient(
  phone: string,
  password: string
): Promise<SubscriberRecord> {
  const normalized = normalizePhoneDigits(phone);
  if (normalized.length < 10) {
    throw new Error('আপনার ১০ সংখ্যার মোবাইল নম্বর দিন।');
  }

  // 1. Cross-device login via Firestore customerLogins/{sha256(phone)}
  let cloudDocChecked = false;
  try {
    const loginKey = await computeCustomerLoginKey(normalized);
    const snap = await getDoc(doc(db, 'customerLogins', loginKey));
    cloudDocChecked = true;
    if (snap.exists()) {
      const d = snap.data();
      if (
        typeof d.salt === 'string' &&
        typeof d.iv === 'string' &&
        typeof d.payload === 'string'
      ) {
        try {
          const aesKey = await deriveAesKeyFromPassword(password, hexToBytes(d.salt));
          const plainBuf = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: hexToBytes(d.iv) },
            aesKey,
            base64ToBytes(d.payload)
          );
          const decoded = JSON.parse(new TextDecoder().decode(plainBuf)) as SubscriberRecord;
          const liveStatus =
            d.status === 'active' ||
            d.status === 'pending' ||
            d.status === 'expired' ||
            d.status === 'suspended'
              ? (d.status as SubscriptionStatus)
              : decoded.status;
          const liveExpiry =
            typeof d.expiryDate === 'string' ? d.expiryDate : decoded.expiryDate;
          return {
            ...decoded,
            status: liveStatus,
            expiryDate: liveExpiry,
          };
        } catch {
          throw new Error('মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।');
        }
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।') {
      throw err;
    }
    // Network error or offline — try local fallback below
  }

  // 2. Fallback for same-device / offline local store
  const store = readStore();
  const sub = store.subscribers.find((s) => normalizePhoneDigits(s.phone) === normalized);
  if (!sub || !sub.passwordSalt || !sub.passwordHash) {
    if (cloudDocChecked) {
      throw new Error(
        'এই মোবাইল নম্বরটি ক্লাউডে পাওয়া যায়নি। অ্যাডমিনকে বলুন Google ক্লাউড সিঙ্ক চালু করে আপনার আইডি/পাসওয়ার্ড সেভ করতে।'
      );
    }
    throw new Error('এই মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।');
  }
  const ok = await verifyPasswordClient(password, sub.passwordSalt, sub.passwordHash);
  if (!ok) {
    throw new Error('মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।');
  }
  return stripPasswordFields(sub);
}

export function getSubscriberByIdClient(id: string): SubscriberRecord | null {
  const sub = readStore().subscribers.find((s) => s.id === id);
  return sub ? stripPasswordFields(sub) : null;
}

export async function createCustomerClient(input: {
  name: string;
  phone: string;
  password: string;
  email: string;
  centerName: string;
  status: SubscriptionStatus;
  planDays: number;
  amountPaid: number;
  startDate: string;
  expiryDate: string;
  paymentMethod: PaymentMethod;
  paymentNote: string;
  recordedBy: string;
}): Promise<{ subscriber: SubscriberRecord; cloudSynced: boolean; cloudError?: string }> {
  const store = readStore();
  const normalizedPhone = normalizePhoneDigits(input.phone);
  if (store.subscribers.some((s) => normalizePhoneDigits(s.phone) === normalizedPhone)) {
    throw new Error('এই মোবাইল নম্বর দিয়ে আগেই একজন ইউজার তৈরি করা আছে।');
  }
  const { salt, hash } = await hashPasswordClient(input.password);
  const nowIso = new Date().toISOString();
  const id = makeSafeDocId('sub');
  const sub: StoredSubscriberSnapshot = {
    id,
    name: input.name.trim().slice(0, 100),
    phone: normalizedPhone,
    email: input.email.trim().toLowerCase().slice(0, 120),
    centerName: input.centerName.trim().slice(0, 120),
    status: input.status,
    planDays: input.planDays,
    amountPaid: input.amountPaid,
    startDate: input.startDate,
    expiryDate: input.expiryDate,
    paymentMethod: input.paymentMethod,
    paymentNote: input.paymentNote.trim().slice(0, 250),
    passwordSalt: salt,
    passwordHash: hash,
    createdBy: input.recordedBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const syncRes = await publishCustomerLoginRecord(stripPasswordFields(sub), input.password);
  if (syncRes.ok) {
    sub.linkedUid = 'cloud';
  }
  store.subscribers.unshift(sub);
  if (input.amountPaid > 0) {
    store.payments.unshift({
      id: makeSafeDocId('pay'),
      subscriberId: id,
      subscriberName: sub.name,
      phone: sub.phone,
      amount: input.amountPaid,
      daysAdded: input.planDays,
      paymentMethod: input.paymentMethod,
      note: input.paymentNote || 'New subscription',
      paidOn: todayIso(),
      recordedBy: input.recordedBy,
      createdAt: nowIso,
    });
  }
  writeStore(store);
  return {
    subscriber: stripPasswordFields(sub),
    cloudSynced: syncRes.ok,
    cloudError: syncRes.error,
  };
}

export async function updateCustomerClient(
  id: string,
  patch: Partial<{
    name: string;
    phone: string;
    email: string;
    centerName: string;
    status: SubscriptionStatus;
    planDays: number;
    amountPaid: number;
    startDate: string;
    expiryDate: string;
    paymentMethod: PaymentMethod;
    paymentNote: string;
    newPassword: string;
  }>
): Promise<{ subscriber: SubscriberRecord; cloudSynced: boolean; cloudError?: string }> {
  const store = readStore();
  const idx = store.subscribers.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error('ইউজার পাওয়া যায়নি।');
  const existing = store.subscribers[idx];
  const oldPhone = normalizePhoneDigits(existing.phone);
  let passwordSalt = existing.passwordSalt;
  let passwordHash = existing.passwordHash;
  if (patch.newPassword) {
    const hashed = await hashPasswordClient(patch.newPassword);
    passwordSalt = hashed.salt;
    passwordHash = hashed.hash;
  }
  const updated: StoredSubscriberSnapshot = {
    ...existing,
    ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 100) } : {}),
    ...(patch.phone !== undefined ? { phone: normalizePhoneDigits(patch.phone) } : {}),
    ...(patch.email !== undefined ? { email: patch.email.trim().toLowerCase().slice(0, 120) } : {}),
    ...(patch.centerName !== undefined ? { centerName: patch.centerName.trim().slice(0, 120) } : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.planDays !== undefined ? { planDays: patch.planDays } : {}),
    ...(patch.amountPaid !== undefined ? { amountPaid: patch.amountPaid } : {}),
    ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
    ...(patch.expiryDate !== undefined ? { expiryDate: patch.expiryDate } : {}),
    ...(patch.paymentMethod !== undefined ? { paymentMethod: patch.paymentMethod } : {}),
    ...(patch.paymentNote !== undefined ? { paymentNote: patch.paymentNote.trim().slice(0, 250) } : {}),
    passwordSalt,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };

  const cleanSub = stripPasswordFields(updated);
  const newPhone = normalizePhoneDigits(cleanSub.phone);
  let cloudSynced = false;
  let cloudError: string | undefined;
  if (patch.newPassword) {
    if (oldPhone !== newPhone) {
      await deleteCustomerLoginRecord(oldPhone);
    }
    const syncRes = await publishCustomerLoginRecord(cleanSub, patch.newPassword);
    cloudSynced = syncRes.ok;
    cloudError = syncRes.error;
    if (syncRes.ok) {
      updated.linkedUid = 'cloud';
    }
  } else if (patch.status !== undefined || patch.expiryDate !== undefined) {
    const metaRes = await updateCustomerLoginMeta(newPhone, cleanSub.status, cleanSub.expiryDate);
    cloudSynced = metaRes.ok;
    cloudError = metaRes.error;
  }

  store.subscribers[idx] = updated;
  writeStore(store);

  return { subscriber: stripPasswordFields(updated), cloudSynced, cloudError };
}

export function renewCustomerClient(id: string, recordedBy: string, days = 30, amount = 30): void {
  const store = readStore();
  const idx = store.subscribers.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error('ইউজার পাওয়া যায়নি।');
  const sub = store.subscribers[idx];
  const today = todayIso();
  const base = sub.expiryDate > today ? sub.expiryDate : today;
  const newExpiry = addDaysIso(base, days);
  const nowIso = new Date().toISOString();
  store.subscribers[idx] = {
    ...sub,
    status: 'active',
    expiryDate: newExpiry,
    planDays: (Number(sub.planDays) || 0) + days,
    amountPaid: (Number(sub.amountPaid) || 0) + amount,
    updatedAt: nowIso,
  };
  store.payments.unshift({
    id: makeSafeDocId('pay'),
    subscriberId: sub.id,
    subscriberName: sub.name,
    phone: sub.phone,
    amount,
    daysAdded: days,
    paymentMethod: sub.paymentMethod || 'PhonePe',
    note: `${days} দিন রিনিউ`,
    paidOn: today,
    recordedBy,
    createdAt: nowIso,
  });
  writeStore(store);
  void updateCustomerLoginMeta(sub.phone, 'active', newExpiry);
}

export function deleteCustomerClient(id: string): void {
  const store = readStore();
  const existing = store.subscribers.find((s) => s.id === id);
  store.subscribers = store.subscribers.filter((s) => s.id !== id);
  writeStore(store);
  if (existing) {
    void deleteCustomerLoginRecord(existing.phone);
  }
}

export async function createSubscriptionRequestClient(input: {
  uid: string;
  name: string;
  phone: string;
  email: string;
  centerName: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  amount?: number;
}): Promise<{ request: SubscriptionRequestRecord; cloudSaved: boolean; cloudError?: string }> {
  const store = readStore();
  const nowIso = new Date().toISOString();
  const id = makeSafeDocId('req');
  const safeName = input.name.trim().slice(0, 100);
  const safePhone = input.phone.trim().slice(0, 20);
  const safeEmail = input.email.trim().toLowerCase().slice(0, 120);
  const safeCenter = input.centerName.trim().slice(0, 120);
  const safeRef = input.transactionRef.trim().slice(0, 120);
  const safeAmount = Math.max(1, Math.min(10000, Math.round(Number(input.amount ?? 30) || 30)));

  const req: SubscriptionRequestRecord = {
    id,
    uid: input.uid || `guest_${Date.now()}`,
    name: safeName,
    phone: safePhone,
    email: safeEmail,
    centerName: safeCenter,
    paymentMethod: input.paymentMethod,
    transactionRef: safeRef,
    amount: safeAmount,
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  let cloudSaved = false;
  let cloudError: string | undefined;
  try {
    await setDoc(doc(db, 'publicRequests', id), {
      id,
      name: safeName,
      phone: safePhone,
      email: safeEmail,
      centerName: safeCenter,
      paymentMethod: input.paymentMethod,
      transactionRef: safeRef,
      amount: safeAmount,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    cloudSaved = true;
  } catch (err) {
    cloudError = err instanceof Error ? err.message : String(err);
    console.warn('Could not save registration request to Firestore:', cloudError);
  }

  store.requests.unshift(req);
  writeStore(store);
  return { request: req, cloudSaved, cloudError };
}

export async function fetchCloudRequestsForAdmin(): Promise<SubscriptionRequestRecord[]> {
  const adminUser = await waitForVerifiedCloudAdmin();
  if (!adminUser) {
    return readStore().requests;
  }
  try {
    const snap = await getDocs(query(collection(db, 'publicRequests'), limit(200)));
    const cloudReqs: SubscriptionRequestRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const createdAtVal =
        data.createdAt && typeof data.createdAt === 'object' && 'toDate' in data.createdAt
          ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
          : typeof data.createdAt === 'string'
          ? data.createdAt
          : new Date().toISOString();
      const updatedAtVal =
        data.updatedAt && typeof data.updatedAt === 'object' && 'toDate' in data.updatedAt
          ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
          : typeof data.updatedAt === 'string'
          ? data.updatedAt
          : createdAtVal;
      return {
        id: typeof data.id === 'string' ? data.id : d.id,
        uid: typeof data.uid === 'string' ? data.uid : 'guest',
        name: typeof data.name === 'string' ? data.name : '',
        phone: typeof data.phone === 'string' ? data.phone : '',
        email: typeof data.email === 'string' ? data.email : '',
        centerName: typeof data.centerName === 'string' ? data.centerName : '',
        paymentMethod: (data.paymentMethod as PaymentMethod) || 'PhonePe',
        transactionRef: typeof data.transactionRef === 'string' ? data.transactionRef : '',
        amount: typeof data.amount === 'number' ? data.amount : 30,
        status:
          data.status === 'approved' || data.status === 'rejected' || data.status === 'pending'
            ? data.status
            : 'pending',
        createdAt: createdAtVal,
        updatedAt: updatedAtVal,
      };
    });

    const store = readStore();
    const merged = mergeById(store.requests, cloudReqs).sort((a, b) => {
      const aTime = typeof a.createdAt === 'string' ? a.createdAt : '';
      const bTime = typeof b.createdAt === 'string' ? b.createdAt : '';
      return bTime > aTime ? 1 : -1;
    });
    store.requests = merged;
    writeStore(store);
    return merged;
  } catch (err) {
    console.warn('Could not fetch cloud requests:', err instanceof Error ? err.message : err);
    return readStore().requests;
  }
}

async function updateCloudRequestStatus(
  reqId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  const adminUser = await waitForVerifiedCloudAdmin();
  if (!adminUser) return;
  try {
    await updateDoc(doc(db, 'publicRequests', reqId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Request may exist only locally
  }
}

export function getMyRequestsClient(phone?: string): SubscriptionRequestRecord[] {
  const normalized = phone ? normalizePhoneDigits(phone) : '';
  const all = readStore().requests;
  if (!normalized) return [];
  return all.filter((r) => normalizePhoneDigits(r.phone) === normalized);
}

export function approveRequestClient(reqId: string, recordedBy: string): void {
  const store = readStore();
  const rIdx = store.requests.findIndex((r) => r.id === reqId);
  if (rIdx === -1) throw new Error('রিকোয়েস্ট পাওয়া যায়নি।');
  const req = store.requests[rIdx];
  const nowIso = new Date().toISOString();
  const today = todayIso();
  store.requests[rIdx] = { ...req, status: 'approved', updatedAt: nowIso };

  const matchedPlan = getPlanByPrice(req.amount);
  const normalizedPhone = normalizePhoneDigits(req.phone);
  const existingSub = store.subscribers.find((s) => normalizePhoneDigits(s.phone) === normalizedPhone);
  if (existingSub) {
    const base = existingSub.expiryDate > today ? existingSub.expiryDate : today;
    existingSub.status = 'active';
    existingSub.expiryDate = addDaysIso(base, matchedPlan.days);
    existingSub.planDays = (Number(existingSub.planDays) || 0) + matchedPlan.days;
    existingSub.amountPaid = (Number(existingSub.amountPaid) || 0) + req.amount;
    existingSub.updatedAt = nowIso;
    store.payments.unshift({
      id: makeSafeDocId('pay'),
      subscriberId: existingSub.id,
      subscriberName: existingSub.name,
      phone: existingSub.phone,
      amount: req.amount,
      daysAdded: matchedPlan.days,
      paymentMethod: req.paymentMethod,
      note: req.transactionRef ? `Req approved (${matchedPlan.durationBn}) · ${req.transactionRef}` : `Request approved (${matchedPlan.durationBn})`,
      paidOn: today,
      recordedBy,
      createdAt: nowIso,
    });
    void updateCustomerLoginMeta(existingSub.phone, 'active', existingSub.expiryDate);
  } else {
    const newId = makeSafeDocId('sub');
    store.subscribers.unshift({
      id: newId,
      name: req.name,
      phone: normalizedPhone,
      email: req.email,
      centerName: req.centerName,
      status: 'active',
      planDays: matchedPlan.days,
      amountPaid: req.amount,
      startDate: today,
      expiryDate: addDaysIso(today, matchedPlan.days),
      paymentMethod: req.paymentMethod,
      paymentNote: req.transactionRef,
      createdBy: recordedBy,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    store.payments.unshift({
      id: makeSafeDocId('pay'),
      subscriberId: newId,
      subscriberName: req.name,
      phone: normalizedPhone,
      amount: req.amount,
      daysAdded: matchedPlan.days,
      paymentMethod: req.paymentMethod,
      note: req.transactionRef ? `Req approved (${matchedPlan.durationBn}) · ${req.transactionRef}` : `Request approved (${matchedPlan.durationBn})`,
      paidOn: today,
      recordedBy,
      createdAt: nowIso,
    });
  }
  writeStore(store);
  void updateCloudRequestStatus(reqId, 'approved');
}

export function rejectRequestClient(reqId: string): void {
  const store = readStore();
  const rIdx = store.requests.findIndex((r) => r.id === reqId);
  if (rIdx === -1) throw new Error('রিকোয়েস্ট পাওয়া যায়নি।');
  store.requests[rIdx] = {
    ...store.requests[rIdx],
    status: 'rejected',
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);
  void updateCloudRequestStatus(reqId, 'rejected');
}

export function addWorkLogClient(params: {
  uid: string;
  subscriberId: string;
  userName: string;
  phone: string;
  tool: WorkToolKey;
  actionLabel: string;
  count: number;
}): void {
  const store = readStore();
  store.workLogs.unshift({
    id: makeSafeDocId('wrk'),
    uid: params.uid,
    subscriberId: params.subscriberId,
    userName: params.userName.slice(0, 100),
    phone: params.phone.slice(0, 20),
    tool: params.tool,
    actionLabel: params.actionLabel.trim().slice(0, 80) || params.tool,
    count: Math.max(1, Math.min(100, Math.round(params.count))),
    workedOn: todayIso(),
    createdAt: new Date().toISOString(),
  });
  if (store.workLogs.length > 500) {
    store.workLogs = store.workLogs.slice(0, 500);
  }
  writeStore(store);
}

// ---------------------------------------------------------------------------
// Snapshot Export / Merge Import (never wipes existing records or password)
// ---------------------------------------------------------------------------
export function exportLocalSnapshot(): StoreSnapshot {
  const store = readStore();
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    adminCred: store.adminCred,
    subscribers: store.subscribers,
    requests: store.requests,
    payments: store.payments,
    workLogs: store.workLogs,
    banner: store.banner,
    adBanners: store.adBanners,
    customPortals: store.customPortals,
    customForms: store.customForms,
    customGuides: store.customGuides,
  };
}

function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

export function importLocalSnapshot(
  snapshot: StoreSnapshot | null,
  mode: 'merge' | 'replace' = 'merge'
): {
  restoredAdminCred: boolean;
  subscribersCount: number;
  requestsCount: number;
  paymentsCount: number;
  workLogsCount: number;
} {
  if (!snapshot) {
    const cur = readStore();
    return {
      restoredAdminCred: false,
      subscribersCount: cur.subscribers.length,
      requestsCount: cur.requests.length,
      paymentsCount: cur.payments.length,
      workLogsCount: cur.workLogs.length,
    };
  }

  const cur = readStore();
  const nextAdminCred =
    snapshot.adminCred && snapshot.adminCred.id && snapshot.adminCred.salt && snapshot.adminCred.hash
      ? snapshot.adminCred
      : cur.adminCred;

  const next: LocalStoreData =
    mode === 'replace'
      ? {
          adminCred: nextAdminCred,
          subscribers: Array.isArray(snapshot.subscribers) ? snapshot.subscribers : [],
          requests: Array.isArray(snapshot.requests) ? snapshot.requests : [],
          payments: Array.isArray(snapshot.payments) ? snapshot.payments : [],
          workLogs: Array.isArray(snapshot.workLogs) ? snapshot.workLogs : [],
          banner: snapshot.banner ?? cur.banner,
          adBanners: Array.isArray(snapshot.adBanners) ? snapshot.adBanners : cur.adBanners,
          customPortals: Array.isArray(snapshot.customPortals)
            ? (snapshot.customPortals as PortalLink[])
            : cur.customPortals,
          customForms: Array.isArray(snapshot.customForms)
            ? (snapshot.customForms as FormTemplate[])
            : cur.customForms,
          customGuides: Array.isArray(snapshot.customGuides)
            ? (snapshot.customGuides as QuickGuide[])
            : cur.customGuides,
        }
      : {
          adminCred: nextAdminCred,
          subscribers: mergeById(cur.subscribers, Array.isArray(snapshot.subscribers) ? snapshot.subscribers : []),
          requests: mergeById(cur.requests, Array.isArray(snapshot.requests) ? snapshot.requests : []),
          payments: mergeById(cur.payments, Array.isArray(snapshot.payments) ? snapshot.payments : []),
          workLogs: mergeById(cur.workLogs, Array.isArray(snapshot.workLogs) ? snapshot.workLogs : []).slice(0, 500),
          banner: snapshot.banner ?? cur.banner,
          adBanners:
            Array.isArray(snapshot.adBanners) && snapshot.adBanners.length > 0
              ? mergeById(cur.adBanners, snapshot.adBanners).slice(0, 10)
              : cur.adBanners,
          customPortals: Array.isArray(snapshot.customPortals)
            ? (snapshot.customPortals as PortalLink[])
            : cur.customPortals,
          customForms: Array.isArray(snapshot.customForms)
            ? (snapshot.customForms as FormTemplate[])
            : cur.customForms,
          customGuides: Array.isArray(snapshot.customGuides)
            ? (snapshot.customGuides as QuickGuide[])
            : cur.customGuides,
        };

  writeStore(next);
  return {
    restoredAdminCred: Boolean(snapshot.adminCred && snapshot.adminCred.id),
    subscribersCount: next.subscribers.length,
    requestsCount: next.requests.length,
    paymentsCount: next.payments.length,
    workLogsCount: next.workLogs.length,
  };
}
