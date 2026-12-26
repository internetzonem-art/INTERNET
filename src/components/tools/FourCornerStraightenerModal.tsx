import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, RotateCw, Sparkles, X } from 'lucide-react';
import { loadImageFromDataUrl } from '../../lib/clientTools';

interface Point {
  x: number; // normalized 0..1 relative to working canvas
  y: number;
}

type Quad = [Point, Point, Point, Point]; // [TL, TR, BR, BL]

const DEFAULT_QUAD: Quad = [
  { x: 0.04, y: 0.04 },
  { x: 0.96, y: 0.04 },
  { x: 0.96, y: 0.96 },
  { x: 0.04, y: 0.96 },
];

function cloneQuad(q: Quad): Quad {
  return [
    { x: q[0].x, y: q[0].y },
    { x: q[1].x, y: q[1].y },
    { x: q[2].x, y: q[2].y },
    { x: q[3].x, y: q[3].y },
  ];
}

function clamp01(v: number): number {
  return Math.max(0.002, Math.min(0.998, v));
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Solves 8x8 linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

/**
 * Computes projective homography H mapping destination rectangle coordinates
 * (0,0)-(dstW,0)-(dstW,dstH)-(0,dstH) back to source pixel coordinates.
 */
function computeHomography(
  src: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }],
  dstW: number,
  dstH: number
): number[] | null {
  const dst = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const dx = dst[i].x;
    const dy = dst[i].y;
    const sx = src[i].x;
    const sy = src[i].y;
    A.push([dx, dy, 1, 0, 0, 0, -dx * sx, -dy * sx]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -dx * sy, -dy * sy]);
    b.push(sy);
  }

  return solveLinearSystem(A, b);
}

/**
 * Applies bilinear perspective warp from source canvas using the 4 normalized corners.
 */
function warpDocumentCanvas(srcCanvas: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  const p0 = { x: quad[0].x * sw, y: quad[0].y * sh };
  const p1 = { x: quad[1].x * sw, y: quad[1].y * sh };
  const p2 = { x: quad[2].x * sw, y: quad[2].y * sh };
  const p3 = { x: quad[3].x * sw, y: quad[3].y * sh };

  const topW = dist(p0, p1);
  const botW = dist(p3, p2);
  const leftH = dist(p0, p3);
  const rightH = dist(p1, p2);

  let outW = Math.max(120, Math.round(Math.max(topW, botW)));
  let outH = Math.max(120, Math.round(Math.max(leftH, rightH)));

  // Cap longest edge at 2200px so output is sharp for A4 printing yet fast in browser
  const maxDim = 2200;
  if (Math.max(outW, outH) > maxDim) {
    const s = maxDim / Math.max(outW, outH);
    outW = Math.max(120, Math.round(outW * s));
    outH = Math.max(120, Math.round(outH * s));
  }

  const H = computeHomography([p0, p1, p2, p3], outW - 1, outH - 1);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const octx = outCanvas.getContext('2d');
  if (!octx || !H) return srcCanvas;

  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return srcCanvas;

  const srcData = sctx.getImageData(0, 0, sw, sh).data;
  const dstImg = octx.createImageData(outW, outH);
  const dstData = dstImg.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7] = H;
  const maxSX = sw - 1;
  const maxSY = sh - 1;

  for (let y = 0; y < outH; y++) {
    const rowNumX = h1 * y + h2;
    const rowNumY = h4 * y + h5;
    const rowDen = h7 * y + 1;
    let dstIdx = y * outW * 4;

    for (let x = 0; x < outW; x++) {
      const denom = h6 * x + rowDen;
      const sx = (h0 * x + rowNumX) / denom;
      const sy = (h3 * x + rowNumY) / denom;

      if (sx < 0 || sy < 0 || sx > maxSX || sy > maxSY) {
        dstData[dstIdx++] = 255;
        dstData[dstIdx++] = 255;
        dstData[dstIdx++] = 255;
        dstData[dstIdx++] = 255;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 < maxSX ? x0 + 1 : x0;
      const y1 = y0 < maxSY ? y0 + 1 : y0;
      const fx = sx - x0;
      const fy = sy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      dstData[dstIdx++] = Math.round(srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11);
      dstData[dstIdx++] = Math.round(srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11);
      dstData[dstIdx++] = Math.round(srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11);
      dstData[dstIdx++] = 255;
    }
  }

  octx.putImageData(dstImg, 0, 0);
  return outCanvas;
}

/**
 * Lightweight client-side paper quadrilateral auto-detector.
 * Estimates background brightness from outer borders, isolates the largest bright document
 * blob, and picks its 4 extreme corners [TL, TR, BR, BL].
 */
function autoDetectDocumentQuad(srcCanvas: HTMLCanvasElement): Quad {
  const maxS = 280;
  const scale = Math.min(1, maxS / Math.max(srcCanvas.width, srcCanvas.height));
  const w = Math.max(40, Math.round(srcCanvas.width * scale));
  const h = Math.max(40, Math.round(srcCanvas.height * scale));

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  if (!ctx) return cloneQuad(DEFAULT_QUAD);
  ctx.drawImage(srcCanvas, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Grayscale array
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  // Average border luminance vs interior luminance
  let borderSum = 0;
  let borderCnt = 0;
  const bPad = Math.max(2, Math.floor(Math.min(w, h) * 0.03));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < bPad || x >= w - bPad || y < bPad || y >= h - bPad) {
        borderSum += gray[y * w + x];
        borderCnt++;
      }
    }
  }
  const borderAvg = borderCnt > 0 ? borderSum / borderCnt : 128;

  let centerSum = 0;
  let centerCnt = 0;
  for (let y = Math.floor(h * 0.25); y < Math.floor(h * 0.75); y++) {
    for (let x = Math.floor(w * 0.25); x < Math.floor(w * 0.75); x++) {
      centerSum += gray[y * w + x];
      centerCnt++;
    }
  }
  const centerAvg = centerCnt > 0 ? centerSum / centerCnt : 160;

  // Compute foreground mask (paper brighter than background OR strong edge density)
  const mask = new Uint8Array(w * h);
  const threshold = (borderAvg + centerAvg) * 0.52;
  const brightPaper = centerAvg - borderAvg > 16;

  if (brightPaper) {
    for (let i = 0; i < w * h; i++) {
      if (gray[i] > threshold) mask[i] = 1;
    }
  } else {
    // Fallback: Sobel edge magnitude threshold
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const gx =
          -gray[(y - 1) * w + (x - 1)] +
          gray[(y - 1) * w + (x + 1)] -
          2 * gray[y * w + (x - 1)] +
          2 * gray[y * w + (x + 1)] -
          gray[(y + 1) * w + (x - 1)] +
          gray[(y + 1) * w + (x + 1)];
        const gy =
          -gray[(y - 1) * w + (x - 1)] -
          2 * gray[(y - 1) * w + x] -
          gray[(y - 1) * w + (x + 1)] +
          gray[(y + 1) * w + (x - 1)] +
          2 * gray[(y + 1) * w + x] +
          gray[(y + 1) * w + (x + 1)];
        if (Math.hypot(gx, gy) > 65) mask[y * w + x] = 1;
      }
    }
  }

  // Keep points that have enough neighbors (suppress isolated noise dots)
  let tl = { x: w, y: h, s: Infinity };
  let tr = { x: 0, y: h, s: -Infinity };
  let br = { x: 0, y: 0, s: -Infinity };
  let bl = { x: w, y: 0, s: Infinity };
  let found = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      // Require 3+ neighbors in 3x3
      const neigh =
        mask[idx - 1] +
        mask[idx + 1] +
        mask[idx - w] +
        mask[idx + w] +
        mask[idx - w - 1] +
        mask[idx + w + 1];
      if (neigh < 3) continue;

      found++;
      const sum = x + y;
      const diff = x - y;
      if (sum < tl.s) tl = { x, y, s: sum };
      if (diff > tr.s) tr = { x, y, s: diff };
      if (sum > br.s) br = { x, y, s: sum };
      if (diff < bl.s) bl = { x, y, s: diff };
    }
  }

  if (found < w * h * 0.08) return cloneQuad(DEFAULT_QUAD);

  const areaRatio =
    (Math.abs(tr.x - tl.x) + Math.abs(br.x - bl.x)) *
    0.5 *
    ((Math.abs(bl.y - tl.y) + Math.abs(br.y - tr.y)) * 0.5) /
    (w * h);

  if (areaRatio < 0.14) return cloneQuad(DEFAULT_QUAD);

  return [
    { x: clamp01(tl.x / w), y: clamp01(tl.y / h) },
    { x: clamp01(tr.x / w), y: clamp01(tr.y / h) },
    { x: clamp01(br.x / w), y: clamp01(br.y / h) },
    { x: clamp01(bl.x / w), y: clamp01(bl.y / h) },
  ];
}

function rotateCanvas90(src: HTMLCanvasElement, dir: 'left' | 'right'): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.height;
  out.height = src.width;
  const ctx = out.getContext('2d');
  if (!ctx) return src;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(dir === 'right' ? Math.PI / 2 : -Math.PI / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return out;
}

function rotateQuad90(quad: Quad, dir: 'left' | 'right'): Quad {
  if (dir === 'right') {
    // Old BL becomes new TL, etc.
    const mapped = quad.map((p) => ({ x: 1 - p.y, y: p.x }));
    return [mapped[3], mapped[0], mapped[1], mapped[2]];
  }
  // Rotate left (CCW): old TR becomes new TL
  const mapped = quad.map((p) => ({ x: p.y, y: 1 - p.x }));
  return [mapped[1], mapped[2], mapped[3], mapped[0]];
}

interface FourCornerStraightenerModalProps {
  image: HTMLImageElement;
  onCancel: () => void;
  onApply: (straightened: HTMLImageElement) => void;
}

export function FourCornerStraightenerModal({
  image,
  onCancel,
  onApply,
}: FourCornerStraightenerModalProps) {
  const [workCanvas, setWorkCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [quad, setQuad] = useState<Quad>(() => cloneQuad(DEFAULT_QUAD));
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Initialize working canvas from uploaded image
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image, 0, 0);
    setWorkCanvas(c);
    setPreviewUrl(c.toDataURL('image/jpeg', 0.9));
    setQuad(autoDetectDocumentQuad(c));
  }, [image]);

  const handleRotate = (dir: 'left' | 'right') => {
    if (!workCanvas) return;
    const rotated = rotateCanvas90(workCanvas, dir);
    setWorkCanvas(rotated);
    setPreviewUrl(rotated.toDataURL('image/jpeg', 0.9));
    setQuad((prev) => rotateQuad90(prev, dir));
  };

  const handleAutoDetect = () => {
    if (!workCanvas) return;
    setQuad(autoDetectDocumentQuad(workCanvas));
  };

  const handleReset = () => {
    setQuad(cloneQuad(DEFAULT_QUAD));
  };

  const updatePointFromEvent = useCallback(
    (idx: number, clientX: number, clientY: number) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width <= 0 || box.height <= 0) return;
      const nx = clamp01((clientX - box.left) / box.width);
      const ny = clamp01((clientY - box.top) / box.height);
      setQuad((prev) => {
        const next = cloneQuad(prev);
        next[idx] = { x: nx, y: ny };
        return next;
      });
    },
    []
  );

  const handleStraighten = async () => {
    if (!workCanvas) return;
    setProcessing(true);
    try {
      // Yield a frame so spinner renders smoothly
      await new Promise((r) => window.setTimeout(r, 20));
      const warped = warpDocumentCanvas(workCanvas, quad);
      const outImg = await loadImageFromDataUrl(warped.toDataURL('image/jpeg', 0.95));
      onApply(outImg);
    } finally {
      setProcessing(false);
    }
  };

  const polygonPoints = quad.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-slate-900">4-Corner Straighten</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              চারটি সবুজ পয়েন্ট ডকুমেন্টের আসল ৪ কোণে বসান। লম্বা/চওড়া যেকোনো ডকুমেন্ট স্ক্রিনের মধ্যেই ফিট থাকবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="p-1.5 text-slate-500 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Image Stage */}
        <div className="flex-1 overflow-auto bg-slate-100/80 p-4 sm:p-6 flex items-center justify-center min-h-[300px]">
          {previewUrl && workCanvas ? (
            <div
              ref={containerRef}
              className="relative select-none touch-none shadow-lg bg-slate-900"
              style={{
                maxWidth: '100%',
                maxHeight: '62vh',
                aspectRatio: `${workCanvas.width} / ${workCanvas.height}`,
                height: workCanvas.height >= workCanvas.width ? '60vh' : 'auto',
                width: workCanvas.width > workCanvas.height ? 'min(100%, 720px)' : 'auto',
              }}
            >
              <img
                src={previewUrl}
                alt="Document preview"
                draggable={false}
                className="w-full h-full block object-fill pointer-events-none select-none"
              />

              {/* Darkened outer mask + crisp green-green quad border */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <mask id="iz-doc-mask">
                    <rect x="0" y="0" width="100" height="100" fill="white" />
                    <polygon points={polygonPoints} fill="black" />
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="100"
                  height="100"
                  fill="rgba(15, 23, 42, 0.35)"
                  mask="url(#iz-doc-mask)"
                />
                <polygon
                  points={polygonPoints}
                  fill="rgba(132, 204, 22, 0.08)"
                  stroke="#22c55e"
                  strokeWidth="0.7"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* 4 Draggable Green Corner Handles */}
              {quad.map((pt, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Corner ${idx + 1}`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingIdx(idx);
                    updatePointFromEvent(idx, e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (draggingIdx !== idx) return;
                    e.preventDefault();
                    updatePointFromEvent(idx, e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (draggingIdx === idx) {
                      try {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      setDraggingIdx(null);
                    }
                  }}
                  onPointerCancel={() => setDraggingIdx(null)}
                  className="absolute w-7 h-7 sm:w-6 sm:h-6 -ml-3.5 -mt-3.5 sm:-ml-3 sm:-mt-3 rounded-full bg-white border-[4px] border-green-500 shadow-md cursor-grab active:cursor-grabbing hover:scale-110 transition-transform focus:outline-none focus:ring-2 focus:ring-green-500"
                  style={{
                    left: `${pt.x * 100}%`,
                    top: `${pt.y * 100}%`,
                  }}
                />
              ))}
            </div>
          ) : (
            <Loader2 className="w-6 h-6 animate-spin text-green-700" />
          )}
        </div>

        {/* Bottom Action Bar (matches reference layout) */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={processing}
            onClick={handleAutoDetect}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-violet-600 hover:bg-violet-700 text-white shadow-sm disabled:opacity-60 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto Detect
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => handleRotate('left')}
            title="Rotate Left 90°"
            aria-label="Rotate Left"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 disabled:opacity-60 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => handleRotate('right')}
            title="Rotate Right 90°"
            aria-label="Rotate Right"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 disabled:opacity-60 transition-colors"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={handleReset}
            className="px-3.5 py-2 text-xs font-bold rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 disabled:opacity-60 transition-colors"
          >
            Reset Corners
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-bold rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-60 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => void handleStraighten()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-green-600 hover:bg-green-700 text-white shadow-sm disabled:opacity-60 transition-colors"
          >
            {processing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Straighten & Ready
          </button>
        </div>
      </div>
    </div>
  );
}
