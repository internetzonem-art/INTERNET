import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument, PageSizes } from 'pdf-lib';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCheck,
  Crop,
  Download,
  FileArchive,
  FilePlus2,
  FileText,
  Loader2,
  Plus,
  Printer,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  canvasToBlob,
  createZipAndDownload,
  downloadBlob,
  downloadDataUrl,
  drawStyledImage,
  loadImageFromDataUrl,
  loadImageFromFile,
  renderPdfPagesToImages,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import { applyShopLogoWatermark } from '../../lib/watermark';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { WatermarkOverlay } from '../WatermarkOverlay';
import { FourCornerStraightenerModal } from './FourCornerStraightenerModal';

type PageOrientation = 'portrait' | 'landscape';
type PageMargin = 0 | 20 | 38;

interface ScannedDocPage {
  id: string;
  name: string;
  rawImg: HTMLImageElement;
  img: HTMLImageElement;
  isStraightened: boolean;
  rotation: number;
  brightness: number;
  contrast: number;
  grayscale: boolean;
  orientation: PageOrientation;
  margin: PageMargin;
}

const A4_PREVIEW_SHORT = 1240;
const A4_PREVIEW_LONG = 1754;
const A4_EXPORT_SHORT = 1654; // ~200 DPI crisp A4 without huge memory spikes for multi-page PDFs
const A4_EXPORT_LONG = 2339;
const MAX_PDF_IMPORT_PAGES = 20;

function makePageId(): string {
  return `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function renderPageToCanvas(
  canvas: HTMLCanvasElement,
  page: ScannedDocPage,
  size: 'preview' | 'export' | 'thumb'
): void {
  const short = size === 'export' ? A4_EXPORT_SHORT : size === 'preview' ? A4_PREVIEW_SHORT : 180;
  const long = size === 'export' ? A4_EXPORT_LONG : size === 'preview' ? A4_PREVIEW_LONG : 254;
  const w = page.orientation === 'landscape' ? long : short;
  const h = page.orientation === 'landscape' ? short : long;

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const scaleFactor = size === 'export' ? A4_EXPORT_SHORT / A4_PREVIEW_SHORT : size === 'thumb' ? 180 / A4_PREVIEW_SHORT : 1;
  const pad = Math.round(page.margin * scaleFactor);
  const innerW = Math.max(1, w - pad * 2);
  const innerH = Math.max(1, h - pad * 2);

  if (pad === 0) {
    drawStyledImage(ctx, page.img, w, h, {
      mode: 'contain',
      brightness: page.brightness,
      contrast: page.contrast,
      grayscale: page.grayscale,
      rotationDeg: page.rotation,
      bgColor: '#ffffff',
    });
    return;
  }

  const inner = document.createElement('canvas');
  inner.width = innerW;
  inner.height = innerH;
  const ictx = inner.getContext('2d');
  if (ictx) {
    drawStyledImage(ictx, page.img, innerW, innerH, {
      mode: 'contain',
      brightness: page.brightness,
      contrast: page.contrast,
      grayscale: page.grayscale,
      rotationDeg: page.rotation,
      bgColor: '#ffffff',
    });
  }
  ctx.drawImage(inner, pad, pad);
}

function PageThumbnail({
  page,
  index,
  total,
  active,
  onSelect,
  onStraighten,
  onMoveLeft,
  onMoveRight,
  onRemove,
}: {
  page: ScannedDocPage;
  index: number;
  total: number;
  active: boolean;
  onSelect: () => void;
  onStraighten: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onRemove: () => void;
}) {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = thumbRef.current;
    if (!canvas) return;
    renderPageToCanvas(canvas, page, 'thumb');
  }, [page]);

  return (
    <div
      className={`group rounded-xl border p-2 transition-all bg-white ${
        active
          ? 'border-green-600 ring-2 ring-green-200 shadow-sm'
          : 'border-slate-200 hover:border-green-300'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="w-full flex flex-col items-center gap-1.5 text-left"
      >
        <div className="relative w-full aspect-[210/297] bg-slate-100 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center">
          <canvas
            ref={thumbRef}
            className="max-w-full max-h-full object-contain bg-white shadow-xs"
          />
          <span
            className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${
              active ? 'bg-green-700 text-white' : 'bg-slate-900/75 text-white'
            }`}
          >
            {index + 1}
          </span>
          {page.isStraightened && (
            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
              Crop
            </span>
          )}
        </div>
        <span className="w-full text-[11px] font-medium text-slate-700 truncate">
          {page.name}
        </span>
      </button>

      <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={onStraighten}
          title="4-কোণ সোজা করুন"
          className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-semibold bg-green-50 text-green-900 hover:bg-green-100 border border-green-200 rounded"
        >
          <Crop className="w-3 h-3" />
          4-কোণ
        </button>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={index === 0}
            onClick={onMoveLeft}
            title="আগে নিন"
            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30"
          >
            <ArrowLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={onMoveRight}
            title="পরে নিন"
            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30"
          >
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="পেজ মুছুন"
            className="p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface A4DocumentScannerStudioProps {
  onOpenSubscription: () => void;
}

export function A4DocumentScannerStudio({ onOpenSubscription }: A4DocumentScannerStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const isUnlocked = hasActiveAccess;

  const [pages, setPages] = useState<ScannedDocPage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [straightenTargetId, setStraightenTargetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [appliedAllNotice, setAppliedAllNotice] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const addMoreInputRef = useRef<HTMLInputElement | null>(null);

  const activePage = pages.find((p) => p.id === activeId) ?? pages[0] ?? null;
  const straightenPage = pages.find((p) => p.id === straightenTargetId) ?? null;

  const requirePro = useCallback(
    (action: () => void | Promise<void>) => {
      if (!isUnlocked) {
        onOpenSubscription();
        return;
      }
      void action();
    },
    [isUnlocked, onOpenSubscription]
  );

  // Draw active page on the main live preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!activePage) {
      canvas.width = A4_PREVIEW_SHORT;
      canvas.height = A4_PREVIEW_LONG;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 30px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('একসাথে একাধিক ডকুমেন্ট ছবি বা PDF আপলোড করুন', canvas.width / 2, canvas.height / 2 - 18);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '22px "Hind Siliguri", sans-serif';
      ctx.fillText('প্রতিটি পেজ 4-কোণ সোজা, Xerox ও A4 PDF তৈরি হবে', canvas.width / 2, canvas.height / 2 + 28);
      return;
    }
    renderPageToCanvas(canvas, activePage, 'preview');
  }, [activePage]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setErrorMsg(null);
    setImporting(true);
    const wasEmpty = pages.length === 0;
    const added: ScannedDocPage[] = [];

    try {
      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
        const isImg =
          file.type.startsWith('image/') ||
          /\.(jpg|jpeg|png|webp|avif|gif|tiff|tif|bmp|heic|heif|jxl|ico|tga|svg|eps|ai|cdr|raw|cr2|cr3|nef|arw|dng|orf|rw2|psd|psb|xcf|kra|afphoto)$/i.test(lower);

        if (isPdf) {
          try {
            const { pages: rendered, totalPages } = await renderPdfPagesToImages(file, {
              scale: 1.5,
              maxPages: MAX_PDF_IMPORT_PAGES,
            });
            if (totalPages > MAX_PDF_IMPORT_PAGES) {
              setErrorMsg(
                `${file.name}-এর প্রথম ${MAX_PDF_IMPORT_PAGES}টি পেজ নেওয়া হয়েছে (মোট ${totalPages} পেজ)।`
              );
            }
            for (const rp of rendered) {
              const img = await loadImageFromDataUrl(rp.dataUrl);
              const baseName = file.name.replace(/\.pdf$/i, '');
              added.push({
                id: makePageId(),
                name: `${baseName} (P${rp.pageNumber})`,
                rawImg: img,
                img,
                isStraightened: false,
                rotation: 0,
                brightness: 100,
                contrast: 105,
                grayscale: false,
                orientation: img.width > img.height * 1.15 ? 'landscape' : 'portrait',
                margin: 20,
              });
            }
          } catch (pdfErr) {
            const msg = pdfErr instanceof Error ? pdfErr.message : '';
            if (/password/i.test(msg)) {
              setErrorMsg(`${file.name} পাসওয়ার্ড দেওয়া PDF। আনলক করা PDF অথবা ছবি আপলোড করুন।`);
            } else {
              setErrorMsg(`${file.name} পড়া যায়নি। ফাইলটি সঠিক কি না দেখুন।`);
            }
          }
        } else if (isImg) {
          try {
            const img = await loadImageFromFile(file);
            added.push({
              id: makePageId(),
              name: file.name,
              rawImg: img,
              img,
              isStraightened: false,
              rotation: 0,
              brightness: 108,
              contrast: 125,
              grayscale: false,
              orientation: 'portrait',
              margin: 20,
            });
          } catch {
            setErrorMsg(`${file.name} ছবিটি লোড করা যায়নি।`);
          }
        }
      }

      if (added.length > 0) {
        setPages((prev) => [...prev, ...added]);
        setActiveId((prev) => prev ?? added[0].id);
        // Auto-open 4-corner straightener only when user uploads a single fresh image
        if (wasEmpty && added.length === 1 && !files[0].name.toLowerCase().endsWith('.pdf')) {
          setStraightenTargetId(added[0].id);
        }
      }
    } finally {
      setImporting(false);
    }
  };

  const updateActivePage = (patch: Partial<ScannedDocPage>) => {
    if (!activePage) return;
    setPages((prev) => prev.map((p) => (p.id === activePage.id ? { ...p, ...patch } : p)));
  };

  const applySettingsToAll = () => {
    if (!activePage) return;
    const { brightness, contrast, grayscale, orientation, margin } = activePage;
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        brightness,
        contrast,
        grayscale,
        orientation,
        margin,
      }))
    );
    setAppliedAllNotice(true);
    setTimeout(() => setAppliedAllNotice(false), 1800);
  };

  const applyPreset = (preset: 'original' | 'color' | 'xerox') => {
    if (preset === 'original') {
      updateActivePage({ brightness: 100, contrast: 100, grayscale: false });
    } else if (preset === 'color') {
      updateActivePage({ brightness: 110, contrast: 132, grayscale: false });
    } else {
      updateActivePage({ brightness: 112, contrast: 148, grayscale: true });
    }
  };

  const movePage = (index: number, delta: number) => {
    setPages((prev) => {
      const next = index + delta;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const next = prev.filter((p) => p.id !== id);
      if (activeId === id) {
        const fallback = next[Math.min(idx, next.length - 1)];
        setActiveId(fallback ? fallback.id : null);
      }
      return next;
    });
  };

  const handleClearAll = () => {
    setPages([]);
    setActiveId(null);
    setStraightenTargetId(null);
    setErrorMsg(null);
  };

  const exportMultiPagePdf = async () => {
    if (pages.length === 0) return;
    setErrorMsg(null);
    setExportStatus(`PDF তৈরি হচ্ছে (0/${pages.length})...`);
    try {
      const pdfDoc = await PDFDocument.create();
      const scratch = document.createElement('canvas');

      for (let i = 0; i < pages.length; i++) {
        setExportStatus(`PDF তৈরি হচ্ছে (${i + 1}/${pages.length})...`);
        const p = pages[i];
        renderPageToCanvas(scratch, p, 'export');
        if (!isUnlocked) {
          await applyShopLogoWatermark(scratch);
        }
        const blob = await canvasToBlob(scratch, 'image/jpeg', 0.9);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const embedded = await pdfDoc.embedJpg(bytes);

        const [a4W, a4H] = PageSizes.A4;
        const pageW = p.orientation === 'landscape' ? a4H : a4W;
        const pageH = p.orientation === 'landscape' ? a4W : a4H;
        const pdfPage = pdfDoc.addPage([pageW, pageH]);
        pdfPage.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
      }

      const outBytes = await pdfDoc.save();
      const outBlob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const fileName =
        pages.length === 1
          ? 'internetzone-scanned-a4.pdf'
          : `internetzone-scanned-${pages.length}-pages-a4.pdf`;
      downloadBlob(outBlob, fileName);
      trackWork('pvc_crop', `A4 Scanner PDF (${pages.length} পেজ)`, pages.length);
    } catch {
      setErrorMsg('PDF তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setExportStatus(null);
    }
  };

  const exportAllZip = async () => {
    if (pages.length === 0) return;
    setErrorMsg(null);
    setExportStatus(`ZIP তৈরি হচ্ছে (0/${pages.length})...`);
    try {
      const scratch = document.createElement('canvas');
      const files: { name: string; blob: Blob }[] = [];

      for (let i = 0; i < pages.length; i++) {
        setExportStatus(`ZIP তৈরি হচ্ছে (${i + 1}/${pages.length})...`);
        const p = pages[i];
        renderPageToCanvas(scratch, p, 'export');
        if (!isUnlocked) {
          await applyShopLogoWatermark(scratch);
        }
        const blob = await canvasToBlob(scratch, 'image/jpeg', 0.92);
        const num = String(i + 1).padStart(2, '0');
        files.push({ name: `scan-page-${num}.jpg`, blob });
      }

      await createZipAndDownload(files, `internetzone-a4-scans-${pages.length}-pages.zip`);
      trackWork('pvc_crop', `A4 Scanner ZIP (${pages.length} পেজ)`, pages.length);
    } catch {
      setErrorMsg('ZIP তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setExportStatus(null);
    }
  };

  const exportCurrentImage = async (format: 'jpg' | 'png') => {
    if (!activePage) return;
    setExportStatus(format === 'jpg' ? 'JPG তৈরি হচ্ছে...' : 'PNG তৈরি হচ্ছে...');
    try {
      const scratch = document.createElement('canvas');
      renderPageToCanvas(scratch, activePage, 'export');
      if (!isUnlocked) {
        await applyShopLogoWatermark(scratch);
      }
      const idx = pages.findIndex((p) => p.id === activePage.id) + 1;
      const num = String(idx || 1).padStart(2, '0');
      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      downloadDataUrl(scratch.toDataURL(mime, format === 'jpg' ? 0.93 : 1), `internetzone-scan-page-${num}.${format}`);
      trackWork('pvc_crop', `A4 Scanner Single ${format.toUpperCase()}`, 1);
    } finally {
      setExportStatus(null);
    }
  };

  const activeIndex = activePage ? pages.findIndex((p) => p.id === activePage.id) : -1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-green-100 text-green-800 flex items-center justify-center shrink-0">
              <ScanLine className="w-5 h-5" />
            </span>
            A4 ডকুমেন্ট স্ক্যানার (মাল্টি-পেজ)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            একসাথে একাধিক ডকুমেন্ট ছবি বা PDF স্ক্যান করুন · 4-কোণ সোজা (Perspective Crop), Xerox মোড ও একটি A4 PDF / ZIP ডাউনলোড
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => addMoreInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-green-700 hover:bg-green-800 text-white rounded-lg shadow-sm disabled:opacity-60 whitespace-nowrap"
          >
            {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            {pages.length > 0 ? 'আরও ডকুমেন্ট যোগ করুন' : 'ডকুমেন্ট আপলোড করুন'}
          </button>
          {pages.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-lg whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              সব মুছুন
            </button>
          )}
        </div>
      </div>

      {/* Hidden shared multi-file input */}
      <input
        ref={addMoreInputRef}
        type="file"
        accept={UNIVERSAL_IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <div className="no-print">
        <SubscriptionNotice toolName="A4 মাল্টি-ডকুমেন্ট স্ক্যানার" onOpenSubscription={onOpenSubscription} />
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs flex items-start gap-2 no-print">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Multi-file Drop Zone when empty */}
      {pages.length === 0 ? (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void handleFiles(e.dataTransfer.files);
            }
          }}
          className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-10 sm:p-14 text-center cursor-pointer transition-colors bg-white ${
            isDragging
              ? 'border-green-600 bg-green-50'
              : 'border-green-300 hover:border-green-600 hover:bg-green-50/40'
          }`}
        >
          <div className="w-16 h-16 rounded-2xl bg-green-100 text-green-700 flex items-center justify-center mb-4">
            {importing ? <Loader2 className="w-8 h-8 animate-spin" /> : <Upload className="w-8 h-8" />}
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {importing ? 'ডকুমেন্ট লোড হচ্ছে...' : 'একসাথে একাধিক ডকুমেন্ট ছবি বা PDF দিন'}
          </h2>
          <p className="text-sm text-slate-600 mt-1.5 max-w-md">
            WhatsApp বা মোবাইলের একাধিক ছবি (JPG, PNG, WebP) অথবা PDF একসাথে সিলেক্ট করুন। পরে প্রতিটি পেজ 4-কোণ সোজা, ক্রম বদল ও একটি PDF তৈরি করতে পারবেন।
          </p>
          <div className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-green-700 text-white text-sm font-bold rounded-xl shadow-sm hover:bg-green-800">
            <FilePlus2 className="w-4 h-4" />
            ফাইল বেছে নিন (Multiple Allowed)
          </div>
          <input
            type="file"
            accept={UNIVERSAL_IMAGE_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
        </label>
      ) : (
        <div className="space-y-5">
          {/* Page Strip / Queue */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void handleFiles(e.dataTransfer.files);
              }
            }}
            className={`bg-white border rounded-xl p-4 space-y-3 transition-colors no-print ${
              isDragging ? 'border-green-600 bg-green-50/60' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-green-700" />
                <span className="text-sm font-bold text-slate-900">
                  স্ক্যান করা পেজ তালিকা ({pages.length}টি)
                </span>
                <span className="text-[11px] text-slate-500 hidden sm:inline">
                  · পেজ সিলেক্ট করে এডিট বা ক্রম পরিবর্তন করুন
                </span>
              </div>
              <button
                type="button"
                onClick={() => addMoreInputRef.current?.click()}
                disabled={importing}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-green-800 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                আরও পেজ
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3">
              {pages.map((p, idx) => (
                <PageThumbnail
                  key={p.id}
                  page={p}
                  index={idx}
                  total={pages.length}
                  active={p.id === activePage?.id}
                  onSelect={() => setActiveId(p.id)}
                  onStraighten={() => setStraightenTargetId(p.id)}
                  onMoveLeft={() => movePage(idx, -1)}
                  onMoveRight={() => movePage(idx, 1)}
                  onRemove={() => removePage(p.id)}
                />
              ))}

              {/* Quick Add Card */}
              <button
                type="button"
                onClick={() => addMoreInputRef.current?.click()}
                disabled={importing}
                className="rounded-xl border-2 border-dashed border-green-300 bg-green-50/40 hover:bg-green-50 hover:border-green-600 p-4 flex flex-col items-center justify-center gap-2 text-green-800 min-h-[160px] transition-colors"
              >
                {importing ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Plus className="w-6 h-6" />
                )}
                <span className="text-xs font-semibold text-center leading-tight">
                  আরও ছবি বা PDF যোগ করুন
                </span>
              </button>
            </div>
          </div>

          {/* Editor + Preview */}
          {activePage && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Controls Panel */}
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-green-800">
                      পেজ {activeIndex + 1} / {pages.length}
                    </div>
                    <div className="text-xs text-slate-600 truncate">{activePage.name}</div>
                  </div>
                </div>

                {/* 4-Corner & Rotate */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStraightenTargetId(activePage.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100 rounded-lg"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    4-কোণ সোজা
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActivePage({ rotation: (activePage.rotation + 90) % 360 })}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    90° ({activePage.rotation}°)
                  </button>
                </div>

                {activePage.isStraightened && (
                  <button
                    type="button"
                    onClick={() =>
                      updateActivePage({
                        img: activePage.rawImg,
                        isStraightened: false,
                        rotation: 0,
                      })
                    }
                    className="w-full text-[11px] text-slate-500 hover:text-slate-900 underline"
                  >
                    আসল আন-ক্রপ ছবিতে ফিরে যান
                  </button>
                )}

                {/* Quick Filter Presets */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-600">কুইক ফিল্টার</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPreset('original')}
                      className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    >
                      অরিজিনাল
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('color')}
                      className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-green-200 bg-green-50 hover:bg-green-100 text-green-900"
                    >
                      কালার ক্লিয়ার
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('xerox')}
                      className="px-2 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-800 bg-slate-800 hover:bg-slate-900 text-white"
                    >
                      Xerox B&W
                    </button>
                  </div>
                </div>

                {/* Brightness / Contrast */}
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-700 mb-1">
                      <span>ব্রাইটনেস</span>
                      <span className="font-mono tabular-nums font-semibold">{activePage.brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={160}
                      value={activePage.brightness}
                      onChange={(e) => updateActivePage({ brightness: Number(e.target.value) })}
                      className="w-full accent-green-700"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-700 mb-1">
                      <span>কনট্রাস্ট</span>
                      <span className="font-mono tabular-nums font-semibold">{activePage.contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={70}
                      max={200}
                      value={activePage.contrast}
                      onChange={(e) => updateActivePage({ contrast: Number(e.target.value) })}
                      className="w-full accent-green-700"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activePage.grayscale}
                    onChange={(e) => updateActivePage({ grayscale: e.target.checked })}
                    className="accent-green-700 w-4 h-4"
                  />
                  সাদা-কালো স্ক্যান (Xerox Look)
                </label>

                {/* Orientation & Margin */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-600 mb-1">পেজ দিক</div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => updateActivePage({ orientation: 'portrait' })}
                        className={`py-1.5 text-[11px] font-semibold rounded-md border ${
                          activePage.orientation === 'portrait'
                            ? 'bg-green-700 text-white border-green-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        লম্বা
                      </button>
                      <button
                        type="button"
                        onClick={() => updateActivePage({ orientation: 'landscape' })}
                        className={`py-1.5 text-[11px] font-semibold rounded-md border ${
                          activePage.orientation === 'landscape'
                            ? 'bg-green-700 text-white border-green-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        চওড়া
                      </button>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-600 mb-1">মার্জিন</div>
                    <div className="grid grid-cols-3 gap-1">
                      {([
                        [0, 'নেই'],
                        [20, 'কম'],
                        [38, 'বেশি'],
                      ] as [PageMargin, string][]).map(([m, label]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => updateActivePage({ margin: m })}
                          className={`py-1.5 text-[11px] font-semibold rounded-md border ${
                            activePage.margin === m
                              ? 'bg-green-700 text-white border-green-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Apply to All Button */}
                {pages.length > 1 && (
                  <button
                    type="button"
                    onClick={applySettingsToAll}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-lg transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    {appliedAllNotice ? 'সব পেজে সেটিংস লাগানো হয়েছে!' : `সব ${pages.length} পেজে এই সেটিংস লাগান`}
                  </button>
                )}

                {/* Export Controls */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={Boolean(exportStatus)}
                    onClick={() => requirePro(exportMultiPagePdf)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300 shadow-sm"
                  >
                    {exportStatus ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    {exportStatus ??
                      (pages.length > 1
                        ? `সব ${pages.length} পেজ একসাথে A4 PDF`
                        : 'A4 PDF ডাউনলোড')}
                  </button>

                  {pages.length > 1 && (
                    <button
                      type="button"
                      disabled={Boolean(exportStatus)}
                      onClick={() => requirePro(exportAllZip)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg disabled:bg-slate-300"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      সব {pages.length} পেজ ZIP ডাউনলোড (JPG)
                    </button>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={Boolean(exportStatus)}
                      onClick={() => requirePro(() => exportCurrentImage('jpg'))}
                      className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      JPG
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(exportStatus)}
                      onClick={() => requirePro(() => exportCurrentImage('png'))}
                      className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Download className="w-3 h-3" />
                      PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => requirePro(() => window.print())}
                      className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50"
                    >
                      <Printer className="w-3 h-3" />
                      প্রিন্ট
                    </button>
                  </div>
                </div>
              </div>

              {/* Large Live A4 Preview */}
              <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col items-center justify-center overflow-hidden">
                <div className="w-full flex items-center justify-between text-xs text-slate-500 mb-3 no-print">
                  <span>
                    A4 {activePage.orientation === 'landscape' ? 'Landscape (297×210 mm)' : 'Portrait (210×297 mm)'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeIndex <= 0}
                      onClick={() => setActiveId(pages[activeIndex - 1]?.id ?? null)}
                      className="px-2 py-1 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      আগে
                    </button>
                    <span className="font-mono tabular-nums font-semibold text-slate-700 px-1">
                      {activeIndex + 1}/{pages.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeIndex >= pages.length - 1}
                      onClick={() => setActiveId(pages[activeIndex + 1]?.id ?? null)}
                      className="px-2 py-1 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      পরে
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="relative w-full flex items-center justify-center">
                  <canvas
                    ref={previewCanvasRef}
                    className="max-w-full max-h-[680px] border border-slate-200 shadow-sm bg-white print:border-0 print:shadow-none print:max-h-none"
                  />
                  <WatermarkOverlay active={!isUnlocked} />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Privacy Notice */}
      <div className="bg-green-50/70 border border-green-200 rounded-xl px-4 py-3 text-xs text-green-950 flex items-start gap-2.5 no-print">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-green-700" />
        <p className="leading-relaxed">
          সব ডকুমেন্ট ও PDF সম্পূর্ণ আপনার ব্রাউজারেই প্রসেস হয়। কোনো ছবি বা ফাইল আমাদের সার্ভারে আপলোড বা সেভ হয় না।
        </p>
      </div>

      {/* 4-Corner Straightener Modal */}
      {straightenPage && (
        <FourCornerStraightenerModal
          image={straightenPage.rawImg}
          onCancel={() => setStraightenTargetId(null)}
          onApply={(straightened) => {
            setPages((prev) =>
              prev.map((p) =>
                p.id === straightenPage.id
                  ? { ...p, img: straightened, isStraightened: true, rotation: 0 }
                  : p
              )
            );
            setStraightenTargetId(null);
          }}
        />
      )}
    </div>
  );
}
