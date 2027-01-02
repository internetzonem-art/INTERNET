import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Crop,
  Download,
  FilePlus2,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  downloadBlob,
  formatBytes,
  imagesToPdfBlob,
  loadImageFromDataUrl,
  loadImageFromFile,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import {
  exportCanvasWithSettings,
  generateFaviconsZip,
  KB_PRESETS,
} from '../../lib/imageToolsEngine';
import { applyShopLogoWatermark } from '../../lib/watermark';
import { WatermarkOverlay } from '../WatermarkOverlay';

interface SharedSubToolProps {
  isUnlocked: boolean;
  onRequirePro: (fn: () => void | Promise<void>) => void;
  onTrack: (label: string, count?: number) => void;
}

/* ──────────────── 1. Visual Interactive Crop Tool ──────────────── */
const CROP_RATIOS: { id: string; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'ফ্রি', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: 'passport', label: 'পাসপোর্ট (3.5:4.5)', ratio: 3.5 / 4.5 },
  { id: 'pan', label: 'PAN (3.5:2.5)', ratio: 3.5 / 2.5 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: 'a4', label: 'A4', ratio: 210 / 297 },
];

export function VisualCropSubTool({
  img,
  onReplaceImage,
  onCommitCrop,
  isUnlocked,
  onRequirePro,
  onTrack,
}: SharedSubToolProps & {
  img: HTMLImageElement | null;
  onReplaceImage: (img: HTMLImageElement, name: string) => void;
  onCommitCrop: (cropped: HTMLImageElement) => void;
}) {
  const [ratioKey, setRatioKey] = useState<string>('free');
  const [rect, setRect] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [dragMode, setDragMode] = useState<'none' | 'move' | 'br'>('none');
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const [resultSize, setResultSize] = useState<number | null>(null);
  const startRef = useRef({ mx: 0, my: 0, rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRect({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
    setResultSize(null);
  }, [img]);

  const applyRatioPreset = (key: string) => {
    setRatioKey(key);
    const preset = CROP_RATIOS.find((r) => r.id === key);
    if (!preset?.ratio || !img) return;
    const imgAspect = img.width / img.height;
    const targetNormRatio = preset.ratio / imgAspect; // w/h in normalized coords
    let w = 0.82;
    let h = w / targetNormRatio;
    if (h > 0.86) {
      h = 0.86;
      w = h * targetNormRatio;
    }
    setRect({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  const getPointerNorm = (e: React.PointerEvent) => {
    const el = containerRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };

  const handlePointerDown = (mode: 'move' | 'br', e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = getPointerNorm(e);
    startRef.current = { mx: pt.x, my: pt.y, rect: { ...rect } };
    setDragMode(mode);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragMode === 'none') return;
    const pt = getPointerNorm(e);
    const dx = pt.x - startRef.current.mx;
    const dy = pt.y - startRef.current.my;
    const sr = startRef.current.rect;

    if (dragMode === 'move') {
      const nx = Math.max(0, Math.min(1 - sr.w, sr.x + dx));
      const ny = Math.max(0, Math.min(1 - sr.h, sr.y + dy));
      setRect({ ...sr, x: nx, y: ny });
    } else if (dragMode === 'br') {
      let nw = Math.max(0.08, Math.min(1 - sr.x, sr.w + dx));
      let nh = Math.max(0.08, Math.min(1 - sr.y, sr.h + dy));
      const preset = CROP_RATIOS.find((r) => r.id === ratioKey);
      if (preset?.ratio && img) {
        const imgAspect = img.width / img.height;
        const targetNorm = preset.ratio / imgAspect;
        nh = nw / targetNorm;
        if (sr.y + nh > 1) {
          nh = 1 - sr.y;
          nw = nh * targetNorm;
        }
      }
      setRect({ ...sr, w: Math.max(0.06, nw), h: Math.max(0.06, nh) });
    }
  };

  const handlePointerUp = () => setDragMode('none');

  const buildCroppedCanvas = (): HTMLCanvasElement | null => {
    if (!img) return null;
    const sx = Math.round(rect.x * img.width);
    const sy = Math.round(rect.y * img.height);
    const sw = Math.max(10, Math.round(rect.w * img.width));
    const sh = Math.max(10, Math.round(rect.h * img.height));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return c;
  };

  const handleDownload = async () => {
    const c = buildCroppedCanvas();
    if (!c) return;
    if (!isUnlocked) await applyShopLogoWatermark(c);
    const blob = await exportCanvasWithSettings(c, { format, quality: 0.94, dpi: 300 });
    setResultSize(blob.size);
    downloadBlob(blob, `internetzone-cropped.${format}`);
    onTrack('Image Crop', 1);
  };

  const handleApplyAndContinue = async () => {
    const c = buildCroppedCanvas();
    if (!c) return;
    const cropped = await loadImageFromDataUrl(c.toDataURL('image/png'));
    onCommitCrop(cropped);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-4 cursor-pointer hover:border-green-600">
          <Upload className="w-5 h-5 text-green-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">
            {img ? 'অন্য ছবি আপলোড করুন' : 'ছবি আপলোড করুন'}
          </span>
          <input
            type="file"
            accept={UNIVERSAL_IMAGE_ACCEPT}
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const loaded = await loadImageFromFile(f);
              onReplaceImage(loaded, f.name);
            }}
          />
        </label>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">ক্রপ অনুপাত (Aspect Ratio)</div>
          <div className="flex flex-wrap gap-1.5">
            {CROP_RATIOS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => applyRatioPreset(r.id)}
                className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border ${
                  ratioKey === r.id
                    ? 'bg-green-700 text-white border-green-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {img && (
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-mono tabular-nums">
            ক্রপ মাপ: {Math.round(rect.w * img.width)} × {Math.round(rect.h * img.height)} px
          </div>
        )}

        <div className="flex items-center gap-2">
          {(['jpg', 'png'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFormat(f)}
              className={`flex-1 py-1.5 text-xs font-bold uppercase rounded-lg border ${
                format === f
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={!img}
            onClick={() => onRequirePro(handleDownload)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300"
          >
            <Download className="w-4 h-4" />
            ক্রপ ডাউনলোড ({format.toUpperCase()})
          </button>
          <button
            type="button"
            disabled={!img}
            onClick={() => void handleApplyAndContinue()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100 rounded-lg disabled:opacity-50"
          >
            <Crop className="w-3.5 h-3.5" />
            ক্রপ সেভ করে অন্য টুলে এডিট করুন
          </button>
        </div>

        {resultSize !== null && (
          <div className="text-xs text-green-800 font-semibold text-center">
            ডাউনলোড সাইজ: {formatBytes(resultSize)}
          </div>
        )}
      </div>

      <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex items-center justify-center min-h-[380px]">
        {!img ? (
          <div className="text-sm text-slate-500 text-center">ক্রপ করার জন্য একটি ছবি আপলোড করুন</div>
        ) : (
          <div
            ref={containerRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative inline-block max-w-full select-none touch-none overflow-hidden border border-slate-300"
          >
            <img
              src={img.src}
              alt="Crop preview"
              draggable={false}
              className="block max-w-full max-h-[560px] object-contain"
            />
            <div
              onPointerDown={(e) => handlePointerDown('move', e)}
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)',
              }}
              className="absolute border-2 border-yellow-300 cursor-move"
            >
              <div
                onPointerDown={(e) => handlePointerDown('br', e)}
                className="absolute -right-2.5 -bottom-2.5 w-5 h-5 rounded-full bg-yellow-400 border-2 border-slate-900 cursor-nwse-resize"
                title="টেনে ছোট/বড় করুন"
              />
            </div>
            <WatermarkOverlay active={!isUnlocked} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ──────────────── 2. Join Multiple Images ──────────────── */
export function JoinImagesSubTool({ isUnlocked, onRequirePro, onTrack }: SharedSubToolProps) {
  const [items, setItems] = useState<{ id: string; name: string; img: HTMLImageElement }[]>([]);
  const [direction, setDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [gap, setGap] = useState(12);
  const [padding, setPadding] = useState(12);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    if (items.length === 0) {
      c.width = 900;
      c.height = 420;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 22px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('২ বা ততোধিক ছবি আপলোড করে একসাথে জোড়া লাগান', c.width / 2, c.height / 2);
      return;
    }

    if (direction === 'horizontal') {
      const targetH = Math.min(1200, Math.max(...items.map((i) => i.img.height)));
      const scaled = items.map((i) => ({
        img: i.img,
        w: Math.round((i.img.width / i.img.height) * targetH),
        h: targetH,
      }));
      const totalW = scaled.reduce((sum, s) => sum + s.w, 0) + gap * (scaled.length - 1) + padding * 2;
      const totalH = targetH + padding * 2;
      c.width = Math.max(10, totalW);
      c.height = Math.max(10, totalH);
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
      let x = padding;
      for (const s of scaled) {
        ctx.drawImage(s.img, x, padding, s.w, s.h);
        x += s.w + gap;
      }
    } else {
      const targetW = Math.min(1400, Math.max(...items.map((i) => i.img.width)));
      const scaled = items.map((i) => ({
        img: i.img,
        w: targetW,
        h: Math.round((i.img.height / i.img.width) * targetW),
      }));
      const totalW = targetW + padding * 2;
      const totalH = scaled.reduce((sum, s) => sum + s.h, 0) + gap * (scaled.length - 1) + padding * 2;
      c.width = Math.max(10, totalW);
      c.height = Math.max(10, totalH);
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
      let y = padding;
      for (const s of scaled) {
        ctx.drawImage(s.img, padding, y, s.w, s.h);
        y += s.h + gap;
      }
    }
  }, [items, direction, gap, padding, bgColor]);

  const handleAddFiles = async (files: FileList | null) => {
    if (!files) return;
    const loaded: { id: string; name: string; img: HTMLImageElement }[] = [];
    for (const f of Array.from(files)) {
      try {
        const img = await loadImageFromFile(f);
        loaded.push({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name: f.name, img });
      } catch {
        // skip unsupported/corrupt file
      }
    }
    setItems((prev) => [...prev, ...loaded]);
  };

  const move = (idx: number, delta: number) => {
    setItems((prev) => {
      const next = idx + delta;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const handleDownload = async () => {
    const c = canvasRef.current;
    if (!c || items.length === 0) return;
    const clone = document.createElement('canvas');
    clone.width = c.width;
    clone.height = c.height;
    clone.getContext('2d')?.drawImage(c, 0, 0);
    if (!isUnlocked) await applyShopLogoWatermark(clone);
    const blob = await exportCanvasWithSettings(clone, { format, quality: 0.93, dpi: 300 });
    downloadBlob(blob, `internetzone-joined-${items.length}-images.${format}`);
    onTrack('Join Multiple Images', items.length);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-4 cursor-pointer hover:border-green-600">
          <Plus className="w-5 h-5 text-green-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">একাধিক ছবি যোগ করুন</span>
          <input
            type="file"
            accept={UNIVERSAL_IMAGE_ACCEPT}
            multiple
            className="hidden"
            onChange={(e) => {
              void handleAddFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDirection('horizontal')}
            className={`py-2 text-xs font-bold rounded-lg border ${
              direction === 'horizontal' ? 'bg-green-700 text-white border-green-700' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            পাশাপাশি (↔)
          </button>
          <button
            type="button"
            onClick={() => setDirection('vertical')}
            className={`py-2 text-xs font-bold rounded-lg border ${
              direction === 'vertical' ? 'bg-green-700 text-white border-green-700' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            উপর-নিচ (↕)
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <div className="flex justify-between mb-1">
              <span>ছবির ফাঁকা জায়গা (Gap)</span>
              <span className="font-mono">{gap}px</span>
            </div>
            <input type="range" min={0} max={60} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="w-full accent-green-700" />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>চারপাশের প্যাডিং</span>
              <span className="font-mono">{padding}px</span>
            </div>
            <input type="range" min={0} max={60} value={padding} onChange={(e) => setPadding(Number(e.target.value))} className="w-full accent-green-700" />
          </div>
          <div className="flex items-center justify-between">
            <span>ব্যাকগ্রাউন্ড রঙ</span>
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-10 h-7 rounded cursor-pointer border border-slate-300" />
          </div>
        </div>

        {items.length > 0 && (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {items.map((it, idx) => (
              <div key={it.id} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs">
                <img src={it.img.src} alt="" className="w-8 h-8 object-cover rounded border" />
                <span className="flex-1 truncate">{it.name}</span>
                <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1 disabled:opacity-30"><ArrowLeft className="w-3 h-3" /></button>
                <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1} className="p-1 disabled:opacity-30"><ArrowRight className="w-3 h-3" /></button>
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="p-1 text-red-600"><Trash2 className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          {(['jpg', 'png'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFormat(f)} className={`flex-1 py-1.5 text-xs font-bold uppercase rounded-lg border ${format === f ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}>{f}</button>
          ))}
        </div>

        <button
          type="button"
          disabled={items.length === 0}
          onClick={() => onRequirePro(handleDownload)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300"
        >
          <Download className="w-4 h-4" />
          জোড়া ছবি ডাউনলোড
        </button>
      </div>

      <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex items-center justify-center overflow-auto">
        <canvas ref={canvasRef} className="max-w-full max-h-[580px] border border-slate-200 shadow-sm" />
        <WatermarkOverlay active={!isUnlocked} />
      </div>
    </div>
  );
}

/* ──────────────── 3. Merge Photo & Signature ──────────────── */
export function MergePhotoSigSubTool({ isUnlocked, onRequirePro, onTrack }: SharedSubToolProps) {
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [sig, setSig] = useState<HTMLImageElement | null>(null);
  const [widthPx, setWidthPx] = useState(400);
  const [photoH, setPhotoH] = useState(420);
  const [sigH, setSigH] = useState(140);
  const [divider, setDivider] = useState(true);
  const [targetKb, setTargetKb] = useState<number>(50);
  const [resultSize, setResultSize] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    c.width = widthPx;
    c.height = photoH + sigH;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    if (photo) {
      const scale = Math.max(widthPx / photo.width, photoH / photo.height);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, widthPx, photoH);
      ctx.clip();
      ctx.drawImage(photo, (widthPx - dw) / 2, (photoH - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 18px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('এখানে ফটো বসবে', widthPx / 2, photoH / 2);
    }

    if (divider) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, photoH);
      ctx.lineTo(widthPx, photoH);
      ctx.stroke();
    }

    if (sig) {
      const pad = 10;
      const availW = widthPx - pad * 2;
      const availH = sigH - pad * 2;
      const scale = Math.min(availW / sig.width, availH / sig.height);
      const dw = sig.width * scale;
      const dh = sig.height * scale;
      ctx.drawImage(sig, (widthPx - dw) / 2, photoH + (sigH - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 16px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('এখানে সিগনেচার বসবে', widthPx / 2, photoH + sigH / 2);
    }
  }, [photo, sig, widthPx, photoH, sigH, divider]);

  const handleDownload = async () => {
    const c = canvasRef.current;
    if (!c || (!photo && !sig)) return;
    const clone = document.createElement('canvas');
    clone.width = c.width;
    clone.height = c.height;
    clone.getContext('2d')?.drawImage(c, 0, 0);
    if (!isUnlocked) await applyShopLogoWatermark(clone);
    const blob = await exportCanvasWithSettings(clone, {
      format: 'jpg',
      targetKb,
      dpi: 300,
    });
    setResultSize(blob.size);
    downloadBlob(blob, `internetzone-photo-sig-${targetKb}kb.jpg`);
    onTrack('Merge Photo & Signature', 1);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-3 cursor-pointer hover:border-green-600 text-center">
            <Upload className="w-4 h-4 text-green-700 mb-1" />
            <span className="text-[11px] font-bold">{photo ? 'ফটো বদলান' : 'পাসপোর্ট ফটো'}</span>
            <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPhoto(await loadImageFromFile(f)); }} />
          </label>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-blue-300 bg-blue-50/40 rounded-xl p-3 cursor-pointer hover:border-blue-600 text-center">
            <Upload className="w-4 h-4 text-blue-700 mb-1" />
            <span className="text-[11px] font-bold">{sig ? 'সিগনেচার বদলান' : 'সিগনেচার দিন'}</span>
            <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setSig(await loadImageFromFile(f)); }} />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <label className="space-y-1">
            <span className="text-slate-600">চওড়া (px)</span>
            <input type="number" value={widthPx} min={120} max={1200} onChange={(e) => setWidthPx(Number(e.target.value) || 400)} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">ফটো H</span>
            <input type="number" value={photoH} min={120} max={1200} onChange={(e) => setPhotoH(Number(e.target.value) || 420)} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-600">সই H</span>
            <input type="number" value={sigH} min={50} max={600} onChange={(e) => setSigH(Number(e.target.value) || 140)} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono" />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={divider} onChange={(e) => setDivider(e.target.checked)} className="accent-green-700 w-4 h-4" />
          ফটো ও সিগনেচারের মাঝে দাগ দিন
        </label>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">টার্গেট KB লিমিট</div>
          <div className="flex flex-wrap gap-1">
            {[20, 30, 50, 100, 200].map((kb) => (
              <button key={kb} type="button" onClick={() => setTargetKb(kb)} className={`px-2 py-1 text-[11px] font-bold rounded border ${targetKb === kb ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                {kb} KB
              </button>
            ))}
          </div>
          <select value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value))} className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono">
            {KB_PRESETS.map((p) => (
              <option key={p.kb} value={p.kb}>{p.label}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={!photo && !sig}
          onClick={() => onRequirePro(handleDownload)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300"
        >
          <Download className="w-4 h-4" />
          মার্জ JPG ডাউনলোড ({targetKb} KB)
        </button>

        {resultSize !== null && (
          <div className="text-xs text-green-800 font-semibold text-center">
            ডাউনলোড সাইজ: {formatBytes(resultSize)}
          </div>
        )}
      </div>

      <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-center">
        <canvas ref={canvasRef} className="max-w-full max-h-[560px] border border-slate-300 shadow-sm" />
        <WatermarkOverlay active={!isUnlocked} />
      </div>
    </div>
  );
}

/* ──────────────── 4. Favicon Generator ──────────────── */
export function FaviconGeneratorSubTool({
  img,
  onReplaceImage,
  isUnlocked,
  onRequirePro,
  onTrack,
}: SharedSubToolProps & {
  img: HTMLImageElement | null;
  onReplaceImage: (img: HTMLImageElement, name: string) => void;
}) {
  const [roundPct, setRoundPct] = useState(18);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [transparentBg, setTransparentBg] = useState(true);
  const [copied, setCopied] = useState(false);

  const htmlSnippet = `<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180x180.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
<link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">`;

  const sizes = [16, 32, 48, 180, 192, 512];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-4 cursor-pointer hover:border-green-600">
          <Upload className="w-5 h-5 text-green-700 mb-1" />
          <span className="text-xs font-bold text-slate-900">
            {img ? 'লোগো / ছবি বদলান' : 'লোগো বা আইকন ছবি দিন'}
          </span>
          <input
            type="file"
            accept={UNIVERSAL_IMAGE_ACCEPT}
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onReplaceImage(await loadImageFromFile(f), f.name);
            }}
          />
        </label>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span>কোণা গোল (Radius)</span>
            <span className="font-mono">{roundPct}%</span>
          </div>
          <input type="range" min={0} max={50} value={roundPct} onChange={(e) => setRoundPct(Number(e.target.value))} className="w-full accent-green-700" />
        </div>

        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} className="accent-green-700 w-4 h-4" />
          স্বচ্ছ ব্যাকগ্রাউন্ড (Transparent PNG)
        </label>

        {!transparentBg && (
          <div className="flex items-center justify-between text-xs">
            <span>ব্যাকগ্রাউন্ড রঙ</span>
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-10 h-7 rounded border border-slate-300" />
          </div>
        )}

        <button
          type="button"
          disabled={!img}
          onClick={() =>
            onRequirePro(async () => {
              if (!img) return;
              await generateFaviconsZip(img, roundPct, bgColor, transparentBg);
              onTrack('Favicon Generator ZIP', 6);
            })
          }
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300"
        >
          <Download className="w-4 h-4" />
          সব ৬টি Favicon ZIP ডাউনলোড
        </button>

        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(htmlSnippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-green-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'HTML কোড কপি হয়েছে!' : 'HTML <link> ট্যাগ কপি করুন'}
        </button>
      </div>

      <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {!img ? (
          <div className="text-sm text-slate-500 text-center py-12">ফ্যাভিকন তৈরি করতে একটি লোগো আপলোড করুন</div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 items-end">
              {sizes.map((s) => (
                <div key={s} className="flex flex-col items-center gap-2">
                  <div
                    className="flex items-center justify-center border border-slate-200 overflow-hidden bg-slate-100"
                    style={{
                      width: Math.min(96, Math.max(28, s)),
                      height: Math.min(96, Math.max(28, s)),
                      borderRadius: `${roundPct}%`,
                      backgroundColor: transparentBg ? 'transparent' : bgColor,
                    }}
                  >
                    <img src={img.src} alt={`${s}px`} className="w-full h-full object-cover" />
                  </div>
                  <span className="text-[11px] font-mono text-slate-600">{s}×{s}</span>
                </div>
              ))}
            </div>
            <pre className="text-[11px] bg-slate-900 text-green-300 rounded-lg p-3 overflow-x-auto font-mono">
              {htmlSnippet}
            </pre>
            <WatermarkOverlay active={!isUnlocked} />
          </>
        )}
      </div>
    </div>
  );
}

/* ──────────────── 5. Image to PDF Quick Sub-Tool ──────────────── */
export function ImageToPdfSubTool({ isUnlocked, onRequirePro, onTrack }: SharedSubToolProps) {
  const [items, setItems] = useState<{ id: string; name: string; dataUrl: string; mime: 'image/jpeg' | 'image/png' }[]>([]);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Fit'>('A4');
  const [landscape, setLandscape] = useState(false);
  const [marginPt, setMarginPt] = useState(18);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const loaded: { id: string; name: string; dataUrl: string; mime: 'image/jpeg' | 'image/png' }[] = [];
    for (const f of Array.from(files)) {
      try {
        const img = await loadImageFromFile(f);
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        loaded.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: f.name,
          dataUrl: c.toDataURL('image/jpeg', 0.9),
          mime: 'image/jpeg',
        });
      } catch {
        // skip unsupported/corrupt file
      }
    }
    setItems((prev) => [...prev, ...loaded]);
  };

  const move = (idx: number, delta: number) => {
    setItems((prev) => {
      const next = idx + delta;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [it] = copy.splice(idx, 1);
      copy.splice(next, 0, it);
      return copy;
    });
  };

  const handleExportPdf = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      const processed: { dataUrl: string; mime: 'image/jpeg' }[] = [];
      for (const item of items) {
        if (!isUnlocked) {
          const img = await loadImageFromDataUrl(item.dataUrl);
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')?.drawImage(img, 0, 0);
          await applyShopLogoWatermark(c);
          processed.push({ dataUrl: c.toDataURL('image/jpeg', 0.9), mime: 'image/jpeg' });
        } else {
          processed.push({ dataUrl: item.dataUrl, mime: 'image/jpeg' });
        }
      }
      const blob = await imagesToPdfBlob(processed, { pageSize, marginPt, landscape });
      downloadBlob(blob, `internetzone-images-${items.length}-pages.pdf`);
      onTrack('Image to PDF', items.length);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-green-700 hover:bg-green-800 text-white rounded-lg cursor-pointer">
          <FilePlus2 className="w-4 h-4" />
          ছবি যোগ করুন (Multiple)
          <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} multiple className="hidden" onChange={(e) => { void handleFiles(e.target.files); e.target.value = ''; }} />
        </label>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter' | 'Fit')} className="px-2.5 py-1.5 border border-slate-300 rounded-lg">
            <option value="A4">A4 পেজ</option>
            <option value="Letter">Letter পেজ</option>
            <option value="Fit">ছবির আসল সাইজ (Fit)</option>
          </select>
          <select value={landscape ? 'l' : 'p'} onChange={(e) => setLandscape(e.target.value === 'l')} className="px-2.5 py-1.5 border border-slate-300 rounded-lg">
            <option value="p">লম্বা (Portrait)</option>
            <option value="l">চওড়া (Landscape)</option>
          </select>
          <select value={marginPt} onChange={(e) => setMarginPt(Number(e.target.value))} className="px-2.5 py-1.5 border border-slate-300 rounded-lg">
            <option value={0}>মার্জিন নেই</option>
            <option value={18}>কম মার্জিন</option>
            <option value={36}>বেশি মার্জিন</option>
          </select>
          <button
            type="button"
            disabled={items.length === 0 || busy}
            onClick={() => onRequirePro(handleExportPdf)}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            PDF ডাউনলোড ({items.length})
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="border-2 border-dashed border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          PDF বানাতে এক বা একাধিক ছবি সিলেক্ট করুন
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {items.map((it, idx) => (
            <div key={it.id} className="border border-slate-200 rounded-lg p-2 space-y-1.5 bg-slate-50">
              <div className="relative aspect-[3/4] bg-white rounded overflow-hidden border">
                <img src={it.dataUrl} alt={it.name} className="w-full h-full object-contain" />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 text-[10px] font-bold bg-slate-900/75 text-white rounded">
                  {idx + 1}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <button type="button" onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1 text-slate-600 disabled:opacity-30"><ArrowLeft className="w-3 h-3" /></button>
                <button type="button" onClick={() => move(idx, 1)} disabled={idx === items.length - 1} className="p-1 text-slate-600 disabled:opacity-30"><ArrowRight className="w-3 h-3" /></button>
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="p-1 text-red-600"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
