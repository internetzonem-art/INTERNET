import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, FlipHorizontal, RotateCcw, RotateCw, X } from 'lucide-react';

export interface CropRectPct {
  x: number; // 0..100
  y: number; // 0..100
  w: number; // 1..100
  h: number; // 1..100
}

interface AspectOption {
  id: string;
  label: string;
  ratio: number | null; // width / height, null = free
}

const ASPECT_OPTIONS: AspectOption[] = [
  { id: 'free', label: 'ফ্রি', ratio: null },
  { id: 'passport', label: 'পাসপোর্ট 35×45', ratio: 35 / 45 },
  { id: 'pass-26x34', label: '26×34 mm', ratio: 26 / 34 },
  { id: 'square', label: '1:1 (স্কয়ার)', ratio: 1 },
  { id: 'pan', label: 'PAN 25×35', ratio: 25 / 35 },
  { id: 'pvc', label: 'PVC কার্ড', ratio: 85.6 / 54 },
  { id: 'sig', label: 'সিগনেচার 3:1', ratio: 3 },
  { id: 'a4p', label: 'A4', ratio: 210 / 297 },
];

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

interface ImageCropperModalProps {
  image: HTMLImageElement;
  title?: string;
  initialAspect?: string;
  customRatio?: number | null;
  customRatioLabel?: string;
  onApply: (cropped: HTMLImageElement) => void;
  onCancel: () => void;
}

export function ImageCropperModal({
  image,
  title = 'কাস্টম ক্রপ করুন',
  initialAspect = 'free',
  customRatio = null,
  customRatioLabel = 'কাস্টম অনুপাত',
  onApply,
  onCancel,
}: ImageCropperModalProps) {
  const aspectOptions: AspectOption[] = customRatio
    ? [...ASPECT_OPTIONS, { id: 'custom', label: customRatioLabel, ratio: customRatio }]
    : ASPECT_OPTIONS;
  const [aspectId, setAspectId] = useState(initialAspect);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState(false);
  const [crop, setCrop] = useState<CropRectPct>({ x: 5, y: 5, w: 90, h: 90 });
  const [transformedUrl, setTransformedUrl] = useState('');
  const [natSize, setNatSize] = useState({ w: image.width, h: image.height });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    mode: DragMode;
    startX: number;
    startY: number;
    orig: CropRectPct;
  } | null>(null);

  // Build rotated/flipped working canvas preview
  useEffect(() => {
    const isSwapped = rotation === 90 || rotation === 270;
    const cw = isSwapped ? image.height : image.width;
    const ch = isSwapped ? image.width : image.height;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    if (flipH) ctx.scale(-1, 1);
    ctx.drawImage(image, -image.width / 2, -image.height / 2);
    setNatSize({ w: cw, h: ch });
    setTransformedUrl(c.toDataURL('image/png'));
  }, [image, rotation, flipH]);

  const activeRatio = aspectOptions.find((a) => a.id === aspectId)?.ratio ?? null;

  const applyAspectPreset = (id: string) => {
    setAspectId(id);
    const ratio = aspectOptions.find((a) => a.id === id)?.ratio ?? null;
    if (!ratio || !natSize.w || !natSize.h) return;

    // Fit centered box matching desired physical aspect ratio in image pixels
    const imgRatio = natSize.w / natSize.h;
    let wPct = 80;
    let hPct = (wPct * imgRatio) / ratio;
    if (hPct > 90) {
      hPct = 90;
      wPct = (hPct * ratio) / imgRatio;
    }
    wPct = Math.max(10, Math.min(100, wPct));
    hPct = Math.max(10, Math.min(100, hPct));
    setCrop({
      x: (100 - wPct) / 2,
      y: (100 - hPct) / 2,
      w: wPct,
      h: hPct,
    });
  };

  useEffect(() => {
    if (initialAspect !== 'free' && natSize.w > 0) {
      applyAspectPreset(initialAspect);
    }
  }, [natSize.w, natSize.h]);

  const startDrag = (mode: DragMode, clientX: number, clientY: number) => {
    dragRef.current = {
      mode,
      startX: clientX,
      startY: clientY,
      orig: { ...crop },
    };
  };

  useEffect(() => {
    const handleMove = (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      const box = containerRef.current;
      if (!drag || !box) return;
      const rect = box.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dx = ((clientX - drag.startX) / rect.width) * 100;
      const dy = ((clientY - drag.startY) / rect.height) * 100;
      const o = drag.orig;
      const minSize = 8;

      if (drag.mode === 'move') {
        const nx = Math.max(0, Math.min(100 - o.w, o.x + dx));
        const ny = Math.max(0, Math.min(100 - o.h, o.y + dy));
        setCrop({ ...o, x: nx, y: ny });
        return;
      }

      let x = o.x;
      let y = o.y;
      let w = o.w;
      let h = o.h;

      if (drag.mode === 'se') {
        w = Math.max(minSize, Math.min(100 - o.x, o.w + dx));
        h = Math.max(minSize, Math.min(100 - o.y, o.h + dy));
      } else if (drag.mode === 'sw') {
        const nx = Math.max(0, Math.min(o.x + o.w - minSize, o.x + dx));
        w = o.w + (o.x - nx);
        x = nx;
        h = Math.max(minSize, Math.min(100 - o.y, o.h + dy));
      } else if (drag.mode === 'ne') {
        w = Math.max(minSize, Math.min(100 - o.x, o.w + dx));
        const ny = Math.max(0, Math.min(o.y + o.h - minSize, o.y + dy));
        h = o.h + (o.y - ny);
        y = ny;
      } else if (drag.mode === 'nw') {
        const nx = Math.max(0, Math.min(o.x + o.w - minSize, o.x + dx));
        const ny = Math.max(0, Math.min(o.y + o.h - minSize, o.y + dy));
        w = o.w + (o.x - nx);
        h = o.h + (o.y - ny);
        x = nx;
        y = ny;
      }

      // Lock aspect ratio if a preset is active
      if (activeRatio && natSize.w && natSize.h) {
        const imgRatio = natSize.w / natSize.h;
        const targetH = (w * imgRatio) / activeRatio;
        if (y + targetH <= 100 && targetH >= minSize) {
          h = targetH;
        } else {
          const maxH = 100 - y;
          h = maxH;
          w = Math.max(minSize, (h * activeRatio) / imgRatio);
        }
      }

      setCrop({
        x: Math.max(0, x),
        y: Math.max(0, y),
        w: Math.min(100 - x, w),
        h: Math.min(100 - y, h),
      });
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current || !e.touches[0]) return;
      e.preventDefault();
      handleMove(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onEnd = () => {
      dragRef.current = null;
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
    };
  }, [activeRatio, natSize]);

  const handleConfirm = () => {
    if (!transformedUrl) return;
    const srcImg = new Image();
    srcImg.onload = () => {
      const sx = Math.round((crop.x / 100) * srcImg.width);
      const sy = Math.round((crop.y / 100) * srcImg.height);
      const sw = Math.max(10, Math.round((crop.w / 100) * srcImg.width));
      const sh = Math.max(10, Math.round((crop.h / 100) * srcImg.height));

      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, sw, sh);

      const resultImg = new Image();
      resultImg.onload = () => onApply(resultImg);
      resultImg.src = out.toDataURL('image/png');
    };
    srcImg.src = transformedUrl;
  };

  const outW = Math.round((crop.w / 100) * natSize.w);
  const outH = Math.round((crop.h / 100) * natSize.h);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-green-700" />
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {outW} × {outH} px
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Aspect ratio toolbar */}
        <div className="px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
          <div className="flex flex-wrap items-center gap-1.5">
            {aspectOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => applyAspectPreset(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                  aspectId === opt.id
                    ? 'bg-green-600 text-white border-green-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md hover:bg-slate-100"
              title="90° ঘোরান"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {rotation}°
            </button>
            <button
              type="button"
              onClick={() => setFlipH((f) => !f)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs border rounded-md ${
                flipH ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 hover:bg-slate-100'
              }`}
              title="উল্টান"
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAspectId('free');
                setRotation(0);
                setFlipH(false);
                setCrop({ x: 0, y: 0, w: 100, h: 100 });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-md hover:bg-slate-100"
              title="রিসেট"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Interactive Canvas Area */}
        <div className="flex-1 overflow-auto bg-slate-900 p-4 flex items-center justify-center min-h-[300px]">
          {transformedUrl && (
            <div
              ref={containerRef}
              className="relative inline-block select-none touch-none max-w-full"
            >
              <img
                src={transformedUrl}
                alt="Crop target"
                draggable={false}
                className="block max-w-full max-h-[58vh] object-contain pointer-events-none"
              />
              {/* Dimmed outside overlay via 4 subtle panels */}
              <div
                className="absolute inset-x-0 top-0 bg-black/55 pointer-events-none"
                style={{ height: `${crop.y}%` }}
              />
              <div
                className="absolute inset-x-0 bottom-0 bg-black/55 pointer-events-none"
                style={{ height: `${Math.max(0, 100 - crop.y - crop.h)}%` }}
              />
              <div
                className="absolute left-0 bg-black/55 pointer-events-none"
                style={{ top: `${crop.y}%`, height: `${crop.h}%`, width: `${crop.x}%` }}
              />
              <div
                className="absolute right-0 bg-black/55 pointer-events-none"
                style={{
                  top: `${crop.y}%`,
                  height: `${crop.h}%`,
                  width: `${Math.max(0, 100 - crop.x - crop.w)}%`,
                }}
              />

              {/* Active crop rectangle */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  startDrag('move', e.clientX, e.clientY);
                }}
                onTouchStart={(e) => {
                  if (!e.touches[0]) return;
                  e.stopPropagation();
                  startDrag('move', e.touches[0].clientX, e.touches[0].clientY);
                }}
                className="absolute border-2 border-green-400 cursor-move"
                style={{
                  left: `${crop.x}%`,
                  top: `${crop.y}%`,
                  width: `${crop.w}%`,
                  height: `${crop.h}%`,
                }}
              >
                {/* Rule-of-thirds guides */}
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <div key={i} className="border border-white/25" />
                  ))}
                </div>

                {/* Corner Resize Handles */}
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                  const posClass =
                    corner === 'nw'
                      ? '-top-2 -left-2 cursor-nwse-resize'
                      : corner === 'ne'
                      ? '-top-2 -right-2 cursor-nesw-resize'
                      : corner === 'sw'
                      ? '-bottom-2 -left-2 cursor-nesw-resize'
                      : '-bottom-2 -right-2 cursor-nwse-resize';
                  return (
                    <div
                      key={corner}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        startDrag(corner, e.clientX, e.clientY);
                      }}
                      onTouchStart={(e) => {
                        if (!e.touches[0]) return;
                        e.stopPropagation();
                        startDrag(corner, e.touches[0].clientX, e.touches[0].clientY);
                      }}
                      className={`absolute w-4 h-4 bg-green-500 border-2 border-white rounded-sm shadow ${posClass}`}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-3 bg-white">
          <p className="text-xs text-slate-500">
            সবুজ বক্সটি ড্র্যাগ করে সরান এবং কোণা টেনে কাস্টম সাইজ ক্রপ করুন।
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <Check className="w-3.5 h-3.5" />
              ক্রপ প্রয়োগ করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
