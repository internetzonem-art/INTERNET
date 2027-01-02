import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Crop,
  Download,
  FilePlus2,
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
  FarmerCardData,
  ParseProgress,
  parseFarmerRegistrationPdf,
} from '../../lib/farmerCardEngine';
import {
  FARMER_NEW_DESIGNS,
  FarmerDpiOption,
  FarmerNewDesignId,
  FarmerNewDesignMeta,
  exportAllFarmerNewDesignsZip,
  exportFarmerNewDesignPdf,
  formatAadhaarDisplay,
  renderFarmerNewDesignSide,
} from '../../lib/farmerNewDesignsEngine';
import { downloadBlob, downloadDataUrl, loadImageFromFile, UNIVERSAL_IMAGE_ACCEPT } from '../../lib/clientTools';
import { enhancePhotoClientSide } from '../../lib/aiPhotoEnhance';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { ImageCropperModal } from './ImageCropper';

interface FarmerNewDesignStudioProps {
  onOpenSubscription?: () => void;
}

export function FarmerNewDesignStudio({ onOpenSubscription }: FarmerNewDesignStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const isLocked = !hasActiveAccess;

  const [data, setData] = useState<FarmerCardData>(EMPTY_FARMER_DATA);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [dpi, setDpi] = useState<FarmerDpiOption>(600);
  const [selectedId, setSelectedId] = useState<FarmerNewDesignId>('royal');
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState<ParseProgress | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [pdfFileName, setPdfFileName] = useState('');

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedDesign =
    FARMER_NEW_DESIGNS.find((d) => d.id === selectedId) ?? FARMER_NEW_DESIGNS[0];

  const requireId = (fn: () => void) => {
    if (isLocked) {
      onOpenSubscription?.();
      return;
    }
    fn();
  };

  // Live large Front & Back preview for the currently selected design
  useEffect(() => {
    if (frontCanvasRef.current) {
      void renderFarmerNewDesignSide(
        frontCanvasRef.current,
        'front',
        selectedId,
        data,
        photo,
        aadhaarNumber,
        1,
        isLocked
      );
    }
    if (backCanvasRef.current) {
      void renderFarmerNewDesignSide(
        backCanvasRef.current,
        'back',
        selectedId,
        data,
        photo,
        aadhaarNumber,
        1,
        isLocked
      );
    }
  }, [selectedId, data, photo, aadhaarNumber, isLocked]);

  const handleClearAndRestart = () => {
    setData(EMPTY_FARMER_DATA);
    setPhoto(null);
    setAadhaarNumber('');
    setProgress(null);
    setStatusMsg('');
    setErrMsg('');
    setPdfFileName('');
    setZipProgress(null);
    if (pdfInputRef.current) {
      pdfInputRef.current.value = '';
    }
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setStatusMsg('');
    setPdfFileName(file.name);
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
          ? '১২টি নতুন ডিজাইনের প্রিভিউ তৈরি হয়েছে! অ্যাক্টিভ ID না থাকায় কার্ডে দোকানের লোগো ওয়াটারমার্ক থাকবে এবং এডিট লক থাকবে।'
          : result.usedOcr
          ? 'AI OCR দিয়ে PDF বিশ্লেষণ সম্পন্ন! নিচে ১২টি ডিজাইনই তৈরি হয়েছে — কোনো বানান ভুল থাকলে এডিট করুন।'
          : 'PDF থেকে সব তথ্য সফলভাবে সংগ্রহ হয়েছে! নিচে ১২টি ডিজাইনই তৈরি হয়েছে।'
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

  const handleDownloadPdf = async (designId: FarmerNewDesignId, layout: 'cr80' | 'a4') => {
    setExportingId(`${designId}-${layout}`);
    try {
      const blob = await exportFarmerNewDesignPdf(
        designId,
        data,
        photo,
        aadhaarNumber,
        dpi,
        layout,
        isLocked
      );
      const safeId = (data.farmerId || data.enrollmentNumber || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '');
      downloadBlob(
        blob,
        `farmer-card-${designId}-${isLocked ? 'WATERMARK' : `${dpi}dpi`}-${safeId}${layout === 'a4' ? '-A4' : ''}.pdf`
      );
      if (!isLocked) {
        trackWork(
          'farmer_pvc',
          `Farmer New Design ${designId} (${layout === 'a4' ? 'A4' : `${dpi} DPI`} PDF)`
        );
      }
    } finally {
      setExportingId(null);
    }
  };

  const handleDownloadPng = async (designId: FarmerNewDesignId, side: 'front' | 'back') => {
    const scale: 1 | 2 = dpi === 600 ? 2 : 1;
    const c = document.createElement('canvas');
    await renderFarmerNewDesignSide(c, side, designId, data, photo, aadhaarNumber, scale, isLocked);
    downloadDataUrl(
      c.toDataURL('image/png'),
      `farmer-card-${designId}-${side}-${isLocked ? 'WATERMARK' : `${dpi}dpi`}.png`
    );
    if (!isLocked) {
      trackWork('farmer_pvc', `Farmer New Design ${designId} PNG (${side})`);
    }
  };

  const handleDownloadAllZip = async () => {
    setExportingId('all-zip');
    setZipProgress({ current: 0, total: FARMER_NEW_DESIGNS.length, name: 'শুরু হচ্ছে...' });
    try {
      const blob = await exportAllFarmerNewDesignsZip(
        data,
        photo,
        aadhaarNumber,
        dpi,
        isLocked,
        (current, total, name) => setZipProgress({ current, total, name })
      );
      const safeId = (data.farmerId || data.enrollmentNumber || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '');
      downloadBlob(
        blob,
        `farmer-id-all-12-designs-${isLocked ? 'WATERMARK' : `${dpi}dpi`}-${safeId}.zip`
      );
      if (!isLocked) {
        trackWork('farmer_pvc', `Farmer New Design All 12 ZIP (${dpi} DPI)`);
      }
    } catch {
      setErrMsg('ZIP তৈরি করা যায়নি। দয়া করে আলাদা আলাদা ডিজাইন ডাউনলোড করুন।');
    } finally {
      setExportingId(null);
      setZipProgress(null);
    }
  };

  const updateField = (key: keyof FarmerCardData, val: string) => {
    if (isLocked) return;
    setData((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Farmer ID New Design</h1>
          <p className="text-sm text-slate-600 mt-1">
            একবার Farmer Registration Form PDF আপলোড করুন — ১২টি নতুন ও ভিন্ন ডিজাইনে (প্রতিটি কার্ডে AgriStack লোগো সহ) 600 DPI ডাউনলোড করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={handleClearAndRestart}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-white border border-slate-300 text-slate-800 rounded-xl hover:bg-slate-50 shadow-sm whitespace-nowrap shrink-0"
          title="Clear and start again"
        >
          <FilePlus2 className="w-4 h-4 text-green-700" />
          <span>➕ নতুন PDF</span>
          <span className="text-[11px] font-medium text-slate-500 hidden sm:inline">Clear and start again</span>
        </button>
      </div>

      {onOpenSubscription && (
        <SubscriptionNotice
          toolName="Farmer ID New Design (ওয়াটারমার্ক ছাড়া ও এডিট আনলক)"
          onOpenSubscription={onOpenSubscription}
        />
      )}

      {/* Top Controls + Active Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50 transition-colors text-center">
            {parsing ? (
              <Loader2 className="w-7 h-7 text-green-700 animate-spin mb-2" />
            ) : (
              <FileText className="w-7 h-7 text-green-700 mb-2" />
            )}
            <span className="text-sm font-semibold text-slate-900">
              {parsing
                ? progress?.label || 'PDF বিশ্লেষণ হচ্ছে...'
                : pdfFileName
                ? `আপলোড হয়েছে: ${pdfFileName}`
                : 'Farmer Registration Form PDF আপলোড করুন'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              AI OCR (ইংরেজি + বাংলা) · একবার আপলোড করলেই ১২টি ডিজাইন তৈরি হবে
            </span>
            <input
              ref={pdfInputRef}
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

          {statusMsg && (
            <p className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg p-2.5">
              {statusMsg}
            </p>
          )}
          {errMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {errMsg}
            </p>
          )}

          {/* Optional Aadhaar Number */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800">
              আধার নম্বর (ইচ্ছা হলে) / Aadhaar Number (optional)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={14}
              value={aadhaarNumber}
              disabled={isLocked}
              onChange={(e) => setAadhaarNumber(formatAadhaarDisplay(e.target.value))}
              placeholder="1234 5678 9012"
              className="w-full px-3 py-2 text-sm font-mono tracking-wider border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:border-green-600"
            />
            <p className="text-[11px] text-slate-500">
              দিলে কার্ডের সামনে ও পিছনে সুন্দরভাবে প্রিন্ট হবে; খালি রাখলে কিছু দেখাবে না।
            </p>
          </div>

          {/* Print Quality / DPI Selector */}
          <div className="pt-2 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">ছাপার কোয়ালিটি / Quality</span>
              <span className="font-mono font-bold text-green-800">{dpi} DPI</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([600, 300] as FarmerDpiOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDpi(opt)}
                  className={`px-3 py-2 text-xs font-bold rounded-lg border transition-colors ${
                    dpi === opt
                      ? 'bg-green-700 text-white border-green-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50'
                  }`}
                >
                  {opt} DPI {opt === 600 ? '(সেরা প্রিন্ট)' : '(হালকা ফাইল)'}
                </button>
              ))}
            </div>
          </div>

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

          {/* Selected Design Quick Downloads */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                সিলেক্টেড: <strong className="text-green-800">{selectedDesign.nameBn}</strong>
              </span>
              <span className="font-mono text-[11px] text-slate-500">85.6 × 54 mm</span>
            </div>
            {isLocked && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2">
                অ্যাক্টিভ ID ছাড়া ডাউনলোড করলে কার্ডে <strong>Internetzone লোগো ওয়াটারমার্ক</strong> থাকবে। ওয়াটারমার্ক ছাড়া প্রিন্টের জন্য ₹30 সাবস্ক্রিপশন নিন।
              </p>
            )}
            <button
              type="button"
              disabled={exportingId !== null}
              onClick={() => void handleDownloadPdf(selectedId, 'cr80')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              {exportingId === `${selectedId}-cr80` ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {isLocked
                ? `PDF ডাউনলোড (ওয়াটারমার্ক সহ)`
                : `${dpi} DPI PVC PDF ডাউনলোড (Front + Back)`}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exportingId !== null}
                onClick={() => void handleDownloadPdf(selectedId, 'a4')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:bg-slate-300"
              >
                <Printer className="w-3.5 h-3.5" />
                {isLocked ? 'A4 (ওয়াটারমার্ক)' : 'A4 প্রিন্ট PDF'}
              </button>
              <button
                type="button"
                disabled={exportingId !== null}
                onClick={() => {
                  void handleDownloadPng(selectedId, 'front');
                  setTimeout(() => void handleDownloadPng(selectedId, 'back'), 300);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : `2× PNG (${dpi} DPI)`}
              </button>
            </div>
            <button
              type="button"
              disabled={exportingId !== null}
              onClick={() => void handleDownloadAllZip()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 disabled:opacity-60"
            >
              {exportingId === 'all-zip' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              {zipProgress
                ? `ZIP তৈরি হচ্ছে (${zipProgress.current}/${zipProgress.total}): ${zipProgress.name}`
                : `সব ১২টি ডিজাইন একসাথে ZIP ডাউনলোড (${dpi} DPI)`}
            </button>
          </div>

          {/* Quick Reset button inside panel */}
          <button
            type="button"
            onClick={handleClearAndRestart}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
          >
            <span>➕ নতুন PDF</span>
            <span className="text-[11px] font-normal text-slate-500">· Clear and start again</span>
          </button>
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
              <span>সামনের দিক (Front · {selectedDesign.nameBn} · {dpi} DPI)</span>
              <button
                type="button"
                onClick={() => void handleDownloadPng(selectedId, 'front')}
                className="text-green-700 hover:underline"
              >
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : 'Front PNG ডাউনলোড'}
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
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700">
              <span>পিছনের দিক (Back · জমির তথ্য ও সম্মতিপত্র)</span>
              <button
                type="button"
                onClick={() => void handleDownloadPng(selectedId, 'back')}
                className="text-green-700 hover:underline"
              >
                {isLocked ? 'PNG (ওয়াটারমার্ক)' : 'Back PNG ডাউনলোড'}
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

      {/* Print Verification Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-950 space-y-1">
        <p className="font-semibold">
          ছাপার আগে কার্ডের প্রতিটা তথ্য PDF-এর সঙ্গে মিলিয়ে নিন। প্রিন্ট করার সময় Scale 100% / Actual size রাখুন। কার্ডের মাপ 85.6 × 54 mm।
        </p>
        <p className="text-blue-800/90">
          Check every detail against the PDF before printing. Print at 100% (Actual size).
        </p>
      </div>

      {/* All 12 Designs Live Gallery */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-green-700" />
            <h2 className="text-base font-bold text-slate-900">সব ১২টি নতুন ডিজাইন (লাইভ প্রিভিউ ও ডাউনলোড)</h2>
          </div>
          <span className="text-xs text-slate-500">যেকোনো ডিজাইনে ক্লিক করে বড় প্রিভিউ দেখুন বা সরাসরি PDF / PNG ডাউনলোড করুন</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {FARMER_NEW_DESIGNS.map((design) => (
            <DesignGalleryCard
              key={design.id}
              design={design}
              selected={selectedId === design.id}
              data={data}
              photo={photo}
              aadhaarNumber={aadhaarNumber}
              isLocked={isLocked}
              dpi={dpi}
              exporting={exportingId === `${design.id}-cr80`}
              onSelect={() => {
                setSelectedId(design.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onDownloadPdf={() => void handleDownloadPdf(design.id, 'cr80')}
              onDownloadPng={() => {
                void handleDownloadPng(design.id, 'front');
                setTimeout(() => void handleDownloadPng(design.id, 'back'), 300);
              }}
            />
          ))}
        </div>
      </div>

      {/* Editable Extracted Details */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">কার্ডের তথ্য যাচাই / এডিট করুন</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isLocked
                ? 'অ্যাক্টিভ ID না নেওয়া পর্যন্ত তথ্য এডিট লক থাকবে।'
                : 'PDF থেকে তথ্য অটো-ফিল হবে; যেকোনো তথ্য বদলালে সব ১২টি ডিজাইনে সাথে সাথে আপডেট হবে।'}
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

      {/* Bottom Legal & Privacy Notice (Verbatim as requested) */}
      <div className="bg-amber-50/80 border border-amber-300 rounded-xl p-5 space-y-3 text-xs leading-relaxed text-slate-800">
        <p>
          ⚠️ এটি কোনো সরকারি পরিষেবা বা সরকারি ওয়েবসাইট নয়। UIDAI, আয়কর দফতর, নির্বাচন কমিশন, কৃষি দফতর বা কোনো সরকারি সংস্থার সঙ্গে আমাদের কোনো সম্পর্ক নেই। এই টুল কোনো আইডি কার্ড ইস্যু বা যাচাই করে না, শুধু আপনার বেছে নেওয়া ফাইল ক্রপ করে প্রিন্টের জন্য সাজায়। শুধুমাত্র নিজের, অথবা মালিকের অনুমতি আছে এমন ডকুমেন্ট ব্যবহার করুন। জাল বা পরিবর্তিত ডকুমেন্ট তৈরি করা আইনত অপরাধ।
        </p>
        <p className="font-semibold text-green-900">
          🔒 আপনার ফাইল আপনার ব্রাউজারেই প্রসেস হয়। আমাদের সার্ভারে আপলোড বা সেভ হয় না।
        </p>
        <div className="pt-2 border-t border-amber-200/80 space-y-2 text-slate-700">
          <p>
            ⚠️ This is not a government service or a government website. We are not affiliated with UIDAI, the Income Tax Department, the Election Commission, the Agriculture Department or any government body. This tool does not issue or verify any ID card; it only crops and arranges the file you choose for printing. Use only your own documents, or documents whose owner has permitted you. Making forged or altered documents is a punishable offence.
          </p>
          <p className="font-semibold text-green-900">
            🔒 Your file is processed in your own browser. It is not uploaded to or saved on our server.
          </p>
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

function DesignGalleryCard({
  design,
  selected,
  data,
  photo,
  aadhaarNumber,
  isLocked,
  dpi,
  exporting,
  onSelect,
  onDownloadPdf,
  onDownloadPng,
}: {
  design: FarmerNewDesignMeta;
  selected: boolean;
  data: FarmerCardData;
  photo: HTMLImageElement | null;
  aadhaarNumber: string;
  isLocked: boolean;
  dpi: FarmerDpiOption;
  exporting: boolean;
  onSelect: () => void;
  onDownloadPdf: () => void;
  onDownloadPng: () => void;
}) {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!thumbRef.current) return;
    void renderFarmerNewDesignSide(
      thumbRef.current,
      'front',
      design.id,
      data,
      photo,
      aadhaarNumber,
      0.45,
      isLocked
    );
  }, [design.id, data, photo, aadhaarNumber, isLocked]);

  return (
    <div
      className={`rounded-xl border overflow-hidden flex flex-col bg-white transition-all ${
        selected ? 'border-green-700 ring-2 ring-green-600/30 shadow-md' : 'border-slate-200 hover:border-green-400'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="w-full p-2 bg-slate-100 text-left relative group"
      >
        <canvas ref={thumbRef} className="w-full h-auto rounded-lg shadow-sm block" />
        {selected && (
          <span className="absolute top-3 right-3 w-6 h-6 rounded-full bg-green-700 text-white flex items-center justify-center shadow">
            <Check className="w-3.5 h-3.5" />
          </span>
        )}
      </button>
      <div className="p-2.5 flex items-center justify-between gap-2 border-t border-slate-100">
        <button type="button" onClick={onSelect} className="flex items-center gap-2 min-w-0 text-left">
          <span
            className="w-4 h-4 rounded shrink-0 border border-black/15"
            style={{ background: `linear-gradient(135deg, ${design.swatch} 55%, ${design.swatch2} 100%)` }}
          />
          <span className="text-xs font-bold text-slate-800 truncate">{design.nameBn}</span>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={onDownloadPdf}
            title={`${dpi} DPI PDF ডাউনলোড`}
            className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-slate-300"
          >
            {exporting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
            PDF
          </button>
          <button
            type="button"
            onClick={onDownloadPng}
            title={`PNG ডাউনলোড (${dpi} DPI)`}
            className="px-2 py-1 text-[10px] font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
          >
            PNG
          </button>
        </div>
      </div>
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
