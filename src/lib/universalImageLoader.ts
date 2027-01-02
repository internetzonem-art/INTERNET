import JSZip from 'jszip';

export const UNIVERSAL_IMAGE_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'tiff', 'tif', 'bmp',
  'heic', 'heif', 'jxl', 'ico', 'tga', 'svg', 'eps', 'ai', 'cdr',
  'pdf', 'raw', 'cr2', 'cr3', 'nef', 'arw', 'dng', 'orf', 'rw2',
  'psd', 'psb', 'xcf', 'kra', 'afphoto',
] as const;

export const UNIVERSAL_IMAGE_ACCEPT =
  'image/*,application/pdf,' +
  UNIVERSAL_IMAGE_EXTENSIONS.map((ext) => `.${ext}`).join(',');

export const SUPPORTED_FORMAT_LABEL =
  'JPG, JPEG, PNG, WEBP, AVIF, GIF, TIFF, TIF, BMP, HEIC, HEIF, JXL, ICO, TGA, SVG, EPS, AI, CDR, PDF, RAW, CR2, CR3, NEF, ARW, DNG, ORF, RW2, PSD, PSB, XCF, KRA, AFPHOTO';

const RAW_EXTENSIONS = new Set(['raw', 'cr2', 'cr3', 'nef', 'arw', 'dng', 'orf', 'rw2']);

function getExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}

function loadNativeImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('native_decode_failed'));
    };
    img.src = url;
  });
}

function canvasToImage(canvas: HTMLCanvasElement): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const dataUrl = canvas.toDataURL('image/png');
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('canvas_image_failed'));
    img.src = dataUrl;
  });
}

async function decodeHeic(file: File): Promise<HTMLImageElement> {
  const mod = await import('heic2any');
  const heic2any = (mod.default ?? mod) as (opts: {
    blob: Blob;
    toType?: string;
    quality?: number;
  }) => Promise<Blob | Blob[]>;
  const converted = await heic2any({ blob: file, toType: 'image/png', quality: 0.95 });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  return loadNativeImageFromBlob(blob);
}

async function decodeTiff(buffer: ArrayBuffer): Promise<HTMLImageElement> {
  const mod = await import('utif2');
  const UTIF = mod.default ?? mod;
  const ifds = UTIF.decode(buffer);
  if (!ifds || ifds.length === 0) throw new Error('tiff_empty');
  const first = ifds[0];
  UTIF.decodeImage(buffer, first);
  const rgba = UTIF.toRGBA8(first);
  const meta = first as { width?: number; height?: number; t256?: number[]; t257?: number[] };
  const w = Number(meta.width ?? meta.t256?.[0] ?? 0);
  const h = Number(meta.height ?? meta.t257?.[0] ?? 0);
  if (!w || !h) throw new Error('tiff_dimensions_missing');

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_ctx');
  const clamped = new Uint8ClampedArray(rgba.length);
  clamped.set(rgba);
  ctx.putImageData(new ImageData(clamped, w, h), 0, 0);
  return canvasToImage(canvas);
}

async function decodePsd(buffer: ArrayBuffer): Promise<HTMLImageElement> {
  const { readPsd } = await import('ag-psd');
  const psd = readPsd(buffer, { useImageData: true });
  if (psd.canvas) {
    return canvasToImage(psd.canvas as HTMLCanvasElement);
  }
  if (psd.imageData) {
    const canvas = document.createElement('canvas');
    canvas.width = psd.width;
    canvas.height = psd.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no_ctx');
    ctx.putImageData(psd.imageData as ImageData, 0, 0);
    return canvasToImage(canvas);
  }
  throw new Error('psd_no_composite');
}

function decodeTga(buffer: ArrayBuffer): Promise<HTMLImageElement> {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 18) throw new Error('tga_too_short');

  const idLength = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];
  const width = bytes[12] | (bytes[13] << 8);
  const height = bytes[14] | (bytes[15] << 8);
  const bpp = bytes[16];
  const descriptor = bytes[17];

  if (colorMapType !== 0 || (imageType !== 2 && imageType !== 10 && imageType !== 3 && imageType !== 11)) {
    throw new Error('tga_unsupported_type');
  }
  if (!width || !height || width > 8000 || height > 8000) throw new Error('tga_bad_size');

  const bytesPerPx = Math.max(1, bpp >> 3);
  let offset = 18 + idLength;
  const totalPixels = width * height;
  const rgba = new Uint8ClampedArray(totalPixels * 4);

  const readPixel = (outIdx: number) => {
    if (bytesPerPx === 1) {
      const g = bytes[offset++] ?? 0;
      rgba[outIdx] = g;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = g;
      rgba[outIdx + 3] = 255;
    } else if (bytesPerPx === 3) {
      const b = bytes[offset++] ?? 0;
      const g = bytes[offset++] ?? 0;
      const r = bytes[offset++] ?? 0;
      rgba[outIdx] = r;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = b;
      rgba[outIdx + 3] = 255;
    } else {
      const b = bytes[offset++] ?? 0;
      const g = bytes[offset++] ?? 0;
      const r = bytes[offset++] ?? 0;
      const a = bytes[offset++] ?? 255;
      rgba[outIdx] = r;
      rgba[outIdx + 1] = g;
      rgba[outIdx + 2] = b;
      rgba[outIdx + 3] = a;
    }
  };

  const isRle = imageType === 10 || imageType === 11;
  let px = 0;
  if (!isRle) {
    while (px < totalPixels && offset < bytes.length) {
      readPixel(px * 4);
      px++;
    }
  } else {
    while (px < totalPixels && offset < bytes.length) {
      const header = bytes[offset++];
      const count = (header & 0x7f) + 1;
      if (header & 0x80) {
        const tmp = new Uint8ClampedArray(4);
        const start = offset;
        if (bytesPerPx === 1) {
          const g = bytes[offset++] ?? 0;
          tmp.set([g, g, g, 255]);
        } else if (bytesPerPx === 3) {
          tmp.set([bytes[start + 2] ?? 0, bytes[start + 1] ?? 0, bytes[start] ?? 0, 255]);
          offset += 3;
        } else {
          tmp.set([bytes[start + 2] ?? 0, bytes[start + 1] ?? 0, bytes[start] ?? 0, bytes[start + 3] ?? 255]);
          offset += 4;
        }
        for (let i = 0; i < count && px < totalPixels; i++, px++) {
          rgba.set(tmp, px * 4);
        }
      } else {
        for (let i = 0; i < count && px < totalPixels; i++, px++) {
          readPixel(px * 4);
        }
      }
    }
  }

  const originTop = Boolean(descriptor & 0x20);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_ctx');
  const rawImageData = new ImageData(rgba, width, height);
  if (originTop) {
    ctx.putImageData(rawImageData, 0, 0);
  } else {
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = width;
    tmpCanvas.height = height;
    tmpCanvas.getContext('2d')?.putImageData(rawImageData, 0, 0);
    ctx.translate(0, height);
    ctx.scale(1, -1);
    ctx.drawImage(tmpCanvas, 0, 0);
  }
  return canvasToImage(canvas);
}

async function decodePdfOrAi(file: File): Promise<HTMLImageElement> {
  const { renderPdfPagesToImages } = await import('./clientTools');
  const { pages } = await renderPdfPagesToImages(file, { scale: 2.0, maxPages: 1 });
  if (!pages.length) throw new Error('pdf_empty');
  const res = await fetch(pages[0].dataUrl);
  const blob = await res.blob();
  return loadNativeImageFromBlob(blob);
}

async function tryExtractZipPreview(buffer: ArrayBuffer): Promise<HTMLImageElement | null> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const preferredNames = [
      'mergedimage.png',
      'preview.png',
      'previews/page1.png',
      'previews/thumbnail.png',
      'metadata/thumbnails/thumbnail.png',
      'metadata/thumbnails/thumbnail.bmp',
      'quicklook/preview.png',
      'quicklook/thumbnail.jpg',
    ];

    const lowerEntries = new Map<string, JSZip.JSZipObject>();
    zip.forEach((relPath, entry) => {
      if (!entry.dir) lowerEntries.set(relPath.toLowerCase(), entry);
    });

    for (const p of preferredNames) {
      const entry = lowerEntries.get(p);
      if (entry) {
        try {
          const blob = await entry.async('blob');
          return await loadNativeImageFromBlob(blob);
        } catch {
          // continue checking other previews
        }
      }
    }

    // Fallback: pick largest PNG/JPG/BMP inside archive
    const candidates: JSZip.JSZipObject[] = [];
    lowerEntries.forEach((entry, key) => {
      if (/\.(png|jpe?g|webp|bmp)$/.test(key)) candidates.push(entry);
    });

    let bestImg: HTMLImageElement | null = null;
    let bestArea = 0;
    for (const c of candidates.slice(0, 12)) {
      try {
        const blob = await c.async('blob');
        const img = await loadNativeImageFromBlob(blob);
        const area = img.width * img.height;
        if (area > bestArea) {
          bestArea = area;
          bestImg = img;
        }
      } catch {
        // skip
      }
    }
    return bestImg;
  } catch {
    return null;
  }
}

/**
 * Scan binary files (camera RAW/CR2/CR3/NEF/ARW/DNG/ORF/RW2, EPS/XCF/AFPHOTO, etc.)
 * for embedded JPEG preview streams (FF D8 FF ... FF D9) and return the largest valid image.
 */
async function tryExtractEmbeddedJpeg(buffer: ArrayBuffer): Promise<HTMLImageElement | null> {
  const bytes = new Uint8Array(buffer);
  const candidates: { start: number; end: number; len: number }[] = [];

  for (let i = 0; i < bytes.length - 4; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      const next = bytes[i + 3];
      // Valid JPEG markers right after SOI: E0, E1, E2, DB, C0, C2, C4, DD
      if (
        next === 0xe0 || next === 0xe1 || next === 0xe2 || next === 0xdb ||
        next === 0xc0 || next === 0xc2 || next === 0xc4 || next === 0xdd
      ) {
        for (let j = i + 256; j < bytes.length - 1; j++) {
          if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
            const len = j + 2 - i;
            if (len >= 12_000) {
              candidates.push({ start: i, end: j + 2, len });
            }
            if (len >= 200_000) {
              i = j;
            }
            break;
          }
        }
      }
    }
  }

  candidates.sort((a, b) => b.len - a.len);
  for (const c of candidates.slice(0, 6)) {
    try {
      const blob = new Blob([bytes.subarray(c.start, c.end)], { type: 'image/jpeg' });
      const img = await loadNativeImageFromBlob(blob);
      if (img.width >= 100 && img.height >= 100) return img;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Universal client-side image loader supporting:
 * JPG, JPEG, PNG, WEBP, AVIF, GIF, TIFF, TIF, BMP, HEIC, HEIF, JXL, ICO, TGA,
 * SVG, EPS, AI, CDR, PDF, RAW, CR2, CR3, NEF, ARW, DNG, ORF, RW2,
 * PSD, PSB, XCF, KRA, AFPHOTO.
 */
export async function loadUniversalImageFromFile(file: File): Promise<HTMLImageElement> {
  const ext = getExt(file.name);

  // 1. Try native browser decode first (fastest path for JPG/PNG/WEBP/AVIF/GIF/BMP/ICO/SVG/JXL)
  try {
    return await loadNativeImageFromBlob(file);
  } catch {
    // Fall through to specialized browser-side decoders
  }

  // 2. Specialized decoders per format
  if (ext === 'heic' || ext === 'heif') {
    try {
      return await decodeHeic(file);
    } catch {
      throw new Error('HEIC/HEIF ছবিটি ডিকোড করা যায়নি। দয়া করে JPG বা PNG হিসেবে সেভ করে চেষ্টা করুন।');
    }
  }

  if (ext === 'pdf' || ext === 'ai') {
    try {
      return await decodePdfOrAi(file);
    } catch {
      throw new Error(`${ext.toUpperCase()} ফাইলটি পড়া যায়নি। পাসওয়ার্ড থাকলে আনলক করুন অথবা JPG/PNG দিন।`);
    }
  }

  const buffer = await file.arrayBuffer();

  if (ext === 'tif' || ext === 'tiff') {
    try {
      return await decodeTiff(buffer);
    } catch {
      throw new Error('TIFF/TIF ছবিটি পড়া যায়নি। ফাইলটি সঠিক কি না দেখুন।');
    }
  }

  if (ext === 'psd' || ext === 'psb') {
    try {
      return await decodePsd(buffer);
    } catch {
      const embedded = await tryExtractEmbeddedJpeg(buffer);
      if (embedded) return embedded;
      throw new Error('PSD/PSB ফাইলটিতে ফ্ল্যাটেনড প্রিভিউ নেই। Photoshop থেকে "Maximize Compatibility" অন করে সেভ করুন বা JPG/PNG দিন।');
    }
  }

  if (ext === 'tga') {
    try {
      return await decodeTga(buffer);
    } catch {
      throw new Error('TGA ফাইলটি ডিকোড করা যায়নি।');
    }
  }

  // ZIP-container graphic formats: KRA (Krita), CDR (CorelDRAW), AFPHOTO (Affinity)
  if (ext === 'kra' || ext === 'cdr' || ext === 'afphoto') {
    const zipImg = await tryExtractZipPreview(buffer);
    if (zipImg) return zipImg;
    const jpgImg = await tryExtractEmbeddedJpeg(buffer);
    if (jpgImg) return jpgImg;
    throw new Error(
      `${ext.toUpperCase()} ফাইলটির ভেতরে প্রিভিউ ছবি পাওয়া যায়নি। দয়া করে সফটওয়্যার থেকে PNG/JPG/PDF এক্সপোর্ট করে আপলোড করুন।`
    );
  }

  // Camera RAW formats (CR2, CR3, NEF, ARW, DNG, ORF, RW2, RAW)
  if (RAW_EXTENSIONS.has(ext)) {
    const rawPreview = await tryExtractEmbeddedJpeg(buffer);
    if (rawPreview) return rawPreview;
    try {
      // Some DNG / RAW files are TIFF-structured
      return await decodeTiff(buffer);
    } catch {
      throw new Error(
        `${ext.toUpperCase()} RAW ফাইল থেকে প্রিভিউ ছবি বের করা যায়নি। JPG/PNG/DNG-তে এক্সপোর্ট করে চেষ্টা করুন।`
      );
    }
  }

  // Final fallback for EPS / XCF / JXL or unknown extensions: try embedded JPEG or PDF
  const fallbackJpg = await tryExtractEmbeddedJpeg(buffer);
  if (fallbackJpg) return fallbackJpg;

  if (ext === 'eps') {
    try {
      return await decodePdfOrAi(file);
    } catch {
      // ignore
    }
  }

  const label = ext ? ext.toUpperCase() : 'ফাইল';
  throw new Error(
    `এই ${label} ফাইলটি ব্রাউজারে সরাসরি খোলা যায়নি (যদি এটি প্রোপ্রাইটারি ফাইল হয়, তবে PNG/JPG/PDF হিসেবে এক্সপোর্ট করে আপলোড করুন)।`
  );
}
