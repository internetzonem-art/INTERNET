import React, { useEffect, useRef, useState } from 'react';
import {
  Crop,
  Download,
  FileText,
  Loader2,
  Lock,
  Palette,
  Printer,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  EMPTY_FARMER_DATA,
  FARMER_CARD_THEMES,
  FarmerCardData,
  ParseProgress,
  exportFarmerCardPdf600Dpi,
  parseFarmerRegistrationPdf,
  renderFarmerCardSide,
} from '../../lib/farmerCardEngine';
import { downloadBlob, downloadDataUrl, loadImageFromFile, UNIVERSAL_IMAGE_ACCEPT } from '../../lib/clientTools';
import { enhancePhotoClientSide } from '../../lib/aiPhotoEnhance';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { ImageCropperModal } from './ImageCropper';

interface FarmerPvcMakerProps {
  onOpenSubscription?: () => void;
}

export function FarmerPvcMaker({ onOpenSubscription }: FarmerPvcMakerProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const isLocked = !hasActiveAccess;

  const [data, setData] = useState<FarmerCardData>(EMPTY_FARMER_DATA);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [themeId, setThemeId] = useState<string>('green');
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [exporting, setExporting] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [enhancing, setEnhancing] = useState(false);

  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const theme = FARMER_CARD_THEMES.find((t) => t.id === themeId) ?? FARMER_CARD_THEMES[0];

  const requireId = (fn: () => void) => {
    if (isLocked) {
      onOpenSubscription?.();
      return;
    }
    fn();
  };

  // Re-render live Front & Back previews — bake shop logo watermark directly on pixels when locked!
  useEffect(() => {
    if (frontCanvasRef.current) {
      void renderFarmerCardSide(frontCanvasRef.current, 'front', data, photo, theme, 1, isLocked);
    }
    if (backCanvasRef.current) {
      void renderFarmerCardSide(backCanvasRef.current, 'back', data, photo, theme, 1, isLocked);
    }
  }, [data, photo, theme, isLocked]);

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setStatusMsg('');
    setParsing(true);
    setProgress({ percent: 5, label: 'PDF খোলা হচ্ছে...' });

    try {
      const result = await parseFarmerRegistrationPdf(file, (p) => setProgress(p));
      setData(result.data);
      if (result.photo) {
        setPhoto(result.photo);
      }
      setStatusMsg(
        isLocked
          ? 'প্রিভিউ তৈরি হয়েছে! অ্যাক্টিভ ID না থাকায় কার্ডে দোকানের লোগো ওয়াটারমার্ক থাকবে এবং এডিট লক থাকবে।'
          : result.usedOcr
          ? 'AI OCR দিয়ে PDF বিশ্লেষণ সম্পন্ন! কোনো বাংলা/ইংরেজি বানান ভুল থাকলে নিচের বক্সে ঠিক করে নিন।'
          : 'PDF থেকে সব তথ্য সফলভাবে সংগ্রহ হয়েছে!'
      );
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? `PDF বিশ্লেষণ ব্যর্থ: ${err.message}`
          : 'PDF পড়া যায়নি। সঠিক Farmer Registration Form PDF আপলোড করুন।'
      );
      setProgress(null);
    } finally {
      setParsing(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isLocked) {
      onOpenSubscription?.();
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const loaded = await loadImageFromFile(file);
      setPhoto(loaded);
    } catch {
      setErrMsg('ফটো লোড করা যায়নি।');
    }
  };

  const handleEnhancePhoto = async () => {
    if (isLocked) {
      onOpenSubscription?.();
      return;
    }
    if (!photo) return;
    setEnhancing(true);
    try {
      const out = await enhancePhotoClientSide(photo, { mode: 'portrait', strength: 68 });
      setPhoto(out);
    } catch {
      setErrMsg('ফটো এনহ্যান্স করা যায়নি।');
    } finally {
      setEnhancing(false);
    }
  };

  const handleDownloadPdf = async (layout: 'cr80' | 'a4') => {
    setExporting(true);
    try {
      // Always stamp shop logo watermark directly into downloaded PDF when user lacks active ID
      const blob = await exportFarmerCardPdf600Dpi(data, photo, theme, layout, isLocked);
      const safeId = (data.farmerId || data.enrollmentNumber || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '');
      downloadBlob(
        blob,
        `farmer-card-${theme.id}-${isLocked ? 'WATERMARK' : '600dpi'}-${safeId}${layout === 'a4' ? '-A4' : ''}.pdf`
      );
      if (!isLocked) {
        trackWork('farmer_pvc', layout === 'a4' ? 'Farmer PVC A4 PDF' : 'Farmer PVC 600 DPI PDF');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadPng = async (side: 'front' | 'back') => {
    const c = document.createElement('canvas');
    await renderFarmerCardSide(c, side, data, photo, theme, 2, isLocked);
    downloadDataUrl(
      c.toDataURL('image/png'),
      `farmer-card-${theme.id}-${side}-${isLocked ? 'WATERMARK' : '600dpi'}.png`
    );
    if (!isLocked) {
      trackWork('farmer_pvc', `Farmer PVC PNG (${side})`);
    }
  };

  const updateField = (key: keyof FarmerCardData, val: string) => {
    if (isLocked) return;
    setData((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="space-y-6">
      {onOpenSubscription && (
        <SubscriptionNotice
          toolName="ফার্মার PVC কার্ড মেকার (ওয়াটারমার্ক ছাড়া ও এডিট আনলক)"
          onOpenSubscription={onOpenSubscription}
        />
      )}

      {/* Top Upload & Theme Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">ফার্মার PVC কার্ড মেকার</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              AgriStack / Farmer Registration Form PDF আপলোড করুন — ব্রাউজারেই অটো অ্যানালাইসিস ও 600 DPI PVC কার্ড তৈরি হবে। কোনো ডেটা সার্ভারে সেভ হয় না।
            </p>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50 transition-colors text-center">
            {parsing ? (
              <Loader2 className="w-7 h-7 text-green-700 animate-spin mb-2" />
            ) : (
              <FileText className="w-7 h-7 text-green-700 mb-2" />
            )}
            <span className="text-sm font-semibold text-slate-900">
              {parsing
                ? progress?.label || 'PDF বিশ্লেষণ হচ্ছে...'
                : 'Farmer Registration Form PDF আপলোড করুন'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              AI OCR (ইংরেজি + বাংলা) · স্ক্যান বা ডিজিটাল সব PDF কাজ করবে
            </span>
            <input
              type="file"
              accept="application/pdf"
              disabled={parsing}
              onChange={handlePdfUpload}
              className="hidden"
            />
          </label>

          {parsing && progress && (
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-600 transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          )}

          {statusMsg && <p className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg p-2.5">{statusMsg}</p>}
          {errMsg && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{errMsg}</p>}

          {/* Photo Controls */}
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">ফার্মারের ফটো</span>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800">
                  <Lock className="w-3 h-3" /> ID নিলে এডিট খুলবে
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label
                onClick={(e) => {
                  if (isLocked) {
                    e.preventDefault();
                    onOpenSubscription?.();
                  }
                }}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 ${
                  isLocked ? 'opacity-55 cursor-pointer' : 'hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5 text-green-700" />
                ফটো দিন
                <input
                  type="file"
                  accept={UNIVERSAL_IMAGE_ACCEPT}
                  disabled={isLocked}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                disabled={!photo}
                onClick={() => requireId(() => setCropOpen(true))}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold bg-white border border-slate-300 rounded-lg disabled:opacity-50 text-slate-800 ${
                  isLocked ? 'opacity-55' : 'hover:bg-slate-50'
                }`}
              >
                <Crop className="w-3.5 h-3.5 text-green-700" />
                ক্রপ
              </button>
              <button
                type="button"
                disabled={!photo || enhancing}
                onClick={() => void handleEnhancePhoto()}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold bg-amber-50 border border-amber-300 rounded-lg disabled:opacity-50 text-amber-900 ${
                  isLocked ? 'opacity-55' : 'hover:bg-amber-100'
                }`}
              >
                {enhancing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                )}
                এনহ্যান্স
              </button>
            </div>
          </div>

          {/* 8 Card Designs Picker */}
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Palette className="w-3.5 h-3.5 text-green-700" />
              কার্ড ডিজাইন সিলেক্ট করুন (৮টি প্রিমিয়াম থিম)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FARMER_CARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setThemeId(t.id)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-all ${
                    themeId === t.id
                      ? 'border-green-700 bg-green-50 ring-1 ring-green-700'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                    style={{
                      background: `linear-gradient(135deg, ${t.headerBg} 55%, ${t.accentBar} 100%)`,
                    }}
                  />
                  <span className="text-[11px] font-semibold text-slate-800 truncate">{t.nameBn}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Downloads */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            {isLocked && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                অ্যাক্টিভ ID ছাড়া ডাউনলোড করলে কার্ডে <strong>Internetzone লোগো ওয়াটারমার্ক</strong> বসে যাবে। ওয়াটারমার্ক ছাড়া 600 DPI প্রিন্টের জন্য ₹30 সাবস্ক্রিপশন নিন।
              </p>
            )}
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPdf('cr80')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {isLocked
                ? 'PDF ডাউনলোড (লোগো ওয়াটারমার্ক সহ)'
                : '600 DPI PVC PDF ডাউনলোড (Front + Back)'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadPdf('a4')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800"
              >
                <Printer className="w-3.5 h-3.5" />
                {isLocked ? 'A4 (ওয়াটারমার্ক)' : 'A4 প্রিন্ট PDF'}
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDownloadPng('front');
                  setTimeout(() => void handleDownloadPng('back'), 300);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : '2× PNG (600 DPI)'}
              </button>
            </div>
          </div>
        </div>

        {/* Live Front & Back Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>সামনের দিক (Front Side · CR80 85.6 × 54 mm)</span>
              <button
                type="button"
                onClick={() => void handleDownloadPng('front')}
                className="text-green-700 hover:underline"
              >
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : 'PNG ডাউনলোড'}
              </button>
            </div>
            <div className="bg-slate-100 rounded-lg p-3 flex items-center justify-center">
              <canvas
                ref={frontCanvasRef}
                className="w-full h-auto max-w-[680px] rounded-xl shadow-md border border-slate-200"
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>পিছনের দিক (Back Side · জমির তথ্য ও সম্মতিপত্র)</span>
              <button
                type="button"
                onClick={() => void handleDownloadPng('back')}
                className="text-green-700 hover:underline"
              >
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : 'PNG ডাউনলোড'}
              </button>
            </div>
            <div className="bg-slate-100 rounded-lg p-3 flex items-center justify-center">
              <canvas
                ref={backCanvasRef}
                className="w-full h-auto max-w-[680px] rounded-xl shadow-md border border-slate-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Editable Extracted Details (Locked until active ID) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">কার্ডের তথ্য যাচাই / এডিট করুন</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isLocked
                ? 'অ্যাক্টিভ ID না নেওয়া পর্যন্ত তথ্য এডিট লক থাকবে।'
                : 'PDF থেকে তথ্য অটো-ফিল হবে; যেকোনো বাংলা বা ইংরেজি বানান বদলালে উপরের লাইভ কার্ড সাথে সাথে আপডেট হবে।'}
            </p>
          </div>
          {isLocked && onOpenSubscription && (
            <button
              type="button"
              onClick={onOpenSubscription}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700"
            >
              <Lock className="w-3.5 h-3.5" />
              এডিট আনলক করুন (₹30)
            </button>
          )}
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs ${isLocked ? 'opacity-65' : ''}`}>
          <Field label="Enrollment Number" value={data.enrollmentNumber} disabled={isLocked} onChange={(v) => updateField('enrollmentNumber', v)} />
          <Field label="Farmer ID" value={data.farmerId} disabled={isLocked} onChange={(v) => updateField('farmerId', v)} />
          <Field label="নাম (বাংলায়)" value={data.nameBn} disabled={isLocked} onChange={(v) => updateField('nameBn', v)} />
          <Field label="Name (English)" value={data.nameEn} disabled={isLocked} onChange={(v) => updateField('nameEn', v)} />

          <Field label="লিঙ্গ / Gender" value={data.gender} disabled={isLocked} onChange={(v) => updateField('gender', v)} />
          <Field label="শ্রেণি / Category" value={data.category} disabled={isLocked} onChange={(v) => updateField('category', v)} />
          <Field label="জন্ম তারিখ / DOB" value={data.dob} disabled={isLocked} onChange={(v) => updateField('dob', v)} />
          <Field label="বয়স / Age" value={data.age} disabled={isLocked} onChange={(v) => updateField('age', v)} />

          <Field label="Identifier Name (বাংলা)" value={data.identifierNameBn} disabled={isLocked} onChange={(v) => updateField('identifierNameBn', v)} />
          <Field label="Identifier Name (English)" value={data.identifierNameEn} disabled={isLocked} onChange={(v) => updateField('identifierNameEn', v)} />
          <Field label="মোবাইল / Mobile" value={data.mobile} disabled={isLocked} onChange={(v) => updateField('mobile', v)} />
          <Field label="ইমেল / Email" value={data.email} disabled={isLocked} onChange={(v) => updateField('email', v)} />

          <Field label="কৃষকের ধরন / Type" value={data.farmerType} disabled={isLocked} onChange={(v) => updateField('farmerType', v)} />
          <Field label="পেশা / Occupation" value={data.occupation} disabled={isLocked} onChange={(v) => updateField('occupation', v)} />
          <Field label="মোট জমি (Hectare)" value={data.totalLandArea} disabled={isLocked} onChange={(v) => updateField('totalLandArea', v)} />
          <Field label="জমির সংখ্যা / Lands" value={data.landsOwned} disabled={isLocked} onChange={(v) => updateField('landsOwned', v)} />

          <div className="sm:col-span-2">
            <Field label="ঠিকানা (English)" value={data.addressEn} disabled={isLocked} onChange={(v) => updateField('addressEn', v)} />
          </div>
          <Field label="ঠিকানা (বাংলায়)" value={data.addressBn} disabled={isLocked} onChange={(v) => updateField('addressBn', v)} />
          <Field label="সম্মতির তারিখ / Date" value={data.consentDate} disabled={isLocked} onChange={(v) => updateField('consentDate', v)} />
        </div>
      </div>

      {cropOpen && photo && !isLocked && (
        <ImageCropperModal
          image={photo}
          title="ফার্মারের ছবি কাস্টম ক্রপ করুন"
          initialAspect="passport"
          onApply={(cropped) => {
            setPhoto(cropped);
            setCropOpen(false);
          }}
          onCancel={() => setCropOpen(false)}
        />
      )}
    </div>
  );
}

function Field({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        disabled={disabled}
        readOnly={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed focus:outline-none focus:border-green-600"
      />
    </div>
  );
}
