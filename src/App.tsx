import React, { useState } from 'react';
import {
  BookOpen,
  CreditCard,
  Crop,
  FileDown,
  FileText,
  Globe,
  Heart,
  Home,
  Image as ImageIcon,
  Images,
  LayoutTemplate,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Minimize2,
  Phone,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sprout,
  Users,
  X,
} from 'lucide-react';
import { APP_LOGO_PATH, CONTACT_PHONE, PLAN_DAYS, PLAN_PRICE } from './lib/firebase';
import { AppSectionId } from './lib/types';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNoticeBanner } from './components/TopNoticeBanner';
import { CustomerLoginModal } from './components/CustomerLoginModal';
import { PaidToolGate } from './components/SubscriptionGate';
import { OverviewView } from './components/views/OverviewView';
import { PhotoStudio } from './components/tools/PhotoStudio';
import { ImageToolsStudio } from './components/tools/ImageToolsStudio';
import { MultiplePassportStudio } from './components/tools/MultiplePassportStudio';
import { CardPvcStudio } from './components/tools/CardPvcStudio';
import { A4DocumentScannerStudio } from './components/tools/A4DocumentScannerStudio';
import { ColorAadhaarPrintStudio } from './components/tools/ColorAadhaarPrintStudio';
import { FarmerPvcMaker } from './components/tools/FarmerPvcMaker';
import { FarmerNewDesignStudio } from './components/tools/FarmerNewDesignStudio';
import { PdfToolsStudio } from './components/tools/PdfToolsStudio';
import { PdfCropperStudio } from './components/tools/PdfCropperStudio';
import { SizeCompressorStudio } from './components/tools/SizeCompressorStudio';
import { TemplatesStudio } from './components/tools/TemplatesStudio';
import { MarriageCardStudio } from './components/tools/MarriageCardStudio';
import { GovtPortalsView } from './components/views/GovtPortalsView';
import { GovtSchemeFormsView } from './components/views/GovtSchemeFormsView';
import { FormsGuidesView } from './components/views/FormsGuidesView';
import { SubscriptionView } from './components/views/SubscriptionView';
import { AdminDashboard } from './components/views/AdminDashboard';
import { PoliciesView } from './components/views/PoliciesView';

const NAV_ITEMS: {
  id: AppSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  paid?: boolean;
}[] = [
  { id: 'overview', label: 'হোম / ড্যাশবোর্ড', icon: Home },
  { id: 'photo-studio', label: 'ফটো ও সিগনেচার', icon: ImageIcon, paid: true },
  { id: 'image-tools', label: 'ইমেজ টুলস (৩০টি)', icon: Images, paid: true },
  { id: 'multi-passport', label: 'মাল্টি পাসপোর্ট (৬ জন)', icon: Users, paid: true },
  { id: 'card-pvc', label: 'PVC কার্ড ও স্ক্যান', icon: CreditCard, paid: true },
  { id: 'a4-scanner', label: 'A4 ডকুমেন্ট স্ক্যানার', icon: ScanLine, paid: true },
  { id: 'color-aadhaar', label: 'কালার আধার প্রিন্ট', icon: Sparkles, paid: true },
  { id: 'farmer-pvc', label: 'ফার্মার PVC কার্ড মেকার', icon: Sprout, paid: true },
  { id: 'farmer-new-design', label: 'Farmer ID New Design', icon: Sparkles, paid: true },
  { id: 'pdf-tools', label: 'PDF টুলস', icon: FileText, paid: true },
  { id: 'pdf-cropper', label: 'PDF ক্রপার', icon: Crop, paid: true },
  { id: 'size-compressor', label: 'সাইজ কমপ্রেসার (KB/MB)', icon: Minimize2, paid: true },
  { id: 'templates', label: 'টেমপ্লেট ও কার্ড', icon: LayoutTemplate, paid: true },
  { id: 'marriage-card', label: 'বিয়ের কার্ড মেকার', icon: Heart, paid: true },
  { id: 'govt-portals', label: 'সরকারি ওয়েবসাইট', icon: Globe, paid: true },
  { id: 'scheme-forms', label: 'সরকারি প্রকল্পের ফর্ম', icon: FileDown, paid: true },
  { id: 'forms-guides', label: 'ফর্ম ও গাইড', icon: BookOpen, paid: true },
  { id: 'subscription', label: 'সাবস্ক্রিপশন (₹30/150/250)', icon: Phone },
  { id: 'policies', label: 'প্রাইভেসি ও নীতি', icon: ShieldCheck },
];

function AppShell() {
  const {
    user,
    isAdmin,
    subscriber,
    hasActiveAccess,
    authReady,
    authLoading,
    setCustomerLoginOpen,
    logout,
  } = useAuth();
  const [section, setSection] = useState<AppSectionId>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const navigate = (next: AppSectionId) => {
    setSection(next);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentLabel =
    section === 'admin'
      ? 'অ্যাডমিন প্যানেল'
      : NAV_ITEMS.find((n) => n.id === section)?.label ?? 'Internetzone';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-green-200">
      {/* Brand Lockup */}
      <div className="px-4 py-4 border-b-2 border-yellow-400 bg-gradient-to-r from-green-800 to-green-700 flex items-center justify-between gap-2">
        <button onClick={() => navigate('overview')} className="flex items-center gap-3 text-left min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-yellow-300 bg-black shrink-0 flex items-center justify-center shadow-sm">
            <img
              src={APP_LOGO_PATH}
              alt="Internetzone"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-base font-extrabold text-white leading-tight truncate">Internetzone</div>
            <div className="text-[11px] font-semibold text-yellow-300 truncate">ডিজিটাল সার্ভিস সেন্টার</div>
          </div>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-green-100 hover:text-white rounded-lg"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links (Admin intentionally hidden behind @ at bottom) */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                active
                  ? 'bg-green-100 text-green-950 border-l-4 border-green-700'
                  : 'text-slate-600 hover:bg-green-50 hover:text-green-950'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-green-700' : 'text-slate-400'}`} />
              <span className="truncate flex-1 text-left">{item.label}</span>
              {item.paid && !hasActiveAccess && (
                <Lock className="w-3 h-3 shrink-0 text-amber-600/80" aria-label="Paid tool" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Quiet Contact & Privacy Footer + hidden @ admin trigger */}
      <div className="p-4 border-t border-green-100 space-y-2 text-xs text-slate-600 bg-green-50/40">
        <div className="font-mono tabular-nums font-semibold text-slate-900">যোগাযোগ: {CONTACT_PHONE}</div>
        <div className="px-2.5 py-1.5 rounded-lg bg-amber-200/90 border border-amber-400/60 text-green-950 font-mono tabular-nums font-extrabold text-[11px] text-center shadow-xs">
          ₹30/মাস · ₹150/৬মাস · ₹250/বছর
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-green-700 text-white font-bold">
            জিরো সার্ভার আপলোড
          </span>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="text-slate-300 hover:text-green-700 font-mono text-sm leading-none px-1 py-0.5 rounded transition-colors select-none"
            aria-label="@"
          >
            @
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f0fdf4] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-20 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] h-full z-50">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Admin-managed Top Banner / Notice */}
        <TopNoticeBanner />

        {/* Top Bar */}
        <header className="sticky top-0 z-10 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-900 truncate whitespace-nowrap">
              {currentLabel}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate max-w-[240px]">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isAdmin || hasActiveAccess ? 'bg-green-500' : 'bg-red-500'
                  }`}
                />
                <span className="truncate">
                  {isAdmin
                    ? 'Admin'
                    : subscriber
                    ? `${subscriber.name} (${subscriber.phone})`
                    : user.phone || user.name}
                  {' · '}
                  {isAdmin ? 'সক্রিয়' : hasActiveAccess ? 'Active' : 'নিষ্ক্রিয়'}
                </span>
              </span>
            )}
            {!authReady ? null : user ? (
              <button
                onClick={() => void logout()}
                disabled={authLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                লগআউট
              </button>
            ) : (
              <button
                onClick={() => setCustomerLoginOpen(true)}
                disabled={authLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-green-700 hover:bg-green-800 text-white border border-green-800/30 rounded-lg shadow-sm whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                কাস্টমার লগইন
              </button>
            )}
          </div>
        </header>

        {/* Active Section */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {section === 'overview' && <OverviewView onNavigate={navigate} />}
          {section === 'photo-studio' && (
            <PaidToolGate
              toolName="ফটো ও সিগনেচার প্রো স্টুডিও"
              description="AI ব্যাকগ্রাউন্ড রিমুভার, AI ফটো এনহ্যান্স, পাসপোর্ট শিট (4×6 / 26×34 / কাস্টম), KB রিসাইজ, মার্জ ও সিগনেচার ক্লিনার।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <PhotoStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'image-tools' && (
            <PaidToolGate
              toolName="ইমেজ টুলস / Image Tools (৩০টি টুল)"
              description="KB কমপ্রেস (5KB–2MB), রিসাইজ (px/cm/mm/in), রিয়েল DPI, ক্রপ, রোটেট, ফ্লিপ, বর্ডার, রাউন্ড কর্নার, ওয়াটারমার্ক, ব্লার, পিক্সেলেট, PAN/SSC/UPSC, ফ্যাভিকন ও ফরম্যাট কনভার্টার।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <ImageToolsStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'multi-passport' && (
            <PaidToolGate
              toolName="মাল্টিপল পাসপোর্ট ফটো মেকার (সর্বোচ্চ ৬ জন)"
              description="একই A4 বা 4×6 পেজে সর্বোচ্চ ৬ জন আলাদা মানুষের পাসপোর্ট ছবি — ক্রপ, AI এনহ্যান্স, AI ব্যাকগ্রাউন্ড রিমুভ, নাম/তারিখ ও 300–1200 DPI প্রিন্ট।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <MultiplePassportStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'card-pvc' && (
            <PaidToolGate
              toolName="PVC কার্ড ও ডকুমেন্ট স্ক্যান"
              description="e-Aadhaar, PAN, Voter ও Ration PDF ক্রপ, বাল্ক ZIP এবং A4 ডকুমেন্ট স্ক্যানার।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <CardPvcStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'a4-scanner' && (
            <PaidToolGate
              toolName="A4 ডকুমেন্ট স্ক্যানার (মাল্টি-পেজ)"
              description="একসাথে একাধিক ডকুমেন্ট ছবি বা PDF স্ক্যান করুন — 4-কোণ সোজা, Xerox B&W মোড, ক্রম পরিবর্তন ও একসাথে A4 PDF / ZIP ডাউনলোড।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <A4DocumentScannerStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'color-aadhaar' && (
            <PaidToolGate
              toolName="কালার আধার প্রিন্ট / Color Aadhaar Print"
              description="আধার PDF থেকে ফ্রন্ট ও ব্যাক অটো-ক্রপ করে সাদা (আসল) বা ত্রিবর্ণ (কালার) থিমে 300/600/1200 DPI, A4 ও 4×6 ফোল্ড-ল্যামিনেশন শিটে ডাউনলোড।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <ColorAadhaarPrintStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'farmer-pvc' && (
            <PaidToolGate
              toolName="ফার্মার PVC কার্ড মেকার"
              description="Farmer Registration Form PDF থেকে অটো তথ্য ও ছবি নিয়ে ৮টি প্রিমিয়াম ডিজাইনে 600 DPI CR80 কার্ড তৈরি।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 tracking-tight">ফার্মার PVC কার্ড মেকার</h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Farmer Registration Form PDF থেকে অটো তথ্য ও ছবি নিয়ে ৮টি প্রিমিয়াম ডিজাইনে 600 DPI CR80 কার্ড তৈরি করুন · পেইড প্রো টুল (ব্রাউজারেই প্রসেস হয়)
                  </p>
                </div>
                <FarmerPvcMaker onOpenSubscription={() => navigate('subscription')} />
              </div>
            </PaidToolGate>
          )}
          {section === 'farmer-new-design' && (
            <PaidToolGate
              toolName="Farmer ID New Design (১২টি প্রিমিয়াম ডিজাইন)"
              description="Farmer Registration Form PDF থেকে অটো তথ্য ও ছবি নিয়ে ১২টি নতুন রিফ্রেশড ডিজাইনে (প্রতিটি কার্ডে AgriStack লোগো সহ) 600 DPI CR80 কার্ড তৈরি ও ডাউনলোড।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <FarmerNewDesignStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'pdf-tools' && (
            <PaidToolGate
              toolName="PDF প্রো টুলস"
              description="ইমেজ থেকে PDF, PDF মার্জ, পেজ স্প্লিট ও PDF থেকে ইমেজ কনভার্টার।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <PdfToolsStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'pdf-cropper' && (
            <PaidToolGate
              toolName="PDF ক্রপার (PDF Cropper)"
              description="যেকোনো PDF পৃষ্ঠা টেনে ক্রপ করুন — Lossless ভেক্টর PDF, পাসওয়ার্ড সাপোর্ট এবং PNG/JPG/ZIP ডাউনলোড।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <PdfCropperStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'size-compressor' && (
            <PaidToolGate
              toolName="Image ও PDF সাইজ কমপ্রেসার (KB ↔ MB)"
              description="যেকোনো Image বা PDF ফাইলের সাইজ ম্যানুয়ালি নিজের পছন্দমতো KB বা MB-তে কমপ্রেস করুন।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <SizeCompressorStudio />
            </PaidToolGate>
          )}
          {section === 'templates' && (
            <PaidToolGate
              toolName="টেমপ্লেট, কার্ড ও জেনারেটর"
              description="বয়স ক্যালকুলেটর, রেজুমে, বংশতালিকা, OMR শিট, ভিজিটিং কার্ড, রাবার স্ট্যাম্প, কভার পেজ ও ক্যাশ মেমো।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <TemplatesStudio onOpenSubscription={() => navigate('subscription')} />
            </PaidToolGate>
          )}
          {section === 'marriage-card' && (
            <PaidToolGate
              toolName="বিয়ের কার্ড মেকার · Marriage Card Maker"
              description="৫০টি মৌলিক ডিজাইন (২০ হিন্দু · ২০ মুসলিম · ১০ অন্যান্য) — বাংলা ও ইংরেজি, কাপল ফটো, A4 / 5×7 / WhatsApp PDF, PNG ও JPG।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <MarriageCardStudio />
            </PaidToolGate>
          )}
          {section === 'govt-portals' && (
            <PaidToolGate
              toolName="সরকারি ওয়েবসাইট ডিরেক্টরি"
              description="WB e-District, আধার, প্যান, ভোটার, রেশন, লক্ষ্মীর ভাণ্ডার, বাংলার ভূমি সহ ৪০+ অফিসিয়াল পোর্টাল লিংক।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <GovtPortalsView />
            </PaidToolGate>
          )}
          {section === 'scheme-forms' && (
            <PaidToolGate
              toolName="সরকারি প্রকল্পের ফর্ম"
              description="অন্নপূর্ণা প্রকল্প সহ বিভিন্ন সরকারি প্রকল্পের আপলোড করা আবেদনপত্র সরাসরি ডাউনলোড করুন।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <GovtSchemeFormsView />
            </PaidToolGate>
          )}
          {section === 'forms-guides' && (
            <PaidToolGate
              toolName="ফর্ম, চেকলিস্ট ও গাইড"
              description="প্রিন্টেবল আবেদনপত্র, প্রয়োজনীয় নথির তালিকা ও ডিজিটাল সার্ভিস সেন্টার গাইড।"
              onOpenSubscription={() => navigate('subscription')}
            >
              <FormsGuidesView />
            </PaidToolGate>
          )}
          {section === 'subscription' && <SubscriptionView />}
          {section === 'admin' && <AdminDashboard />}
          {section === 'policies' && <PoliciesView />}
        </main>

        {/* Minimal Footer with discreet @ admin access */}
        <footer className="border-t border-green-200 bg-white px-4 sm:px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>© {new Date().getFullYear()} Internetzone · আপনার ডিজিটাল সার্ভিস সেন্টার</span>
          <div className="flex items-center gap-3">
            <a href={`tel:${CONTACT_PHONE}`} className="font-mono hover:text-green-800">
              {CONTACT_PHONE}
            </a>
            <span aria-hidden="true">·</span>
            <button onClick={() => navigate('policies')} className="hover:text-green-800">
              প্রাইভেসি ও নীতি
            </button>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="text-slate-300 hover:text-green-700 font-mono text-sm leading-none px-1 select-none transition-colors"
              aria-label="@"
            >
              @
            </button>
          </div>
        </footer>
      </div>

      {/* Customer Mobile + Password Login Modal */}
      <CustomerLoginModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
