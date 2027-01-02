import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, Crop, Download, FileArchive, Lock, Printer, RotateCw, ScanLine, Upload } from 'lucide-react';
import {
  canvasToBlob,
  createZipAndDownload,
  downloadBlob,
  downloadDataUrl,
  drawStyledImage,
  imagesToPdfBlob,
  loadImageFromDataUrl,
  loadImageFromFile,
  renderPdfPagesToImages,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { ImageCropperModal } from './ImageCropper';
import { FourCornerStraightenerModal } from './FourCornerStraightenerModal';
import { WatermarkOverlay } from '../WatermarkOverlay';

type CardTab = 'pvc-crop' | 'bulk-crop' | 'doc-scanner';

interface CardPvcStudioProps {
  onOpenSubscription: () => void;
}

const CARD_PRESETS = [
  { id: 'aadhaar', label: 'Aadhaar PVC (Front & Back)', wMm: 85.6, hMm: 54 },
  { id: 'pan', label: 'PAN Card PVC', wMm: 85.6, hMm: 54 },
  { id: 'voter', label: 'Voter ID (EPIC)', wMm: 85.6, hMm: 54 },
  { id: 'ration', label: 'Ration Card', wMm: 85.6, hMm: 54 },
  { id: 'ayushman', label: 'Ayushman / Swasthya Sathi', wMm: 85.6, hMm: 54 },
  { id: 'farmer', label: 'Farmer ID / DL', wMm: 85.6, hMm: 54 },
];

export function CardPvcStudio({ onOpenSubscription }: CardPvcStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [tab, setTab] = useState<CardTab>('pvc-crop');

  const requirePro = (fn: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('pvc_crop', `PVC Studio (${tab})`);
    fn();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">ID কার্ড, PVC ক্রপ ও ডকুমেন্ট স্ক্যান</h1>
        <p className="text-sm text-slate-600 mt-1">
          e-Aadhaar / e-PAN / Voter PDF (পাসওয়ার্ড সহ) অথবা JPG/PNG সরাসরি ব্রাউজারে ক্রপ ও PVC লেআউট করুন · কোনো ডকুমেন্ট সার্ভারে যায় না
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'pvc-crop' as const, label: 'স্মার্ট PVC কার্ড ক্রপ', icon: CreditCard },
          { id: 'bulk-crop' as const, label: 'বাল্ক কার্ড ক্রপ ও ZIP', icon: FileArchive },
          { id: 'doc-scanner' as const, label: 'A4 ডকুমেন্ট স্ক্যানার', icon: ScanLine },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-green-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'pvc-crop' && <PvcCropTool isUnlocked={hasActiveAccess} onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'bulk-crop' && <BulkCardCropTool onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'doc-scanner' && <DocScannerTool isUnlocked={hasActiveAccess} onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
    </div>
  );
}

/* ---------------- 1. Smart PVC Card Crop (Supports Password PDF!) ---------------- */
function PvcCropTool({
  isUnlocked,
  onRequirePro,
  onOpenSubscription,
}: {
  isUnlocked: boolean;
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [preset, setPreset] = useState('aadhaar');
  const [pdfPassword, setPdfPassword] = useState('');
  const [frontImg, setFrontImg] = useState<HTMLImageElement | null>(null);
  const [backImg, setBackImg] = useState<HTMLImageElement | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Crop sliders (% insets from edges)
  const [fCrop, setFCrop] = useState({ left: 0, right: 0, top: 0, bottom: 0 });
  const [bCrop, setBCrop] = useState({ left: 0, right: 0, top: 0, bottom: 0 });
  const [brightness, setBrightness] = useState(105);
  const [contrast, setContrast] = useState(110);
  const [border, setBorder] = useState(3);
  const [layout, setLayout] = useState<'A4' | 'pair'>('A4');
  const [cropSlot, setCropSlot] = useState<'front' | 'back' | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadFileIntoSlot = async (file: File, slot: 'front' | 'back') => {
    setErrMsg('');
    setStatusMsg('');
    try {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        setStatusMsg('PDF লোড হচ্ছে (শুধুমাত্র ব্রাউজারে)...');
        const { pages } = await renderPdfPagesToImages(file, {
          scale: 2.5,
          password: pdfPassword.trim() || undefined,
          maxPages: 2,
        });
        if (pages.length === 0) throw new Error('PDF পেজ পড়া যায়নি।');
        const loaded = await loadImageFromDataUrl(pages[0].dataUrl);
        if (slot === 'front') {
          setFrontImg(loaded);
          if (pages[1]) {
            setBackImg(await loadImageFromDataUrl(pages[1].dataUrl));
          } else {
            // Same page often holds both front and back (like e-Aadhaar)
            setBackImg(loaded);
          }
          setStatusMsg('PDF সফলভাবে লোড হয়েছে! নিচের স্লাইডার দিয়ে Front ও Back ক্রপ করুন।');
        } else {
          setBackImg(loaded);
          setStatusMsg('Back পেজ লোড হয়েছে।');
        }
      } else {
        const loaded = await loadImageFromFile(file);
        if (slot === 'front') setFrontImg(loaded);
        else setBackImg(loaded);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ফাইল খোলা যায়নি।';
      if (msg.toLowerCase().includes('password')) {
        setErrMsg('এই PDF টি পাসওয়ার্ড প্রোটেক্টেড। উপরে সঠিক পাসওয়ার্ড লিখে আবার ফাইল সিলেক্ট করুন (e-Aadhaar: নামের প্রথম ৪ অক্ষর বড় হাতের + জন্মসাল)।');
      } else {
        setErrMsg(msg);
      }
      setStatusMsg('');
    }
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 200 DPI CR80 card size (85.6 × 54 mm)
    const dpi = 200;
    const mm = (v: number) => Math.round((v / 25.4) * dpi);
    const cardW = mm(85.6);
    const cardH = mm(54);
    const gap = mm(8);

    if (layout === 'A4') {
      canvas.width = mm(210);
      canvas.height = mm(297);
    } else {
      canvas.width = cardW * 2 + gap * 3;
      canvas.height = cardH + gap * 2;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawCroppedCard = (
      img: HTMLImageElement | null,
      crop: { left: number; right: number; top: number; bottom: number },
      x: number,
      y: number,
      label: string
    ) => {
      if (!img) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, y, cardW, cardH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(x, y, cardW, cardH);
        ctx.setLineDash([]);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + cardW / 2, y + cardH / 2);
        return;
      }

      const sx = (crop.left / 100) * img.width;
      const sy = (crop.top / 100) * img.height;
      const sw = Math.max(10, img.width * (1 - (crop.left + crop.right) / 100));
      const sh = Math.max(10, img.height * (1 - (crop.top + crop.bottom) / 100));

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cardW, cardH);
      ctx.restore();

      if (border > 0) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = border;
        ctx.strokeRect(x + border / 2, y + border / 2, cardW - border, cardH - border);
      }
    };

    const startX = (canvas.width - (cardW * 2 + gap)) / 2;
    const startY = layout === 'A4' ? mm(25) : gap;
    drawCroppedCard(frontImg, fCrop, startX, startY, 'FRONT SIDE (85.6×54mm)');
    drawCroppedCard(backImg, bCrop, startX + cardW + gap, startY, 'BACK SIDE (85.6×54mm)');

    if (layout === 'A4') {
      ctx.fillStyle = '#64748b';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Internetzone PVC Print Sheet · CR80 Exact Size (85.6 × 54 mm)', canvas.width / 2, startY + cardH + mm(10));
    }
  }, [frontImg, backImg, fCrop, bCrop, brightness, contrast, border, layout]);

  const exportPdf = () => {
    onRequirePro(async () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const blob = await imagesToPdfBlob(
        [{ dataUrl: canvas.toDataURL('image/png'), mime: 'image/png' }],
        { pageSize: layout === 'A4' ? 'A4' : 'Fit', marginPt: 0 }
      );
      downloadBlob(blob, `internetzone-pvc-${preset}.pdf`);
    });
  };

  const exportPng = () => {
    onRequirePro(() => {
      const canvas = previewCanvasRef.current;
      if (canvas) downloadDataUrl(canvas.toDataURL('image/png'), `internetzone-pvc-${preset}.png`);
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="স্মার্ট PVC কার্ড ক্রপ" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">কার্ডের ধরন</label>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {CARD_PRESETS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">আউটপুট লেআউট</label>
              <select
                value={layout}
                onChange={(e) => setLayout(e.target.value as 'A4' | 'pair')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="A4">A4 প্রিন্ট শিট</option>
                <option value="pair">শুধু Front + Back</option>
              </select>
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              PDF পাসওয়ার্ড (e-Aadhaar / e-PAN হলে)
            </label>
            <input
              type="text"
              value={pdfPassword}
              onChange={(e) => setPdfPassword(e.target.value)}
              placeholder="যেমন: RAJU1995 (ঐচ্ছিক)"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-green-600 text-center">
              <Upload className="w-5 h-5 text-green-700 mb-1" />
              <span className="text-xs font-medium text-slate-800">{frontImg ? 'Front/PDF বদলান' : 'Front / PDF দিন'}</span>
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void loadFileIntoSlot(f, 'front');
                }}
                className="hidden"
              />
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-green-600 text-center">
              <Upload className="w-5 h-5 text-green-700 mb-1" />
              <span className="text-xs font-medium text-slate-800">{backImg ? 'Back বদলান' : 'Back ছবি দিন'}</span>
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void loadFileIntoSlot(f, 'back');
                }}
                className="hidden"
              />
            </label>
          </div>

          {statusMsg && <p className="text-xs text-green-700">{statusMsg}</p>}
          {errMsg && <p className="text-xs text-red-600">{errMsg}</p>}

          {/* Crop controls */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800">Front সাইড ক্রপ (%)</p>
              {frontImg && (
                <button
                  type="button"
                  onClick={() => setCropSlot('front')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-green-50 border border-green-200 text-green-800 rounded-md hover:bg-green-100"
                >
                  <Crop className="w-3 h-3" />
                  ভিজ্যুয়াল ক্রপ
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <CropRange label="বাম" value={fCrop.left} onChange={(v) => setFCrop({ ...fCrop, left: v })} />
              <CropRange label="ডান" value={fCrop.right} onChange={(v) => setFCrop({ ...fCrop, right: v })} />
              <CropRange label="উপর" value={fCrop.top} onChange={(v) => setFCrop({ ...fCrop, top: v })} />
              <CropRange label="নিচ" value={fCrop.bottom} onChange={(v) => setFCrop({ ...fCrop, bottom: v })} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <p className="text-xs font-semibold text-slate-800">Back সাইড ক্রপ (%)</p>
              {backImg && (
                <button
                  type="button"
                  onClick={() => setCropSlot('back')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-green-50 border border-green-200 text-green-800 rounded-md hover:bg-green-100"
                >
                  <Crop className="w-3 h-3" />
                  ভিজ্যুয়াল ক্রপ
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <CropRange label="বাম" value={bCrop.left} onChange={(v) => setBCrop({ ...bCrop, left: v })} />
              <CropRange label="ডান" value={bCrop.right} onChange={(v) => setBCrop({ ...bCrop, right: v })} />
              <CropRange label="উপর" value={bCrop.top} onChange={(v) => setBCrop({ ...bCrop, top: v })} />
              <CropRange label="নিচ" value={bCrop.bottom} onChange={(v) => setBCrop({ ...bCrop, bottom: v })} />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <CropRange label="আলো" value={brightness} min={70} max={150} onChange={setBrightness} />
              <CropRange label="কনট্রাস্ট" value={contrast} min={70} max={150} onChange={setContrast} />
              <CropRange label="বর্ডার" value={border} min={0} max={8} onChange={setBorder} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <button
              onClick={exportPdf}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <Download className="w-3.5 h-3.5" />
              PDF ডাউনলোড
            </button>
            <button
              onClick={exportPng}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              PNG ডাউনলোড
            </button>
            <button
              onClick={() => onRequirePro(() => window.print())}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" />
              সরাসরি প্রিন্ট
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-600 mb-3">
            প্রিভিউ · CR80 PVC সাইজ (85.6 × 54 mm)
          </div>
          <div className="relative bg-slate-100 rounded-lg p-4 flex items-center justify-center min-h-[380px] overflow-hidden">
            <canvas
              ref={previewCanvasRef}
              className="print-area max-w-full max-h-[600px] bg-white shadow-sm border border-slate-200"
            />
            <WatermarkOverlay active={!isUnlocked} />
          </div>
        </div>
      </div>

      {cropSlot && (cropSlot === 'front' ? frontImg : backImg) && (
        <ImageCropperModal
          image={(cropSlot === 'front' ? frontImg : backImg)!}
          title={cropSlot === 'front' ? 'Front সাইড কাস্টম ক্রপ করুন' : 'Back সাইড কাস্টম ক্রপ করুন'}
          initialAspect="pvc"
          onApply={(cropped) => {
            if (cropSlot === 'front') {
              setFrontImg(cropped);
              setFCrop({ left: 0, right: 0, top: 0, bottom: 0 });
            } else {
              setBackImg(cropped);
              setBCrop({ left: 0, right: 0, top: 0, bottom: 0 });
            }
            setCropSlot(null);
          }}
          onCancel={() => setCropSlot(null)}
        />
      )}
    </div>
  );
}

/* ---------------- 2. Bulk Card Crop & ZIP ---------------- */
function BulkCardCropTool({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [border, setBorder] = useState(3);
  const [busy, setBusy] = useState(false);

  const handleBulkZip = () => {
    onRequirePro(async () => {
      if (files.length === 0) return;
      setBusy(true);
      try {
        const out: { name: string; blob: Blob }[] = [];
        for (let i = 0; i < files.length; i++) {
          const img = await loadImageFromFile(files[i]);
          const canvas = document.createElement('canvas');
          canvas.width = 1011; // 85.6mm @ 300 DPI
          canvas.height = 638; // 54mm @ 300 DPI
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          drawStyledImage(ctx, img, canvas.width, canvas.height, {
            mode: 'cover',
            borderWidth: border,
            borderColor: '#0f172a',
          });
          const blob = await canvasToBlob(canvas, 'image/jpeg', 0.94);
          out.push({ name: `card-${String(i + 1).padStart(2, '0')}.jpg`, blob });
        }
        await createZipAndDownload(out, 'internetzone-bulk-pvc-cards.zip');
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="বাল্ক কার্ড ক্রপ ও ZIP" onOpenSubscription={onOpenSubscription} />
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-8 cursor-pointer hover:border-green-600 hover:bg-green-50/40">
          <FileArchive className="w-8 h-8 text-green-700 mb-2" />
          <span className="text-sm font-semibold text-slate-900">একাধিক কার্ড ছবি সিলেক্ট করুন (JPG / PNG)</span>
          <span className="text-xs text-slate-500 mt-1">সবগুলো কার্ড 300 DPI PVC সাইজে (85.6×54mm) ক্রপ করে ZIP ডাউনলোড হবে</span>
          <input
            type="file"
            accept={UNIVERSAL_IMAGE_ACCEPT}
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className="hidden"
          />
        </label>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="w-full sm:w-64">
            <CropRange label="বর্ডার থিকনেস (px)" value={border} min={0} max={10} onChange={setBorder} />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-600 font-mono tabular-nums">{files.length} ফাইল সিলেক্টেড</span>
            <button
              disabled={files.length === 0 || busy}
              onClick={handleBulkZip}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Download className="w-4 h-4" />
              {busy ? 'তৈরি হচ্ছে...' : 'ZIP ডাউনলোড করুন'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 3. A4 Document Scanner & Straightener ---------------- */
function DocScannerTool({
  isUnlocked,
  onRequirePro,
  onOpenSubscription,
}: {
  isUnlocked: boolean;
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [rawImg, setRawImg] = useState<HTMLImageElement | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [straightenOpen, setStraightenOpen] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [brightness, setBrightness] = useState(108);
  const [contrast, setContrast] = useState(125);
  const [grayscale, setGrayscale] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 1240; // A4 @ 150 DPI
    canvas.height = 1754;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!img) {
      ctx.fillStyle = '#64748b';
      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WhatsApp বা মোবাইলের ডকুমেন্ট ছবি দিন', canvas.width / 2, canvas.height / 2);
      return;
    }

    const pad = 28;
    const inner = document.createElement('canvas');
    inner.width = canvas.width - pad * 2;
    inner.height = canvas.height - pad * 2;
    const ictx = inner.getContext('2d');
    if (ictx) {
      drawStyledImage(ictx, img, inner.width, inner.height, {
        mode: 'contain',
        brightness,
        contrast,
        grayscale,
        rotationDeg: rotation,
        bgColor: '#ffffff',
      });
    }
    ctx.drawImage(inner, pad, pad);
  }, [img, rotation, brightness, contrast, grayscale]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="A4 ডকুমেন্ট স্ক্যানার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50 transition-colors">
            <Upload className="w-6 h-6 text-green-700 mb-2" />
            <span className="text-sm font-semibold text-slate-900">
              {img ? 'অন্য ডকুমেন্ট ছবি দিন' : 'ডকুমেন্ট ছবি আপলোড করুন'}
            </span>
            <span className="text-[11px] text-slate-500 mt-1">
              আপলোড করলেই 4-Corner Straighten ওপেন হবে
            </span>
            <input
              type="file"
              accept={UNIVERSAL_IMAGE_ACCEPT}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const loaded = await loadImageFromFile(f);
                setRawImg(loaded);
                setImg(loaded);
                setRotation(0);
                setStraightenOpen(true);
              }}
              className="hidden"
            />
          </label>

          {rawImg && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStraightenOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100 rounded-lg"
              >
                <Crop className="w-3.5 h-3.5" />
                Edit Corners (4-কোণ)
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <RotateCw className="w-3.5 h-3.5" />
                90° ঘোরান ({rotation}°)
              </button>
            </div>
          )}

          {rawImg && img !== rawImg && (
            <button
              type="button"
              onClick={() => {
                setImg(rawImg);
                setRotation(0);
              }}
              className="w-full text-[11px] text-slate-500 hover:text-slate-900 underline"
            >
              আসল আন-ক্রপ ছবিতে ফিরে যান
            </button>
          )}

          <CropRange label="ব্রাইটনেস" value={brightness} min={70} max={160} onChange={setBrightness} />
          <CropRange label="কনট্রাস্ট" value={contrast} min={70} max={200} onChange={setContrast} />

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={grayscale}
              onChange={(e) => setGrayscale(e.target.checked)}
              className="accent-green-700 w-4 h-4"
            />
            সাদা-কালো স্ক্যান (Xerox Look)
          </label>

          <div className="space-y-2 pt-1">
            <button
              disabled={!img}
              onClick={() =>
                onRequirePro(async () => {
                  const c = canvasRef.current;
                  if (!c) return;
                  const blob = await imagesToPdfBlob(
                    [{ dataUrl: c.toDataURL('image/jpeg', 0.92), mime: 'image/jpeg' }],
                    { pageSize: 'A4', marginPt: 0 }
                  );
                  downloadBlob(blob, 'internetzone-scanned-a4.pdf');
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Download className="w-4 h-4" />
              A4 PDF ডাউনলোড
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={!img}
                onClick={() =>
                  onRequirePro(() => {
                    const c = canvasRef.current;
                    if (!c) return;
                    downloadDataUrl(c.toDataURL('image/jpeg', 0.94), 'internetzone-scanned-a4.jpg');
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                JPG ডাউনলোড
              </button>
              <button
                disabled={!img}
                onClick={() =>
                  onRequirePro(() => {
                    const c = canvasRef.current;
                    if (!c) return;
                    downloadDataUrl(c.toDataURL('image/png'), 'internetzone-scanned-a4.png');
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                PNG ডাউনলোড
              </button>
            </div>
          </div>
        </div>

        <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-center overflow-hidden">
          <canvas ref={canvasRef} className="max-w-full max-h-[620px] border border-slate-200 shadow-sm" />
          <WatermarkOverlay active={!isUnlocked} />
        </div>
      </div>

      {straightenOpen && rawImg && (
        <FourCornerStraightenerModal
          image={rawImg}
          onCancel={() => setStraightenOpen(false)}
          onApply={(straightened) => {
            setImg(straightened);
            setRotation(0);
            setStraightenOpen(false);
          }}
        />
      )}
    </div>
  );
}

function CropRange({
  label,
  value,
  min = 0,
  max = 80,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-slate-600 mb-0.5">
        <span>{label}</span>
        <span className="font-mono tabular-nums">{value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-green-700"
      />
    </div>
  );
}
