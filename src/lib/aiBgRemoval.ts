export type BgModelQuality = 'isnet_quint8' | 'isnet_fp16';

export interface BgRemovalProgress {
  stage: 'loading' | 'processing' | 'done';
  percent: number;
  label: string;
}

/**
 * 100% Free, client-side AI background removal powered by @imgly/background-removal.
 * No API key, no paid tier, and zero server uploads — runs directly in the browser.
 */
export async function removePhotoBackgroundAI(
  source: File | Blob | string,
  options: {
    model?: BgModelQuality;
    onProgress?: (p: BgRemovalProgress) => void;
  } = {}
): Promise<Blob> {
  const { model = 'isnet_quint8', onProgress } = options;

  onProgress?.({
    stage: 'loading',
    percent: 5,
    label: 'AI মডেল প্রস্তুত হচ্ছে (প্রথমবার একটু সময় লাগবে)...',
  });

  const { removeBackground } = await import('@imgly/background-removal');

  const blob = await removeBackground(source, {
    publicPath: 'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/',
    model,
    proxyToWorker: false,
    output: {
      format: 'image/png',
      quality: 0.95,
    },
    progress: (key: string, current: number, total: number) => {
      const ratio = total > 0 ? Math.min(1, current / total) : 0;
      const pct = Math.max(5, Math.min(99, Math.round(ratio * 100)));
      if (key.includes('fetch')) {
        onProgress?.({
          stage: 'loading',
          percent: pct,
          label: `AI মডেল ডাউনলোড হচ্ছে (${pct}%)...`,
        });
      } else {
        onProgress?.({
          stage: 'processing',
          percent: pct,
          label: `ব্যাকগ্রাউন্ড রিমুভ হচ্ছে (${pct}%)...`,
        });
      }
    },
  });

  onProgress?.({
    stage: 'done',
    percent: 100,
    label: 'ব্যাকগ্রাউন্ড রিমুভ সম্পন্ন!',
  });

  return blob;
}

/**
 * Composite a transparent PNG cutout onto a solid color (or keep transparent if bgColor === 'transparent').
 */
export function renderCutoutToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  opts: {
    bgColor: string;
    brightness?: number;
    contrast?: number;
    maxWidth?: number;
  }
): void {
  const { bgColor, brightness = 100, contrast = 100, maxWidth = 1400 } = opts;
  const scale = Math.min(1, maxWidth / img.width);
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

/**
 * Fast offline fallback: flood-erase pixels similar to a sampled background RGB color from edges/click point.
 */
export function eraseColorFromCanvas(
  sourceImg: HTMLImageElement,
  targetRgb: [number, number, number],
  tolerance: number
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const maxW = 1200;
    const scale = Math.min(1, maxW / sourceImg.width);
    canvas.width = Math.round(sourceImg.width * scale);
    canvas.height = Math.round(sourceImg.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }
    ctx.drawImage(sourceImg, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const [tr, tg, tb] = targetRgb;
    const tolSq = tolerance * tolerance * 3;

    for (let i = 0; i < d.length; i += 4) {
      const dr = d[i] - tr;
      const dg = d[i + 1] - tg;
      const db = d[i + 2] - tb;
      const distSq = dr * dr + dg * dg + db * db;
      if (distSq <= tolSq) {
        d[i + 3] = 0;
      } else if (distSq <= tolSq * 1.45) {
        // Soft edge feather
        const ratio = (distSq - tolSq) / (tolSq * 0.45);
        d[i + 3] = Math.min(d[i + 3], Math.round(ratio * 255));
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const outImg = new Image();
    outImg.onload = () => resolve(outImg);
    outImg.onerror = () => reject(new Error('ইমেজ তৈরি ব্যর্থ।'));
    outImg.src = canvas.toDataURL('image/png');
  });
}

export function blobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('আউটপুট ছবি পড়া যায়নি।'));
    };
    img.src = url;
  });
}
