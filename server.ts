import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory signing secret if SESSION_SECRET is not provided in env
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const DEFAULT_ADMIN_ID = (process.env.ADMIN_ID || 'INTERNETZONE').trim();
const PLAN_PRICE = 30;
const PLAN_DAYS = 30;

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

// Verify safe path confinement inside DATA_DIR
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration');
}

type SubscriptionStatus = 'active' | 'pending' | 'expired' | 'suspended';
type PaymentMethod = 'PhonePe' | 'GPay' | 'Paytm' | 'Cash' | 'UPI' | 'Bank';
type RequestStatus = 'pending' | 'approved' | 'rejected';
type SiteBannerType = 'info' | 'success' | 'warning' | 'urgent';
type WorkToolKey =
  | 'passport_photo'
  | 'bg_remove'
  | 'photo_enhance'
  | 'farmer_pvc'
  | 'pvc_crop'
  | 'pdf_tool'
  | 'template'
  | 'other';

interface AdminCredential {
  id: string;
  salt: string;
  hash: string;
  updatedAt: string;
}

interface StoredSubscriber {
  id: string;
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
  linkedUid?: string;
  passwordSalt?: string;
  passwordHash?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredRequest {
  id: string;
  uid: string;
  name: string;
  phone: string;
  email: string;
  centerName: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  amount: number;
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

interface StoredPayment {
  id: string;
  subscriberId: string;
  subscriberName: string;
  phone: string;
  amount: number;
  daysAdded: number;
  paymentMethod: PaymentMethod;
  note: string;
  paidOn: string;
  recordedBy: string;
  createdAt: string;
}

interface StoredWorkLog {
  id: string;
  uid: string;
  subscriberId: string;
  userName: string;
  phone: string;
  tool: WorkToolKey;
  actionLabel: string;
  count: number;
  workedOn: string;
  createdAt: string;
}

interface StoredBanner {
  enabled: boolean;
  message: string;
  type: SiteBannerType;
  marquee: boolean;
  linkLabel: string;
  linkUrl: string;
  updatedAt: string;
}

type HomeAdTheme = 'lime' | 'blue' | 'amber' | 'slate';
type PortalCategoryId =
  | 'certificates'
  | 'identity'
  | 'ration-welfare'
  | 'land-agri'
  | 'transport'
  | 'jobs'
  | 'utility';

interface StoredPortal {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  url: string;
  category: PortalCategoryId;
  officialBadge: string;
}

interface StoredAdBanner {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  theme: HomeAdTheme;
  updatedAt: string;
}

interface StoredFormTemplate {
  id: string;
  code: string;
  title: string;
  department: string;
  summary: string;
  documents: string[];
  officialUrl?: string;
  printableBody: string[];
}

interface StoredQuickGuide {
  id: string;
  title: string;
  category: string;
  steps: string[];
}

interface StoreData {
  adminCred: AdminCredential | null;
  subscribers: StoredSubscriber[];
  requests: StoredRequest[];
  payments: StoredPayment[];
  workLogs: StoredWorkLog[];
  banner: StoredBanner | null;
  adBanners: StoredAdBanner[];
  customPortals: StoredPortal[] | null;
  customForms: StoredFormTemplate[] | null;
  customGuides: StoredQuickGuide[] | null;
}

function emptyStore(): StoreData {
  return {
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
}

function loadStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) return emptyStore();
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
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
    return emptyStore();
  }
}

let store: StoreData = loadStore();

function persistStore(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

// Crypto helpers (scrypt hashing + constant-time comparison)
function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface SessionPayload {
  role: 'admin' | 'customer';
  sub: string; // admin ID or subscriberId
  exp: number;
}

function signToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
    if (!timingSafeEqualStr(sig, expectedSig)) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (
      (parsed.role !== 'admin' && parsed.role !== 'customer') ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return { role: parsed.role, sub: parsed.sub, exp: parsed.exp };
  } catch {
    return null;
  }
}

function extractBearer(req: express.Request): SessionPayload | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return verifyToken(header.slice(7).trim());
}

// In-memory rate limiter for login attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 12;
}
function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
  } else {
    entry.count++;
  }
}
function clearFailedAttempts(key: string): void {
  loginAttempts.delete(key);
}

// Validation helpers
const PAYMENT_METHODS = new Set<string>(['PhonePe', 'GPay', 'Paytm', 'Cash', 'UPI', 'Bank']);
const STATUS_SET = new Set<string>(['active', 'pending', 'expired', 'suspended']);
const BANNER_TYPES = new Set<string>(['info', 'success', 'warning', 'urgent']);
const WORK_TOOLS = new Set<string>([
  'passport_photo',
  'bg_remove',
  'photo_enhance',
  'farmer_pvc',
  'pvc_crop',
  'pdf_tool',
  'template',
  'other',
]);

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

function isIsoDate(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw);
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function daysRemaining(expiryIso: string): number {
  const [ty, tm, td] = todayIso().split('-').map(Number);
  const [ey, em, ed] = expiryIso.split('-').map(Number);
  return Math.round(
    (new Date(ey, (em || 1) - 1, ed || 1).getTime() - new Date(ty, (tm || 1) - 1, td || 1).getTime()) /
      86400000
  );
}

function isSafeBannerUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  if (u.length > 250) return false;
  return (
    /^https:\/\/[^\s]+$/.test(u) ||
    /^http:\/\/[^\s]+$/.test(u) ||
    /^tel:[0-9+\-\s]+$/.test(u) ||
    /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)
  );
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeSubscriber(s: StoredSubscriber) {
  const { passwordSalt: _s, passwordHash, ...rest } = s;
  return { ...rest, linkedUid: passwordHash ? rest.id : rest.linkedUid };
}

function getEnvAdminCreds(): { id: string; password: string } | null {
  const envPass = process.env.ADMIN_PASSWORD;
  if (typeof envPass === 'string' && envPass.trim().length > 0) {
    return {
      id: (process.env.ADMIN_ID || 'INTERNETZONE').trim(),
      password: envPass,
    };
  }
  return null;
}

const PORTAL_CATEGORIES_SET = new Set<string>([
  'certificates',
  'identity',
  'ration-welfare',
  'land-agri',
  'transport',
  'jobs',
  'utility',
]);
const AD_THEMES_SET = new Set<string>(['lime', 'blue', 'amber', 'slate']);

function isSafePortalUrl(url: string): boolean {
  const u = url.trim();
  if (!u || u.length > 300) return false;
  return /^https:\/\/[^\s]+$/.test(u) || /^http:\/\/[^\s]+$/.test(u);
}

function isSafeAdImageUrl(url: string): boolean {
  const u = url.trim();
  if (!u) return true;
  if (u.startsWith('data:image/')) {
    return (
      u.length <= 450_000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u)
    );
  }
  if (u.length > 350) return false;
  return (
    /^https:\/\/[^\s]+$/.test(u) ||
    /^http:\/\/[^\s]+$/.test(u) ||
    /^\/assets\/[A-Za-z0-9._\-/]+$/.test(u)
  );
}

const app = express();
app.set('trust proxy', 1);
// Allow larger payloads strictly for compressed home ad banner images
app.use('/api/admin/ads', express.json({ limit: '2mb' }));
app.use(express.json({ limit: '128kb' }));

// Security headers (no X-Frame-Options so AI Studio iframe preview works smoothly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const requireAdmin: express.RequestHandler = (req, res, next) => {
  const session = extractBearer(req);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'অ্যাডমিন লগইন প্রয়োজন।' });
    return;
  }
  next();
};

const requireCustomer: express.RequestHandler = (req, res, next) => {
  const session = extractBearer(req);
  if (!session || session.role !== 'customer') {
    res.status(401).json({ error: 'কাস্টমার লগইন প্রয়োজন।' });
    return;
  }
  (req as express.Request & { session?: SessionPayload }).session = session;
  next();
};

// Public Top Banner
app.get('/api/banner', (_req, res) => {
  res.json({ banner: store.banner });
});

// Admin setup status (tells UI whether first-run setup/claim form should be shown)
app.get('/api/admin/status', (_req, res) => {
  if (store.adminCred) {
    res.json({ configured: true, source: 'claimed' });
    return;
  }
  const envCred = getEnvAdminCreds();
  if (envCred) {
    res.json({ configured: true, source: 'env' });
    return;
  }
  res.json({ configured: false, source: 'none' });
});

// One-time atomic first-run admin setup (locks permanently once claimed or when ADMIN_PASSWORD env is set)
app.post('/api/admin/bootstrap', (req, res) => {
  if (getEnvAdminCreds() || store.adminCred) {
    res.status(409).json({ error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা আছে।' });
    return;
  }
  const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!rawId || rawId.length < 2 || rawId.length > 60) {
    res.status(400).json({ error: 'সঠিক অ্যাডমিন আইডি দিন।' });
    return;
  }
  if (rawPassword.length < 6 || rawPassword.length > 128) {
    res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }
  const { salt, hash } = hashPassword(rawPassword);
  store.adminCred = {
    id: rawId.toUpperCase(),
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  persistStore();

  const token = signToken({
    role: 'admin',
    sub: store.adminCred.id,
    exp: Date.now() + TOKEN_TTL_MS,
  });
  res.status(201).json({
    token,
    adminId: store.adminCred.id,
  });
});

// Admin Login (env ADMIN_PASSWORD always overrides claimed fallback)
app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  const rateKey = `admin:${ip}`;
  if (!checkRateLimit(rateKey)) {
    res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
    return;
  }

  const rawId = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!rawId || !rawPassword) {
    res.status(400).json({ error: 'অ্যাডমিন আইডি ও পাসওয়ার্ড দিন।' });
    return;
  }

  const envCred = getEnvAdminCreds();
  let ok = false;
  let adminId = rawId.toUpperCase();

  if (store.adminCred) {
    const idOk = timingSafeEqualStr(rawId.toUpperCase(), store.adminCred.id.toUpperCase());
    const pwOk = verifyPassword(rawPassword, store.adminCred.salt, store.adminCred.hash);
    ok = idOk && pwOk;
    adminId = store.adminCred.id;
  } else if (envCred) {
    const idOk = timingSafeEqualStr(rawId.toUpperCase(), envCred.id.toUpperCase());
    const pwOk = timingSafeEqualStr(rawPassword, envCred.password);
    ok = idOk && pwOk;
    adminId = envCred.id;
  } else {
    res.status(409).json({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন।', needsSetup: true });
    return;
  }

  if (!ok) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'অ্যাডমিন আইডি বা পাসওয়ার্ড ভুল হয়েছে।' });
    return;
  }

  clearFailedAttempts(rateKey);
  const token = signToken({
    role: 'admin',
    sub: adminId,
    exp: Date.now() + TOKEN_TTL_MS,
  });
  res.json({ token, adminId });
});

// Admin change own ID and/or password (requires active admin session + current password verification)
app.post('/api/admin/change-password', requireAdmin, (req, res) => {
  const ip = req.ip || 'unknown';
  const rateKey = `admin-pw:${ip}`;
  if (!checkRateLimit(rateKey)) {
    res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
    return;
  }

  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const requestedId = typeof req.body?.newId === 'string' ? req.body.newId.trim() : '';

  if (!currentPassword) {
    res.status(400).json({ error: 'বর্তমান পাসওয়ার্ড দিন।' });
    return;
  }

  const envCred = getEnvAdminCreds();
  let currentOk = false;
  let activeId = DEFAULT_ADMIN_ID;

  if (store.adminCred) {
    currentOk = verifyPassword(currentPassword, store.adminCred.salt, store.adminCred.hash);
    activeId = store.adminCred.id;
  } else if (envCred) {
    currentOk = timingSafeEqualStr(currentPassword, envCred.password);
    activeId = envCred.id;
  } else {
    res.status(409).json({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেট করুন।' });
    return;
  }

  if (!currentOk) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'বর্তমান পাসওয়ার্ড ভুল হয়েছে।' });
    return;
  }

  clearFailedAttempts(rateKey);

  const finalId = (requestedId || activeId).toUpperCase();
  if (finalId.length < 2 || finalId.length > 60 || !/^[A-Z0-9_.-]+$/.test(finalId)) {
    res.status(400).json({ error: 'সঠিক অ্যাডমিন আইডি দিন (ইংরেজি অক্ষর, সংখ্যা, _ বা -)।' });
    return;
  }

  if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
    res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }

  const passwordToSave = newPassword || currentPassword;
  const { salt, hash } = hashPassword(passwordToSave);
  store.adminCred = {
    id: finalId,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  persistStore();

  const token = signToken({
    role: 'admin',
    sub: store.adminCred.id,
    exp: Date.now() + TOKEN_TTL_MS,
  });
  res.json({ ok: true, token, adminId: store.adminCred.id });
});

// Customer Login (Mobile Number + Password)
app.post('/api/auth/customer-login', (req, res) => {
  const ip = req.ip || 'unknown';
  const rateKey = `cust:${ip}`;
  if (!checkRateLimit(rateKey)) {
    res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।' });
    return;
  }

  const phone = normalizePhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (phone.length < 8 || !password) {
    res.status(400).json({ error: 'সঠিক মোবাইল নম্বর ও পাসওয়ার্ড দিন।' });
    return;
  }

  const sub = store.subscribers.find((s) => normalizePhone(s.phone) === phone);
  if (!sub || !sub.passwordSalt || !sub.passwordHash) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে।' });
    return;
  }

  if (!verifyPassword(password, sub.passwordSalt, sub.passwordHash)) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'মোবাইল নম্বর বা পাসওয়ার্ড ভুল হয়েছে।' });
    return;
  }

  clearFailedAttempts(rateKey);
  const token = signToken({
    role: 'customer',
    sub: sub.id,
    exp: Date.now() + TOKEN_TTL_MS,
  });
  res.json({ token, subscriber: sanitizeSubscriber(sub) });
});

// Restore / refresh current authenticated session
app.get('/api/auth/me', (req, res) => {
  const session = extractBearer(req);
  if (!session) {
    res.status(401).json({ error: 'লগইন নেই।' });
    return;
  }
  if (session.role === 'admin') {
    const activeId = store.adminCred?.id || getEnvAdminCreds()?.id || session.sub;
    res.json({ role: 'admin', adminId: activeId });
    return;
  }
  const sub = store.subscribers.find((s) => s.id === session.sub);
  if (!sub) {
    res.status(401).json({ error: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
    return;
  }
  res.json({ role: 'customer', subscriber: sanitizeSubscriber(sub) });
});

// Customer work count log (metadata ONLY — zero files/photos!)
app.post('/api/work/log', requireCustomer, (req, res) => {
  const session = (req as express.Request & { session: SessionPayload }).session;
  const sub = store.subscribers.find((s) => s.id === session.sub);
  if (!sub) {
    res.status(404).json({ error: 'কাস্টমার পাওয়া যায়নি।' });
    return;
  }
  if (sub.status === 'suspended' || daysRemaining(sub.expiryDate) < 0) {
    res.status(403).json({ error: 'অ্যাকাউন্ট সক্রিয় নয়।' });
    return;
  }
  const tool = typeof req.body?.tool === 'string' && WORK_TOOLS.has(req.body.tool)
    ? (req.body.tool as WorkToolKey)
    : 'other';
  const actionLabel =
    typeof req.body?.actionLabel === 'string' && req.body.actionLabel.trim()
      ? req.body.actionLabel.trim().slice(0, 80)
      : tool;
  const count = Math.max(1, Math.min(100, Math.round(Number(req.body?.count) || 1)));

  const entry: StoredWorkLog = {
    id: makeId('wrk'),
    uid: sub.id,
    subscriberId: sub.id,
    userName: sub.name,
    phone: sub.phone,
    tool,
    actionLabel,
    count,
    workedOn: todayIso(),
    createdAt: new Date().toISOString(),
  };
  store.workLogs.unshift(entry);
  if (store.workLogs.length > 5000) store.workLogs.length = 5000;
  persistStore();
  res.status(201).json({ ok: true, id: entry.id });
});

// Customer renewal / manual payment requests
app.get('/api/requests/mine', requireCustomer, (req, res) => {
  const session = (req as express.Request & { session: SessionPayload }).session;
  const mine = store.requests.filter((r) => r.uid === session.sub).slice(0, 20);
  res.json({ requests: mine });
});

app.post('/api/requests', (req, res) => {
  const session = extractBearer(req);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
  const phone = normalizePhone(req.body?.phone);
  const centerName = typeof req.body?.centerName === 'string' ? req.body.centerName.trim().slice(0, 120) : '';
  const paymentMethod =
    typeof req.body?.paymentMethod === 'string' && PAYMENT_METHODS.has(req.body.paymentMethod)
      ? (req.body.paymentMethod as PaymentMethod)
      : 'PhonePe';
  const transactionRef =
    typeof req.body?.transactionRef === 'string' ? req.body.transactionRef.trim().slice(0, 120) : '';

  if (!name || phone.length < 8) {
    res.status(400).json({ error: 'সঠিক নাম ও মোবাইল নম্বর দিন।' });
    return;
  }

  const now = new Date().toISOString();
  const item: StoredRequest = {
    id: makeId('req'),
    uid: session?.role === 'customer' ? session.sub : `guest_${phone}`,
    name,
    phone,
    email: typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 120) : '',
    centerName,
    paymentMethod,
    transactionRef,
    amount: PLAN_PRICE,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  store.requests.unshift(item);
  persistStore();
  res.status(201).json({ request: item });
});

// ADMIN ROUTES (all guarded by requireAdmin)
app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
  res.json({
    subscribers: store.subscribers.map(sanitizeSubscriber),
    requests: store.requests,
    payments: store.payments,
    workLogs: store.workLogs.slice(0, 1000),
    banner: store.banner,
    adminSource: getEnvAdminCreds() ? 'env' : 'claimed',
  });
});

app.post('/api/admin/customers', requireAdmin, (req, res) => {
  const session = (req as express.Request & { session?: SessionPayload }).session;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
  const phone = normalizePhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 120) : '';
  const centerName = typeof req.body?.centerName === 'string' ? req.body.centerName.trim().slice(0, 120) : '';
  const status =
    typeof req.body?.status === 'string' && STATUS_SET.has(req.body.status)
      ? (req.body.status as SubscriptionStatus)
      : 'active';
  const planDays = Math.max(1, Math.min(3650, Math.round(Number(req.body?.planDays) || PLAN_DAYS)));
  const amountPaid = Math.max(0, Math.min(100000, Number(req.body?.amountPaid) || 0));
  const startDate = isIsoDate(req.body?.startDate) ? req.body.startDate : todayIso();
  const expiryDate = isIsoDate(req.body?.expiryDate) ? req.body.expiryDate : addDaysIso(startDate, planDays);
  const paymentMethod =
    typeof req.body?.paymentMethod === 'string' && PAYMENT_METHODS.has(req.body.paymentMethod)
      ? (req.body.paymentMethod as PaymentMethod)
      : 'PhonePe';
  const paymentNote = typeof req.body?.paymentNote === 'string' ? req.body.paymentNote.trim().slice(0, 250) : '';

  if (!name || phone.length < 8) {
    res.status(400).json({ error: 'সঠিক নাম ও মোবাইল নম্বর দিন।' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'কাস্টমার পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    return;
  }
  if (store.subscribers.some((s) => normalizePhone(s.phone) === phone)) {
    res.status(409).json({ error: 'এই মোবাইল নম্বরে আগে থেকেই একটি আইডি তৈরি আছে।' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();
  const id = makeId('sub');
  const sub: StoredSubscriber = {
    id,
    name,
    phone,
    email,
    centerName,
    status,
    planDays,
    amountPaid,
    startDate,
    expiryDate,
    paymentMethod,
    paymentNote,
    linkedUid: id,
    passwordSalt: salt,
    passwordHash: hash,
    createdBy: session?.sub || DEFAULT_ADMIN_ID,
    createdAt: now,
    updatedAt: now,
  };
  store.subscribers.unshift(sub);

  if (amountPaid > 0) {
    store.payments.unshift({
      id: makeId('pay'),
      subscriberId: id,
      subscriberName: name,
      phone,
      amount: amountPaid,
      daysAdded: planDays,
      paymentMethod,
      note: paymentNote || 'Initial manual registration',
      paidOn: startDate,
      recordedBy: session?.sub || DEFAULT_ADMIN_ID,
      createdAt: now,
    });
  }
  persistStore();
  res.status(201).json({ subscriber: sanitizeSubscriber(sub) });
});

app.patch('/api/admin/customers/:id', requireAdmin, (req, res) => {
  const sub = store.subscribers.find((s) => s.id === req.params.id);
  if (!sub) {
    res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
    return;
  }

  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    sub.name = req.body.name.trim().slice(0, 100);
  }
  if (typeof req.body?.phone === 'string') {
    const nextPhone = normalizePhone(req.body.phone);
    if (nextPhone.length >= 8) {
      if (store.subscribers.some((o) => o.id !== sub.id && normalizePhone(o.phone) === nextPhone)) {
        res.status(409).json({ error: 'এই মোবাইল নম্বর অন্য ইউজারের সাথে যুক্ত আছে।' });
        return;
      }
      sub.phone = nextPhone;
    }
  }
  if (typeof req.body?.email === 'string') {
    sub.email = req.body.email.trim().toLowerCase().slice(0, 120);
  }
  if (typeof req.body?.centerName === 'string') {
    sub.centerName = req.body.centerName.trim().slice(0, 120);
  }
  if (typeof req.body?.status === 'string' && STATUS_SET.has(req.body.status)) {
    sub.status = req.body.status as SubscriptionStatus;
  }
  if (req.body?.planDays !== undefined) {
    sub.planDays = Math.max(1, Math.min(3650, Math.round(Number(req.body.planDays) || sub.planDays)));
  }
  if (req.body?.amountPaid !== undefined) {
    sub.amountPaid = Math.max(0, Math.min(100000, Number(req.body.amountPaid) || 0));
  }
  if (isIsoDate(req.body?.startDate)) sub.startDate = req.body.startDate;
  if (isIsoDate(req.body?.expiryDate)) sub.expiryDate = req.body.expiryDate;
  if (typeof req.body?.paymentMethod === 'string' && PAYMENT_METHODS.has(req.body.paymentMethod)) {
    sub.paymentMethod = req.body.paymentMethod as PaymentMethod;
  }
  if (typeof req.body?.paymentNote === 'string') {
    sub.paymentNote = req.body.paymentNote.trim().slice(0, 250);
  }
  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
    if (req.body.newPassword.length < 6) {
      res.status(400).json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
      return;
    }
    const { salt, hash } = hashPassword(req.body.newPassword);
    sub.passwordSalt = salt;
    sub.passwordHash = hash;
    sub.linkedUid = sub.id;
  }

  sub.updatedAt = new Date().toISOString();
  persistStore();
  res.json({ subscriber: sanitizeSubscriber(sub) });
});

app.post('/api/admin/customers/:id/renew', requireAdmin, (req, res) => {
  const session = (req as express.Request & { session?: SessionPayload }).session;
  const sub = store.subscribers.find((s) => s.id === req.params.id);
  if (!sub) {
    res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
    return;
  }
  const base = daysRemaining(sub.expiryDate) >= 0 ? sub.expiryDate : todayIso();
  const nextExpiry = addDaysIso(base, PLAN_DAYS);
  const now = new Date().toISOString();
  sub.status = 'active';
  sub.expiryDate = nextExpiry;
  sub.planDays += PLAN_DAYS;
  sub.amountPaid += PLAN_PRICE;
  sub.updatedAt = now;

  store.payments.unshift({
    id: makeId('pay'),
    subscriberId: sub.id,
    subscriberName: sub.name,
    phone: sub.phone,
    amount: PLAN_PRICE,
    daysAdded: PLAN_DAYS,
    paymentMethod: sub.paymentMethod,
    note: '30-day manual renewal',
    paidOn: todayIso(),
    recordedBy: session?.sub || DEFAULT_ADMIN_ID,
    createdAt: now,
  });
  persistStore();
  res.json({ subscriber: sanitizeSubscriber(sub) });
});

app.delete('/api/admin/customers/:id', requireAdmin, (req, res) => {
  const idx = store.subscribers.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'ইউজার পাওয়া যায়নি।' });
    return;
  }
  store.subscribers.splice(idx, 1);
  persistStore();
  res.json({ ok: true });
});

app.post('/api/admin/requests/:id/approve', requireAdmin, (req, res) => {
  const session = (req as express.Request & { session?: SessionPayload }).session;
  const item = store.requests.find((r) => r.id === req.params.id);
  if (!item || item.status !== 'pending') {
    res.status(404).json({ error: 'পেন্ডিং রিকোয়েস্ট পাওয়া যায়নি।' });
    return;
  }
  const today = todayIso();
  const now = new Date().toISOString();
  const existing = store.subscribers.find(
    (s) => s.id === item.uid || normalizePhone(s.phone) === normalizePhone(item.phone)
  );
  let subId = existing?.id;
  if (existing) {
    const base = daysRemaining(existing.expiryDate) >= 0 ? existing.expiryDate : today;
    existing.status = 'active';
    existing.expiryDate = addDaysIso(base, PLAN_DAYS);
    existing.planDays += PLAN_DAYS;
    existing.amountPaid += item.amount;
    existing.paymentMethod = item.paymentMethod;
    existing.paymentNote = item.transactionRef || 'Manual request approved';
    existing.updatedAt = now;
  } else {
    subId = makeId('sub');
    store.subscribers.unshift({
      id: subId,
      name: item.name,
      phone: normalizePhone(item.phone),
      email: item.email,
      centerName: item.centerName,
      status: 'active',
      planDays: PLAN_DAYS,
      amountPaid: item.amount,
      startDate: today,
      expiryDate: addDaysIso(today, PLAN_DAYS),
      paymentMethod: item.paymentMethod,
      paymentNote: item.transactionRef || 'Approved from request',
      linkedUid: subId,
      createdBy: session?.sub || DEFAULT_ADMIN_ID,
      createdAt: now,
      updatedAt: now,
    });
  }
  item.status = 'approved';
  item.updatedAt = now;
  store.payments.unshift({
    id: makeId('pay'),
    subscriberId: subId!,
    subscriberName: item.name,
    phone: item.phone,
    amount: item.amount,
    daysAdded: PLAN_DAYS,
    paymentMethod: item.paymentMethod,
    note: item.transactionRef || 'Manual approval',
    paidOn: today,
    recordedBy: session?.sub || DEFAULT_ADMIN_ID,
    createdAt: now,
  });
  persistStore();
  res.json({ ok: true });
});

app.post('/api/admin/requests/:id/reject', requireAdmin, (req, res) => {
  const item = store.requests.find((r) => r.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'রিকোয়েস্ট পাওয়া যায়নি।' });
    return;
  }
  item.status = 'rejected';
  item.updatedAt = new Date().toISOString();
  persistStore();
  res.json({ ok: true });
});

app.put('/api/admin/banner', requireAdmin, (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 300) : '';
  const type =
    typeof req.body?.type === 'string' && BANNER_TYPES.has(req.body.type)
      ? (req.body.type as SiteBannerType)
      : 'info';
  const marquee = Boolean(req.body?.marquee);
  const linkLabel = typeof req.body?.linkLabel === 'string' ? req.body.linkLabel.trim().slice(0, 40) : '';
  const linkUrl = typeof req.body?.linkUrl === 'string' ? req.body.linkUrl.trim().slice(0, 250) : '';

  if (enabled && !message) {
    res.status(400).json({ error: 'ব্যানার চালু রাখতে নোটিশ বার্তা লিখুন।' });
    return;
  }
  if (!isSafeBannerUrl(linkUrl)) {
    res.status(400).json({ error: 'সঠিক লিংক দিন (https://..., http://..., tel:... অথবা mailto:...)।' });
    return;
  }

  store.banner = {
    enabled,
    message,
    type,
    marquee,
    linkLabel,
    linkUrl,
    updatedAt: new Date().toISOString(),
  };
  persistStore();
  res.json({ banner: store.banner });
});

// Public & Admin Home Ad Banners
app.get('/api/ads', (_req, res) => {
  res.json({ ads: store.adBanners });
});

app.put('/api/admin/ads', requireAdmin, (req, res) => {
  const rawAds = Array.isArray(req.body?.ads) ? req.body.ads : null;
  if (!rawAds || rawAds.length > 10) {
    res.status(400).json({ error: 'সর্বোচ্চ ১০টি অ্যাড ব্যানার সেভ করা যাবে।' });
    return;
  }

  const sanitized: StoredAdBanner[] = [];
  const now = new Date().toISOString();

  for (const item of rawAds) {
    if (!item || typeof item !== 'object') {
      res.status(400).json({ error: 'অ্যাড ব্যানারের তথ্য সঠিক নয়।' });
      return;
    }
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 100) : '';
    const subtitle = typeof item.subtitle === 'string' ? item.subtitle.trim().slice(0, 240) : '';
    const imageUrl = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
    const ctaLabel = typeof item.ctaLabel === 'string' ? item.ctaLabel.trim().slice(0, 40) : '';
    const ctaUrl = typeof item.ctaUrl === 'string' ? item.ctaUrl.trim().slice(0, 250) : '';
    const enabled = Boolean(item.enabled);
    const theme: HomeAdTheme =
      typeof item.theme === 'string' && AD_THEMES_SET.has(item.theme)
        ? (item.theme as HomeAdTheme)
        : 'lime';
    const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : makeId('ad');

    if (!title && !imageUrl) {
      res.status(400).json({ error: 'প্রতিটি অ্যাড ব্যানারে অন্তত শিরোনাম অথবা ছবি দিন।' });
      return;
    }
    if (!isSafeBannerUrl(ctaUrl)) {
      res.status(400).json({ error: 'সঠিক বাটন লিংক দিন (https://..., http://..., tel:... অথবা mailto:...)।' });
      return;
    }
    if (!isSafeAdImageUrl(imageUrl)) {
      res.status(400).json({ error: 'সঠিক ছবি লিংক দিন অথবা ছোট JPG/PNG/WebP ছবি আপলোড করুন।' });
      return;
    }

    sanitized.push({
      id: rawId,
      enabled,
      title,
      subtitle,
      imageUrl,
      ctaLabel,
      ctaUrl,
      theme,
      updatedAt: now,
    });
  }

  store.adBanners = sanitized;
  persistStore();
  res.json({ ads: store.adBanners });
});

// Public & Admin Government Portals Directory
app.get('/api/portals', (_req, res) => {
  res.json({ portals: store.customPortals });
});

app.put('/api/admin/portals', requireAdmin, (req, res) => {
  if (req.body?.reset === true) {
    store.customPortals = null;
    persistStore();
    res.json({ portals: null });
    return;
  }

  const rawPortals = Array.isArray(req.body?.portals) ? req.body.portals : null;
  if (!rawPortals || rawPortals.length > 300) {
    res.status(400).json({ error: 'সর্বোচ্চ ৩০০টি ওয়েবসাইট লিংক সেভ করা যাবে।' });
    return;
  }

  const sanitized: StoredPortal[] = [];
  for (const item of rawPortals) {
    if (!item || typeof item !== 'object') {
      res.status(400).json({ error: 'ওয়েবসাইটের তথ্য সঠিক নয়।' });
      return;
    }
    const nameBn = typeof item.nameBn === 'string' ? item.nameBn.trim().slice(0, 120) : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 100) : '';
    const description = typeof item.description === 'string' ? item.description.trim().slice(0, 260) : '';
    const url = typeof item.url === 'string' ? item.url.trim().slice(0, 300) : '';
    const category =
      typeof item.category === 'string' && PORTAL_CATEGORIES_SET.has(item.category)
        ? (item.category as PortalCategoryId)
        : 'certificates';
    const rawBadge = typeof item.officialBadge === 'string' ? item.officialBadge.trim().slice(0, 80) : '';
    const id =
      typeof item.id === 'string' && /^[A-Za-z0-9_-]{2,64}$/.test(item.id.trim())
        ? item.id.trim()
        : makeId('portal');

    if (!nameBn || !url) {
      res.status(400).json({ error: 'বাংলা নাম ও ওয়েবসাইট লিংক দেওয়া আবশ্যক।' });
      return;
    }
    if (!isSafePortalUrl(url)) {
      res.status(400).json({ error: 'সঠিক ওয়েবসাইট লিংক দিন (https://... বা http://...)।' });
      return;
    }

    let officialBadge = rawBadge;
    if (!officialBadge) {
      try {
        officialBadge = new URL(url).hostname;
      } catch {
        officialBadge = url.replace(/^https?:\/\//, '').split('/')[0];
      }
    }

    sanitized.push({
      id,
      name: name || nameBn,
      nameBn,
      description,
      url,
      category,
      officialBadge,
    });
  }

  store.customPortals = sanitized;
  persistStore();
  res.json({ portals: store.customPortals });
});

// Public & Admin Forms, Checklists & Guides
app.get('/api/forms-guides', (_req, res) => {
  res.json({ forms: store.customForms, guides: store.customGuides });
});

app.put('/api/admin/forms-guides', requireAdmin, (req, res) => {
  if (req.body?.reset === 'forms') {
    store.customForms = null;
    persistStore();
    res.json({ forms: null, guides: store.customGuides });
    return;
  }
  if (req.body?.reset === 'guides') {
    store.customGuides = null;
    persistStore();
    res.json({ forms: store.customForms, guides: null });
    return;
  }

  if (Array.isArray(req.body?.forms)) {
    const rawForms = req.body.forms;
    if (rawForms.length > 100) {
      res.status(400).json({ error: 'সর্বোচ্চ ১০০টি ফর্ম সেভ করা যাবে।' });
      return;
    }
    const sanitizedForms: StoredFormTemplate[] = [];
    for (const item of rawForms) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'ফর্মের তথ্য সঠিক নয়।' });
        return;
      }
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
      const code = typeof item.code === 'string' ? item.code.trim().slice(0, 60) : '';
      const department = typeof item.department === 'string' ? item.department.trim().slice(0, 120) : '';
      const summary = typeof item.summary === 'string' ? item.summary.trim().slice(0, 260) : '';
      const officialUrl = typeof item.officialUrl === 'string' ? item.officialUrl.trim().slice(0, 300) : '';
      if (!title) {
        res.status(400).json({ error: 'ফর্মের শিরোনাম দেওয়া আবশ্যক।' });
        return;
      }
      if (officialUrl && !isSafePortalUrl(officialUrl)) {
        res.status(400).json({ error: 'সঠিক পোর্টাল লিংক দিন (https://... বা http://...)।' });
        return;
      }
      const documents = Array.isArray(item.documents)
        ? item.documents.map((d: unknown) => (typeof d === 'string' ? d.trim().slice(0, 240) : '')).filter(Boolean).slice(0, 40)
        : [];
      const printableBody = Array.isArray(item.printableBody)
        ? item.printableBody.map((l: unknown) => (typeof l === 'string' ? l.slice(0, 400) : '')).slice(0, 80)
        : [];
      const id =
        typeof item.id === 'string' && /^[A-Za-z0-9_-]{2,64}$/.test(item.id.trim())
          ? item.id.trim()
          : makeId('form');

      sanitizedForms.push({
        id,
        code: code || 'Form',
        title,
        department: department || 'সাধারণ বিভাগ',
        summary,
        documents,
        officialUrl: officialUrl || undefined,
        printableBody,
      });
    }
    store.customForms = sanitizedForms;
  }

  if (Array.isArray(req.body?.guides)) {
    const rawGuides = req.body.guides;
    if (rawGuides.length > 100) {
      res.status(400).json({ error: 'সর্বোচ্চ ১০০টি গাইড সেভ করা যাবে।' });
      return;
    }
    const sanitizedGuides: StoredQuickGuide[] = [];
    for (const item of rawGuides) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'গাইডের তথ্য সঠিক নয়।' });
        return;
      }
      const title = typeof item.title === 'string' ? item.title.trim().slice(0, 160) : '';
      const category = typeof item.category === 'string' ? item.category.trim().slice(0, 80) : '';
      if (!title) {
        res.status(400).json({ error: 'গাইডের শিরোনাম দেওয়া আবশ্যক।' });
        return;
      }
      const steps = Array.isArray(item.steps)
        ? item.steps.map((s: unknown) => (typeof s === 'string' ? s.trim().slice(0, 320) : '')).filter(Boolean).slice(0, 40)
        : [];
      const id =
        typeof item.id === 'string' && /^[A-Za-z0-9_-]{2,64}$/.test(item.id.trim())
          ? item.id.trim()
          : makeId('guide');

      sanitizedGuides.push({
        id,
        title,
        category: category || 'সাধারণ গাইড',
        steps,
      });
    }
    store.customGuides = sanitizedGuides;
  }

  persistStore();
  res.json({ forms: store.customForms, guides: store.customGuides });
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

// Vite dev middleware OR static production dist
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Internetzone server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
