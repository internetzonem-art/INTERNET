import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, MessageCircle, Phone, QrCode, Send, ShieldCheck } from 'lucide-react';
import { CONTACT_PHONE, PLAN_DAYS, PLAN_PRICE } from '../../lib/firebase';
import {
  createSubscriptionRequestClient,
  getMyRequestsClient,
} from '../../lib/clientStore';
import { useAuth } from '../../contexts/AuthContext';
import {
  PaymentMethod,
  SubscriptionRequestRecord,
  daysRemaining,
  effectiveSubscriberStatus,
  formatDateBn,
  isValidPhoneNumber,
} from '../../lib/types';

const PAYMENT_QR_PATH = '/assets/aistudio/WhatsApp_Image_2026-12-27_at_1.30.13_PM_0329787f.jpeg';

export function SubscriptionView() {
  const { user, isAdmin, subscriber, setCustomerLoginOpen, refreshSubscription } = useAuth();
  const [copied, setCopied] = useState(false);

  // Manual request form state (text metadata only — zero file uploads!)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [centerName, setCenterName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PhonePe');
  const [transactionRef, setTransactionRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [myRequests, setMyRequests] = useState<SubscriptionRequestRecord[]>([]);

  useEffect(() => {
    if (user?.name && !name && user.role === 'customer') setName(user.name);
    if (user?.phone && !phone && user.role === 'customer') setPhone(user.phone);
  }, [user, name, phone]);

  useEffect(() => {
    if (!user || user.role !== 'customer') {
      setMyRequests([]);
      return;
    }
    setMyRequests(getMyRequestsClient(user.phone));
  }, [user]);

  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_PHONE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!name.trim() || !isValidPhoneNumber(phone)) {
      setFeedback({ type: 'err', text: 'সঠিক নাম ও মোবাইল নম্বর দিন।' });
      return;
    }
    setSubmitting(true);
    try {
      const created = createSubscriptionRequestClient({
        uid: user?.id ?? `guest_${Date.now()}`,
        name: name.trim().slice(0, 100),
        phone: phone.trim().slice(0, 20),
        email: (user?.email ?? '').toLowerCase().slice(0, 120),
        centerName: centerName.trim().slice(0, 120),
        paymentMethod,
        transactionRef: transactionRef.trim().slice(0, 120),
        amount: PLAN_PRICE,
      });
      setMyRequests((prev) => [created, ...prev]);
      setTransactionRef('');
      setFeedback({
        type: 'ok',
        text: 'আপনার রিকোয়েস্ট জমা হয়েছে! অ্যাডমিন পেমেন্ট যাচাই করে আপনার মোবাইল নম্বর ও পাসওয়ার্ড চালু করে দেবেন।',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'রিকোয়েস্ট জমা দেওয়া যায়নি।',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const waMessage = `https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(
    `নমস্কার, আমি Internetzone-এর ₹${PLAN_PRICE} / ${PLAN_DAYS} দিনের সাবস্ক্রিপশন নিতে চাই।${
      phone || user?.phone ? `\nPhone: ${phone || user?.phone}` : ''
    }`
  )}`;

  const effectiveStatus = subscriber ? effectiveSubscriberStatus(subscriber) : null;
  const remaining = subscriber ? daysRemaining(subscriber.expiryDate) : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">সাবস্ক্রিপশন ও ম্যানুয়াল পেমেন্ট</h1>
        <p className="text-sm text-slate-600 mt-1">
          কোনো পেমেন্ট গেটওয়ে নেই · সরাসরি <strong>{CONTACT_PHONE}</strong> নম্বরে ম্যানুয়াল পেমেন্ট করে ৩০ দিনের অ্যাক্সেস নিন
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Plan Card */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="text-xs font-medium text-green-700">Internetzone প্রো মেম্বারশিপ</div>
              <h2 className="text-xl font-bold text-slate-900 mt-1">৩০ দিনের সম্পূর্ণ অ্যাক্সেস</h2>
              <p className="text-xs text-slate-600 mt-1">সাইবার ক্যাফে ও ডিজিটাল সার্ভিস সেন্টারের জন্য সব টুল আনলিমিটেড</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-3xl font-bold font-mono tabular-nums text-green-800">₹{PLAN_PRICE}</div>
              <div className="text-xs text-slate-500">প্রতি {PLAN_DAYS} দিন</div>
            </div>
          </div>

          {/* Contact Phone Box */}
          <div className="bg-green-50 border border-green-200 rounded-xl p-5 space-y-3">
            <div className="text-xs font-medium text-green-900">ম্যানুয়াল পেমেন্ট / রেজিস্ট্রেশন কন্টাক্ট নম্বর</div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 tracking-wide">
                {CONTACT_PHONE}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={copyPhone}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-green-300 text-green-900 rounded-lg hover:bg-green-100"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'কপি হয়েছে' : 'কপি'}
                </button>
                <a
                  href={`tel:${CONTACT_PHONE}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-green-300 text-green-900 rounded-lg hover:bg-green-100"
                >
                  <Phone className="w-3.5 h-3.5" />
                  কল
                </a>
                <a
                  href={waMessage}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              </div>
            </div>
            <p className="text-xs text-green-900/80">
              PhonePe · Google Pay · Paytm · Cash — যেকোনো মাধ্যমে ম্যানুয়াল পেমেন্ট করতে পারবেন।
            </p>
          </div>

          {/* Payment QR Code Box */}
          <div className="bg-white border-2 border-green-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-green-900">
                <QrCode className="w-4 h-4 text-green-700 shrink-0" />
                <span className="text-sm font-bold">স্ক্যান করে পেমেন্ট করুন (UPI QR)</span>
              </div>
              <a
                href={PAYMENT_QR_PATH}
                download="Internetzone-Payment-QR.jpeg"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                QR ডাউনলোড
              </a>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[260px] bg-white border border-slate-200 rounded-xl p-2 shadow-sm">
                <img
                  src={PAYMENT_QR_PATH}
                  alt="Internet Zone PhonePe BHIM UPI Payment QR Code"
                  className="w-full h-auto block rounded-lg object-contain"
                />
              </div>
              <p className="text-xs text-slate-600 text-center mt-3">
                PhonePe, Google Pay, Paytm বা যেকোনো BHIM UPI অ্যাপ দিয়ে QR স্ক্যান করে{' '}
                <strong className="font-mono text-green-900">₹{PLAN_PRICE}</strong> পেমেন্ট করুন।
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm text-slate-700">
            <h3 className="text-xs font-semibold text-slate-900">কীভাবে অ্যাক্টিভ করবেন?</h3>
            <ol className="space-y-2 list-decimal list-inside text-xs leading-relaxed">
              <li>
                উপরের QR কোড স্ক্যান করে অথবা <strong>{CONTACT_PHONE}</strong> নম্বরে <strong>₹{PLAN_PRICE}</strong> ম্যানুয়াল পেমেন্ট করুন।
              </li>
              <li>WhatsApp-এ আপনার নাম, ইমেইল ও পেমেন্ট তথ্য জানান অথবা পাশের ফর্মে রিকোয়েস্ট পাঠান।</li>
              <li>অ্যাডমিন ম্যানুয়ালি যাচাই করে আপনার অ্যাকাউন্টটি ৩০ দিনের জন্য অ্যাক্টিভ করে দেবেন।</li>
            </ol>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-600 pt-4 border-t border-slate-100">
            <ShieldCheck className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
            <span>
              গোপনীয়তার নিশ্চয়তা: কোনো PDF, ফটো, আধার বা প্যান ডকুমেন্ট আমাদের সার্ভারে সেভ হয় না। সব কাজ আপনার ব্রাউজারেই সম্পন্ন হয়।
            </span>
          </div>
        </div>

        {/* Status + Request Form */}
        <div className="lg:col-span-6 space-y-5">
          {/* Current Status Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">আপনার অ্যাকাউন্ট স্ট্যাটাস</h3>
              {user && (
                <button
                  onClick={() => void refreshSubscription()}
                  className="text-xs font-medium text-green-700 hover:underline"
                >
                  রিফ্রেশ
                </button>
              )}
            </div>

            {!user ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  আপনার সাবস্ক্রিপশন স্ট্যাটাস দেখতে মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন।
                </p>
                <button
                  onClick={() => setCustomerLoginOpen(true)}
                  className="px-4 py-2 text-sm font-bold bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  মোবাইল ও পাসওয়ার্ড দিয়ে লগইন
                </button>
              </div>
            ) : isAdmin ? (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-sm text-green-900">
                আপনি <strong>Admin</strong> হিসেবে লগইন আছেন ({user.name})। সব টুল ও অ্যাডমিন ড্যাশবোর্ড সম্পূর্ণ আনলকড।
              </div>
            ) : subscriber ? (
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">নাম</span>
                  <span className="font-semibold text-slate-900">{subscriber.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">স্ট্যাটাস</span>
                  <span
                    className={`font-semibold ${
                      effectiveStatus === 'active'
                        ? 'text-green-700'
                        : effectiveStatus === 'pending'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {effectiveStatus === 'active'
                      ? 'সক্রিয় (Active)'
                      : effectiveStatus === 'pending'
                      ? 'অপেক্ষমাণ (Pending)'
                      : effectiveStatus === 'suspended'
                      ? 'স্থগিত (Suspended)'
                      : 'মেয়াদ উত্তীর্ণ (Expired)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">মেয়াদ শেষ</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatDateBn(subscriber.expiryDate)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">বাকি দিন</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    {remaining >= 0 ? `${remaining} দিন` : '0 দিন'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-700">
                আপনার মোবাইল নম্বর (<strong>{user.phone || user.name}</strong>) এখনও সক্রিয় করা হয়নি। পেমেন্ট করে নিচের ফর্মে রিকোয়েস্ট পাঠান বা WhatsApp করুন।
              </div>
            )}
          </div>

          {/* Request Activation Form */}
          <form onSubmit={handleRequestSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">ম্যানুয়াল অ্যাক্টিভেশন রিকোয়েস্ট</h3>
            <p className="text-xs text-slate-500">কোনো স্ক্রিনশট/ফাইল আপলোড লাগবে না — শুধু রেফারেন্স বা পেমেন্ট মাধ্যম লিখুন।</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">আপনার নাম *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="পুরো নাম"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">মোবাইল নম্বর *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  placeholder="10 digit number"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">সেন্টার / দোকানের নাম</label>
                <input
                  value={centerName}
                  onChange={(e) => setCenterName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  placeholder="ঐচ্ছিক"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {['PhonePe', 'GPay', 'Paytm', 'UPI', 'Cash', 'Bank'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UTR / ট্রানজ্যাকশন রেফারেন্স বা নোট</label>
              <input
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                placeholder="যেমন: 412345678901 বা Cash Paid"
              />
            </div>

            {feedback && (
              <p className={`text-xs ${feedback.type === 'ok' ? 'text-green-700' : 'text-red-600'}`}>
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'পাঠানো হচ্ছে...' : 'রিকোয়েস্ট জমা দিন (₹30 / 30 দিন)'}
            </button>

            {myRequests.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">আপনার আগের রিকোয়েস্ট</div>
                {myRequests.map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs text-slate-600 py-1 border-b border-slate-50">
                    <span>{r.paymentMethod} · ₹{r.amount}</span>
                    <span className={r.status === 'approved' ? 'text-green-700 font-medium' : r.status === 'rejected' ? 'text-red-600' : 'text-amber-700'}>
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
