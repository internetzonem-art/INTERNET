import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Scissors,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import {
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

type AadhaarTheme = 'white' | 'tricolor';
type AadhaarDpi = 300 | 600 | 1200;
type AadhaarFormat = 'png' | 'jpeg';

interface CropBox {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

const CR80_W_MM = 85.6;
const CR80_H_MM = 54.0;
const MAX_SAFE_PIXELS = 42_000_000;

// Exact defaults measured inside outer borders of standard UIDAI e-Aadhaar PDF (zero cut-mark lines)
const DEFAULT_FRONT_CROP: CropBox = { x: 0.084, y: 0.720, w: 0.406, h: 0.206 };
const DEFAULT_BACK_CROP: CropBox = { x: 0.513, y: 0.720, w: 0.406, h: 0.206 };

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function resolveSafeSheetDpi(requestedDpi: number, wMm: number, hMm: number) {
  const areaSqIn = (wMm / 25.4) * (hMm / 25.4);
  const maxSafe = Math.floor(Math.sqrt(MAX_SAFE_PIXELS / areaSqIn));
  return Math.max(150, Math.min(requestedDpi, maxSafe));
}

/**
 * Automatically detects the Front & Back cut-out card frames from a rendered e-Aadhaar page.
 * Falls back cleanly to standard UIDAI coordinates if border lines are too faint.
 */
function detectAadhaarCardBoxes(img: HTMLImageElement): { front: CropBox; back: CropBox } {
  try {
    const scale = Math.min(1, 1000 / img.width);
    const W = Math.round(img.width * scale);
    const H = Math.round(img.height * scale);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return { front: DEFAULT_FRONT_CROP, back: DEFAULT_BACK_CROP };
    ctx.drawImage(img, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;

    const isDark = (x: number, y: number) => {
      const i = (y * W + x) * 4;
      return data[i] < 130 && data[i + 1] < 130 && data[i + 2] < 130;
    };

    // 1. Find vertical borders inside the bottom cut-out card band (y = 0.74..0.89)
    const y0 = Math.floor(H * 0.74);
    const y1 = Math.floor(H * 0.89);
    const bandH = y1 - y0;
    const vLines: number[] = [];
    let inRun = false;
    let runStart = 0;

    for (let x = 0; x < W; x++) {
      let darkCount = 0;
      for (let y = y0; y < y1; y++) {
        if (isDark(x, y)) darkCount++;
      }
      const isLine = darkCount > bandH * 0.65;
      if (isLine && !inRun) {
        inRun = true;
        runStart = x;
      } else if (!isLine && inRun) {
        inRun = false;
        const center = Math.round((runStart + x - 1) / 2);
        if (vLines.length === 0 || center - vLines[vLines.length - 1] > W * 0.008) {
          vLines.push(center);
        }
      }
    }

    // Expect at least 4 major vertical lines: [leftOuter, frontRight, backLeft, rightOuter]
    const leftGroup = vLines.filter((x) => x > W * 0.02 && x < W * 0.16);
    const midLeftGroup = vLines.filter((x) => x > W * 0.44 && x < W * 0.502);
    const midRightGroup = vLines.filter((x) => x >= W * 0.498 && x < W * 0.56);
    const rightGroup = vLines.filter((x) => x > W * 0.84 && x < W * 0.98);

    const xL = leftGroup[0];
    const xFL = midLeftGroup[midLeftGroup.length - 1];
    const xBR = midRightGroup[0];
    const xR = rightGroup[rightGroup.length - 1];

    // 2. Find horizontal dashed cut line (top) and solid bottom border
    let topCutY = -1;
    for (let y = Math.floor(H * 0.66); y < Math.floor(H * 0.76); y++) {
      let darkCount = 0;
      for (let x = 0; x < W; x++) {
        if (isDark(x, y)) darkCount++;
      }
      if (darkCount > W * 0.35) {
        topCutY = y;
        break;
      }
    }

    let bottomY = -1;
    for (let y = Math.floor(H * 0.97); y > Math.floor(H * 0.86); y--) {
      let darkCount = 0;
      for (let x = 0; x < W; x++) {
        if (isDark(x, y)) darkCount++;
      }
      if (darkCount > W * 0.45) {
        bottomY = y;
        break;
      }
    }

    if (
      xL !== undefined &&
      xFL !== undefined &&
      xBR !== undefined &&
      xR !== undefined &&
      xFL - xL > W * 0.3 &&
      xR - xBR > W * 0.3 &&
      topCutY > 0 &&
      bottomY > topCutY + H * 0.16
    ) {
      const insetX = Math.max(4, Math.round(W * 0.006));
      const yTop = topCutY + Math.max(9, Math.round(H * 0.01));
      const yBot = bottomY - Math.max(3, Math.round(H * 0.003));
      const hNorm = clamp((yBot - yTop) / H, 0.16, 0.25);

      return {
        front: {
          x: clamp((xL + insetX) / W, 0, 0.5),
          y: clamp(yTop / H, 0.55, 0.85),
          w: clamp((xFL - xL - insetX * 2) / W, 0.25, 0.48),
          h: hNorm,
        },
        back: {
          x: clamp((xBR + insetX) / W, 0.4, 0.8),
          y: clamp(yTop / H, 0.55, 0.85),
          w: clamp((xR - xBR - insetX * 2) / W, 0.25, 0.48),
          h: hNorm,
        },
      };
    }
  } catch {
    // Fall back silently
  }
  return { front: DEFAULT_FRONT_CROP, back: DEFAULT_BACK_CROP };
}

/**
 * Renders a cropped Aadhaar card side at exact CR80 (85.6 × 54 mm) aspect ratio.
 * Applies selective background tinting for 'tricolor' so photo, QR code & text stay 100% sharp.
 */
function renderCardCanvas(
  srcImg: HTMLImageElement,
  crop: CropBox,
  theme: AadhaarTheme,
  side: 'front' | 'back',
  targetW: number,
  targetH: number,
  roundedPreview = false,
  cleanTopBg = false
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Pure white base
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);

  // Extract crop region from source image (borders & cut marks already inset out)
  const sx = Math.round(clamp(crop.x, 0, 0.98) * srcImg.width);
  const sy = Math.round(clamp(crop.y, 0, 0.98) * srcImg.height);
  const sw = Math.max(10, Math.round(clamp(crop.w, 0.02, 1 - crop.x) * srcImg.width));
  const sh = Math.max(10, Math.round(clamp(crop.h, 0.02, 1 - crop.y) * srcImg.height));

  // Crisp full-card fit inside CR80 box
  const scale = Math.min(targetW / sw, targetH / sh);
  const drawW = Math.round(sw * scale);
  const drawH = Math.round(sh * scale);
  const drawX = Math.round((targetW - drawW) / 2);
  const drawY = Math.round((targetH - drawH) / 2);

  ctx.drawImage(srcImg, sx, sy, sw, sh, drawX, drawY, drawW, drawH);

  // Optional: strip light background tint in top header band while keeping all text, emblem, photo & QR untouched
  if (cleanTopBg || theme === 'tricolor') {
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const d = imgData.data;

    // Gentle portrait exclusion box on front side so skin tones never get altered
    const photoX0 = targetW * 0.06;
    const photoX1 = targetW * 0.30;
    const photoY0 = targetH * 0.24;
    const photoY1 = targetH * 0.72;

    // Preserve crisp QR interior on back side
    const qrX0 = targetW * 0.61;
    const qrX1 = targetW * 0.96;
    const qrY0 = targetH * 0.21;
    const qrY1 = targetH * 0.76;

    // Measured tricolor gradient stops from reference aadhaar-A4-600dpi PDF
    const stops: [number, number, number, number][] = [
      [0.0, 230, 203, 160], // warm saffron peach top
      [0.25, 233, 221, 199], // soft cream
      [0.5, 235, 239, 242], // crisp ice white middle
      [0.75, 223, 244, 239], // light mint
      [1.0, 191, 232, 214], // fresh pastel green bottom
    ];

    const sampleStop = (t: number): [number, number, number] => {
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i];
        const b = stops[i + 1];
        if (t >= a[0] && t <= b[0]) {
          const u = (t - a[0]) / (b[0] - a[0]);
          return [
            a[1] + (b[1] - a[1]) * u,
            a[2] + (b[2] - a[2]) * u,
            a[3] + (b[3] - a[3]) * u,
          ];
        }
      }
      return [191, 232, 214];
    };

    for (let y = 0; y < targetH; y++) {
      const ny = y / targetH;
      for (let x = 0; x < targetW; x++) {
        const idx = (y * targetW + x) * 4;
        let r = d[idx];
        let g = d[idx + 1];
        let b = d[idx + 2];

        // Protect portrait photo on front and QR interior on back
        if (side === 'front' && x >= photoX0 && x <= photoX1 && y >= photoY0 && y <= photoY1) {
          continue;
        }
        if (side === 'back' && x >= qrX0 && x <= qrX1 && y >= qrY0 && y <= qrY1) {
          continue;
        }

        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;

        // Erase the ENTIRE card's background color / pastel wash across the whole card
        // while keeping dark text, QR code, portrait photo, red text & vivid logos untouched!
        if (cleanTopBg) {
          // Neutralize low-to-medium saturation light background tints (saffron, peach, cream, mint, green, light gray)
          if (luma > 165 && sat < 98) {
            const k = clamp((luma - 165) / 38, 0, 1);
            r = Math.round(r + (255 - r) * k);
            g = Math.round(g + (255 - g) * k);
            b = Math.round(b + (255 - b) * k);
            d[idx] = r;
            d[idx + 1] = g;
            d[idx + 2] = b;
          }
          // Skip re-tinting with tricolor so the ENTIRE card stays pure white #ffffff
          continue;
        }

        if (theme === 'tricolor') {
          if (luma < 205 || sat > 38) continue;
          const strength = clamp((luma - 205) / 38, 0, 1);
          const nx = x / targetW;
          const t = clamp(ny * 0.92 + nx * 0.08, 0, 1);
          const [tr, tg, tb] = sampleStop(t);
          d[idx] = Math.round(r * (1 - strength) + ((r * tr) / 255) * strength);
          d[idx + 1] = Math.round(g * (1 - strength) + ((g * tg) / 255) * strength);
          d[idx + 2] = Math.round(b * (1 - strength) + ((b * tb) / 255) * strength);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Optional subtle rounded card clip for crisp PVC preview
  if (roundedPreview) {
    const out = document.createElement('canvas');
    out.width = targetW;
    out.height = targetH;
    const octx = out.getContext('2d');
    if (octx) {
      const rad = Math.round(targetW * (3.18 / CR80_W_MM));
      octx.beginPath();
      octx.moveTo(rad, 0);
      octx.arcTo(targetW, 0, targetW, targetH, rad);
      octx.arcTo(targetW, targetH, 0, targetH, rad);
      octx.arcTo(0, targetH, 0, 0, rad);
      octx.arcTo(0, 0, targetW, 0, rad);
      octx.closePath();
      octx.clip();
      octx.drawImage(canvas, 0, 0);
      return out;
    }
  }

  return canvas;
}

function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  markLen: number,
  gap: number,
  lineW: number
) {
  ctx.save();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = lineW;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x - gap - markLen, y);
  ctx.lineTo(x - gap, y);
  ctx.moveTo(x, y - gap - markLen);
  ctx.lineTo(x, y - gap);
  // Top-right
  ctx.moveTo(x + w + gap, y);
  ctx.lineTo(x + w + gap + markLen, y);
  ctx.moveTo(x + w, y - gap - markLen);
  ctx.lineTo(x + w, y - gap);
  // Bottom-left
  ctx.moveTo(x - gap - markLen, y + h);
  ctx.lineTo(x - gap, y + h);
  ctx.moveTo(x, y + h + gap);
  ctx.lineTo(x, y + h + gap + markLen);
  // Bottom-right
  ctx.moveTo(x + w + gap, y + h);
  ctx.lineTo(x + w + gap + markLen, y + h);
  ctx.moveTo(x + w, y + h + gap);
  ctx.lineTo(x + w, y + h + gap + markLen);
  ctx.stroke();
  ctx.restore();
}

function printExactSheetUrl(imgUrl: string, sheetWMm: number, sheetHMm: number) {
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
    URL.revokeObjectURL(imgUrl);
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Internetzone Color Aadhaar Print</title>
<style>
  @page { size: ${sheetWMm}mm ${sheetHMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${sheetWMm}mm;
    height: ${sheetHMm}mm;
    background: #fff;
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
  <img id="iz-aadhaar-print" src="${imgUrl}" alt="Aadhaar Print Sheet" />
</body>
</html>`);
  doc.close();

  const imgEl = doc.getElementById('iz-aadhaar-print') as HTMLImageElement | null;
  const triggerPrint = () => {
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        URL.revokeObjectURL(imgUrl);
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

interface ColorAadhaarPrintStudioProps {
  onOpenSubscription: () => void;
}

export function ColorAadhaarPrintStudio({ onOpenSubscription }: ColorAadhaarPrintStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [frontCrop, setFrontCrop] = useState<CropBox>(DEFAULT_FRONT_CROP);
  const [backCrop, setBackCrop] = useState<CropBox>(DEFAULT_BACK_CROP);
  const [autoDetected, setAutoDetected] = useState<{ front: CropBox; back: CropBox } | null>(null);
  const [showFineTune, setShowFineTune] = useState(false);

  const [dpi, setDpi] = useState<AadhaarDpi>(600);
  const [format, setFormat] = useState<AadhaarFormat>('png');
  const [theme, setTheme] = useState<AadhaarTheme>('tricolor');
  const [showCropMarks, setShowCropMarks] = useState(false);
  const [cleanTopBg, setCleanTopBg] = useState(false);
  const [flipBackOnFold, setFlipBackOnFold] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const frontPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const backPreviewRef = useRef<HTMLCanvasElement | null>(null);

  const requirePro = (fn: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('pvc_crop', 'Color Aadhaar Print');
    fn();
  };

  const processPdf = async (file: File, pwd: string) => {
    setLoading(true);
    setError('');
    setStatusNote('');
    try {
      // High-resolution render for ultra-sharp 600/1200 DPI extraction
      const rendered = await renderPdfPagesToImages(file, {
        scale: 3.5,
        password: pwd || undefined,
        maxPages: 1,
      });
      if (!rendered.pages[0]) throw new Error('PDF পৃষ্ঠা পড়া যায়নি।');
      const loaded = await loadImageFromDataUrl(rendered.pages[0].dataUrl);
      const detected = detectAadhaarCardBoxes(loaded);

      setPdfFile(file);
      setSourceImg(loaded);
      setAutoDetected(detected);
      setFrontCrop(detected.front);
      setBackCrop(detected.back);
      setStatusNote('আধার কার্ডের ফ্রন্ট ও ব্যাক অটো-ক্রপ হয়ে গেছে। নিচে প্রিভিউ দেখে ডাউনলোড করুন।');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/password/i.test(msg)) {
        setError(
          'এই আধার PDF-টি পাসওয়ার্ড প্রোটেক্টেড। উপরের পাসওয়ার্ড ঘরে সঠিক পাসওয়ার্ড লিখুন (নামের প্রথম ৪ অক্ষর বড় হাতের + জন্মসাল, যেমন: RAHU1995) এবং আবার ফাইল দিন।'
        );
      } else {
        setError(msg || 'PDF লোড করা যায়নি। সঠিক e-Aadhaar PDF আপলোড করুন।');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      void processPdf(file, password);
    } else if (file.type.startsWith('image/')) {
      setLoading(true);
      setError('');
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const loaded = await loadImageFromDataUrl(String(reader.result));
          const detected = detectAadhaarCardBoxes(loaded);
          setPdfFile(file);
          setSourceImg(loaded);
          setAutoDetected(detected);
          setFrontCrop(detected.front);
          setBackCrop(detected.back);
          setStatusNote('ইমেজ লোড হয়েছে। প্রয়োজনে নিচের ক্রপ অ্যাডজাস্ট ব্যবহার করুন।');
        } catch {
          setError('ছবি লোড করা যায়নি।');
        } finally {
          setLoading(false);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setError('অনুগ্রহ করে e-Aadhaar PDF ফাইল আপলোড করুন।');
    }
    e.target.value = '';
  };

  // Update live preview canvases whenever source, crop, or theme changes
  useEffect(() => {
    if (!sourceImg) return;
    const prevW = 680;
    const prevH = Math.round(prevW * (CR80_H_MM / CR80_W_MM));

    if (frontPreviewRef.current) {
      const f = renderCardCanvas(sourceImg, frontCrop, theme, 'front', prevW, prevH, true, cleanTopBg);
      const fc = frontPreviewRef.current;
      fc.width = prevW;
      fc.height = prevH;
      const ctx = fc.getContext('2d');
      ctx?.clearRect(0, 0, prevW, prevH);
      ctx?.drawImage(f, 0, 0);
      if (!hasActiveAccess) {
        void applyShopLogoWatermark(fc, { opacity: 0.28 });
      }
    }

    if (backPreviewRef.current) {
      const b = renderCardCanvas(sourceImg, backCrop, theme, 'back', prevW, prevH, true, cleanTopBg);
      const bc = backPreviewRef.current;
      bc.width = prevW;
      bc.height = prevH;
      const ctx = bc.getContext('2d');
      ctx?.clearRect(0, 0, prevW, prevH);
      ctx?.drawImage(b, 0, 0);
      if (!hasActiveAccess) {
        void applyShopLogoWatermark(bc, { opacity: 0.28 });
      }
    }
  }, [sourceImg, frontCrop, backCrop, theme, cleanTopBg, hasActiveAccess]);

  const exportCanvasWithDpi = async (canvas: HTMLCanvasElement, targetDpi: number, filenameBase: string) => {
    if (format === 'png') {
      const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer());
      const out = setPngDpi(raw, targetDpi);
      downloadBlob(
        new Blob([out.buffer as ArrayBuffer], { type: 'image/png' }),
        `${filenameBase}.png`
      );
    } else {
      const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
      const out = setJpegDpi(raw, targetDpi);
      downloadBlob(
        new Blob([out.buffer as ArrayBuffer], { type: 'image/jpeg' }),
        `${filenameBase}.jpg`
      );
    }
  };

  const buildExactPdfAndDownload = async (
    canvas: HTMLCanvasElement,
    sheetWMm: number,
    sheetHMm: number,
    filename: string
  ) => {
    const pdfDoc = await PDFDocument.create();
    const pageW = (sheetWMm * 72) / 25.4;
    const pageH = (sheetHMm * 72) / 25.4;
    const page = pdfDoc.addPage([pageW, pageH]);
    const embedded =
      format === 'png'
        ? await pdfDoc.embedPng(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer())
        : await pdfDoc.embedJpg(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
    page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
    const bytes = await pdfDoc.save();
    downloadBlob(
      new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
      `${filename}.pdf`
    );
  };

  const buildSingleCard = async (side: 'front' | 'back', requestedDpi: number) => {
    if (!sourceImg) throw new Error('PDF not loaded');
    const effDpi = resolveSafeSheetDpi(requestedDpi, CR80_W_MM, CR80_H_MM);
    const w = Math.round((CR80_W_MM / 25.4) * effDpi);
    const h = Math.round((CR80_H_MM / 25.4) * effDpi);
    const canvas = renderCardCanvas(
      sourceImg,
      side === 'front' ? frontCrop : backCrop,
      theme,
      side,
      w,
      h,
      false,
      cleanTopBg
    );
    if (!hasActiveAccess) {
      await applyShopLogoWatermark(canvas, { opacity: 0.34 });
    }
    return { canvas, effDpi };
  };

  const buildSheet = async (mode: 'a4' | '4x6', requestedDpi: number) => {
    if (!sourceImg) throw new Error('PDF not loaded');
    const sheetWMm = mode === 'a4' ? 210 : 101.6;
    const sheetHMm = mode === 'a4' ? 297 : 152.4;
    const effDpi = resolveSafeSheetDpi(requestedDpi, sheetWMm, sheetHMm);
    const mm = (v: number) => Math.round((v / 25.4) * effDpi);

    const sheet = document.createElement('canvas');
    sheet.width = mm(sheetWMm);
    sheet.height = mm(sheetHMm);
    const ctx = sheet.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cardW = mm(CR80_W_MM);
    const cardH = mm(CR80_H_MM);
    const front = renderCardCanvas(sourceImg, frontCrop, theme, 'front', cardW, cardH, false, cleanTopBg);
    const back = renderCardCanvas(sourceImg, backCrop, theme, 'back', cardW, cardH, false, cleanTopBg);

    const markLen = mm(4);
    const markGap = mm(1.5);
    const markLineW = Math.max(1, Math.round(effDpi / 220));

    // Both A4 & 4×6 fold sheets use the exact centered vertical Front-over-Back layout (10 mm gap)
    // matching the reference aadhaar-A4-600dpi PDF — NO borders or cut marks unless explicitly enabled!
    const gap = mm(10);
    const startX = Math.round((sheet.width - cardW) / 2);
    const startY = Math.round((sheet.height - (cardH * 2 + gap)) / 2);
    const backY = startY + cardH + gap;

    ctx.drawImage(front, startX, startY);

    if (flipBackOnFold) {
      ctx.save();
      ctx.translate(startX + cardW / 2, backY + cardH / 2);
      ctx.rotate(Math.PI);
      ctx.drawImage(back, -cardW / 2, -cardH / 2);
      ctx.restore();
    } else {
      ctx.drawImage(back, startX, backY);
    }

    if (showCropMarks) {
      drawCropMarks(ctx, startX, startY, cardW, cardH, markLen, markGap, markLineW);
      drawCropMarks(ctx, startX, backY, cardW, cardH, markLen, markGap, markLineW);

      const foldY = startY + cardH + Math.round(gap / 2);
      ctx.save();
      ctx.setLineDash([mm(3), mm(2)]);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = markLineW;
      ctx.beginPath();
      ctx.moveTo(startX, foldY);
      ctx.lineTo(startX + cardW, foldY);
      ctx.stroke();
      ctx.restore();
    }

    if (!hasActiveAccess) {
      await applyShopLogoWatermark(sheet, { opacity: 0.34 });
    }
    return { canvas: sheet, effDpi, sheetWMm, sheetHMm };
  };

  const handleDownloadCard = (side: 'front' | 'back') => {
    requirePro(() => {
      void (async () => {
        setBusy(true);
        try {
          const { canvas, effDpi } = await buildSingleCard(side, dpi);
          const themeTag = theme === 'tricolor' ? 'tricolor' : 'white';
          await exportCanvasWithDpi(canvas, effDpi, `aadhaar-${side}-${themeTag}-${effDpi}dpi`);
          setStatusNote(
            `${side === 'front' ? 'ফ্রন্ট' : 'ব্যাক'} কার্ড ডাউনলোড হয়েছে (85.6×54 mm · ${effDpi} DPI · ${format.toUpperCase()})।`
          );
        } finally {
          setBusy(false);
        }
      })();
    });
  };

  const handleDownloadSheet = (mode: 'a4' | '4x6', asPdf = false) => {
    requirePro(() => {
      void (async () => {
        setBusy(true);
        try {
          const { canvas, effDpi, sheetWMm, sheetHMm } = await buildSheet(mode, dpi);
          const themeTag = theme === 'tricolor' ? 'tricolor' : 'white';
          const name = `aadhaar-${mode}-sheet-${themeTag}-${effDpi}dpi`;
          if (asPdf) {
            await buildExactPdfAndDownload(canvas, sheetWMm, sheetHMm, name);
          } else {
            await exportCanvasWithDpi(canvas, effDpi, name);
          }
          setStatusNote(
            `${mode === 'a4' ? 'A4' : '4×6 ফোল্ড'} শিট ডাউনলোড হয়েছে (${effDpi} DPI · ${asPdf ? 'PDF' : format.toUpperCase()})।`
          );
        } finally {
          setBusy(false);
        }
      })();
    });
  };

  const handlePrintSheet = (mode: 'a4' | '4x6') => {
    requirePro(() => {
      void (async () => {
        setBusy(true);
        try {
          const { canvas, effDpi, sheetWMm, sheetHMm } = await buildSheet(mode, dpi);
          const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
          const blob = new Blob([setJpegDpi(raw, effDpi).buffer as ArrayBuffer], { type: 'image/jpeg' });
          printExactSheetUrl(URL.createObjectURL(blob), sheetWMm, sheetHMm);
        } finally {
          setBusy(false);
        }
      })();
    });
  };

  const a4EffDpi = useMemo(() => resolveSafeSheetDpi(dpi, 210, 297), [dpi]);
  const f46EffDpi = useMemo(() => resolveSafeSheetDpi(dpi, 101.6, 152.4), [dpi]);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl font-extrabold text-green-950 tracking-tight">
          কালার আধার প্রিন্ট / Color Aadhaar Print
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          আধার PDF দিন → ফ্রন্ট ও ব্যাক অটো-ক্রপ হয়ে PVC কার্ডের সাইজে (85.6 × 54 মিমি) আসবে। 300 / 600 / 1200 DPI, A4 এবং 4×6 ফোল্ড-ল্যামিনেশন শিটে ডাউনলোড।
        </p>
      </div>

      <SubscriptionNotice toolName="কালার আধার প্রিন্ট" onOpenSubscription={onOpenSubscription} />

      {/* STEP 1: Upload Aadhaar PDF */}
      <div className="bg-white border border-green-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-green-700 text-white text-xs font-bold flex items-center justify-center">
            ১
          </span>
          <h2 className="text-base font-bold text-slate-900">আধার PDF আপলোড করুন</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <label className="md:col-span-8 flex flex-col sm:flex-row items-center justify-center gap-3 border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-5 cursor-pointer hover:border-green-600 hover:bg-green-50 transition-colors text-center sm:text-left">
            {loading ? (
              <Loader2 className="w-7 h-7 text-green-700 animate-spin shrink-0" />
            ) : (
              <Upload className="w-7 h-7 text-green-700 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-green-950 truncate">
                {pdfFile ? pdfFile.name : 'আধার PDF ফাইল বেছে নিন (ক্লিক করুন)'}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {pdfFile
                  ? `${formatBytes(pdfFile.size)} · অটো-ক্রপ সম্পন্ন`
                  : 'e-Aadhaar PDF (পাসওয়ার্ড প্রোটেক্টেড হলেও চলবে) · ১০০% আপনার ব্রাউজারেই প্রসেস হয়'}
              </div>
            </div>
            <input
              type="file"
              accept="application/pdf,.pdf,image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          <div className="md:col-span-4 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Lock className="w-3.5 h-3.5 text-green-700" />
              PDF পাসওয়ার্ড (যদি থাকে)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="যেমন: RAHU1995"
                className="w-full pl-3 pr-9 py-2.5 text-sm border border-slate-200 rounded-lg font-mono bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {pdfFile && (pdfFile.type === 'application/pdf' || /\.pdf$/i.test(pdfFile.name)) && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void processPdf(pdfFile, password)}
                className="text-xs font-semibold text-green-700 hover:underline"
              >
                পাসওয়ার্ড দিয়ে আবার লোড করুন
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {error}
          </div>
        )}
        {statusNote && !error && (
          <div className="text-xs text-green-900 bg-green-50 border border-green-200 rounded-lg p-3">
            {statusNote}
          </div>
        )}
      </div>

      {/* STEP 2: Auto-Crop Preview */}
      <div className="bg-white border border-green-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-green-700 text-white text-xs font-bold flex items-center justify-center">
              ২
            </span>
            <h2 className="text-base font-bold text-slate-900">অটো-ক্রপ প্রিভিউ</h2>
          </div>
          {sourceImg && (
            <span className="text-xs font-medium text-slate-500 font-mono tabular-nums">
              CR80 · 85.6 × 54 mm · {theme === 'tricolor' ? 'ত্রিবর্ণ (কালার)' : 'সাদা (আসল)'}
            </span>
          )}
        </div>

        {sourceImg ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800">ফ্রন্ট সাইড</div>
                <div className="relative rounded-xl overflow-hidden shadow-md border border-slate-200 bg-white">
                  <canvas ref={frontPreviewRef} className="block w-full h-auto" />
                  <WatermarkOverlay active={!hasActiveAccess} />
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800">ব্যাক সাইড</div>
                <div className="relative rounded-xl overflow-hidden shadow-md border border-slate-200 bg-white">
                  <canvas ref={backPreviewRef} className="block w-full h-auto" />
                  <WatermarkOverlay active={!hasActiveAccess} />
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowFineTune((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-800 hover:text-green-950"
              >
                <Scissors className="w-3.5 h-3.5" />
                {showFineTune
                  ? 'ক্রপ অ্যাডজাস্ট লুকান'
                  : 'ক্রপ একটু এদিক-ওদিক করতে হলে এখানে ঠিক করুন (সাধারণত দরকার হয় না)'}
              </button>

              {showFineTune && (
                <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setFrontCrop(autoDetected?.front ?? DEFAULT_FRONT_CROP);
                        setBackCrop(autoDetected?.back ?? DEFAULT_BACK_CROP);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      অটো-ক্রপে ফিরে যান
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <CropSliders title="ফ্রন্ট সাইড ক্রপ" crop={frontCrop} onChange={setFrontCrop} />
                    <CropSliders title="ব্যাক সাইড ক্রপ" crop={backCrop} onChange={setBackCrop} />
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="border-2 border-dashed border-slate-200 rounded-xl p-10 text-center text-slate-500 space-y-2 bg-slate-50/50">
            <CreditCard className="w-10 h-10 text-green-600/60 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              উপরে আধার PDF আপলোড করলে এখানে ফ্রন্ট ও ব্যাক অটো-ক্রপ প্রিভিউ দেখা যাবে
            </p>
            <p className="text-xs text-slate-500">
              সাদা (আসল) ও ত্রিবর্ণ (কালার) — দুই ডিজাইনেই এক ক্লিকে রূপান্তর হবে
            </p>
          </div>
        )}
      </div>

      {/* STEP 3: Settings (exact match to screenshots!) */}
      <div className="bg-white border border-green-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-green-700 text-white text-xs font-bold flex items-center justify-center">
            ৩
          </span>
          <h2 className="text-base font-bold text-slate-900">সেটিং</h2>
        </div>

        <div className="flex flex-col xl:flex-row xl:items-center gap-6">
          {/* DPI */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">রেজোলিউশন (DPI)</div>
            <div className="flex items-center gap-2">
              {([300, 600, 1200] as AadhaarDpi[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDpi(d)}
                  className={`px-4 py-2 text-xs font-bold rounded-full border transition-all tabular-nums ${
                    dpi === d
                      ? 'bg-green-700 text-white border-green-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-green-500'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Image Format */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700">ছবির ফরম্যাট</div>
            <div className="flex items-center gap-2">
              {(['png', 'jpeg'] as AadhaarFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`px-4 py-2 text-xs font-bold rounded-full border transition-all uppercase ${
                    format === fmt
                      ? 'bg-green-700 text-white border-green-700 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-green-500'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                </button>
              ))}
            </div>
          </div>

          {/* Highlighted Color Theme Box */}
          <div className="relative flex-1 rounded-2xl border-2 border-yellow-400 bg-gradient-to-br from-orange-50/70 via-white to-green-50 p-4 space-y-2 shadow-sm">
            <span className="absolute -top-2.5 right-3 inline-flex items-center gap-1 px-2.5 py-0.5 text-[10px] font-bold bg-red-500 text-white rounded-full shadow-sm">
              <Sparkles className="w-2.5 h-2.5" />
              নতুন
            </span>
            <div className="text-xs font-bold text-slate-900">
              কালার আধার থিম (ব্যাকগ্রাউন্ড রঙ)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTheme('white');
                  setCleanTopBg(false);
                }}
                className={`px-4 py-2 text-xs font-bold rounded-full border transition-all ${
                  theme === 'white' && !cleanTopBg
                    ? 'bg-green-700 text-white border-green-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-green-500'
                }`}
              >
                সাদা (আসল)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTheme('tricolor');
                  setCleanTopBg(false);
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-full border transition-all ${
                  theme === 'tricolor' && !cleanTopBg
                    ? 'bg-green-700 text-white border-green-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-green-500'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-gradient-to-b from-orange-400 via-white to-green-500 border border-slate-300 shrink-0" />
                ত্রিবর্ণ (কালার)
              </button>
              <button
                type="button"
                onClick={() => {
                  setTheme('white');
                  setCleanTopBg(true);
                }}
                className={`px-4 py-2 text-xs font-bold rounded-full border transition-all ${
                  cleanTopBg
                    ? 'bg-green-700 text-white border-green-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-green-500'
                }`}
              >
                রঙ ছাড়া (পুরো সাদা)
              </button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              শুধু ব্যাকগ্রাউন্ডে হালকা রং বসে। ছবি, QR কোড ও সব লেখা অপরিবর্তিত থাকে। প্রিভিউ ও সব ডাউনলোডে প্রযোজ্য।
            </p>
          </div>

          {/* Crop mark & clean top toggle */}
          <div className="space-y-2 shrink-0">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={cleanTopBg}
                onChange={(e) => setCleanTopBg(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-green-700 focus:ring-green-600"
              />
              উপরের বদলে পুরো ব্যাকগ্রাউন্ড রঙ মুছুন (শুধু ডাটা থাকুক)
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showCropMarks}
                onChange={(e) => setShowCropMarks(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-green-700 focus:ring-green-600"
              />
              শিটে কাটার দাগ (crop mark) থাকুক
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={flipBackOnFold}
                onChange={(e) => setFlipBackOnFold(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-green-700 focus:ring-green-600"
              />
              ফোল্ডে ব্যাক ১৮০° ঘোরান
            </label>
          </div>
        </div>
      </div>

      {/* STEP 4: Download */}
      <div className="bg-white border border-green-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-green-700 text-white text-xs font-bold flex items-center justify-center">
              ৪
            </span>
            <h2 className="text-base font-bold text-slate-900">ডাউনলোড ও প্রিন্ট</h2>
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums">
            কার্ড: {dpi} DPI · A4 শিট: {a4EffDpi} DPI · 4×6 শিট: {f46EffDpi} DPI
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadCard('front')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold bg-green-700 hover:bg-green-800 text-white rounded-xl disabled:opacity-50 transition-colors"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            ফ্রন্ট কার্ড ({format.toUpperCase()})
          </button>

          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadCard('back')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold bg-green-800 hover:bg-green-900 text-white rounded-xl disabled:opacity-50 transition-colors"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            ব্যাক কার্ড ({format.toUpperCase()})
          </button>

          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadSheet('a4', false)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl disabled:opacity-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            A4 শিট ({format.toUpperCase()})
          </button>

          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadSheet('4x6', false)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-bold bg-yellow-400 hover:bg-yellow-300 text-green-950 border border-yellow-500/40 rounded-xl disabled:opacity-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            4×6 ফোল্ড শিট ({format.toUpperCase()})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadSheet('a4', true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-green-50 hover:bg-green-100 text-green-950 border border-green-300 rounded-xl disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            A4 PDF (Exact 85.6×54 mm)
          </button>
          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handleDownloadSheet('4x6', true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-green-50 hover:bg-green-100 text-green-950 border border-green-300 rounded-xl disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            4×6 ফোল্ড PDF
          </button>
          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handlePrintSheet('a4')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl disabled:opacity-50 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            সরাসরি প্রিন্ট (A4)
          </button>
          <button
            type="button"
            disabled={!sourceImg || busy}
            onClick={() => handlePrintSheet('4x6')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl disabled:opacity-50 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            সরাসরি প্রিন্ট (4×6)
          </button>
        </div>
      </div>

      {/* Required Legal & Privacy Disclaimer (Bilingual) */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3 text-xs leading-relaxed text-amber-950">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-2.5">
            <p>
              <strong>⚠️</strong> এটি কোনো সরকারি পরিষেবা বা সরকারি ওয়েবসাইট নয়। UIDAI, আয়কর দফতর, নির্বাচন কমিশন, কৃষি দফতর বা কোনো সরকারি সংস্থার সঙ্গে আমাদের কোনো সম্পর্ক নেই। এই টুল কোনো আইডি কার্ড ইস্যু বা যাচাই করে না, শুধু আপনার বেছে নেওয়া ফাইল ক্রপ করে প্রিন্টের জন্য সাজায়। শুধুমাত্র নিজের, অথবা মালিকের অনুমতি আছে এমন ডকুমেন্ট ব্যবহার করুন। জাল বা পরিবর্তিত ডকুমেন্ট তৈরি করা আইনত অপরাধ।
            </p>
            <p className="font-semibold text-green-900">
              🔒 আপনার ফাইল আপনার ব্রাউজারেই প্রসেস হয়। আমাদের সার্ভারে আপলোড বা সেভ হয় না।
            </p>
            <hr className="border-amber-200/80" />
            <p className="text-slate-700">
              <strong>⚠️</strong> This is not a government service or a government website. We are not affiliated with UIDAI, the Income Tax Department, the Election Commission, the Agriculture Department or any government body. This tool does not issue or verify any ID card; it only crops and arranges the file you choose for printing. Use only your own documents, or documents whose owner has permitted you. Making forged or altered documents is a punishable offence.
            </p>
            <p className="font-semibold text-green-900">
              🔒 Your file is processed in your own browser. It is not uploaded to or saved on our server.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function CropSliders({
  title,
  crop,
  onChange,
}: {
  title: string;
  crop: CropBox;
  onChange: (next: CropBox) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-xs font-bold text-slate-800">{title}</div>
      {(
        [
          ['x', 'বাম / X', 0, 0.7],
          ['y', 'উপর / Y', 0.4, 0.9],
          ['w', 'প্রস্থ / W', 0.15, 0.6],
          ['h', 'উচ্চতা / H', 0.1, 0.35],
        ] as [keyof CropBox, string, number, number][]
      ).map(([key, label, min, max]) => (
        <div key={key} className="space-y-0.5">
          <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
            <span>{label}</span>
            <span className="font-mono">{(crop[key] * 100).toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            step={0.001}
            value={crop[key]}
            onChange={(e) => onChange({ ...crop, [key]: Number(e.target.value) })}
            className="w-full accent-green-700"
          />
        </div>
      ))}
    </div>
  );
}
