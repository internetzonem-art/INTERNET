import { APP_LOGO_PATH, CONTACT_PHONE } from './firebase';

let cachedLogo: HTMLImageElement | null = null;
let loadingPromise: Promise<HTMLImageElement | null> | null = null;

/**
 * Load and cache the shop logo (/assets/aistudio/...) once for fast canvas watermarking.
 */
export function loadShopLogo(): Promise<HTMLImageElement | null> {
  if (cachedLogo && cachedLogo.complete && cachedLogo.naturalWidth > 0) {
    return Promise.resolve(cachedLogo);
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedLogo = img;
      resolve(img);
    };
    img.onerror = () => {
      loadingPromise = null;
      resolve(null);
    };
    img.src = APP_LOGO_PATH;
  });

  return loadingPromise;
}

/**
 * Stamp the Internetzone shop logo watermark directly onto a canvas (center badge + diagonal repeating tiles).
 * Call this on previews AND any export performed while the user does NOT have an active subscription ID.
 */
export async function applyShopLogoWatermark(
  canvas: HTMLCanvasElement,
  options: { opacity?: number } = {}
): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return;

  const logo = await loadShopLogo();
  const w = canvas.width;
  const h = canvas.height;
  const minDim = Math.min(w, h);
  const baseOpacity = options.opacity ?? 0.34;

  ctx.save();

  // 1. Diagonal repeating shop logo + contact text pattern
  const tileSize = Math.max(120, Math.round(minDim * 0.34));
  const stepX = Math.round(tileSize * 1.45);
  const stepY = Math.round(tileSize * 1.25);

  ctx.translate(w / 2, h / 2);
  ctx.rotate((-24 * Math.PI) / 180);

  const diag = Math.ceil(Math.sqrt(w * w + h * h));
  ctx.font = `700 ${Math.max(12, Math.round(tileSize * 0.13))}px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  for (let y = -diag; y <= diag; y += stepY) {
    for (let x = -diag; x <= diag; x += stepX) {
      if (logo) {
        const lw = Math.round(tileSize * 0.56);
        const lh = Math.round(lw * (logo.naturalHeight / Math.max(1, logo.naturalWidth)));
        ctx.globalAlpha = baseOpacity * 0.58;
        ctx.drawImage(logo, x - lw / 2, y - lh / 2, lw, lh);
        ctx.globalAlpha = baseOpacity * 0.72;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`Internetzone · ${CONTACT_PHONE}`, x, y + lh / 2 + 4);
      } else {
        ctx.globalAlpha = baseOpacity * 0.75;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`INTERNETZONE · ${CONTACT_PHONE}`, x, y);
      }
    }
  }

  ctx.restore();

  // 2. Prominent centered shop logo watermark stamp
  ctx.save();
  if (logo) {
    const centerSize = Math.max(88, Math.round(minDim * 0.42));
    const cw = centerSize;
    const ch = Math.round(centerSize * (logo.naturalHeight / Math.max(1, logo.naturalWidth)));
    ctx.globalAlpha = Math.min(0.55, baseOpacity + 0.14);
    ctx.drawImage(logo, (w - cw) / 2, (h - ch) / 2, cw, ch);
  }
  ctx.restore();
}

/**
 * Draw any HTMLImageElement or HTMLCanvasElement into a fresh canvas stamped with the shop logo watermark.
 */
export async function createWatermarkedCanvasFromSource(
  source: HTMLImageElement | HTMLCanvasElement,
  bgColor?: string
): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = source instanceof HTMLImageElement ? source.width : source.width;
  c.height = source instanceof HTMLImageElement ? source.height : source.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (bgColor && bgColor !== 'transparent') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(source, 0, 0);
  }
  await applyShopLogoWatermark(c, { opacity: 0.38 });
  return c;
}
