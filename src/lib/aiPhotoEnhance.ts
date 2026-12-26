export type EnhanceMode = 'auto-hd' | 'portrait' | 'sharpen' | 'document';

export interface EnhanceOptions {
  mode?: EnhanceMode;
  strength?: number; // 0..100
}

/**
 * 100% Free, client-side smart photo enhancement engine (zero API key, zero server upload).
 * Combines:
 *  - Auto white/black point histogram levels stretch (per-luminance so colors stay natural)
 *  - Shadow lift & highlight protection gamma curve
 *  - Adaptive vibrance (gentle boost for skin-tone safe clarity)
 *  - Optional light edge-preserving noise smoothing (for compressed WhatsApp/mobile photos)
 *  - Multi-channel Unsharp Mask for crisp eye, hair & text sharpness
 */
export function enhancePhotoClientSide(
  sourceImg: HTMLImageElement,
  options: EnhanceOptions = {}
): Promise<HTMLImageElement> {
  const { mode = 'auto-hd', strength = 75 } = options;
  const amt = Math.max(0, Math.min(1, strength / 100));

  return new Promise((resolve, reject) => {
    try {
      const maxDim = 2200;
      const scale = Math.min(1, maxDim / Math.max(sourceImg.width, sourceImg.height));
      const w = Math.max(1, Math.round(sourceImg.width * scale));
      const h = Math.max(1, Math.round(sourceImg.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }

      ctx.drawImage(sourceImg, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const orig = imgData.data;
      const len = orig.length;

      // 1. Build luminance histogram to compute safe auto-levels bounds (0.5% - 99.5%)
      const hist = new Uint32Array(256);
      const pixelCount = w * h;
      for (let i = 0; i < len; i += 4) {
        if (orig[i + 3] < 20) continue;
        const lum = Math.min(255, Math.round(0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2]));
        hist[lum]++;
      }

      const clipLow = Math.floor(pixelCount * (mode === 'document' ? 0.015 : 0.006));
      const clipHigh = Math.floor(pixelCount * (mode === 'document' ? 0.96 : 0.992));

      let sum = 0;
      let lowBound = 0;
      for (let i = 0; i < 256; i++) {
        sum += hist[i];
        if (sum >= clipLow) {
          lowBound = i;
          break;
        }
      }
      sum = 0;
      let highBound = 255;
      for (let i = 0; i < 256; i++) {
        sum += hist[i];
        if (sum >= clipHigh) {
          highBound = i;
          break;
        }
      }

      // Guard against tiny dynamic range or flat solid images
      const rawRange = Math.max(40, highBound - lowBound);
      const stretchPower =
        mode === 'document' ? 0.9 * amt : mode === 'sharpen' ? 0.35 * amt : 0.65 * amt;
      const effectiveLow = lowBound * stretchPower;
      const effectiveHigh = 255 - (255 - highBound) * stretchPower;
      const effectiveRange = Math.max(40, effectiveHigh - effectiveLow);

      // Compute average luminance to adapt shadow brightening safely
      let lumSum = 0;
      for (let i = 0; i < 256; i++) lumSum += i * hist[i];
      const avgLum = lumSum / Math.max(1, pixelCount);
      const needsLift = avgLum < 128 ? ((128 - avgLum) / 128) * 0.24 * amt : 0;

      const gamma =
        mode === 'portrait'
          ? 1 - (0.14 * amt + needsLift)
          : mode === 'document'
          ? 1 - 0.08 * amt
          : 1 - (0.09 * amt + needsLift);

      const vibrance =
        mode === 'portrait'
          ? 0.22 * amt
          : mode === 'document'
          ? -0.25 * amt
          : mode === 'sharpen'
          ? 0.1 * amt
          : 0.18 * amt;

      const contrastGain =
        mode === 'document'
          ? 1 + 0.42 * amt
          : mode === 'sharpen'
          ? 1 + 0.14 * amt
          : 1 + 0.1 * amt;

      // Precompute tone LUT for fast execution
      const toneLut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) {
        let norm = (v - effectiveLow) / effectiveRange;
        norm = Math.max(0, Math.min(1, norm));
        // Gamma shadow recovery
        norm = Math.pow(norm, Math.max(0.62, Math.min(1.3, gamma)));
        // Gentle S-curve contrast around mid-gray
        norm = 0.5 + (norm - 0.5) * contrastGain;
        toneLut[v] = Math.max(0, Math.min(255, Math.round(norm * 255)));
      }

      // 2. Apply levels + tone + adaptive vibrance into working buffer
      const buf = new Uint8ClampedArray(len);
      for (let i = 0; i < len; i += 4) {
        const a = orig[i + 3];
        if (a === 0) {
          buf[i + 3] = 0;
          continue;
        }
        let r = toneLut[orig[i]];
        let g = toneLut[orig[i + 1]];
        let b = toneLut[orig[i + 2]];

        // Adaptive white balance nudge for strongly tinted indoor photos (mild & safe)
        if (mode === 'auto-hd' || mode === 'portrait') {
          const avg = (r + g + b) / 3;
          // Mild warm skin preservation
          if (mode === 'portrait') {
            r = Math.min(255, r + 4 * amt);
            g = Math.min(255, g + 1.5 * amt);
          }
          // Adaptive vibrance
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
          const vBoost = vibrance * (1 - sat * 0.7);
          r = avg + (r - avg) * (1 + vBoost);
          g = avg + (g - avg) * (1 + vBoost);
          b = avg + (b - avg) * (1 + vBoost);
        } else if (mode === 'document') {
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;
          const lift = gray > 195 ? Math.min(255, gray + 28 * amt) : gray < 95 ? Math.max(0, gray - 18 * amt) : gray;
          r = r + (lift - r) * 0.7;
          g = g + (lift - g) * 0.7;
          b = b + (lift - b) * 0.7;
        }

        buf[i] = Math.max(0, Math.min(255, Math.round(r)));
        buf[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
        buf[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
        buf[i + 3] = a;
      }

      // 3. Light edge-preserving denoise (fast 3x3 thresholded blend) for grainy portraits
      const smoothed = new Uint8ClampedArray(buf);
      if (mode === 'portrait' || mode === 'auto-hd') {
        const threshold = mode === 'portrait' ? 24 : 18;
        const blend = (mode === 'portrait' ? 0.45 : 0.25) * amt;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = (y * w + x) * 4;
            if (buf[idx + 3] < 20) continue;
            const cr = buf[idx];
            const cg = buf[idx + 1];
            const cb = buf[idx + 2];
            let sr = 0;
            let sg = 0;
            let sb = 0;
            let weight = 0;

            const neighbors = [idx - 4, idx + 4, idx - w * 4, idx + w * 4];
            for (let n = 0; n < 4; n++) {
              const ni = neighbors[n];
              const diff =
                Math.abs(buf[ni] - cr) +
                Math.abs(buf[ni + 1] - cg) +
                Math.abs(buf[ni + 2] - cb);
              if (diff < threshold * 3) {
                sr += buf[ni];
                sg += buf[ni + 1];
                sb += buf[ni + 2];
                weight++;
              }
            }
            if (weight > 0) {
              smoothed[idx] = Math.round(cr * (1 - blend) + (sr / weight) * blend);
              smoothed[idx + 1] = Math.round(cg * (1 - blend) + (sg / weight) * blend);
              smoothed[idx + 2] = Math.round(cb * (1 - blend) + (sb / weight) * blend);
            }
          }
        }
      }

      // 4. Unsharp mask sharpening for crisp eyes, hair & printed text
      const sharpStrength =
        mode === 'sharpen'
          ? 0.95 * amt
          : mode === 'document'
          ? 0.85 * amt
          : mode === 'portrait'
          ? 0.42 * amt
          : 0.58 * amt;

      const out = imgData.data;
      if (sharpStrength > 0.02) {
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = (y * w + x) * 4;
            out[idx + 3] = smoothed[idx + 3];
            if (smoothed[idx + 3] < 10) continue;

            for (let c = 0; c < 3; c++) {
              const center = smoothed[idx + c];
              const avgN =
                (smoothed[idx - 4 + c] +
                  smoothed[idx + 4 + c] +
                  smoothed[idx - w * 4 + c] +
                  smoothed[idx + w * 4 + c]) *
                0.25;
              const detail = center - avgN;
              // Threshold small noise spikes so smooth skin stays clean
              const gated = Math.abs(detail) > 2.5 ? detail : 0;
              out[idx + c] = Math.max(0, Math.min(255, Math.round(center + gated * sharpStrength)));
            }
          }
        }
        // Keep border rows clean
        for (let x = 0; x < w; x++) {
          const top = x * 4;
          const bot = ((h - 1) * w + x) * 4;
          for (let c = 0; c < 4; c++) {
            out[top + c] = smoothed[top + c];
            out[bot + c] = smoothed[bot + c];
          }
        }
        for (let y = 0; y < h; y++) {
          const lft = y * w * 4;
          const rgt = (y * w + (w - 1)) * 4;
          for (let c = 0; c < 4; c++) {
            out[lft + c] = smoothed[lft + c];
            out[rgt + c] = smoothed[rgt + c];
          }
        }
      } else {
        out.set(smoothed);
      }

      ctx.putImageData(imgData, 0, 0);

      const resImg = new Image();
      resImg.onload = () => resolve(resImg);
      resImg.onerror = () => reject(new Error('এনহ্যান্সড ছবি তৈরি ব্যর্থ।'));
      resImg.src = canvas.toDataURL('image/png');
    } catch (err) {
      reject(err instanceof Error ? err : new Error('ফটো এনহ্যান্স ব্যর্থ।'));
    }
  });
}
