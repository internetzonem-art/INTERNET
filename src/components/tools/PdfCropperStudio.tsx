import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  Crop,
  Download,
  FileArchive,
  Loader2,
  Lock,
  RotateCcw,
  Scissors,
  Upload,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import {
  RenderedPdfPage,
  canvasToBlob,
  downloadBlob,
  formatBytes,
  loadImageFromDataUrl,
  renderPdfPagesToImages,
  setJpegDpi,
  setPngDpi,
} from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { WatermarkOverlay } from '../WatermarkOverlay';
import { applyShopLogoWatermark } from '../../lib/watermark';

interface NormRect {
  x: number; // 0..1 from visual left
  y: number; // 0..1 from visual top
  w: number; // 0..1
  h: number; // 0..1
}

type HandleType =
  | 'move'
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

type ApplyScope = 'current' | 'all' | 'range';

const FULL_RECT: NormRect = { x: 0, y: 0, w: 1, h: 1 };
const MIN_SIZE = 0.04;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function clampRect(r: NormRect): NormRect {
  const w = clamp(r.w, MIN_SIZE, 1);
  const h = clamp(r.h, MIN_SIZE, 1);
  const x = clamp(r.x, 0, 1 - w);
  const y = clamp(r.y, 0, 1 - h);
  return { x, y, w, h };
}

function parsePageRange(input: string, totalPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  const result = new Set<number>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Number(rangeMatch[1]));
      const b = Math.min(totalPages, Number(rangeMatch[2]));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) result.add(i);
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= totalPages) result.add(n);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

function mapVisualCropToPdfBox(
  box: { x: number; y: number; width: number; height: number },
  rotationDeg: number,
  norm: NormRect
) {
  const rot = ((rotationDeg % 360) + 360) % 360;
  const { x: mx, y: my, width: mw, height: mh } = box;
  const { x: nx, y: ny, w: nw, h: nh } = clampRect(norm);

  if (rot === 90) {
    return { x: mx + ny * mw, y: my + nx * mh, width: nh * mw, height: nw * mh };
  }
  if (rot === 180) {
    return { x: mx + (1 - nx - nw) * mw, y: my + ny * mh, width: nw * mw, height: nh * mh };
  }
  if (rot === 270) {
    return {
      x: mx + (1 - ny - nh) * mw,
      y: my + (1 - nx - nw) * mh,
      width: nh * mw,
      height: nw * mh,
    };
  }
  return {
    x: mx + nx * mw,
    y: my + (1 - ny - nh) * mh,
    width: nw * mw,
    height: nh * mh,
  };
}

const CROP_PRESETS: { id: string; label: string; rect: NormRect }[] = [
  { id: 'full', label: 'Full Page', rect: { x: 0, y: 0, w: 1, h: 1 } },
  { id: 'trim-5', label: '5% মার্জিন কাট', rect: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 } },
  { id: 'top-half', label: 'উপরের অর্ধেক', rect: { x: 0, y: 0, w: 1, h: 0.5 } },
  { id: 'bottom-half', label: 'নিচের অর্ধেক', rect: { x: 0, y: 0.5, w: 1, h: 0.5 } },
  { id: 'aadhaar-card', label: 'আধার কার্ড অংশ', rect: { x: 0.05, y: 0.67, w: 0.9, h: 0.28 } },
];

interface PdfCropperStudioProps {
  onOpenSubscription: () => void;
}

export function PdfCropperStudio({ onOpenSubscription }: PdfCropperStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [pages, setPages] = useState<RenderedPdfPage[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [activePage, setActivePage] = useState(1);
  const [crops, setCrops] = useState<Record<number, NormRect>>({});
  const [scope, setScope] = useState<ApplyScope>('all');
  const [rangeText, setRangeText] = useState('1');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [keepOnlySelected, setKeepOnlySelected] = useState(false);
  const [exportDpi, setExportDpi] = useState<300 | 600>(300);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [dragging, setDragging] = useState<{
    handle: HandleType;
    startX: number;
    startY: number;
    startRect: NormRect;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);

  const currentPageData = useMemo(
    () => pages.find((p) => p.pageNumber === activePage) ?? pages[0] ?? null,
    [pages, activePage]
  );

  const currentRect: NormRect = useMemo(
    () => crops[activePage] ?? FULL_RECT,
    [crops, activePage]
  );

  const requirePro = (fn: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('pdf_tool', 'PDF Cropper');
    fn();
  };

  const loadPdf = async (file: File, pwd: string) => {
    setLoading(true);
    setError('');
    setStatusNote('');
    try {
      const rendered = await renderPdfPagesToImages(file, {
        scale: 1.8,
        password: pwd || undefined,
        maxPages: 40,
      });
      setPdfFile(file);
      setPages(rendered.pages);
      setTotalPages(rendered.totalPages);
      setActivePage(1);
      setRangeText(rendered.totalPages > 1 ? `1-${rendered.totalPages}` : '1');
      const initCrops: Record<number, NormRect> = {};
      for (const p of rendered.pages) {
        initCrops[p.pageNumber] = { ...FULL_RECT };
      }
      setCrops(initCrops);
      setStatusNote(
        rendered.totalPages > rendered.pages.length
          ? `${rendered.totalPages} পৃষ্ঠার মধ্যে প্রথম ${rendered.pages.length}টি পৃষ্ঠা প্রিভিউতে লোড হয়েছে।`
          : `${rendered.totalPages}টি পৃষ্ঠা লোড হয়েছে। বক্স টেনে ক্রপ করুন।`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/password/i.test(msg)) {
        setError('এই PDF-টি পাসওয়ার্ড প্রোটেক্টেড। নিচের পাসওয়ার্ড ঘরে সঠিক পাসওয়ার্ড দিয়ে আবার লোড করুন।');
      } else {
        setError(msg || 'PDF ফাইল লোড করা যায়নি।');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void loadPdf(file, password);
    e.target.value = '';
  };

  const updateCurrentRect = (next: NormRect) => {
    const clamped = clampRect(next);
    setCrops((prev) => ({ ...prev, [activePage]: clamped }));
  };

  const applyRectToScope = (rect: NormRect = currentRect) => {
    const clamped = clampRect(rect);
    if (scope === 'current') {
      setCrops((prev) => ({ ...prev, [activePage]: clamped }));
      setStatusNote(`পৃষ্ঠা ${activePage}-এ ক্রপ সেট হয়েছে।`);
      return;
    }
    if (scope === 'all') {
      const next: Record<number, NormRect> = {};
      for (const p of pages) next[p.pageNumber] = { ...clamped };
      setCrops(next);
      setStatusNote(`সব ${pages.length}টি পৃষ্ঠায় একই ক্রপ প্রয়োগ হয়েছে।`);
      return;
    }
    const list = parsePageRange(rangeText, totalPages);
    if (list.length === 0) {
      setError('সঠিক পৃষ্ঠা রেঞ্জ লিখুন (যেমন: 1-3, 5)।');
      return;
    }
    setError('');
    setCrops((prev) => {
      const next = { ...prev };
      for (const num of list) next[num] = { ...clamped };
      return next;
    });
    setStatusNote(`পৃষ্ঠা ${list.join(', ')}-এ ক্রপ প্রয়োগ হয়েছে।`);
  };

  // Drag / resize pointer handlers
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const el = stageRef.current;
      if (!el) return;
      const bounds = el.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;

      const dx = (e.clientX - dragging.startX) / bounds.width;
      const dy = (e.clientY - dragging.startY) / bounds.height;
      const s = dragging.startRect;
      let { x, y, w, h } = s;

      if (dragging.handle === 'move') {
        x = clamp(s.x + dx, 0, 1 - s.w);
        y = clamp(s.y + dy, 0, 1 - s.h);
      } else {
        if (dragging.handle.includes('w')) {
          const newX = clamp(s.x + dx, 0, s.x + s.w - MIN_SIZE);
          w = s.w + (s.x - newX);
          x = newX;
        }
        if (dragging.handle.includes('e')) {
          w = clamp(s.w + dx, MIN_SIZE, 1 - s.x);
        }
        if (dragging.handle.includes('n')) {
          const newY = clamp(s.y + dy, 0, s.y + s.h - MIN_SIZE);
          h = s.h + (s.y - newY);
          y = newY;
        }
        if (dragging.handle.includes('s')) {
          h = clamp(s.h + dy, MIN_SIZE, 1 - s.y);
        }
      }

      setCrops((prev) => ({ ...prev, [activePage]: clampRect({ x, y, w, h }) }));
    };

    const onUp = () => setDragging(null);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, activePage]);

  const startDrag = (handle: HandleType, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging({
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...currentRect },
    });
  };

  const getTargetPageNumbers = (): number[] => {
    if (!keepOnlySelected) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (scope === 'current') return [activePage];
    if (scope === 'all') return Array.from({ length: totalPages }, (_, i) => i + 1);
    const parsed = parsePageRange(rangeText, totalPages);
    return parsed.length > 0 ? parsed : [activePage];
  };

  const getEffectiveCropForPage = (pageNum: number): NormRect => {
    if (scope === 'all') return crops[activePage] ?? crops[pageNum] ?? FULL_RECT;
    return crops[pageNum] ?? FULL_RECT;
  };

  const renderCroppedPageCanvas = async (
    pageNum: number,
    targetDpi: number
  ): Promise<HTMLCanvasElement> => {
    if (!pdfFile) throw new Error('PDF file missing');
    const scale = targetDpi / 72;
    // Render only requested page at exact target DPI for sharp output
    const pdfjsLib = await import('pdfjs-dist');
    const buf = new Uint8Array(await pdfFile.arrayBuffer());
    const doc = await pdfjsLib.getDocument({
      data: buf,
      password: password || undefined,
    }).promise;
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale });

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = Math.max(1, Math.round(viewport.width));
    fullCanvas.height = Math.max(1, Math.round(viewport.height));
    const fctx = fullCanvas.getContext('2d');
    if (!fctx) throw new Error('Canvas unavailable');
    fctx.fillStyle = '#ffffff';
    fctx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    await page.render({ canvasContext: fctx, viewport, canvas: fullCanvas }).promise;

    const r = clampRect(getEffectiveCropForPage(pageNum));
    const sx = Math.round(r.x * fullCanvas.width);
    const sy = Math.round(r.y * fullCanvas.height);
    const sw = Math.max(1, Math.round(r.w * fullCanvas.width));
    const sh = Math.max(1, Math.round(r.h * fullCanvas.height));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const octx = out.getContext('2d');
    if (!octx) throw new Error('Canvas unavailable');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    if (!hasActiveAccess) {
      await applyShopLogoWatermark(out, { opacity: 0.34 });
    }
    return out;
  };

  const handleDownloadCroppedPdf = () => {
    if (!pdfFile) return;
    requirePro(() => {
      void (async () => {
        setProcessing(true);
        setError('');
        setStatusNote('PDF ক্রপ ও প্রসেস হচ্ছে...');
        try {
          const targetPages = getTargetPageNumbers();
          const rawBytes = new Uint8Array(await pdfFile.arrayBuffer());
          const baseName = pdfFile.name.replace(/\.pdf$/i, '');

          // Try lossless vector crop first (preserves sharp text & original quality)
          try {
            const srcDoc = await PDFDocument.load(rawBytes);
            const outDoc = await PDFDocument.create();
            const zeroBased = targetPages.map((p) => p - 1).filter((idx) => idx >= 0 && idx < srcDoc.getPageCount());
            const copiedPages = await outDoc.copyPages(srcDoc, zeroBased);

            for (let i = 0; i < copiedPages.length; i++) {
              const p = copiedPages[i];
              const pageNum = zeroBased[i] + 1;
              const crop = getEffectiveCropForPage(pageNum);
              const existingBox = p.getCropBox() ?? p.getMediaBox();
              const mapped = mapVisualCropToPdfBox(existingBox, p.getRotation().angle, crop);
              p.setCropBox(mapped.x, mapped.y, mapped.width, mapped.height);
              p.setMediaBox(mapped.x, mapped.y, mapped.width, mapped.height);
              outDoc.addPage(p);
            }

            const outBytes = await outDoc.save();
            const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
            downloadBlob(blob, `${baseName}-cropped.pdf`);
            setStatusNote(
              `সফল! লসলেস ভেক্টর PDF ডাউনলোড হয়েছে (${targetPages.length} পৃষ্ঠা · ${formatBytes(blob.size)})।`
            );
            return;
          } catch {
            // Encrypted or non-standard PDF: fall back to high-DPI rasterized cropped PDF
            const fallbackDoc = await PDFDocument.create();
            for (const pageNum of targetPages) {
              const canvas = await renderCroppedPageCanvas(pageNum, exportDpi);
              const jpg = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', 0.96)).arrayBuffer());
              const embedded = await fallbackDoc.embedJpg(jpg);
              const pageW = (canvas.width * 72) / exportDpi;
              const pageH = (canvas.height * 72) / exportDpi;
              const page = fallbackDoc.addPage([pageW, pageH]);
              page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
            }
            const outBytes = await fallbackDoc.save();
            const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
            downloadBlob(blob, `${baseName}-cropped-${exportDpi}dpi.pdf`);
            setStatusNote(
              `পাসওয়ার্ড/লক করা PDF সফলভাবে ${exportDpi} DPI-তে ক্রপ করে ডাউনলোড হয়েছে (${targetPages.length} পৃষ্ঠা · ${formatBytes(blob.size)})।`
            );
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'PDF ক্রপ করতে সমস্যা হয়েছে।');
        } finally {
          setProcessing(false);
        }
      })();
    });
  };

  const handleDownloadCurrentImage = (format: 'png' | 'jpeg') => {
    if (!pdfFile || !currentPageData) return;
    requirePro(() => {
      void (async () => {
        setProcessing(true);
        setError('');
        try {
          const canvas = await renderCroppedPageCanvas(activePage, exportDpi);
          const baseName = pdfFile.name.replace(/\.pdf$/i, '');
          if (format === 'png') {
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer());
            const withDpi = setPngDpi(raw, exportDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/png' }),
              `${baseName}-page${activePage}-cropped-${exportDpi}dpi.png`
            );
          } else {
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
            const withDpi = setJpegDpi(raw, exportDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/jpeg' }),
              `${baseName}-page${activePage}-cropped-${exportDpi}dpi.jpg`
            );
          }
          setStatusNote(`পৃষ্ঠা ${activePage} ক্রপ করে ${format.toUpperCase()} (${exportDpi} DPI) ডাউনলোড হয়েছে।`);
        } catch (err) {
          // Fast fallback using already rendered preview image if pdfjs re-render fails
          try {
            const img = await loadImageFromDataUrl(currentPageData.dataUrl);
            const c = document.createElement('canvas');
            const r = clampRect(currentRect);
            const sx = Math.round(r.x * img.width);
            const sy = Math.round(r.y * img.height);
            c.width = Math.max(1, Math.round(r.w * img.width));
            c.height = Math.max(1, Math.round(r.h * img.height));
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
              const blob = await canvasToBlob(c, format === 'png' ? 'image/png' : 'image/jpeg', 0.96);
              downloadBlob(blob, `cropped-page-${activePage}.${format === 'png' ? 'png' : 'jpg'}`);
            }
          } catch {
            setError(err instanceof Error ? err.message : 'ইমেজ ডাউনলোড ব্যর্থ হয়েছে।');
          }
        } finally {
          setProcessing(false);
        }
      })();
    });
  };

  const handleDownloadZip = () => {
    if (!pdfFile) return;
    requirePro(() => {
      void (async () => {
        setProcessing(true);
        setError('');
        setStatusNote('সব ক্রপ করা পৃষ্ঠা ZIP তৈরি হচ্ছে...');
        try {
          const targetPages = getTargetPageNumbers();
          const zip = new JSZip();
          const baseName = pdfFile.name.replace(/\.pdf$/i, '');
          for (const pageNum of targetPages) {
            const canvas = await renderCroppedPageCanvas(pageNum, exportDpi);
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer());
            zip.file(`${baseName}-page-${String(pageNum).padStart(2, '0')}.png`, setPngDpi(raw, exportDpi));
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          downloadBlob(zipBlob, `${baseName}-cropped-pages.zip`);
          setStatusNote(`${targetPages.length}টি ক্রপ করা পৃষ্ঠা ZIP হিসেবে ডাউনলোড হয়েছে (${formatBytes(zipBlob.size)})।`);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'ZIP তৈরি করতে সমস্যা হয়েছে।');
        } finally {
          setProcessing(false);
        }
      })();
    });
  };

  const marginLeftPct = Math.round(currentRect.x * 100);
  const marginTopPct = Math.round(currentRect.y * 100);
  const marginRightPct = Math.round((1 - currentRect.x - currentRect.w) * 100);
  const marginBottomPct = Math.round((1 - currentRect.y - currentRect.h) * 100);

  const setMarginPct = (side: 'left' | 'top' | 'right' | 'bottom', val: number) => {
    const pct = clamp(val, 0, 90) / 100;
    let left = currentRect.x;
    let top = currentRect.y;
    let right = 1 - currentRect.x - currentRect.w;
    let bottom = 1 - currentRect.y - currentRect.h;

    if (side === 'left') left = Math.min(pct, 1 - right - MIN_SIZE);
    if (side === 'right') right = Math.min(pct, 1 - left - MIN_SIZE);
    if (side === 'top') top = Math.min(pct, 1 - bottom - MIN_SIZE);
    if (side === 'bottom') bottom = Math.min(pct, 1 - top - MIN_SIZE);

    updateCurrentRect({
      x: left,
      y: top,
      w: 1 - left - right,
      h: 1 - top - bottom,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">PDF ক্রপার (PDF Cropper)</h1>
        <p className="text-sm text-slate-600 mt-1">
          যেকোনো PDF পৃষ্ঠার অপ্রয়োজনীয় মার্জিন বা নির্দিষ্ট অংশ টেনে ক্রপ করুন — ১০০% ব্রাউজারে, আসল ভেক্টর কোয়ালিটি অক্ষুণ্ণ রেখে
        </p>
      </div>

      <SubscriptionNotice toolName="PDF ক্রপার" onOpenSubscription={onOpenSubscription} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors text-center">
            {loading ? (
              <Loader2 className="w-6 h-6 text-green-700 animate-spin mb-2" />
            ) : (
              <Upload className="w-6 h-6 text-green-700 mb-2" />
            )}
            <span className="text-sm font-semibold text-slate-800">
              {pdfFile ? pdfFile.name : 'PDF ফাইল সিলেক্ট করুন'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              {pdfFile
                ? `${formatBytes(pdfFile.size)} · ${totalPages} পৃষ্ঠা`
                : 'আধার, রেশন, ব্যাংক স্টেটমেন্ট বা যেকোনো PDF'}
            </span>
            <input type="file" accept="application/pdf,.pdf" onChange={handleFileChange} className="hidden" />
          </label>

          {/* Optional Password */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              PDF পাসওয়ার্ড (ঐচ্ছিক)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="লক করা PDF হলে লিখুন"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              />
              {pdfFile && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadPdf(pdfFile, password)}
                  className="px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg shrink-0"
                >
                  রিলোড
                </button>
              )}
            </div>
          </div>

          {pages.length > 0 && (
            <>
              {/* Quick Presets */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">কুইক ক্রপ প্রিসেট</span>
                  <button
                    type="button"
                    onClick={() => updateCurrentRect(FULL_RECT)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
                  >
                    <RotateCcw className="w-3 h-3" />
                    রিসেট
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CROP_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateCurrentRect(preset.rect)}
                      className="px-2.5 py-1.5 text-[11px] font-medium bg-slate-50 hover:bg-green-50 border border-slate-200 hover:border-green-400 text-slate-700 hover:text-green-900 rounded-lg transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Numeric Margin Controls (%) */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <span className="text-xs font-medium text-slate-700">মার্জিন কাট (%)</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">বাম (Left %)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={marginLeftPct}
                      onChange={(e) => setMarginPct('left', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">ডান (Right %)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={marginRightPct}
                      onChange={(e) => setMarginPct('right', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">উপর (Top %)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={marginTopPct}
                      onChange={(e) => setMarginPct('top', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">নিচ (Bottom %)</label>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={marginBottomPct}
                      onChange={(e) => setMarginPct('bottom', Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Scope */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-medium text-slate-700">কোন পৃষ্ঠায় প্রয়োগ হবে</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'current' as const, label: 'এই পৃষ্ঠা' },
                    { id: 'all' as const, label: 'সব পৃষ্ঠা' },
                    { id: 'range' as const, label: 'রেঞ্জ' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScope(opt.id)}
                      className={`px-2 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                        scope === opt.id
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {scope === 'range' && (
                  <input
                    type="text"
                    value={rangeText}
                    onChange={(e) => setRangeText(e.target.value)}
                    placeholder="যেমন: 1-3, 5"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                )}
                <button
                  type="button"
                  onClick={() => applyRectToScope()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  ক্রপ সেটিং প্রয়োগ করুন
                </button>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={keepOnlySelected}
                    onChange={(e) => setKeepOnlySelected(e.target.checked)}
                    className="rounded border-slate-300 text-green-600 focus:ring-green-500"
                  />
                  শুধু নির্বাচিত পৃষ্ঠাগুলো আউটপুটে রাখুন
                </label>
              </div>

              {/* Export DPI for image/fallback */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <label className="block text-xs font-medium text-slate-700">ইমেজ / প্রিন্ট রেজোলিউশন</label>
                <div className="grid grid-cols-2 gap-2">
                  {[300, 600].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExportDpi(d as 300 | 600)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                        exportDpi === d
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {d} DPI
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={processing}
                  onClick={handleDownloadCroppedPdf}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-60 transition-colors"
                >
                  {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Scissors className="w-4 h-4" />}
                  ক্রপ করা PDF ডাউনলোড (Lossless)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleDownloadCurrentImage('png')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PNG ({exportDpi})
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handleDownloadCurrentImage('jpeg')}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JPG ({exportDpi})
                  </button>
                </div>
                {totalPages > 1 && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleDownloadZip}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-700 hover:bg-green-800 text-white rounded-lg disabled:opacity-60"
                  >
                    <FileArchive className="w-3.5 h-3.5" />
                    সব ক্রপ করা পেজ ZIP ডাউনলোড
                  </button>
                )}
              </div>
            </>
          )}

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {error}
            </p>
          )}
          {statusNote && !error && (
            <p className="text-xs text-green-900 bg-green-50 border border-green-200 rounded-lg p-2.5">
              {statusNote}
            </p>
          )}
        </div>

        {/* Interactive Preview Stage */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <Crop className="w-4 h-4 text-green-700" />
              {currentPageData ? (
                <span className="tabular-nums">
                  পৃষ্ঠা {activePage} / {totalPages} · ক্রপ এরিয়া: {Math.round(currentRect.w * 100)}% ×{' '}
                  {Math.round(currentRect.h * 100)}%
                </span>
              ) : (
                <span>বাম দিক থেকে একটি PDF ফাইল আপলোড করুন</span>
              )}
            </div>
            {currentPageData && totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activePage <= 1}
                  onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md"
                >
                  আগের
                </button>
                <button
                  type="button"
                  disabled={activePage >= pages.length}
                  onClick={() => setActivePage((p) => Math.min(pages.length, p + 1))}
                  className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-md"
                >
                  পরের
                </button>
              </div>
            )}
          </div>

          <div className="relative bg-slate-100 rounded-xl p-4 flex items-center justify-center min-h-[460px] overflow-hidden select-none">
            {currentPageData ? (
              <div
                ref={stageRef}
                className="relative inline-block max-w-full shadow-md bg-white touch-none"
              >
                <img
                  src={currentPageData.dataUrl}
                  alt={`PDF Page ${activePage}`}
                  draggable={false}
                  className="block max-w-full max-h-[650px] w-auto h-auto pointer-events-none"
                />

                {/* Dark masks around crop box */}
                <div
                  className="absolute bg-slate-900/50 pointer-events-none"
                  style={{ left: 0, top: 0, right: 0, height: `${currentRect.y * 100}%` }}
                />
                <div
                  className="absolute bg-slate-900/50 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${(currentRect.y + currentRect.h) * 100}%`,
                    right: 0,
                    bottom: 0,
                  }}
                />
                <div
                  className="absolute bg-slate-900/50 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${currentRect.y * 100}%`,
                    width: `${currentRect.x * 100}%`,
                    height: `${currentRect.h * 100}%`,
                  }}
                />
                <div
                  className="absolute bg-slate-900/50 pointer-events-none"
                  style={{
                    left: `${(currentRect.x + currentRect.w) * 100}%`,
                    top: `${currentRect.y * 100}%`,
                    right: 0,
                    height: `${currentRect.h * 100}%`,
                  }}
                />

                {/* Draggable Crop Box */}
                <div
                  onPointerDown={(e) => startDrag('move', e)}
                  className="absolute border-2 border-green-400 cursor-move"
                  style={{
                    left: `${currentRect.x * 100}%`,
                    top: `${currentRect.y * 100}%`,
                    width: `${currentRect.w * 100}%`,
                    height: `${currentRect.h * 100}%`,
                  }}
                >
                  {/* Rule of thirds guide lines */}
                  <div className="absolute inset-0 pointer-events-none border border-white/40">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/35" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/35" />
                  </div>

                  {/* 8 Resize Handles */}
                  {(
                    [
                      ['nw', '-top-2 -left-2 cursor-nwse-resize'],
                      ['n', '-top-2 left-1/2 -translate-x-1/2 cursor-ns-resize'],
                      ['ne', '-top-2 -right-2 cursor-nesw-resize'],
                      ['e', 'top-1/2 -right-2 -translate-y-1/2 cursor-ew-resize'],
                      ['se', '-bottom-2 -right-2 cursor-nwse-resize'],
                      ['s', '-bottom-2 left-1/2 -translate-x-1/2 cursor-ns-resize'],
                      ['sw', '-bottom-2 -left-2 cursor-nesw-resize'],
                      ['w', 'top-1/2 -left-2 -translate-y-1/2 cursor-ew-resize'],
                    ] as [HandleType, string][]
                  ).map(([handle, cls]) => (
                    <div
                      key={handle}
                      onPointerDown={(e) => startDrag(handle, e)}
                      className={`absolute w-4 h-4 rounded-full bg-white border-2 border-green-600 shadow-sm ${cls}`}
                    />
                  ))}
                </div>

                <WatermarkOverlay active={!hasActiveAccess} />
              </div>
            ) : (
              <div className="text-center space-y-2 py-16 px-6">
                <Scissors className="w-10 h-10 text-green-600/70 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">এখনো কোনো PDF আপলোড করা হয়নি</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  PDF আপলোড করে সবুজ বক্সের ৮টি হ্যান্ডেল টেনে নিজের মতো অংশ সিলেক্ট করুন, তারপর Lossless PDF, PNG, JPG বা ZIP ডাউনলোড করুন।
                </p>
              </div>
            )}
          </div>

          {/* Page Thumbnail Strip */}
          {pages.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {pages.map((p) => {
                const isActive = p.pageNumber === activePage;
                const pc = crops[p.pageNumber] ?? FULL_RECT;
                const hasCustomCrop = pc.x > 0.005 || pc.y > 0.005 || pc.w < 0.995 || pc.h < 0.995;
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => setActivePage(p.pageNumber)}
                    className={`relative shrink-0 w-16 rounded-lg border-2 p-1 bg-white transition-colors ${
                      isActive ? 'border-green-600 ring-2 ring-green-200' : 'border-slate-200 hover:border-green-400'
                    }`}
                  >
                    <img
                      src={p.dataUrl}
                      alt={`Page ${p.pageNumber}`}
                      className="w-full h-20 object-contain bg-slate-50 rounded"
                    />
                    <div className="text-[10px] font-mono text-center text-slate-700 mt-0.5 tabular-nums">
                      পৃ. {p.pageNumber}
                    </div>
                    {hasCustomCrop && (
                      <span
                        className="absolute top-1 right-1 w-2 h-2 rounded-full bg-green-500"
                        title="ক্রপ সেট করা আছে"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
