import React from 'react';
import { Lock, LogIn, MessageCircle, Phone } from 'lucide-react';
import { APP_LOGO_PATH, CONTACT_PHONE, PLAN_DAYS, PLAN_PRICE } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

interface SubscriptionBannerProps {
  toolName: string;
  onOpenSubscription: () => void;
}

export function SubscriptionNotice({ toolName, onOpenSubscription }: SubscriptionBannerProps) {
  const { hasActiveAccess, isAdmin } = useAuth();
  if (hasActiveAccess || isAdmin) return null;

  const waUrl = `https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(
    `নমস্কার, আমি Internetzone-এ ${toolName} ব্যবহার করতে চাই। ₹${PLAN_PRICE} / ${PLAN_DAYS} দিনের সাবস্ক্রিপশন নিতে চাই।`
  )}`;

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-start gap-2.5 text-sm text-amber-900">
        <Lock className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
        <p className="leading-snug">
          <span className="font-semibold">পেইড টুল:</span> Active আইডি দিয়ে লগইন করুন · প্ল্যান: <span className="font-mono font-semibold">₹30</span> (৩০ দিন) · <span className="font-mono font-semibold">₹150</span> (৬ মাস) · <span className="font-mono font-semibold">₹250</span> (১ বছর) · ({CONTACT_PHONE})।
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          WhatsApp
        </a>
        <button
          onClick={onOpenSubscription}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
        >
          <Phone className="w-3.5 h-3.5" />
          প্ল্যান দেখুন
        </button>
      </div>
    </div>
  );
}

interface PaidToolGateProps {
  toolName: string;
  description?: string;
  onOpenSubscription: () => void;
  children: React.ReactNode;
}

/**
 * Blocks access to every paid tool unless the user is signed in as Admin
 * or has an Active (non-suspended, non-expired) Customer ID.
 */
export function PaidToolGate({
  toolName,
  description,
  onOpenSubscription,
  children,
}: PaidToolGateProps) {
  const { user, subscriber, hasActiveAccess, isAdmin, setCustomerLoginOpen } = useAuth();

  if (hasActiveAccess || isAdmin) {
    return <>{children}</>;
  }

  const isDeactivatedOrExpired = Boolean(user && subscriber);
  const waUrl = `https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(
    `নমস্কার, আমি Internetzone-এ "${toolName}" আনলক করতে চাই (₹${PLAN_PRICE} / ${PLAN_DAYS} দিন)।${
      subscriber?.phone ? `\nআমার নম্বর: ${subscriber.phone}` : ''
    }`
  )}`;

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-8">
      <div className="bg-white border border-green-200 border-t-4 border-t-green-500 rounded-2xl p-6 sm:p-10 text-center space-y-5 shadow-sm relative overflow-hidden">
        <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-green-300 bg-black mx-auto flex items-center justify-center shadow-sm">
          <img
            src={APP_LOGO_PATH}
            alt="Internetzone"
            className="w-full h-full object-contain"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
          <Lock className="w-3.5 h-3.5 text-amber-700" />
          পেইড প্রো টুল · ₹30 (১ মাস) · ₹150 (৬ মাস) · ₹250 (১ বছর)
        </div>

        <div className="space-y-2">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{toolName}</h2>
          {description && (
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {description}
            </p>
          )}
          <p className="text-sm font-medium text-slate-800 pt-1">
            {isDeactivatedOrExpired
              ? `আপনার আইডি (${subscriber?.phone}) বর্তমানে নিষ্ক্রিয় (Deactive) বা মেয়াদ উত্তীর্ণ। পুনরায় চালু করতে ${CONTACT_PHONE} নম্বরে যোগাযোগ করুন।`
              : 'এই টুলটি ব্যবহার করতে আপনার Active কাস্টমার আইডি (মোবাইল নম্বর ও পাসওয়ার্ড) দিয়ে লগইন করুন।'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {!isDeactivatedOrExpired && (
            <button
              type="button"
              onClick={() => setCustomerLoginOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-green-700 hover:bg-green-800 text-white border border-green-800/30 rounded-xl shadow-sm transition-colors"
            >
              <LogIn className="w-4 h-4" />
              কাস্টমার লগইন করুন
            </button>
          )}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-xl transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp ({CONTACT_PHONE})
          </a>
          <button
            type="button"
            onClick={onOpenSubscription}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl transition-colors"
          >
            <Phone className="w-4 h-4" />
            সাবস্ক্রিপশন প্ল্যান
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
          সব কাজ ব্রাউজারেই প্রসেস হয় · কোনো PDF বা ফটো সার্ভারে সেভ হয় না
        </div>
      </div>
    </div>
  );
}
