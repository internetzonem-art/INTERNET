import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Crop,
  Download,
  Eraser,
  Layers,
  Loader2,
  Printer,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import {
  canvasToBlob,
  compressCanvasToTargetKb,
  downloadBlob,
  downloadDataUrl,
  drawStyledImage,
  formatBytes,
  loadImageFromFile,
  setJpegDpi,
  setPngDpi,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import {
  BgModelQuality,
  BgRemovalProgress,
  blobToImage,
  eraseColorFromCanvas,
  removePhotoBackgroundAI,
  renderCutoutToCanvas,
} from '../../lib/aiBgRemoval';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { ImageCropperModal } from './ImageCropper';
import { EnhanceMode, enhancePhotoClientSide } from '../../lib/aiPhotoEnhance';
import { WatermarkOverlay } from '../WatermarkOverlay';
import { applyShopLogoWatermark, createWatermarkedCanvasFromSource } from '../../lib/watermark';

async function imageElementToPngBlob(img: HTMLImageElement): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0);
  return canvasToBlob(c, 'image/png', 0.95);
}

type PhotoTab = 'passport' | 'enhance' | 'bg-remove' | 'resizer' | 'merger' | 'sig-clean';

interface PhotoStudioProps {
  onOpenSubscription: () => void;
}

const PASSPORT_PRESETS = [
  { id: 'in-pass', label: 'India Passport (35×45 mm)', wMm: 35, hMm: 45 },
  { id: 'pass-26x34', label: 'Passport Small (26×34 mm · 4×6 এ 12 কপি)', wMm: 26, hMm: 34 },
  { id: 'us-visa', label: 'US / Square (51×51 mm)', wMm: 51, hMm: 51 },
  { id: 'pan', label: 'PAN Card (25×35 mm)', wMm: 25, hMm: 35 },
  { id: 'stamp', label: 'Stamp Size (20×25 mm)', wMm: 20, hMm: 25 },
  { id: 'custom', label: 'Custom Size / Ratio (mm)', wMm: 35, hMm: 45 },
];

interface SheetRenderParams {
  img: HTMLImageElement | null;
  wMm: number;
  hMm: number;
  paper: 'A4' | '4x6';
  orientation: 'portrait' | 'landscape';
  copies: number;
  brightness: number;
  contrast: number;
  zoom: number;
  offsetY: number;
  borderWidth: number;
  nameLabel: string;
  dateLabel: string;
  bgColor: string;
  dpi: number;
  targetCanvas?: HTMLCanvasElement;
}

type PrintQualityMode = 'original' | '300' | '600' | '900' | '1200';

const MAX_SAFE_SHEET_PIXELS = 42_000_000;

const PRINT_QUALITY_OPTIONS: { id: PrintQualityMode; label: string }[] = [
  { id: 'original', label: 'Original Quality (লসলেস · অটো সর্বোচ্চ DPI)' },
  { id: '300', label: '300 DPI (স্ট্যান্ডার্ড ফটো প্রিন্ট)' },
  { id: '600', label: '600 DPI (হাই কোয়ালিটি)' },
  { id: '900', label: '900 DPI (আল্ট্রা শার্প)' },
  { id: '1200', label: '1200 DPI (স্টুডিও ম্যাক্সিমাম)' },
];

function resolvePrintDpi(
  mode: PrintQualityMode,
  paper: 'A4' | '4x6',
  orientation: 'portrait' | 'landscape',
  wMm: number,
  img: HTMLImageElement | null
) {
  const baseWMm = paper === 'A4' ? 210 : 101.6;
  const baseHMm = paper === 'A4' ? 297 : 152.4;
  const sheetWMm = orientation === 'portrait' ? baseWMm : baseHMm;
  const sheetHMm = orientation === 'portrait' ? baseHMm : baseWMm;

  const requestedDpi =
    mode === 'original'
      ? Math.max(300, Math.min(1200, img ? Math.round(img.width / Math.max(0.2, wMm / 25.4)) : 600))
      : Number(mode);

  const areaSqIn = (sheetWMm / 25.4) * (sheetHMm / 25.4);
  const maxSafeDpi = Math.floor(Math.sqrt(MAX_SAFE_SHEET_PIXELS / areaSqIn));
  const effectiveDpi = Math.max(150, Math.min(requestedDpi, maxSafeDpi));
  const outW = Math.round((sheetWMm / 25.4) * effectiveDpi);
  const outH = Math.round((sheetHMm / 25.4) * effectiveDpi);

  return {
    requestedDpi,
    effectiveDpi,
    capped: effectiveDpi < requestedDpi,
    outW,
    outH,
    sheetWMm,
    sheetHMm,
    isOriginal: mode === 'original',
  };
}

function renderPassportSheetCanvas(params: SheetRenderParams) {
  const {
    img,
    wMm,
    hMm,
    paper,
    orientation,
    copies,
    brightness,
    contrast,
    zoom,
    offsetY,
    borderWidth,
    nameLabel,
    dateLabel,
    bgColor,
    dpi,
    targetCanvas,
  } = params;

  const mmToPx = (mm: number) => Math.round((mm / 25.4) * dpi);
  const baseWMm = paper === 'A4' ? 210 : 101.6;
  const baseHMm = paper === 'A4' ? 297 : 152.4;
  const sheetWMm = orientation === 'portrait' ? baseWMm : baseHMm;
  const sheetHMm = orientation === 'portrait' ? baseHMm : baseWMm;

  const sheetW = mmToPx(sheetWMm);
  const sheetH = mmToPx(sheetHMm);
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, placed: 0, capacity: 0, cols: 0, maxRows: 0, sheetWMm, sheetHMm };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Exact mm grid calculation with tiny epsilon so floating-point rounding never drops a row/column
  const gapMm = paper === '4x6' ? 2 : 4;
  const padMm = paper === '4x6' ? 3 : 8;
  const cols = Math.max(1, Math.floor((sheetWMm - padMm * 2 + gapMm + 0.05) / (wMm + gapMm)));
  const maxRows = Math.max(1, Math.floor((sheetHMm - padMm * 2 + gapMm + 0.05) / (hMm + gapMm)));
  const capacity = cols * maxRows;

  const cardW = mmToPx(wMm);
  const cardH = mmToPx(hMm);
  const gap = mmToPx(gapMm);
  const pad = mmToPx(padMm);
  const scaledBorder = borderWidth > 0 ? Math.max(1, Math.round(borderWidth * (dpi / 150))) : 0;

  // Create single photo tile
  const tile = document.createElement('canvas');
  tile.width = cardW;
  tile.height = cardH;
  const tctx = tile.getContext('2d');
  if (tctx) {
    if (img) {
      const stripH = nameLabel.trim() || dateLabel.trim() ? Math.round(cardH * 0.16) : 0;
      const photoH = cardH - stripH;
      const photoCanvas = document.createElement('canvas');
      photoCanvas.width = cardW;
      photoCanvas.height = photoH;
      const pctx = photoCanvas.getContext('2d');
      if (pctx) {
        drawStyledImage(pctx, img, cardW, photoH, {
          mode: 'cover',
          brightness,
          contrast,
          zoom,
          offsetY: Math.round(offsetY * (dpi / 150)),
          bgColor,
        });
      }
      tctx.drawImage(photoCanvas, 0, 0);
      if (stripH > 0) {
        tctx.fillStyle = '#ffffff';
        tctx.fillRect(0, photoH, cardW, stripH);
        tctx.fillStyle = '#0f172a';
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        if (nameLabel.trim() && dateLabel.trim()) {
          tctx.font = `bold ${Math.round(stripH * 0.34)}px sans-serif`;
          tctx.fillText(nameLabel.trim(), cardW / 2, photoH + stripH * 0.34);
          tctx.font = `${Math.round(stripH * 0.3)}px sans-serif`;
          tctx.fillText(dateLabel.trim(), cardW / 2, photoH + stripH * 0.72);
        } else {
          tctx.font = `bold ${Math.round(stripH * 0.38)}px sans-serif`;
          tctx.fillText((nameLabel || dateLabel).trim(), cardW / 2, photoH + stripH / 2);
        }
      }
    } else {
      tctx.fillStyle = '#f1f5f9';
      tctx.fillRect(0, 0, cardW, cardH);
      tctx.fillStyle = '#64748b';
      tctx.font = `${Math.round(14 * (dpi / 150))}px sans-serif`;
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      tctx.fillText(`${wMm}×${hMm}mm`, cardW / 2, cardH / 2);
    }

    if (scaledBorder > 0) {
      tctx.strokeStyle = '#334155';
      tctx.lineWidth = scaledBorder;
      tctx.strokeRect(
        scaledBorder / 2,
        scaledBorder / 2,
        cardW - scaledBorder,
        cardH - scaledBorder
      );
    }
  }

  const placedCount = Math.min(copies, capacity);
  const usedCols = Math.min(cols, Math.max(1, placedCount));
  const gridW = usedCols * cardW + (usedCols - 1) * gap;
  // Always start from the very top edge (padMm from top) and center horizontally
  const startX = Math.max(pad, Math.round((sheetW - gridW) / 2));
  const startY = pad;

  let placed = 0;
  for (let r = 0; r < maxRows && placed < placedCount; r++) {
    const y = startY + r * (cardH + gap);
    for (let c = 0; c < cols && placed < placedCount; c++) {
      const x = startX + c * (cardW + gap);
      ctx.drawImage(tile, x, y);
      placed++;
    }
  }

  return { canvas, placed, capacity, cols, maxRows, sheetWMm, sheetHMm };
}

function printExactSheetUrl(imgUrl: string, sheetWMm: number, sheetHMm: number, revokeAfter = false) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    if (revokeAfter) URL.revokeObjectURL(imgUrl);
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Internetzone Print Sheet</title>
<style>
  @page { size: ${sheetWMm}mm ${sheetHMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${sheetWMm}mm;
    height: ${sheetHMm}mm;
    background: #ffffff;
    overflow: hidden;
  }
  img {
    display: block;
    width: ${sheetWMm}mm;
    height: ${sheetHMm}mm;
    object-fit: contain;
    image-rendering: -webkit-optimize-contrast;
  }
</style>
</head>
<body>
  <img id="iz-print-img" src="${imgUrl}" alt="Passport Sheet" />
</body>
</html>`);
  doc.close();

  const imgEl = doc.getElementById('iz-print-img') as HTMLImageElement | null;
  const triggerPrint = () => {
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (revokeAfter) URL.revokeObjectURL(imgUrl);
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 2500);
    }, 180);
  };

  if (imgEl && !imgEl.complete) {
    imgEl.onload = triggerPrint;
    imgEl.onerror = triggerPrint;
  } else {
    triggerPrint();
  }
}

const RESIZE_PRESETS = [
  { id: 'custom', label: 'Custom Size', w: 400, h: 500, kb: 50, unit: 'px' as const },
  { id: 'ssc-photo', label: 'SSC Photo (20-50 KB)', w: 350, h: 450, kb: 45, unit: 'px' as const },
  { id: 'ssc-sig', label: 'SSC Signature (10-20 KB)', w: 400, h: 160, kb: 18, unit: 'px' as const },
  { id: 'pan-photo', label: 'PAN Photo (213×213 px)', w: 213, h: 213, kb: 30, unit: 'px' as const },
  { id: 'pan-sig', label: 'PAN Signature (400×200 px)', w: 400, h: 200, kb: 55, unit: 'px' as const },
  { id: 'wbpsc', label: 'WBPSC / WBPRB Photo', w: 350, h: 450, kb: 48, unit: 'px' as const },
  { id: 'upsc', label: 'UPSC Photo (550×550 px)', w: 550, h: 550, kb: 120, unit: 'px' as const },
];

export function PhotoStudio({ onOpenSubscription }: PhotoStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [tab, setTab] = useState<PhotoTab>('passport');
  const [sharedPassportImg, setSharedPassportImg] = useState<HTMLImageElement | null>(null);
  const [sharedPassportBg, setSharedPassportBg] = useState<string>('#ffffff');

  // Shared helpers
  const requirePro = (action: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    const tool =
      tab === 'bg-remove'
        ? 'bg_remove'
        : tab === 'enhance'
        ? 'photo_enhance'
        : 'passport_photo';
    trackWork(tool, `Photo Studio (${tab})`);
    action();
  };

  const sendCutoutToPassport = (img: HTMLImageElement, bgColor: string) => {
    setSharedPassportImg(img);
    setSharedPassportBg(bgColor === 'transparent' ? '#ffffff' : bgColor);
    setTab('passport');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">ফটো ও সিগনেচার টুলস</h1>
          <p className="text-sm text-slate-600 mt-1">
            পেইড প্রো টুলস · AI ফটো এনহ্যান্স ও ব্যাকগ্রাউন্ড রিমুভার সহ সব প্রসেসিং আপনার ব্রাউজারেই হয় · কোনো ফাইল সার্ভারে সেভ হয় না
          </p>
        </div>
      </div>

      {/* Tab selector */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'passport' as const, label: 'পাসপোর্ট ফটো স্টুডিও', icon: Layers },
          { id: 'enhance' as const, label: 'AI ফটো এনহ্যান্স', icon: Sparkles },
          { id: 'bg-remove' as const, label: 'AI ব্যাকগ্রাউন্ড রিমুভার', icon: Wand2 },
          { id: 'resizer' as const, label: 'রিসাইজ ও কমপ্রেস', icon: SlidersHorizontal },
          { id: 'merger' as const, label: 'ফটো + সিগনেচার মার্জ', icon: Scissors },
          { id: 'sig-clean' as const, label: 'সিগনেচার ক্লিনার', icon: Eraser },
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

      {tab === 'passport' && (
        <PassportPhotoTool
          externalImg={sharedPassportImg}
          externalBg={sharedPassportBg}
          isUnlocked={hasActiveAccess}
          onRequirePro={requirePro}
          onOpenSubscription={onOpenSubscription}
        />
      )}
      {tab === 'enhance' && (
        <AiPhotoEnhanceTool
          isUnlocked={hasActiveAccess}
          onOpenSubscription={onOpenSubscription}
          onSendToPassport={(enhanced) => {
            setSharedPassportImg(enhanced);
            setTab('passport');
          }}
        />
      )}
      {tab === 'bg-remove' && (
        <AiBgRemoverTool
          isUnlocked={hasActiveAccess}
          onOpenSubscription={onOpenSubscription}
          onSendToPassport={sendCutoutToPassport}
        />
      )}
      {tab === 'resizer' && (
        <ImageResizerTool
          isUnlocked={hasActiveAccess}
          onOpenSubscription={onOpenSubscription}
        />
      )}
      {tab === 'merger' && (
        <PhotoSigMergerTool
          isUnlocked={hasActiveAccess}
          onRequirePro={requirePro}
          onOpenSubscription={onOpenSubscription}
        />
      )}
      {tab === 'sig-clean' && (
        <SignatureCleanerTool
          isUnlocked={hasActiveAccess}
          onRequirePro={requirePro}
          onOpenSubscription={onOpenSubscription}
        />
      )}
    </div>
  );
}

/* ---------------- 1. Passport Photo Studio ---------------- */
function PassportPhotoTool({
  externalImg,
  externalBg,
  isUnlocked,
  onRequirePro,
  onOpenSubscription,
}: {
  externalImg?: HTMLImageElement | null;
  externalBg?: string;
  isUnlocked: boolean;
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(externalImg ?? null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [origImg, setOrigImg] = useState<HTMLImageElement | null>(null);
  const [bgRemoved, setBgRemoved] = useState(false);
  const [enhanced, setEnhanced] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [aiProgress, setAiProgress] = useState<BgRemovalProgress | null>(null);
  const [presetId, setPresetId] = useState('in-pass');
  const [customWMm, setCustomWMm] = useState(35);
  const [customHMm, setCustomHMm] = useState(45);
  const [paper, setPaper] = useState<'A4' | '4x6'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [copies, setCopies] = useState(12);
  const [printQuality, setPrintQuality] = useState<PrintQualityMode>('300');
  const [sheetInfo, setSheetInfo] = useState({ placed: 0, capacity: 0, cols: 0, maxRows: 0 });
  const [exporting, setExporting] = useState(false);
  const [brightness, setBrightness] = useState(105);
  const [contrast, setContrast] = useState(105);
  const [zoom, setZoom] = useState(1);
  const [offsetY, setOffsetY] = useState(0);
  const [borderWidth, setBorderWidth] = useState(2);
  const [nameLabel, setNameLabel] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [bgColor, setBgColor] = useState(externalBg || '#ffffff');
  const [error, setError] = useState('');
  const [cropOpen, setCropOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (externalImg) {
      setImg(externalImg);
      setOrigImg(externalImg);
      setBgRemoved(true);
    }
  }, [externalImg]);

  useEffect(() => {
    if (externalBg) setBgColor(externalBg);
  }, [externalBg]);

  const basePreset = PASSPORT_PRESETS.find((p) => p.id === presetId) ?? PASSPORT_PRESETS[0];
  const preset =
    presetId === 'custom'
      ? {
          id: 'custom',
          label: `Custom (${Math.max(10, Math.min(180, customWMm))}×${Math.max(10, Math.min(250, customHMm))} mm)`,
          wMm: Math.max(10, Math.min(180, customWMm || 35)),
          hMm: Math.max(10, Math.min(250, customHMm || 45)),
        }
      : basePreset;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setBgRemoved(false);
    setEnhanced(false);
    setAiProgress(null);
    setSourceFile(file);
    try {
      const loaded = await loadImageFromFile(file);
      setImg(loaded);
      setOrigImg(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি লোড ব্যর্থ');
    }
  };

  const handleInlineEnhance = async () => {
    if (!img) return;
    setError('');
    setEnhancing(true);
    try {
      const out = await enhancePhotoClientSide(img, { mode: 'portrait', strength: 72 });
      setImg(out);
      setSourceFile(null);
      setEnhanced(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI ফটো এনহ্যান্স ব্যর্থ হয়েছে।');
    } finally {
      setEnhancing(false);
    }
  };

  const handleInlineAiRemove = async () => {
    if (!img && !sourceFile) return;
    setError('');
    try {
      const target: File | Blob =
        sourceFile ?? (img ? await imageElementToPngBlob(img) : (() => { throw new Error('No image'); })());
      const blob = await removePhotoBackgroundAI(target, {
        model: 'isnet_quint8',
        onProgress: (p) => setAiProgress(p),
      });
      const cutout = await blobToImage(blob);
      setImg(cutout);
      setBgRemoved(true);
      if (bgColor === '#ffffff') setBgColor('#dbeafe');
    } catch (err) {
      setError(
        err instanceof Error
          ? `AI ব্যাকগ্রাউন্ড রিমুভ ব্যর্থ: ${err.message}`
          : 'AI মডেল লোড করতে ইন্টারনেট সংযোগ পরীক্ষা করুন।'
      );
      setAiProgress(null);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = renderPassportSheetCanvas({
      img,
      wMm: preset.wMm,
      hMm: preset.hMm,
      paper,
      orientation,
      copies,
      brightness,
      contrast,
      zoom,
      offsetY,
      borderWidth,
      nameLabel,
      dateLabel,
      bgColor,
      dpi: 150,
      targetCanvas: canvas,
    });
    setSheetInfo({
      placed: result.placed,
      capacity: result.capacity,
      cols: result.cols,
      maxRows: result.maxRows,
    });
    if (!isUnlocked) {
      void applyShopLogoWatermark(canvas, { opacity: 0.34 });
    }
  }, [img, preset, paper, orientation, copies, brightness, contrast, zoom, offsetY, borderWidth, nameLabel, dateLabel, bgColor, isUnlocked]);

  const qualitySpec = resolvePrintDpi(printQuality, paper, orientation, preset.wMm, img);

  const buildPrintCanvas = async () => {
    const spec = resolvePrintDpi(printQuality, paper, orientation, preset.wMm, img);
    const result = renderPassportSheetCanvas({
      img,
      wMm: preset.wMm,
      hMm: preset.hMm,
      paper,
      orientation,
      copies,
      brightness,
      contrast,
      zoom,
      offsetY,
      borderWidth,
      nameLabel,
      dateLabel,
      bgColor,
      dpi: spec.effectiveDpi,
    });
    if (!isUnlocked) {
      await applyShopLogoWatermark(result.canvas, { opacity: 0.34 });
    }
    return { ...result, spec };
  };

  const exportSheet = (format: 'png' | 'jpeg') => {
    onRequirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, spec } = await buildPrintCanvas();
          const tag = spec.isOriginal ? `original-${spec.effectiveDpi}dpi` : `${spec.effectiveDpi}dpi`;
          if (format === 'png') {
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer());
            const withDpi = setPngDpi(raw, spec.effectiveDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/png' }),
              `internetzone-passport-${preset.wMm}x${preset.hMm}mm-${paper}-${tag}.png`
            );
          } else {
            const jpegQ = spec.isOriginal ? 1.0 : 0.98;
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', jpegQ)).arrayBuffer());
            const withDpi = setJpegDpi(raw, spec.effectiveDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/jpeg' }),
              `internetzone-passport-${preset.wMm}x${preset.hMm}mm-${paper}-${tag}.jpg`
            );
          }
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  const exportExactPdf = () => {
    onRequirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, sheetWMm, sheetHMm, spec } = await buildPrintCanvas();
          const pdfDoc = await PDFDocument.create();
          const pageW = (sheetWMm * 72) / 25.4;
          const pageH = (sheetHMm * 72) / 25.4;
          const page = pdfDoc.addPage([pageW, pageH]);
          const embedded = spec.isOriginal
            ? await pdfDoc.embedPng(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer())
            : await pdfDoc.embedJpg(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
          page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
          const bytes = await pdfDoc.save();
          const tag = spec.isOriginal ? `original-${spec.effectiveDpi}dpi` : `${spec.effectiveDpi}dpi`;
          downloadBlob(
            new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
            `internetzone-passport-${preset.wMm}x${preset.hMm}mm-${paper}-${tag}.pdf`
          );
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  const handleExactPrint = () => {
    onRequirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, sheetWMm, sheetHMm, spec } = await buildPrintCanvas();
          const usePng = spec.isOriginal && canvas.width * canvas.height <= 22_000_000;
          const blob = usePng
            ? new Blob(
                [setPngDpi(new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer()), spec.effectiveDpi).buffer as ArrayBuffer],
                { type: 'image/png' }
              )
            : new Blob(
                [setJpegDpi(new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', spec.isOriginal ? 1.0 : 0.98)).arrayBuffer()), spec.effectiveDpi).buffer as ArrayBuffer],
                { type: 'image/jpeg' }
              );
          const url = URL.createObjectURL(blob);
          printExactSheetUrl(url, sheetWMm, sheetHMm, true);
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="পাসপোর্ট ফটো স্টুডিও" onOpenSubscription={onOpenSubscription} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors">
            <Upload className="w-6 h-6 text-green-700 mb-2" />
            <span className="text-sm font-medium text-slate-800">
              {img ? 'নতুন ছবি পরিবর্তন করুন' : 'পাসপোর্ট ছবি সিলেক্ট করুন'}
            </span>
            <span className="text-xs text-slate-500 mt-1">JPG / PNG — শুধুমাত্র ব্রাউজারে</span>
            <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handleUpload} className="hidden" />
          </label>
          {error && <p className="text-xs text-red-600">{error}</p>}

          {img && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCropOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <Crop className="w-3.5 h-3.5 text-green-700" />
                  কাস্টম ক্রপ
                </button>
                <button
                  type="button"
                  disabled={enhancing}
                  onClick={() => void handleInlineEnhance()}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 disabled:opacity-60 transition-colors"
                >
                  {enhancing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                  )}
                  {enhanced ? 'এনহ্যান্সড ✓' : 'AI এনহ্যান্স'}
                </button>
              </div>
              <button
                type="button"
                disabled={aiProgress?.stage === 'loading' || aiProgress?.stage === 'processing'}
                onClick={() => void handleInlineAiRemove()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 disabled:opacity-60 transition-colors"
              >
                {aiProgress?.stage === 'loading' || aiProgress?.stage === 'processing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                {aiProgress?.stage === 'loading' || aiProgress?.stage === 'processing'
                  ? aiProgress.label
                  : bgRemoved
                  ? 'AI ব্যাকগ্রাউন্ড রিমুভ হয়েছে (আবার চালান)'
                  : 'AI দিয়ে ব্যাকগ্রাউন্ড রিমুভ করুন'}
              </button>
              {origImg && (bgRemoved || enhanced) && (
                <button
                  type="button"
                  onClick={() => {
                    setImg(origImg);
                    setBgRemoved(false);
                    setEnhanced(false);
                    setAiProgress(null);
                  }}
                  className="w-full text-[11px] text-slate-500 hover:text-slate-900 underline"
                >
                  আসল ছবিতে ফিরে যান
                </button>
              )}
              {(aiProgress?.stage === 'loading' || aiProgress?.stage === 'processing') && (
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all duration-200"
                    style={{ width: `${aiProgress.percent}%` }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setPresetId('pass-26x34');
                setCustomWMm(26);
                setCustomHMm(34);
                setPaper('4x6');
                setOrientation('portrait');
                setCopies(12);
              }}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                paper === '4x6' && orientation === 'portrait' && preset.wMm === 26 && preset.hMm === 34 && copies === 12
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-green-50 text-green-900 border-green-300 hover:bg-green-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              26×34 mm · 4×6 পেজে 12 কপি (রেডি প্রিন্ট)
            </button>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ছবির সাইজ</label>
              <select
                value={presetId}
                onChange={(e) => {
                  const next = e.target.value;
                  setPresetId(next);
                  const found = PASSPORT_PRESETS.find((p) => p.id === next);
                  if (found && next !== 'custom') {
                    setCustomWMm(found.wMm);
                    setCustomHMm(found.hMm);
                  }
                  if (next === 'pass-26x34' && paper === '4x6') {
                    setOrientation('portrait');
                    setCopies(12);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PASSPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>

            {presetId === 'custom' && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">প্রস্থ / Width (mm)</label>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    step={0.5}
                    value={customWMm}
                    onChange={(e) => setCustomWMm(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md bg-white font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">উচ্চতা / Height (mm)</label>
                  <input
                    type="number"
                    min={10}
                    max={250}
                    step={0.5}
                    value={customHMm}
                    onChange={(e) => setCustomHMm(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md bg-white font-mono tabular-nums"
                  />
                </div>
                <p className="col-span-2 text-[11px] text-slate-500 font-mono tabular-nums">
                  রেশিও: {(customWMm / Math.max(1, customHMm)).toFixed(2)} : 1
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">পেপার সাইজ</label>
                <select
                  value={paper}
                  onChange={(e) => {
                    const nextPaper = e.target.value as 'A4' | '4x6';
                    setPaper(nextPaper);
                    if (nextPaper === '4x6') {
                      setOrientation('portrait');
                      if (presetId === 'in-pass' && copies > 6) setCopies(6);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="A4">A4 Sheet</option>
                  <option value="4x6">4×6 Photo Paper</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ওরিয়েন্টেশন</label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="portrait">Portrait (লম্বা)</option>
                  <option value="landscape">Landscape (আড়াআড়ি)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">কপি সংখ্যা</label>
              <select
                value={copies}
                onChange={(e) => setCopies(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white tabular-nums"
              >
                {[3, 6, 8, 9, 12, 16, 20, 24, 30, 36].map((n) => (
                  <option key={n} value={n}>{n} কপি</option>
                ))}
              </select>
              {sheetInfo.capacity > 0 && copies > sheetInfo.capacity && (
                <p className="text-[11px] text-amber-700 mt-1">
                  এই পেপারে সর্বোচ্চ {sheetInfo.capacity} কপি ধরে। আরও কপি চাইলে A4 সিলেক্ট করুন।
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">নাম (ঐচ্ছিক - ছবির নিচে)</label>
              <input
                type="text"
                value={nameLabel}
                onChange={(e) => setNameLabel(e.target.value)}
                placeholder="যেমন: RAHUL DAS"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">তারিখ (DOP, ঐচ্ছিক)</label>
              <input
                type="text"
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                placeholder="যেমন: 26-12-2026"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <SliderField label="ব্রাইটনেস" value={brightness} min={60} max={160} onChange={setBrightness} suffix="%" />
              <SliderField label="কনট্রাস্ট" value={contrast} min={60} max={160} onChange={setContrast} suffix="%" />
              <SliderField label="জুম" value={Math.round(zoom * 100)} min={80} max={220} onChange={(v) => setZoom(v / 100)} suffix="%" />
              <SliderField label="উপর-নিচ পজিশন" value={offsetY} min={-120} max={120} onChange={setOffsetY} suffix="px" />
              <SliderField label="বর্ডার থিকনেস" value={borderWidth} min={0} max={8} onChange={setBorderWidth} suffix="px" />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-slate-700">ব্যাকগ্রাউন্ড রঙ</span>
              <div className="flex items-center gap-2">
                {['#ffffff', '#e0f2fe', '#dbeafe', '#f1f5f9'].map((col) => (
                  <button
                    key={col}
                    onClick={() => setBgColor(col)}
                    className={`w-6 h-6 rounded border ${bgColor === col ? 'border-green-700 ring-2 ring-green-200' : 'border-slate-300'}`}
                    style={{ backgroundColor: col }}
                    title={col}
                  />
                ))}
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-7 h-7 p-0 border border-slate-200 rounded cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">প্রিন্ট কোয়ালিটি (Original / DPI)</label>
                {(brightness !== 100 || contrast !== 100) && (
                  <button
                    type="button"
                    onClick={() => {
                      setBrightness(100);
                      setContrast(100);
                    }}
                    className="text-[11px] font-medium text-green-700 hover:underline"
                  >
                    ১০০% আসল রঙ
                  </button>
                )}
              </div>
              <select
                value={printQuality}
                onChange={(e) => {
                  const next = e.target.value as PrintQualityMode;
                  setPrintQuality(next);
                  if (next === 'original') {
                    setBrightness(100);
                    setContrast(100);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PRINT_QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                আউটপুট: {qualitySpec.outW}×{qualitySpec.outH} px · {qualitySpec.effectiveDpi} DPI
                {qualitySpec.isOriginal ? ' · Lossless PNG' : ' · Exact DPI Metadata'}
                {qualitySpec.capped ? ` (${paper}-এর নিরাপদ সর্বোচ্চ)` : ''}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                disabled={exporting}
                onClick={() => exportSheet('png')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                PNG ({qualitySpec.isOriginal ? 'Original' : `${qualitySpec.effectiveDpi} DPI`})
              </button>
              <button
                disabled={exporting}
                onClick={() => exportSheet('jpeg')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                JPG ({qualitySpec.effectiveDpi} DPI)
              </button>
              <button
                disabled={exporting}
                onClick={exportExactPdf}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:opacity-60 transition-colors"
              >
                {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                PDF ডাউনলোড ({paper} · {preset.wMm}×{preset.hMm} mm · {qualitySpec.isOriginal ? 'Original' : `${qualitySpec.effectiveDpi} DPI`})
              </button>
              <button
                disabled={exporting}
                onClick={handleExactPrint}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                সরাসরি প্রিন্ট ({paper} · {qualitySpec.isOriginal ? 'Original' : `${qualitySpec.effectiveDpi} DPI`} · মার্জিন ০)
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              লাইভ শিট প্রিভিউ · {paper} ({orientation === 'portrait' ? 'Portrait' : 'Landscape'}) · {preset.wMm}×{preset.hMm} mm · {sheetInfo.placed} কপি সেট হয়েছে ({sheetInfo.cols}×{sheetInfo.maxRows} গ্রিড, উপর থেকে)
            </span>
            <button
              onClick={() => {
                setBrightness(105);
                setContrast(105);
                setZoom(1);
                setOffsetY(0);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="w-3 h-3" />
              রিসেট
            </button>
          </div>
          <div className="relative bg-slate-100 rounded-lg p-4 flex items-center justify-center overflow-hidden min-h-[420px]">
            <canvas
              ref={canvasRef}
              className="print-area max-w-full max-h-[650px] bg-white shadow-sm border border-slate-200"
            />
            <WatermarkOverlay active={!isUnlocked} />
          </div>
        </div>
      </div>

      {cropOpen && img && (
        <ImageCropperModal
          image={img}
          title="পাসপোর্ট ছবি কাস্টম ক্রপ করুন"
          initialAspect={
            presetId === 'custom'
              ? 'custom'
              : presetId === 'pass-26x34'
              ? 'pass-26x34'
              : presetId === 'us-visa'
              ? 'square'
              : presetId === 'pan'
              ? 'pan'
              : 'passport'
          }
          customRatio={presetId === 'custom' ? preset.wMm / preset.hMm : null}
          customRatioLabel={`কাস্টম ${preset.wMm}×${preset.hMm}`}
          onApply={(cropped) => {
            setImg(cropped);
            if (!bgRemoved) {
              setOrigImg(cropped);
              setSourceFile(null);
            }
            setZoom(1);
            setOffsetY(0);
            setCropOpen(false);
          }}
          onCancel={() => setCropOpen(false)}
        />
      )}
    </div>
  );
}

/* ---------------- 1A. Dedicated Free AI Photo Enhancer ---------------- */
function AiPhotoEnhanceTool({
  isUnlocked,
  onOpenSubscription,
  onSendToPassport,
}: {
  isUnlocked: boolean;
  onOpenSubscription: () => void;
  onSendToPassport: (img: HTMLImageElement) => void;
}) {
  const [origImg, setOrigImg] = useState<HTMLImageElement | null>(null);
  const [enhancedImg, setEnhancedImg] = useState<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<EnhanceMode>('auto-hd');
  const [strength, setStrength] = useState(75);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setEnhancedImg(null);
    try {
      const loaded = await loadImageFromFile(file);
      setOrigImg(loaded);
      setBusy(true);
      const out = await enhancePhotoClientSide(loaded, { mode, strength });
      setEnhancedImg(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি এনহ্যান্স করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  const applyEnhance = async () => {
    if (!origImg) return;
    setError('');
    setBusy(true);
    try {
      const out = await enhancePhotoClientSide(origImg, { mode, strength });
      setEnhancedImg(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'এনহ্যান্স ব্যর্থ হয়েছে।');
    } finally {
      setBusy(false);
    }
  };

  const downloadEnhanced = async (format: 'png' | 'jpeg') => {
    if (!enhancedImg) return;
    const c = !isUnlocked
      ? await createWatermarkedCanvasFromSource(enhancedImg, format === 'jpeg' ? '#ffffff' : undefined)
      : (() => {
          const tmp = document.createElement('canvas');
          tmp.width = enhancedImg.width;
          tmp.height = enhancedImg.height;
          const ctx = tmp.getContext('2d');
          if (ctx) {
            if (format === 'jpeg') {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, tmp.width, tmp.height);
            }
            ctx.drawImage(enhancedImg, 0, 0);
          }
          return tmp;
        })();
    downloadDataUrl(
      c.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.95),
      `internetzone-enhanced${!isUnlocked ? '-WATERMARK' : ''}.${format}`
    );
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="AI ফটো এনহ্যান্স (ওয়াটারমার্ক ছাড়া)" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors">
          <Upload className="w-6 h-6 text-green-700 mb-2" />
          <span className="text-sm font-medium text-slate-800">
            {origImg ? 'অন্য ছবি সিলেক্ট করুন' : 'যেকোনো ঝাপসা / ডার্ক ছবি দিন'}
          </span>
          <span className="text-xs text-slate-500 mt-1">পেইড প্রো AI এনহ্যান্স · ব্রাউজারেই নিরাপদে প্রসেস হয়</span>
          <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handleUpload} className="hidden" />
        </label>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">এনহ্যান্স মোড</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as EnhanceMode)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="auto-hd">Auto HD (Recommended)</option>
            <option value="portrait">Portrait / Face Glow</option>
            <option value="sharpen">Sharpen & Clear Details</option>
            <option value="document">Document Crisp (Scan Look)</option>
          </select>
        </div>

        <SliderField label="এনহ্যান্স শক্তি" value={strength} min={20} max={100} onChange={setStrength} suffix="%" />

        <button
          type="button"
          disabled={!origImg || busy}
          onClick={() => void applyEnhance()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 transition-colors"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {busy ? 'এনহ্যান্স হচ্ছে...' : 'AI ফটো এনহ্যান্স করুন'}
        </button>

        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!enhancedImg}
              onClick={() => downloadEnhanced('png')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Download className="w-3.5 h-3.5" />
              PNG ডাউনলোড
            </button>
            <button
              type="button"
              disabled={!enhancedImg}
              onClick={() => downloadEnhanced('jpeg')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:bg-slate-300"
            >
              <Download className="w-3.5 h-3.5" />
              JPG ডাউনলোড
            </button>
          </div>
          <button
            type="button"
            disabled={!enhancedImg}
            onClick={() => enhancedImg && onSendToPassport(enhancedImg)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-green-50 border border-green-200 text-green-900 rounded-lg hover:bg-green-100 disabled:opacity-50"
          >
            পাসপোর্ট ফটো শিটে পাঠান
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-medium text-slate-600">আগে (Original)</div>
          <div className="bg-slate-100 rounded-lg min-h-[320px] flex items-center justify-center p-3 overflow-hidden">
            {origImg ? (
              <img src={origImg.src} alt="Original" className="max-w-full max-h-[420px] object-contain rounded" />
            ) : (
              <p className="text-xs text-slate-500 text-center">ছবি আপলোড করুন</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-medium text-green-700">পরে (AI Enhanced HD)</div>
          <div className="relative bg-slate-100 rounded-lg min-h-[320px] flex items-center justify-center p-3 overflow-hidden border border-green-200">
            {enhancedImg ? (
              <img src={enhancedImg.src} alt="Enhanced" className="max-w-full max-h-[420px] object-contain rounded" />
            ) : (
              <p className="text-xs text-slate-500 text-center px-4">
                ছবি আপলোড করলে এখানে পরিষ্কার, উজ্জ্বল ও শার্প HD ফলাফল দেখা যাবে।
              </p>
            )}
            <WatermarkOverlay active={!isUnlocked && Boolean(enhancedImg)} />
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}

/* ---------------- 1B. Dedicated Free AI Background Remover ---------------- */
const BG_SWATCHES = [
  { id: 'transparent', label: 'স্বচ্ছ (PNG)', color: 'transparent' },
  { id: '#ffffff', label: 'সাদা', color: '#ffffff' },
  { id: '#e0f2fe', label: 'হালকা নীল', color: '#e0f2fe' },
  { id: '#bae6fd', label: 'আকাশি', color: '#bae6fd' },
  { id: '#1d4ed8', label: 'রয়্যাল ব্লু', color: '#1d4ed8' },
  { id: '#dc2626', label: 'লাল', color: '#dc2626' },
  { id: '#f1f5f9', label: 'হালকা ধূসর', color: '#f1f5f9' },
];

function AiBgRemoverTool({
  isUnlocked,
  onOpenSubscription,
  onSendToPassport,
}: {
  isUnlocked: boolean;
  onOpenSubscription: () => void;
  onSendToPassport: (img: HTMLImageElement, bgColor: string) => void;
}) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [origImg, setOrigImg] = useState<HTMLImageElement | null>(null);
  const [origUrl, setOrigUrl] = useState('');
  const [cutoutImg, setCutoutImg] = useState<HTMLImageElement | null>(null);
  const [bgColor, setBgColor] = useState<string>('transparent');
  const [model, setModel] = useState<BgModelQuality>('isnet_quint8');
  const [brightness, setBrightness] = useState(102);
  const [contrast, setContrast] = useState(102);
  const [tolerance, setTolerance] = useState(32);
  const [pickMode, setPickMode] = useState(false);
  const [progress, setProgress] = useState<BgRemovalProgress | null>(null);
  const [error, setError] = useState('');
  const [cropOpen, setCropOpen] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setProgress(null);
    setCutoutImg(null);
    setSourceFile(file);
    const nextUrl = URL.createObjectURL(file);
    setOrigUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    try {
      const loaded = await loadImageFromFile(file);
      setOrigImg(loaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি লোড করা যায়নি।');
    }
  };

  useEffect(() => {
    return () => {
      if (origUrl) URL.revokeObjectURL(origUrl);
    };
  }, [origUrl]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !cutoutImg) return;
    renderCutoutToCanvas(canvas, cutoutImg, {
      bgColor,
      brightness,
      contrast,
      maxWidth: 1400,
    });
  }, [cutoutImg, bgColor, brightness, contrast]);

  const runAiRemoval = async () => {
    if (!sourceFile && !origImg) return;
    setError('');
    setPickMode(false);
    try {
      const target: File | Blob =
        sourceFile ?? (origImg ? await imageElementToPngBlob(origImg) : (() => { throw new Error('No image'); })());
      const blob = await removePhotoBackgroundAI(target, {
        model,
        onProgress: (p) => setProgress(p),
      });
      const img = await blobToImage(blob);
      setCutoutImg(img);
    } catch (err) {
      setError(
        err instanceof Error
          ? `AI ব্যাকগ্রাউন্ড রিমুভ সমস্যা: ${err.message}। নিচের "ক্লিক করে কালার মুছুন" অফলাইন অপশনটিও ব্যবহার করতে পারেন।`
          : 'AI মডেল লোড করতে পারেনি। ইন্টারনেট সংযোগ পরীক্ষা করুন।'
      );
      setProgress(null);
    }
  };

  const handleManualPickClick = async (e: React.MouseEvent<HTMLImageElement>) => {
    if (!pickMode || !origImg) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = origImg.width;
    sampleCanvas.height = origImg.height;
    const sctx = sampleCanvas.getContext('2d');
    if (!sctx) return;
    sctx.drawImage(origImg, 0, 0);
    const sx = Math.max(0, Math.min(origImg.width - 1, Math.floor(rx * origImg.width)));
    const sy = Math.max(0, Math.min(origImg.height - 1, Math.floor(ry * origImg.height)));
    const px = sctx.getImageData(sx, sy, 1, 1).data;

    try {
      const base = cutoutImg ?? origImg;
      const out = await eraseColorFromCanvas(base, [px[0], px[1], px[2]], tolerance);
      setCutoutImg(out);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'রঙ মুছতে সমস্যা হয়েছে।');
    }
  };

  const downloadOutput = async (format: 'png' | 'jpeg') => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const outCanvas = !isUnlocked
      ? await createWatermarkedCanvasFromSource(
          canvas,
          format === 'jpeg' && bgColor === 'transparent' ? '#ffffff' : undefined
        )
      : format === 'jpeg' && bgColor === 'transparent'
      ? (() => {
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width;
          tmp.height = canvas.height;
          const tctx = tmp.getContext('2d');
          if (tctx) {
            tctx.fillStyle = '#ffffff';
            tctx.fillRect(0, 0, tmp.width, tmp.height);
            tctx.drawImage(canvas, 0, 0);
          }
          return tmp;
        })()
      : canvas;
    downloadDataUrl(
      outCanvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.95),
      `internetzone-bg-removed${!isUnlocked ? '-WATERMARK' : ''}.${format}`
    );
  };

  const isBusy = progress?.stage === 'loading' || progress?.stage === 'processing';

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="AI ব্যাকগ্রাউন্ড রিমুভার (ওয়াটারমার্ক ছাড়া)" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors">
          <Upload className="w-6 h-6 text-green-700 mb-2" />
          <span className="text-sm font-medium text-slate-800">
            {sourceFile ? 'অন্য ছবি সিলেক্ট করুন' : 'যেকোনো ছবি আপলোড করুন'}
          </span>
          <span className="text-xs text-slate-500 mt-1">পেইড প্রো AI · ব্রাউজারেই নিরাপদে প্রসেস হয়</span>
          <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handleUpload} className="hidden" />
        </label>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">AI মডেল কোয়ালিটি</label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value as BgModelQuality)}
            disabled={isBusy}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="isnet_quint8">দ্রুত ও হালকা (Fast · Recommended)</option>
            <option value="isnet_fp16">হাই কোয়ালিটি (HD · Hair Detail)</option>
          </select>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={(!sourceFile && !origImg) || isBusy}
            onClick={() => void runAiRemoval()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 transition-colors"
          >
            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {isBusy ? progress.label : 'AI দিয়ে ব্যাকগ্রাউন্ড রিমুভ করুন'}
          </button>
          {(cutoutImg || origImg) && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setCropOpen(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              <Crop className="w-3.5 h-3.5 text-green-700" />
              {cutoutImg ? 'ফলাফল কাস্টম ক্রপ করুন' : 'কাস্টম ক্রপ করুন'}
            </button>
          )}
        </div>

        {isBusy && progress && (
          <div className="space-y-1">
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-600 transition-all duration-200"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              প্রথমবার মডেল ব্রাউজারে ক্যাশ হবে, এরপর থেকে অনেক দ্রুত কাজ করবে।
            </p>
          </div>
        )}

        {error && <p className="text-xs text-red-600 leading-relaxed">{error}</p>}

        {/* Manual flat color click-to-erase fallback */}
        {origImg && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">অফলাইন কালার ইরেজার (ঐচ্ছিক)</span>
              <button
                type="button"
                onClick={() => setPickMode((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border ${
                  pickMode
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Eraser className="w-3 h-3" />
                {pickMode ? 'চালু আছে' : 'চালু করুন'}
              </button>
            </div>
            {pickMode && (
              <>
                <p className="text-[11px] text-slate-500">
                  বাম পাশের আসল ছবির ব্যাকগ্রাউন্ডের যেকোনো জায়গায় ক্লিক করলে সেই রঙ মুছে যাবে।
                </p>
                <SliderField label="কালার টলারেন্স" value={tolerance} min={10} max={90} onChange={setTolerance} suffix="" />
              </>
            )}
          </div>
        )}

        {/* Background replacement swatches */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="text-xs font-medium text-slate-700">নতুন ব্যাকগ্রাউন্ড রঙ</div>
          <div className="flex flex-wrap items-center gap-2">
            {BG_SWATCHES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setBgColor(s.color)}
                title={s.label}
                className={`w-7 h-7 rounded-md border ${
                  s.color === 'transparent' ? 'checkerboard' : ''
                } ${
                  bgColor === s.color
                    ? 'border-green-700 ring-2 ring-green-200'
                    : 'border-slate-300'
                }`}
                style={s.color !== 'transparent' ? { backgroundColor: s.color } : undefined}
              />
            ))}
            <input
              type="color"
              value={bgColor === 'transparent' ? '#ffffff' : bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="w-7 h-7 p-0 border border-slate-200 rounded cursor-pointer"
              title="কাস্টম রঙ"
            />
          </div>
          <div className="space-y-2 pt-1">
            <SliderField label="ব্রাইটনেস" value={brightness} min={70} max={145} onChange={setBrightness} suffix="%" />
            <SliderField label="কনট্রাস্ট" value={contrast} min={70} max={145} onChange={setContrast} suffix="%" />
          </div>
        </div>

        {/* Downloads */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!cutoutImg}
              onClick={() => downloadOutput('png')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
            >
              <Download className="w-3.5 h-3.5" />
              PNG ডাউনলোড
            </button>
            <button
              type="button"
              disabled={!cutoutImg}
              onClick={() => downloadOutput('jpeg')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:bg-slate-300"
            >
              <Download className="w-3.5 h-3.5" />
              JPG ডাউনলোড
            </button>
          </div>
          <button
            type="button"
            disabled={!cutoutImg}
            onClick={() => {
              if (cutoutImg) onSendToPassport(cutoutImg, bgColor);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-green-50 border border-green-200 text-green-900 rounded-lg hover:bg-green-100 disabled:opacity-50"
          >
            পাসপোর্ট ফটো শিটে পাঠান
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Side-by-side preview */}
      <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="text-xs font-medium text-slate-600">
            আসল ছবি {pickMode ? '· ব্যাকগ্রাউন্ডে ক্লিক করুন' : ''}
          </div>
          <div className="bg-slate-100 rounded-lg min-h-[320px] flex items-center justify-center p-3 overflow-hidden">
            {origUrl ? (
              <img
                src={origUrl}
                alt="Original"
                onClick={handleManualPickClick}
                className={`max-w-full max-h-[420px] object-contain rounded ${
                  pickMode ? 'cursor-crosshair ring-2 ring-green-600' : ''
                }`}
              />
            ) : (
              <p className="text-xs text-slate-500 text-center">ছবি আপলোড করুন</p>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>ফলাফল ({bgColor === 'transparent' ? 'স্বচ্ছ PNG' : bgColor})</span>
            {cutoutImg && (
              <button
                type="button"
                onClick={() => setCutoutImg(null)}
                className="text-[11px] text-slate-500 hover:text-slate-900"
              >
                রিসেট
              </button>
            )}
          </div>
          <div className="relative checkerboard rounded-lg min-h-[320px] flex items-center justify-center p-3 overflow-hidden border border-slate-200">
            {cutoutImg ? (
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[420px] object-contain rounded"
              />
            ) : (
              <p className="text-xs text-slate-500 text-center px-4">
                “AI দিয়ে ব্যাকগ্রাউন্ড রিমুভ করুন” বাটনে ক্লিক করলে এখানে পরিষ্কার কাটআউট দেখা যাবে।
              </p>
            )}
            <WatermarkOverlay active={!isUnlocked && Boolean(cutoutImg)} />
          </div>
        </div>
      </div>

      {cropOpen && (cutoutImg || origImg) && (
        <ImageCropperModal
          image={(cutoutImg ?? origImg)!}
          title={cutoutImg ? 'কাটআউট কাস্টম ক্রপ করুন' : 'ছবি কাস্টম ক্রপ করুন'}
          initialAspect="free"
          onApply={async (cropped) => {
            if (cutoutImg) {
              setCutoutImg(cropped);
            } else {
              setOrigImg(cropped);
              setSourceFile(null);
              try {
                const blob = await imageElementToPngBlob(cropped);
                const nextUrl = URL.createObjectURL(blob);
                setOrigUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return nextUrl;
                });
              } catch {
                // fallback to data URL if canvas export fails
                setOrigUrl(cropped.src);
              }
            }
            setCropOpen(false);
          }}
          onCancel={() => setCropOpen(false)}
        />
      )}
      </div>
    </div>
  );
}

/* ---------------- 2. Free Image & Signature Resizer ---------------- */
function ImageResizerTool({
  isUnlocked,
  onOpenSubscription,
}: {
  isUnlocked: boolean;
  onOpenSubscription: () => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [origSize, setOrigSize] = useState<number>(0);
  const [presetId, setPresetId] = useState('ssc-photo');
  const [width, setWidth] = useState(350);
  const [height, setHeight] = useState(450);
  const [targetKb, setTargetKb] = useState(45);
  const [useTargetKb, setUseTargetKb] = useState(true);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [outBytes, setOutBytes] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = RESIZE_PRESETS.find((x) => x.id === id);
    if (p) {
      setWidth(p.w);
      setHeight(p.h);
      setTargetKb(p.kb);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOrigSize(file.size);
    const loaded = await loadImageFromFile(file);
    setImg(loaded);
  };

  const processAndBuild = async (shouldDownload: boolean) => {
    if (!img) return;
    setProcessing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(16, Math.min(4000, width));
      canvas.height = Math.max(16, Math.min(4000, height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawStyledImage(ctx, img, canvas.width, canvas.height, {
        mode: 'cover',
        bgColor: '#ffffff',
      });
      if (shouldDownload && !isUnlocked) {
        await applyShopLogoWatermark(canvas, { opacity: 0.36 });
      }
      const blob = await compressCanvasToTargetKb(
        canvas,
        format,
        useTargetKb ? targetKb : null,
        0.9
      );
      setOutBytes(blob.size);
      const url = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      if (shouldDownload) {
        const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
        downloadBlob(blob, `internetzone-resized-${canvas.width}x${canvas.height}${!isUnlocked ? '-WATERMARK' : ''}.${ext}`);
      }
    } finally {
      setProcessing(false);
    }
  };

  useEffect(() => {
    if (img) {
      const t = setTimeout(() => {
        void processAndBuild(false);
      }, 150);
      return () => clearTimeout(t);
    }
  }, [img, width, height, targetKb, useTargetKb, format]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="রিসাইজ ও কমপ্রেস (ওয়াটারমার্ক ছাড়া)" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors">
          <Upload className="w-6 h-6 text-green-700 mb-2" />
          <span className="text-sm font-medium text-slate-800">
            {img ? 'অন্য ছবি বা সিগনেচার সিলেক্ট করুন' : 'ফটো বা সিগনেচার আপলোড করুন'}
          </span>
          <span className="text-xs text-slate-500 mt-1">পেইড প্রো টুল · ব্রাউজারেই প্রসেস হবে</span>
          <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handleUpload} className="hidden" />
        </label>

        {img && (
          <button
            type="button"
            onClick={() => setCropOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Crop className="w-3.5 h-3.5 text-green-700" />
            কাস্টম ক্রপ করুন
          </button>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">ফর্ম প্রিসেট</label>
          <select
            value={presetId}
            onChange={(e) => applyPreset(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            {RESIZE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">প্রস্থ (px)</label>
            <input
              type="number"
              min={16}
              max={4000}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">উচ্চতা (px)</label>
            <input
              type="number"
              min={16}
              max={4000}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">আউটপুট ফরম্যাট</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="image/jpeg">JPG / JPEG</option>
              <option value="image/webp">WebP</option>
              <option value="image/png">PNG</option>
            </select>
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
              <input
                type="checkbox"
                checked={useTargetKb}
                onChange={(e) => setUseTargetKb(e.target.checked)}
                className="accent-green-700"
              />
              সর্বোচ্চ KB টার্গেট
            </label>
            <input
              type="number"
              min={5}
              max={2000}
              disabled={!useTargetKb || format === 'image/png'}
              value={targetKb}
              onChange={(e) => setTargetKb(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums disabled:bg-slate-50 disabled:text-slate-400"
            />
          </div>
        </div>

        <button
          disabled={!img || processing}
          onClick={() => void processAndBuild(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 transition-colors"
        >
          <Download className="w-4 h-4" />
          {processing ? 'প্রসেস হচ্ছে...' : 'রিসাইজড ফাইল ডাউনলোড করুন'}
        </button>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>প্রিভিউ ও ফাইল সাইজ</span>
          {img && (
            <span className="font-mono tabular-nums">
              আগে: {formatBytes(origSize)} · পরে: <strong className="text-green-700">{formatBytes(outBytes)}</strong> · {width}×{height}px
            </span>
          )}
        </div>
        <div className="relative bg-slate-100 rounded-lg min-h-[360px] flex items-center justify-center p-6 overflow-hidden">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Resized preview"
              className="max-w-full max-h-[420px] border border-slate-300 bg-white shadow-sm"
            />
          ) : (
            <p className="text-sm text-slate-500">ছবি সিলেক্ট করলে এখানে লাইভ প্রিভিউ ও KB সাইজ দেখা যাবে।</p>
          )}
          <WatermarkOverlay active={!isUnlocked && Boolean(previewUrl)} />
        </div>
      </div>

      {cropOpen && img && (
        <ImageCropperModal
          image={img}
          title="রিসাইজের আগে কাস্টম ক্রপ করুন"
          initialAspect="free"
          onApply={(cropped) => {
            setImg(cropped);
            setCropOpen(false);
          }}
          onCancel={() => setCropOpen(false)}
        />
      )}
      </div>
    </div>
  );
}

/* ---------------- 3. Photo + Signature Merger ---------------- */
function PhotoSigMergerTool({
  isUnlocked,
  onRequirePro,
  onOpenSubscription,
}: {
  isUnlocked: boolean;
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [sig, setSig] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 360;
    const photoH = 400;
    const stripH = name.trim() || date.trim() ? 48 : 0;
    const sigH = 110;
    canvas.width = w;
    canvas.height = photoH + stripH + sigH;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, canvas.height);

    if (photo) {
      const pCanvas = document.createElement('canvas');
      pCanvas.width = w;
      pCanvas.height = photoH;
      const pctx = pCanvas.getContext('2d');
      if (pctx) drawStyledImage(pctx, photo, w, photoH, { mode: 'cover', bgColor: '#ffffff' });
      ctx.drawImage(pCanvas, 0, 0);
    } else {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, w, photoH);
      ctx.fillStyle = '#64748b';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('পাসপোর্ট ছবি এখানে বসবে', w / 2, photoH / 2);
    }

    if (stripH > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, photoH, w, stripH);
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${name.trim()}${date.trim() ? ` · ${date.trim()}` : ''}`, w / 2, photoH + 30);
    }

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, photoH + stripH, w, sigH);

    if (sig) {
      const sCanvas = document.createElement('canvas');
      sCanvas.width = w - 20;
      sCanvas.height = sigH - 16;
      const sctx = sCanvas.getContext('2d');
      if (sctx) drawStyledImage(sctx, sig, sCanvas.width, sCanvas.height, { mode: 'contain', bgColor: '#ffffff' });
      ctx.drawImage(sCanvas, 10, photoH + stripH + 8);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('সিগনেচার এখানে বসবে', w / 2, photoH + stripH + sigH / 2 + 5);
    }
  }, [photo, sig, name, date]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="ফটো + সিগনেচার মার্জার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-green-600 text-center">
              <Upload className="w-5 h-5 text-green-700 mb-1" />
              <span className="text-xs font-medium text-slate-800">{photo ? 'ছবি বদলান' : 'ছবি দিন'}</span>
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setPhoto(await loadImageFromFile(f));
                }}
                className="hidden"
              />
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-green-600 text-center">
              <Upload className="w-5 h-5 text-green-700 mb-1" />
              <span className="text-xs font-medium text-slate-800">{sig ? 'সিগনেচার বদলান' : 'সিগনেচার দিন'}</span>
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setSig(await loadImageFromFile(f));
                }}
                className="hidden"
              />
            </label>
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="প্রার্থীর নাম (ঐচ্ছিক)"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            placeholder="তারিখ (ঐচ্ছিক, যেমন: 26/12/2026)"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <button
            onClick={() =>
              onRequirePro(() => {
                const c = canvasRef.current;
                if (c) downloadDataUrl(c.toDataURL('image/jpeg', 0.92), 'internetzone-photo-signature.jpg');
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Download className="w-4 h-4" />
            মার্জড JPG ডাউনলোড
          </button>
        </div>
        <div className="relative lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-center overflow-hidden">
          <canvas ref={canvasRef} className="max-w-full max-h-[540px] border border-slate-200 shadow-sm" />
          <WatermarkOverlay active={!isUnlocked} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- 4. Signature White Background Cleaner ---------------- */
function SignatureCleanerTool({
  isUnlocked,
  onRequirePro,
  onOpenSubscription,
}: {
  isUnlocked: boolean;
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [threshold, setThreshold] = useState(160);
  const [inkDarkness, setInkDarkness] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const maxW = 1000;
    const scale = Math.min(1, maxW / img.width);
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > threshold) {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
      } else if (inkDarkness) {
        const factor = Math.max(0.25, lum / threshold);
        d[i] = Math.round(d[i] * factor * 0.5);
        d[i + 1] = Math.round(d[i + 1] * factor * 0.5);
        d[i + 2] = Math.round(d[i + 2] * factor * 0.7);
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }, [img, threshold, inkDarkness]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="সিগনেচার ক্লিনার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600">
            <Upload className="w-6 h-6 text-green-700 mb-2" />
            <span className="text-sm font-medium text-slate-800">
              {img ? 'অন্য সিগনেচার দিন' : 'সিগনেচারের ছবি আপলোড করুন'}
            </span>
            <span className="text-xs text-slate-500 mt-1">ধূসর কাগজকে ঝকঝকে সাদা করে</span>
            <input
              type="file"
              accept={UNIVERSAL_IMAGE_ACCEPT}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setImg(await loadImageFromFile(f));
              }}
              className="hidden"
            />
          </label>
          <SliderField label="হোয়াইটনেস থ্রেশহোল্ড" value={threshold} min={80} max={240} onChange={setThreshold} suffix="" />
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={inkDarkness}
              onChange={(e) => setInkDarkness(e.target.checked)}
              className="accent-green-700"
            />
            কালির রঙ আরও গাঢ় ও স্পষ্ট করুন
          </label>
          <button
            disabled={!img}
            onClick={() =>
              onRequirePro(() => {
                const c = canvasRef.current;
                if (c) downloadDataUrl(c.toDataURL('image/jpeg', 0.92), 'internetzone-clean-signature.jpg');
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            <Download className="w-4 h-4" />
            পরিষ্কার সিগনেচার ডাউনলোড
          </button>
        </div>
        <div className="relative lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-center min-h-[300px] overflow-hidden">
          {img ? (
            <canvas ref={canvasRef} className="max-w-full max-h-[420px] border border-slate-200" />
          ) : (
            <p className="text-sm text-slate-500">মোবাইলে তোলা সিগনেচার বা স্ট্যাম্প আপলোড করুন।</p>
          )}
          <WatermarkOverlay active={!isUnlocked && Boolean(img)} />
        </div>
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {value}
          {suffix}
        </span>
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
