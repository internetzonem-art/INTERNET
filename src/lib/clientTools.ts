import { PDFDocument, PageSizes } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ছবিটি লোড করা যায়নি।'));
    };
    img.src = url;
  });
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ইমেজ ডেটা পড়া যায়নি।'));
    img.src = dataUrl;
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('ফাইল তৈরি করতে সমস্যা হয়েছে।'));
      },
      mimeType,
      quality
    );
  });
}

/**
 * Compress a canvas to stay near or under targetKb using binary search on JPEG/WebP quality.
 */
export async function compressCanvasToTargetKb(
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png',
  targetKb: number | null,
  fallbackQuality = 0.88
): Promise<Blob> {
  if (!targetKb || mimeType === 'image/png') {
    return canvasToBlob(canvas, mimeType, fallbackQuality);
  }
  const targetBytes = targetKb * 1024;
  let minQ = 0.08;
  let maxQ = 0.96;
  let bestBlob = await canvasToBlob(canvas, mimeType, maxQ);
  if (bestBlob.size <= targetBytes) return bestBlob;

  for (let i = 0; i < 8; i++) {
    const mid = (minQ + maxQ) / 2;
    const blob = await canvasToBlob(canvas, mimeType, mid);
    if (blob.size <= targetBytes) {
      bestBlob = blob;
      minQ = mid;
    } else {
      maxQ = mid;
    }
  }
  return bestBlob;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export interface RenderedPdfPage {
  pageNumber: number;
  dataUrl: string;
  width: number;
  height: number;
}

export async function renderPdfPagesToImages(
  file: File,
  options: { scale?: number; password?: string; maxPages?: number } = {}
): Promise<{ pages: RenderedPdfPage[]; totalPages: number }> {
  const bytes = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(bytes),
    password: options.password || undefined,
  });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const limit = Math.min(totalPages, options.maxPages ?? 25);
  const scale = options.scale ?? 2.0;
  const pages: RenderedPdfPage[] = [];

  for (let p = 1; p <= limit; p++) {
    const page = await pdfDoc.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    pages.push({
      pageNumber: p,
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    });
  }
  return { pages, totalPages };
}

export async function imagesToPdfBlob(
  items: { dataUrl: string; mime?: 'image/png' | 'image/jpeg' }[],
  options: { pageSize?: 'A4' | 'Letter' | 'Fit'; marginPt?: number; landscape?: boolean } = {}
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const margin = options.marginPt ?? 24;

  for (const item of items) {
    const res = await fetch(item.dataUrl);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const isPng = item.mime === 'image/png' || item.dataUrl.startsWith('data:image/png');
    const embedded = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);

    if (options.pageSize === 'Fit') {
      const page = pdfDoc.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      continue;
    }

    const baseSize = options.pageSize === 'Letter' ? PageSizes.Letter : PageSizes.A4;
    const [pw, ph] = options.landscape ? [baseSize[1], baseSize[0]] : [baseSize[0], baseSize[1]];
    const page = pdfDoc.addPage([pw, ph]);
    const availW = pw - margin * 2;
    const availH = ph - margin * 2;
    const scale = Math.min(availW / embedded.width, availH / embedded.height);
    const dw = embedded.width * scale;
    const dh = embedded.height * scale;
    page.drawImage(embedded, {
      x: (pw - dw) / 2,
      y: (ph - dh) / 2,
      width: dw,
      height: dh,
    });
  }

  const out = await pdfDoc.save();
  return new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function mergePdfFiles(files: File[]): Promise<Blob> {
  const merged = await PDFDocument.create();
  for (const file of files) {
    const bytes = await file.arrayBuffer();
    const doc = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  const out = await merged.save();
  return new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function getPdfPageCount(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  return doc.getPageCount();
}

export async function extractPdfPages(file: File, pageNumbers1Based: number[]): Promise<Blob> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes);
  const outDoc = await PDFDocument.create();
  const validIndices = pageNumbers1Based
    .map((p) => p - 1)
    .filter((i) => i >= 0 && i < src.getPageCount());
  const copied = await outDoc.copyPages(src, validIndices);
  copied.forEach((p) => outDoc.addPage(p));
  const out = await outDoc.save();
  return new Blob([out.buffer as ArrayBuffer], { type: 'application/pdf' });
}

export async function createZipAndDownload(
  files: { name: string; blob: Blob }[],
  zipName: string
): Promise<void> {
  const zip = new JSZip();
  files.forEach((f) => zip.file(f.name, f.blob));
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(zipBlob, zipName);
}

/**
 * Draw image fitted into target canvas box with cover/contain mode, rotation, brightness & contrast.
 */
export function drawStyledImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  opts: {
    mode?: 'cover' | 'contain';
    brightness?: number;
    contrast?: number;
    grayscale?: boolean;
    rotationDeg?: number;
    bgColor?: string;
    borderWidth?: number;
    borderColor?: string;
    offsetX?: number;
    offsetY?: number;
    zoom?: number;
  } = {}
): void {
  const {
    mode = 'cover',
    brightness = 100,
    contrast = 100,
    grayscale = false,
    rotationDeg = 0,
    bgColor = '#ffffff',
    borderWidth = 0,
    borderColor = '#111827',
    offsetX = 0,
    offsetY = 0,
    zoom = 1,
  } = opts;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  const needsFilter = brightness !== 100 || contrast !== 100 || grayscale;
  ctx.filter = needsFilter
    ? `brightness(${brightness}%) contrast(${contrast}%)${grayscale ? ' grayscale(100%)' : ''}`
    : 'none';
  ctx.translate(w / 2 + offsetX, h / 2 + offsetY);
  ctx.rotate((rotationDeg * Math.PI) / 180);

  const ratioW = w / img.width;
  const ratioH = h / img.height;
  const baseScale = mode === 'cover' ? Math.max(ratioW, ratioH) : Math.min(ratioW, ratioH);
  const finalScale = baseScale * zoom;
  const drawW = img.width * finalScale;
  const drawH = img.height * finalScale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (borderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.strokeRect(borderWidth / 2, borderWidth / 2, w - borderWidth, h - borderWidth);
    ctx.restore();
  }
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Sets JFIF APP0 DPI metadata on a JPEG buffer without altering image pixels.
 */
export function setJpegDpi(jpegBytes: Uint8Array, dpi: number): Uint8Array {
  const clamped = Math.max(72, Math.min(2400, Math.round(dpi)));
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }

  // Update existing JFIF APP0 segment if present immediately after SOI
  if (
    jpegBytes.length >= 20 &&
    jpegBytes[2] === 0xff &&
    jpegBytes[3] === 0xe0 &&
    jpegBytes[6] === 0x4a && // J
    jpegBytes[7] === 0x46 && // F
    jpegBytes[8] === 0x49 && // I
    jpegBytes[9] === 0x46 && // F
    jpegBytes[10] === 0x00
  ) {
    const out = new Uint8Array(jpegBytes);
    out[13] = 1; // units: pixels per inch
    out[14] = (clamped >> 8) & 0xff;
    out[15] = clamped & 0xff;
    out[16] = (clamped >> 8) & 0xff;
    out[17] = clamped & 0xff;
    return out;
  }

  // Otherwise insert a standard 18-byte JFIF APP0 header right after SOI
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x02,
    0x01, // units: pixels per inch
    (clamped >> 8) & 0xff, clamped & 0xff,
    (clamped >> 8) & 0xff, clamped & 0xff,
    0x00, 0x00,
  ]);
  const out = new Uint8Array(jpegBytes.length + app0.length);
  out.set(jpegBytes.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(jpegBytes.subarray(2), 2 + app0.length);
  return out;
}

/**
 * Inserts or replaces a PNG pHYs chunk with the specified DPI (pixels per meter).
 */
export function setPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngBytes.length < 33 || !sig.every((b, i) => pngBytes[i] === b)) {
    return pngBytes;
  }

  const ppm = Math.max(2835, Math.round(dpi / 0.0254));
  const physChunk = new Uint8Array(21);
  const view = new DataView(physChunk.buffer);
  view.setUint32(0, 9, false); // chunk data length
  physChunk[4] = 0x70; // p
  physChunk[5] = 0x48; // H
  physChunk[6] = 0x59; // Y
  physChunk[7] = 0x73; // s
  view.setUint32(8, ppm, false); // X pixels per unit
  view.setUint32(12, ppm, false); // Y pixels per unit
  physChunk[16] = 1; // unit: meter
  view.setUint32(17, crc32(physChunk.subarray(4, 17)), false);

  // Locate chunks after 8-byte PNG signature
  const parts: Uint8Array[] = [pngBytes.subarray(0, 8)];
  let pos = 8;
  let inserted = false;
  while (pos + 12 <= pngBytes.length) {
    const len =
      ((pngBytes[pos] << 24) >>> 0) +
      (pngBytes[pos + 1] << 16) +
      (pngBytes[pos + 2] << 8) +
      pngBytes[pos + 3];
    const end = pos + 12 + len;
    if (end > pngBytes.length) {
      parts.push(pngBytes.subarray(pos));
      break;
    }
    const type = String.fromCharCode(
      pngBytes[pos + 4],
      pngBytes[pos + 5],
      pngBytes[pos + 6],
      pngBytes[pos + 7]
    );
    if (type === 'pHYs') {
      parts.push(physChunk);
      inserted = true;
    } else {
      parts.push(pngBytes.subarray(pos, end));
      if (type === 'IHDR' && !inserted) {
        parts.push(physChunk);
        inserted = true;
      }
    }
    pos = end;
    if (type === 'IEND') break;
  }

  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/**
 * Pads a JPEG buffer to exact targetBytes using valid ISO/IEC 10918-1 COM (0xFF 0xFE) segments
 * inserted immediately after SOI (0xFF 0xD8). Never mutates image pixels or breaks readers.
 */
function padJpegToExactBytes(bytes: Uint8Array, targetBytes: number): Uint8Array {
  if (bytes.length >= targetBytes) return bytes;
  if (bytes.length < 2 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;

  let remaining = targetBytes - bytes.length;
  const chunks: Uint8Array[] = [];

  while (remaining >= 4) {
    // Each COM segment header is 4 bytes (FF FE lenHi lenLo), max total length field = 65535
    const segPayloadLen = Math.min(remaining - 4, 65531);
    const lenField = segPayloadLen + 2;
    const seg = new Uint8Array(4 + segPayloadLen);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg[2] = (lenField >> 8) & 0xff;
    seg[3] = lenField & 0xff;
    seg.fill(0x20, 4); // harmless ASCII spaces
    chunks.push(seg);
    remaining -= seg.length;
  }

  const extraLen = chunks.reduce((acc, c) => acc + c.length, 0);
  if (extraLen === 0) return bytes;

  const out = new Uint8Array(bytes.length + extraLen);
  out.set(bytes.subarray(0, 2), 0);
  let offset = 2;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  out.set(bytes.subarray(2), offset);
  return out;
}

/**
 * Pads a PDF buffer to exact targetBytes using a harmless trailing PDF comment after %%EOF.
 * Does not shift any xref byte offsets so all PDF readers open the file cleanly.
 */
function padPdfToExactBytes(bytes: Uint8Array, targetBytes: number): Uint8Array {
  if (bytes.length >= targetBytes) return bytes;
  const diff = targetBytes - bytes.length;
  if (diff < 3) return bytes;
  const out = new Uint8Array(targetBytes);
  out.set(bytes, 0);
  out[bytes.length] = 0x0a; // \n
  out[bytes.length + 1] = 0x25; // %
  out.fill(0x20, bytes.length + 2, targetBytes - 1);
  out[targetBytes - 1] = 0x0a; // \n
  return out;
}

export interface CompressedImageResult {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  hitTarget: boolean;
  exactPadded: boolean;
}

/**
 * Compress an image file to fit accurately at or just under targetBytes.
 * Uses quality binary search (12 iterations) + fine progressive scaling down to 0.05x.
 * When exactMatch is true and format is JPEG, matches targetBytes exactly via COM comment.
 */
export async function compressImageToTargetBytes(
  file: File,
  targetBytes: number,
  options: {
    mimeType?: 'image/jpeg' | 'image/webp';
    grayscale?: boolean;
    exactMatch?: boolean;
  } = {}
): Promise<CompressedImageResult> {
  const mimeType = options.mimeType ?? 'image/jpeg';
  const grayscale = Boolean(options.grayscale);
  const exactMatch = Boolean(options.exactMatch);
  const img = await loadImageFromFile(file);

  const renderAtScale = (scale: number): HTMLCanvasElement => {
    const w = Math.max(24, Math.round(img.width * scale));
    const h = Math.max(24, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ক্যানভাস তৈরি করা যায়নি।');
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    if (grayscale) {
      ctx.filter = 'grayscale(100%) contrast(1.08)';
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  };

  const maybeExactPad = async (res: CompressedImageResult): Promise<CompressedImageResult> => {
    if (!exactMatch || mimeType !== 'image/jpeg' || res.blob.size >= targetBytes) {
      return res;
    }
    // Only pad if already reasonably close or user explicitly wants exact byte size
    const raw = new Uint8Array(await res.blob.arrayBuffer());
    const padded = padJpegToExactBytes(raw, targetBytes);
    if (padded.length === raw.length) return res;
    return {
      ...res,
      blob: new Blob([new Uint8Array(padded)], { type: 'image/jpeg' }),
      hitTarget: true,
      exactPadded: true,
    };
  };

  const searchQualityAtScale = async (
    canvas: HTMLCanvasElement,
    minQ = 0.06,
    maxQ = 0.99
  ): Promise<{ blob: Blob; quality: number; fits: boolean }> => {
    const highBlob = await canvasToBlob(canvas, mimeType, maxQ);
    if (highBlob.size <= targetBytes) {
      return { blob: highBlob, quality: maxQ, fits: true };
    }
    const lowBlob = await canvasToBlob(canvas, mimeType, minQ);
    if (lowBlob.size > targetBytes) {
      return { blob: lowBlob, quality: minQ, fits: false };
    }

    let lo = minQ;
    let hi = maxQ;
    let bestBlob = lowBlob;
    let bestQ = minQ;

    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      const b = await canvasToBlob(canvas, mimeType, mid);
      if (b.size <= targetBytes) {
        bestBlob = b;
        bestQ = mid;
        lo = mid;
        // Stop early if already within 0.5% below target
        if (targetBytes - b.size <= Math.max(256, targetBytes * 0.005)) break;
      } else {
        hi = mid;
      }
    }
    return { blob: bestBlob, quality: bestQ, fits: true };
  };

  // Try original scale first
  const fullCanvas = renderAtScale(1);
  const fullTry = await searchQualityAtScale(fullCanvas);
  if (fullTry.fits) {
    return maybeExactPad({
      blob: fullTry.blob,
      width: fullCanvas.width,
      height: fullCanvas.height,
      quality: fullTry.quality,
      hitTarget: true,
      exactPadded: false,
    });
  }

  // Fine progressive scale ladder down to 0.05x
  const scaleSteps = [0.9, 0.8, 0.72, 0.64, 0.56, 0.5, 0.44, 0.38, 0.32, 0.27, 0.22, 0.18, 0.14, 0.11, 0.08, 0.05];
  let smallestResult: CompressedImageResult = {
    blob: fullTry.blob,
    width: fullCanvas.width,
    height: fullCanvas.height,
    quality: fullTry.quality,
    hitTarget: false,
    exactPadded: false,
  };
  let prevFailScale = 1;

  for (const scale of scaleSteps) {
    const canvas = renderAtScale(scale);
    const attempt = await searchQualityAtScale(canvas);

    if (attempt.blob.size < smallestResult.blob.size) {
      smallestResult = {
        blob: attempt.blob,
        width: canvas.width,
        height: canvas.height,
        quality: attempt.quality,
        hitTarget: attempt.fits,
        exactPadded: false,
      };
    }

    if (attempt.fits) {
      let best: CompressedImageResult = {
        blob: attempt.blob,
        width: canvas.width,
        height: canvas.height,
        quality: attempt.quality,
        hitTarget: true,
        exactPadded: false,
      };

      // If result is more than 5% below target, binary search scale between scale and prevFailScale for sharpest fit
      if (best.blob.size < targetBytes * 0.95 && prevFailScale - scale > 0.03) {
        let sLo = scale;
        let sHi = prevFailScale;
        for (let iter = 0; iter < 5; iter++) {
          const sMid = (sLo + sHi) / 2;
          const midCanvas = renderAtScale(sMid);
          const midTry = await searchQualityAtScale(midCanvas);
          if (midTry.fits) {
            if (midTry.blob.size > best.blob.size) {
              best = {
                blob: midTry.blob,
                width: midCanvas.width,
                height: midCanvas.height,
                quality: midTry.quality,
                hitTarget: true,
                exactPadded: false,
              };
            }
            sLo = sMid;
          } else {
            sHi = sMid;
          }
        }
      }

      return maybeExactPad(best);
    }

    prevFailScale = scale;
  }

  return smallestResult;
}

export interface CompressedPdfResult {
  blob: Blob;
  totalPages: number;
  previewDataUrl: string;
  scaleUsed: number;
  qualityUsed: number;
  hitTarget: boolean;
  exactPadded: boolean;
}

/**
 * Rebuilds a PDF client-side with iteratively tuned DPI scale and JPEG quality
 * so the final file lands accurately at or just under targetBytes while staying crisp.
 * When exactMatch is true, pads trailing PDF comment bytes to hit targetBytes exactly.
 */
export async function compressPdfToTargetBytes(
  file: File,
  targetBytes: number,
  options: {
    password?: string;
    grayscale?: boolean;
    exactMatch?: boolean;
    onProgress?: (label: string, percent: number) => void;
  } = {}
): Promise<CompressedPdfResult> {
  const { password, grayscale = false, exactMatch = false, onProgress } = options;
  onProgress?.('PDF লোড হচ্ছে...', 8);

  const bytes = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(bytes),
    password: password || undefined,
  });
  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;

  const basePages: { pageNum: number; widthPt: number; heightPt: number }[] = [];
  for (let p = 1; p <= totalPages; p++) {
    const page = await pdfDoc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    basePages.push({ pageNum: p, widthPt: vp.width, heightPt: vp.height });
  }

  // Cache rendered canvases per scale so binary searching quality is super fast!
  const canvasCache = new Map<number, { canvases: HTMLCanvasElement[]; previewDataUrl: string }>();

  const getRenderedPages = async (scale: number) => {
    const key = Math.round(scale * 100);
    const cached = canvasCache.get(key);
    if (cached) return cached;

    const canvases: HTMLCanvasElement[] = [];
    let previewDataUrl = '';

    for (let i = 0; i < totalPages; i++) {
      const info = basePages[i];
      const page = await pdfDoc.getPage(info.pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(100, Math.round(viewport.width));
      canvas.height = Math.max(100, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      if (grayscale) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        for (let idx = 0; idx < d.length; idx += 4) {
          const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
          const boosted = lum < 212 ? Math.max(0, (lum - 16) * 0.95) : 255;
          d[idx] = boosted;
          d[idx + 1] = boosted;
          d[idx + 2] = boosted;
        }
        ctx.putImageData(imgData, 0, 0);
      }

      if (i === 0) {
        previewDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      }
      canvases.push(canvas);
    }

    const entry = { canvases, previewDataUrl };
    canvasCache.set(key, entry);
    return entry;
  };

  const buildFromCanvases = async (
    canvases: HTMLCanvasElement[],
    quality: number
  ): Promise<Blob> => {
    const outDoc = await PDFDocument.create();
    for (let i = 0; i < canvases.length; i++) {
      const info = basePages[i];
      const jpgBlob = await canvasToBlob(canvases[i], 'image/jpeg', quality);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([info.widthPt, info.heightPt]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: info.widthPt,
        height: info.heightPt,
      });
    }
    const pdfBytes = await outDoc.save({ useObjectStreams: true });
    return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  };

  const maybeExactPadPdf = async (res: CompressedPdfResult): Promise<CompressedPdfResult> => {
    if (!exactMatch || res.blob.size >= targetBytes) return res;
    const raw = new Uint8Array(await res.blob.arrayBuffer());
    const padded = padPdfToExactBytes(raw, targetBytes);
    if (padded.length === raw.length) return res;
    return {
      ...res,
      blob: new Blob([new Uint8Array(padded)], { type: 'application/pdf' }),
      hitTarget: true,
      exactPadded: true,
    };
  };

  // Deeper DPI scale ladder from crispest down to ultra-compact so even tight KB targets succeed
  const ladder: { scale: number; minQ: number; maxQ: number }[] = [
    { scale: 2.0, minQ: 0.55, maxQ: 0.94 },
    { scale: 1.6, minQ: 0.42, maxQ: 0.9 },
    { scale: 1.3, minQ: 0.32, maxQ: 0.85 },
    { scale: 1.05, minQ: 0.24, maxQ: 0.78 },
    { scale: 0.85, minQ: 0.18, maxQ: 0.68 },
    { scale: 0.68, minQ: 0.12, maxQ: 0.56 },
    { scale: 0.54, minQ: 0.08, maxQ: 0.45 },
    { scale: 0.42, minQ: 0.06, maxQ: 0.36 },
    { scale: 0.32, minQ: 0.05, maxQ: 0.28 },
  ];

  // Smart jump based on per-page budget
  const perPageTarget = targetBytes / Math.max(1, totalPages);
  let startIdx = 0;
  if (perPageTarget < 25_000) startIdx = 5;
  else if (perPageTarget < 50_000) startIdx = 4;
  else if (perPageTarget < 95_000) startIdx = 3;
  else if (perPageTarget < 170_000) startIdx = 2;
  else if (perPageTarget < 300_000) startIdx = 1;

  let smallest: CompressedPdfResult | null = null;

  for (let sIdx = startIdx; sIdx < ladder.length; sIdx++) {
    const step = ladder[sIdx];
    const pctBase = 16 + Math.round(((sIdx - startIdx) / Math.max(1, ladder.length - startIdx)) * 68);
    onProgress?.(
      `PDF পেজ প্রস্তুত হচ্ছে (স্তর ${sIdx + 1}/${ladder.length})...`,
      Math.min(86, pctBase)
    );

    const rendered = await getRenderedPages(step.scale);

    const highBlob = await buildFromCanvases(rendered.canvases, step.maxQ);
    if (highBlob.size <= targetBytes) {
      onProgress?.('সম্পন্ন!', 100);
      return maybeExactPadPdf({
        blob: highBlob,
        totalPages,
        previewDataUrl: rendered.previewDataUrl,
        scaleUsed: step.scale,
        qualityUsed: step.maxQ,
        hitTarget: true,
        exactPadded: false,
      });
    }

    const lowBlob = await buildFromCanvases(rendered.canvases, step.minQ);
    if (!smallest || lowBlob.size < smallest.blob.size) {
      smallest = {
        blob: lowBlob,
        totalPages,
        previewDataUrl: rendered.previewDataUrl,
        scaleUsed: step.scale,
        qualityUsed: step.minQ,
        hitTarget: lowBlob.size <= targetBytes,
        exactPadded: false,
      };
    }

    if (lowBlob.size <= targetBytes) {
      let lo = step.minQ;
      let hi = step.maxQ;
      let bestBlob = lowBlob;
      let bestQ = step.minQ;

      for (let iter = 0; iter < 8; iter++) {
        const mid = (lo + hi) / 2;
        onProgress?.(`নিখুঁত সাইজ মিলানো হচ্ছে (${iter + 1}/8)...`, Math.min(97, pctBase + iter * 2));
        const b = await buildFromCanvases(rendered.canvases, mid);
        if (b.size <= targetBytes) {
          bestBlob = b;
          bestQ = mid;
          lo = mid;
          if (targetBytes - b.size <= Math.max(512, targetBytes * 0.008)) break;
        } else {
          hi = mid;
        }
      }

      onProgress?.('সম্পন্ন!', 100);
      return maybeExactPadPdf({
        blob: bestBlob,
        totalPages,
        previewDataUrl: rendered.previewDataUrl,
        scaleUsed: step.scale,
        qualityUsed: bestQ,
        hitTarget: true,
        exactPadded: false,
      });
    }
  }

  onProgress?.('সর্বোচ্চ কমপ্রেস সম্পন্ন!', 100);
  return (
    smallest ?? {
      blob: file,
      totalPages,
      previewDataUrl: '',
      scaleUsed: 0.32,
      qualityUsed: 0.05,
      hitTarget: false,
      exactPadded: false,
    }
  );
}


