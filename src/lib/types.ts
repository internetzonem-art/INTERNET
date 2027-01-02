export type SubscriptionStatus = 'active' | 'pending' | 'expired' | 'suspended';
export type PaymentMethod = 'PhonePe' | 'GPay' | 'Paytm' | 'Cash' | 'UPI' | 'Bank';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface SubscriberRecord {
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
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubscriptionRequestRecord {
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentLedgerRecord {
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
  createdAt?: unknown;
}

export type AppSectionId =
  | 'overview'
  | 'photo-studio'
  | 'image-tools'
  | 'multi-passport'
  | 'card-pvc'
  | 'a4-scanner'
  | 'color-aadhaar'
  | 'farmer-pvc'
  | 'farmer-new-design'
  | 'pdf-tools'
  | 'pdf-cropper'
  | 'size-compressor'
  | 'templates'
  | 'marriage-card'
  | 'govt-portals'
  | 'scheme-forms'
  | 'forms-guides'
  | 'subscription'
  | 'admin'
  | 'policies';

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysRemaining(expiryIso: string): number {
  const today = todayIso();
  const [ty, tm, td] = today.split('-').map(Number);
  const [ey, em, ed] = expiryIso.split('-').map(Number);
  const tDate = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  const eDate = new Date(ey, (em || 1) - 1, ed || 1).getTime();
  return Math.round((eDate - tDate) / (1000 * 60 * 60 * 24));
}

export function effectiveSubscriberStatus(sub: SubscriberRecord): SubscriptionStatus {
  if (sub.status === 'suspended' || sub.status === 'pending') return sub.status;
  if (daysRemaining(sub.expiryDate) < 0) return 'expired';
  return 'active';
}

export function formatDateBn(iso: string): string {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function cleanWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function isValidPhoneNumber(phone: string): boolean {
  const trimmed = phone.trim();
  return trimmed.length >= 8 && trimmed.length <= 20 && /^[0-9+\-\s]+$/.test(trimmed);
}

export function isValidEmailAddress(email: string): boolean {
  if (!email.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export type SiteBannerType = 'info' | 'success' | 'warning' | 'urgent';

export interface SiteBannerConfig {
  enabled: boolean;
  message: string;
  type: SiteBannerType;
  marquee: boolean;
  linkLabel: string;
  linkUrl: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export function isSafeBannerUrl(url: string): boolean {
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

export type WorkToolKey =
  | 'passport_photo'
  | 'bg_remove'
  | 'photo_enhance'
  | 'farmer_pvc'
  | 'pvc_crop'
  | 'pdf_tool'
  | 'template'
  | 'other';

export const WORK_TOOL_LABELS: Record<WorkToolKey, string> = {
  passport_photo: 'পাসপোর্ট / ফটো টুল',
  bg_remove: 'AI ব্যাকগ্রাউন্ড রিমুভ',
  photo_enhance: 'AI ফটো এনহ্যান্স',
  farmer_pvc: 'ফার্মার PVC কার্ড',
  pvc_crop: 'PVC কার্ড ও স্ক্যান',
  pdf_tool: 'PDF টুলস',
  template: 'টেমপ্লেট ও কার্ড',
  other: 'অন্যান্য কাজ',
};

export interface WorkLogRecord {
  id: string;
  uid: string;
  subscriberId: string;
  userName: string;
  phone: string;
  tool: WorkToolKey;
  actionLabel: string;
  count: number;
  workedOn: string;
  createdAt?: unknown;
}

export type HomeAdTheme = 'lime' | 'blue' | 'amber' | 'slate';

export interface HomeAdBanner {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  theme: HomeAdTheme;
  updatedAt?: string;
}

export function isSafePortalUrl(url: string): boolean {
  const u = url.trim();
  if (!u || u.length > 300) return false;
  return /^https:\/\/[^\s]+$/.test(u) || /^http:\/\/[^\s]+$/.test(u);
}

export function isSafeAdImageUrl(url: string): boolean {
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

