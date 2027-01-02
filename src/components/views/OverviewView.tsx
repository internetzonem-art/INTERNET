import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CreditCard,
  Crop,
  FileDown,
  FileText,
  Globe,
  Heart,
  Image as ImageIcon,
  Images,
  LayoutTemplate,
  MessageCircle,
  Minimize2,
  Phone,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sprout,
  Users,
} from 'lucide-react';
import { APP_LOGO_PATH, CONTACT_PHONE, PLAN_DAYS, PLAN_PRICE } from '../../lib/firebase';
import { AppSectionId, daysRemaining, effectiveSubscriberStatus, formatDateBn } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { HomeAdBannerCarousel } from '../HomeAdBannerCarousel';

interface OverviewViewProps {
  onNavigate: (section: AppSectionId) => void;
}

export function OverviewView({ onNavigate }: OverviewViewProps) {
  const { isAdmin, subscriber } = useAuth();
  const waUrl = `https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(
    `নমস্কার, আমি Internetzone-এর ₹${PLAN_PRICE} / ${PLAN_DAYS} দিনের সাবস্ক্রিপশন সম্পর্কে জানতে চাই।`
  )}`;

  const services: {
    id: AppSectionId;
    title: string;
    subtitle: string;
    tag: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'photo-studio',
      title: 'ফটো ও সিগনেচার টুলস',
      subtitle: 'AI ব্যাকগ্রাউন্ড রিমুভার, AI ফটো এনহ্যান্স, পাসপোর্ট ফটো শিট, KB রিসাইজ/কমপ্রেস, মার্জ ও সিগনেচার ক্লিনার।',
      tag: 'পেইড প্রো টুল',
      icon: ImageIcon,
    },
    {
      id: 'image-tools',
      title: 'ইমেজ টুলস / Image Tools (৩০টি)',
      subtitle: 'KB কমপ্রেস (5KB–2MB), ক্রপ, রোটেট, ব্লার, পিক্সেলেট, PAN/SSC/UPSC, রিয়েল DPI, cm/mm/in রিসাইজ, ফ্যাভিকন ও JPG/PNG/WebP/PDF।',
      tag: 'নতুন · ৩০টি টুল',
      icon: Images,
    },
    {
      id: 'multi-passport',
      title: 'মাল্টি পাসপোর্ট (সর্বোচ্চ ৬ জন)',
      subtitle: 'একই পেজে সর্বোচ্চ ৬ জন আলাদা ব্যক্তির ছবি — ক্রপ, AI এনহ্যান্স, ব্যাকগ্রাউন্ড রিমুভ, নাম/তারিখ ও 300–1200 DPI প্রিন্ট।',
      tag: 'নতুন · পেইড প্রো',
      icon: Users,
    },
    {
      id: 'card-pvc',
      title: 'ID কার্ড, PVC ক্রপ ও স্ক্যান',
      subtitle: 'e-Aadhaar, PAN, Voter, Ration PDF (পাসওয়ার্ড সহ) ক্রপ, বাল্ক ZIP ও A4 স্ক্যানার।',
      tag: 'CR80 সাইজ · 300 DPI',
      icon: CreditCard,
    },
    {
      id: 'a4-scanner',
      title: 'A4 ডকুমেন্ট স্ক্যানার (মাল্টি-পেজ)',
      subtitle: 'একসাথে একাধিক ডকুমেন্ট ছবি বা PDF স্ক্যান, 4-কোণ সোজা, Xerox মোড ও একটি A4 PDF / ZIP ডাউনলোড।',
      tag: 'নতুন · একসাথে একাধিক পেজ',
      icon: ScanLine,
    },
    {
      id: 'color-aadhaar',
      title: 'কালার আধার প্রিন্ট (Tricolor)',
      subtitle: 'আধার PDF → ফ্রন্ট ও ব্যাক অটো-ক্রপ, সাদা (আসল) ও ত্রিবর্ণ থিমে 300/600/1200 DPI, A4 ও 4×6 ফোল্ড শিট।',
      tag: 'নতুন · 600/1200 DPI',
      icon: Sparkles,
    },
    {
      id: 'farmer-pvc',
      title: 'ফার্মার PVC কার্ড মেকার',
      subtitle: 'Farmer Registration Form PDF থেকে অটো তথ্য ও ছবি নিয়ে ৮টি ডিজাইনে 600 DPI CR80 কার্ড তৈরি।',
      tag: 'পেইড প্রো · ৮ ডিজাইন',
      icon: Sprout,
    },
    {
      id: 'farmer-new-design',
      title: 'Farmer ID New Design',
      subtitle: 'একবার PDF আপলোড করলেই ১২টি নতুন প্রিমিয়াম ডিজাইন (Royal, Alpona, Aurora, Sunrise, Black Gold ও আরও) 600 DPI-তে তৈরি ও ZIP ডাউনলোড।',
      tag: 'নতুন · ১২ ডিজাইন',
      icon: Sparkles,
    },
    {
      id: 'pdf-tools',
      title: 'PDF টুলস (১০০% ব্রাউজারে)',
      subtitle: 'ইমেজ থেকে PDF, PDF মার্জ, পেজ স্প্লিট এবং PDF থেকে ইমেজ কনভার্টার।',
      tag: 'সার্ভারে আপলোড নেই',
      icon: FileText,
    },
    {
      id: 'pdf-cropper',
      title: 'PDF ক্রপার (PDF Cropper)',
      subtitle: 'যেকোনো PDF পেজ টেনে ক্রপ করুন — Lossless ভেক্টর PDF, রেঞ্জ ক্রপ, PNG/JPG ও ZIP।',
      tag: 'পেইড প্রো · ভেক্টর ক্রপ',
      icon: Crop,
    },
    {
      id: 'size-compressor',
      title: 'সাইজ কমপ্রেসার (KB ↔ MB)',
      subtitle: 'Image ও PDF ফাইলের সাইজ ম্যানুয়ালি নিজের পছন্দমতো KB বা MB-তে কমপ্রেস করুন।',
      tag: 'পেইড প্রো · নিখুঁত সাইজ',
      icon: Minimize2,
    },
    {
      id: 'templates',
      title: 'টেমপ্লেট, কার্ড ও জেনারেটর',
      subtitle: 'বয়স ক্যালকুলেটর, রেজুমে, বংশতালিকা, OMR, ভিজিটিং কার্ড, স্ট্যাম্প, কভার পেজ ও ক্যাশ মেমো।',
      tag: '৮টি রেডি টুল',
      icon: LayoutTemplate,
    },
    {
      id: 'marriage-card',
      title: 'বিয়ের কার্ড মেকার · Marriage Card Maker',
      subtitle: '৫০টি মৌলিক ডিজাইন (২০ হিন্দু · ২০ মুসলিম · ১০ অন্যান্য) — বাংলা ও English, কাপল ছবি সহ A4 / 5×7 PDF, PNG ও JPG।',
      tag: 'নতুন · ৫০টি ডিজাইন',
      icon: Heart,
    },
    {
      id: 'govt-portals',
      title: 'সরকারি ওয়েবসাইট ডিরেক্টরি',
      subtitle: 'WB e-District, আধার, প্যান, ভোটার, রেশন, লক্ষ্মীর ভাণ্ডার, বাংলার ভূমি ও চাকরির পোর্টাল।',
      tag: '৪০+ অফিসিয়াল লিংক',
      icon: Globe,
    },
    {
      id: 'scheme-forms',
      title: 'সরকারি প্রকল্পের ফর্ম',
      subtitle: 'অন্নপূর্ণা ও বিভিন্ন সরকারি প্রকল্পের আবেদনপত্র — সরাসরি PDF/ফর্ম ডাউনলোড করুন।',
      tag: 'লগইন আবশ্যক · ডাউনলোড',
      icon: FileDown,
    },
    {
      id: 'forms-guides',
      title: 'ফর্ম, চেকলিস্ট ও গাইড',
      subtitle: 'প্রিন্টেবল আবেদনপত্র, প্রয়োজনীয় নথির তালিকা ও সাইবার ক্যাফে টিউটোরিয়াল।',
      tag: 'পেইড প্রো · প্রিন্ট রেডি',
      icon: BookOpen,
    },
  ];

  const subStatus = subscriber ? effectiveSubscriberStatus(subscriber) : null;

  return (
    <div className="space-y-8">
      {/* Admin-managed Home Ad Banners */}
      <HomeAdBannerCarousel />

      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-white via-white to-green-50/80 border border-green-200 border-t-4 border-t-green-700 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-green-600 ring-4 ring-yellow-300/80 bg-black shrink-0 flex items-center justify-center shadow-sm">
            <img
              src={APP_LOGO_PATH}
              alt="Internetzone Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="space-y-2">
            <div className="inline-block px-3 py-0.5 rounded-full bg-yellow-300 text-green-950 border border-green-700/20 text-xs font-bold">
              আপনার ডিজিটাল সার্ভিস সেন্টার · সবার পাশে, সব সময়
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-green-950 tracking-tight text-balance">
              Internetzone ডিজিটাল ওয়ার্কস্পেস
            </h1>
            <p className="text-sm text-slate-600 max-w-xl leading-relaxed">
              ফটো, সিগনেচার, PVC কার্ড ক্রপ, PDF কনভার্সন, রেজুমে, বংশতালিকা, ফর্ম ও সরকারি পোর্টাল — সব কাজ সরাসরি আপনার ব্রাউজারেই হয়। কোনো PDF বা ছবি সার্ভারে সেভ হয় না।
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-mono tabular-nums text-xs font-bold text-slate-900 shadow-xs">
                <Phone className="w-3.5 h-3.5 text-green-700" />
                {CONTACT_PHONE}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-300 border border-amber-500/50 text-green-950 font-mono tabular-nums text-xs sm:text-sm font-extrabold shadow-sm ring-2 ring-amber-200/80">
                ₹30/মাস · ₹150/৬মাস · ₹250/বছর
              </span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-green-700 border border-green-800 text-white text-xs sm:text-sm font-extrabold shadow-sm ring-2 ring-green-200">
                <ShieldCheck className="w-4 h-4 text-yellow-300 shrink-0" />
                জিরো সার্ভার আপলোড
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp ({CONTACT_PHONE})
          </a>
          <button
            onClick={() => onNavigate(isAdmin ? 'admin' : 'subscription')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-slate-100 text-slate-900 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            {isAdmin ? <Users className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />}
            {isAdmin ? 'অ্যাডমিন ড্যাশবোর্ড' : 'প্ল্যান ও পেমেন্ট (₹30 থেকে)'}
          </button>
        </div>
      </div>

      {/* Live Subscription Strip if signed in as subscriber */}
      {subscriber && !isAdmin && (
        <div
          className={`border rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm ${
            subStatus === 'active'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div>
            <strong>{subscriber.name}</strong> · সাবস্ক্রিপশন:{' '}
            <strong className="uppercase">{subStatus}</strong> · মেয়াদ শেষ:{' '}
            <span className="font-mono tabular-nums">{formatDateBn(subscriber.expiryDate)}</span> (
            <span className="font-mono tabular-nums">{Math.max(0, daysRemaining(subscriber.expiryDate))}</span> দিন বাকি)
          </div>
          <button
            onClick={() => onNavigate('subscription')}
            className="text-xs font-semibold underline hover:no-underline"
          >
            বিস্তারিত / রিনিউ
          </button>
        </div>
      )}

      {/* Services Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">সব পরিষেবা ও ডিজিটাল টুলস</h2>
          <span className="text-xs text-slate-500">সার্ভারে কোনো ডকুমেন্ট সেভ হয় না</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                key={svc.id}
                onClick={() => onNavigate(svc.id)}
                className="group text-left bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4 hover:border-green-600 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-lg bg-green-50 text-green-800 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] text-slate-500">{svc.tag}</span>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-green-800 transition-colors">
                      {svc.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{svc.subtitle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-green-700 pt-2 border-t border-slate-100">
                  <span>ওপেন করুন</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
