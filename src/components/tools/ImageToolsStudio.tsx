import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Blend,
  Contrast,
  Crop,
  Download,
  Droplets,
  FileImage,
  FileText,
  FlipHorizontal2,
  Frame,
  Gauge,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  RefreshCw,
  RotateCw,
  Ruler,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Type,
  Upload,
  UserCheck,
} from 'lucide-react';
import { downloadBlob, formatBytes, loadImageFromFile, SUPPORTED_FORMAT_LABEL, UNIVERSAL_IMAGE_ACCEPT } from '../../lib/clientTools';
import {
  applyPixelateEffect,
  exportCanvasWithSettings,
  IMAGE_TOOL_CATEGORIES,
  IMAGE_TOOLS_CATALOG,
  ImageToolCategoryId,
  ImageToolDef,
  ImageToolId,
  KB_PRESETS,
  OFFICIAL_PRESETS,
  SOCIAL_PRESETS,
  unitToPixels,
} from '../../lib/imageToolsEngine';
import { applyShopLogoWatermark } from '../../lib/watermark';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { WatermarkOverlay } from '../WatermarkOverlay';
import {
  FaviconGeneratorSubTool,
  ImageToPdfSubTool,
  JoinImagesSubTool,
  MergePhotoSigSubTool,
  VisualCropSubTool,
} from './ImageToolsExtras';

const TOOL_ICONS: Record<ImageToolId, React.ComponentType<{ className?: string }>> = {
  'reduce-kb': Minimize2,
  'resize-px': Maximize2,
  'crop-image': Crop,
  'rotate-image': RotateCw,
  'flip-image': FlipHorizontal2,
  grayscale: Contrast,
  'add-border': Frame,
  'round-corners': Blend,
  'text-watermark': Type,
  'join-images': Layers,
  'blur-image': Droplets,
  'pixelate-image': Grid2x2,
  'color-adjust': Palette,
  'merge-photo-sig': UserCheck,
  'name-date-photo': Stamp,
  'a4-image': FileText,
  'pan-photo': BadgeCheck,
  'ssc-photo': BadgeCheck,
  'upsc-photo': BadgeCheck,
  'wbpsc-photo': BadgeCheck,
  'resize-cm': Ruler,
  'resize-mm': Ruler,
  'resize-in': Ruler,
  'convert-dpi': Gauge,
  'social-resize': Share2,
  'favicon-gen': Sparkles,
  'to-jpg': FileImage,
  'to-png': FileImage,
  'to-webp': FileImage,
  'img-to-pdf': FileText,
};

interface SingleEditorState {
  // Resize / units
  pxW: number;
  pxH: number;
  lockAspect: boolean;
  unitW: number;
  unitH: number;
  dpi: number;
  // Target KB / format
  targetKb: number | null;
  quality: number;
  format: 'jpg' | 'png' | 'webp';
  bgColor: string;
  // Transform
  rotateDeg: number;
  flipH: boolean;
  flipV: boolean;
  // Color & effects
  grayscale: boolean;
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  invert: boolean;
  blurPx: number;
  pixelBlock: number;
  pixelRegionOnly: boolean;
  // Border & round corners
  borderW: number;
  borderPad: number;
  borderColor: string;
  cornerRadius: number;
  transparentCorners: boolean;
  // Watermark
  wmText: string;
  wmColor: string;
  wmSize: number;
  wmOpacity: number;
  wmTiled: boolean;
  wmPos: 'center' | 'br' | 'bl' | 'tr' | 'tl';
  // Name & Date on photo
  personName: string;
  photoDate: string;
  stripBg: string;
  stripText: string;
  // A4 & Social & Official
  a4Landscape: boolean;
  socialId: string;
  fitMode: 'cover' | 'contain';
  officialPresetId: string;
}

const DEFAULT_EDITOR_STATE: SingleEditorState = {
  pxW: 800,
  pxH: 800,
  lockAspect: true,
  unitW: 3.5,
  unitH: 4.5,
  dpi: 300,
  targetKb: 50,
  quality: 0.9,
  format: 'jpg',
  bgColor: '#ffffff',
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  grayscale: false,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  sepia: 0,
  invert: false,
  blurPx: 6,
  pixelBlock: 12,
  pixelRegionOnly: false,
  borderW: 16,
  borderPad: 8,
  borderColor: '#111827',
  cornerRadius: 48,
  transparentCorners: true,
  wmText: 'Internetzone',
  wmColor: '#ffffff',
  wmSize: 40,
  wmOpacity: 0.55,
  wmTiled: true,
  wmPos: 'br',
  personName: 'APPLICANT NAME',
  photoDate: new Date().toLocaleDateString('en-GB'),
  stripBg: '#ffffff',
  stripText: '#111827',
  a4Landscape: false,
  socialId: 'ig-post',
  fitMode: 'cover',
  officialPresetId: '',
};

function getInitialToolPatch(toolId: ImageToolId, img: HTMLImageElement | null): Partial<SingleEditorState> {
  const natW = img?.width ?? 800;
  const natH = img?.height ?? 800;
  switch (toolId) {
    case 'reduce-kb':
      return { format: 'jpg', targetKb: 50, pxW: natW, pxH: natH, dpi: 300 };
    case 'resize-px':
      return { format: 'jpg', targetKb: null, pxW: Math.min(1200, natW), pxH: Math.min(1200, natH), dpi: 300 };
    case 'rotate-image':
      return { rotateDeg: 90, flipH: false, flipV: false, targetKb: null };
    case 'flip-image':
      return { flipH: true, flipV: false, rotateDeg: 0, targetKb: null };
    case 'grayscale':
      return { grayscale: true, contrast: 112, targetKb: null };
    case 'add-border':
      return { borderW: 20, borderPad: 10, borderColor: '#111827', targetKb: null };
    case 'round-corners':
      return { format: 'png', transparentCorners: true, cornerRadius: 60, targetKb: null };
    case 'text-watermark':
      return { wmTiled: true, wmOpacity: 0.45, targetKb: null };
    case 'blur-image':
      return { blurPx: 8, targetKb: null };
    case 'pixelate-image':
      return { pixelBlock: 14, pixelRegionOnly: false, targetKb: null };
    case 'color-adjust':
      return { brightness: 108, contrast: 115, saturate: 115, sepia: 0, invert: false, grayscale: false, targetKb: null };
    case 'name-date-photo':
      return { format: 'jpg', targetKb: 50, dpi: 300, pxW: 413, pxH: 531 };
    case 'a4-image':
      return { format: 'jpg', dpi: 300, targetKb: null, a4Landscape: false };
    case 'pan-photo':
      return { format: 'jpg', officialPresetId: OFFICIAL_PRESETS['pan-photo'][0].id };
    case 'ssc-photo':
      return { format: 'jpg', officialPresetId: OFFICIAL_PRESETS['ssc-photo'][0].id };
    case 'upsc-photo':
      return { format: 'jpg', officialPresetId: OFFICIAL_PRESETS['upsc-photo'][0].id };
    case 'wbpsc-photo':
      return { format: 'jpg', officialPresetId: OFFICIAL_PRESETS['wbpsc-photo'][0].id };
    case 'resize-cm':
      return { format: 'jpg', unitW: 3.5, unitH: 4.5, dpi: 300, targetKb: null };
    case 'resize-mm':
      return { format: 'jpg', unitW: 35, unitH: 45, dpi: 300, targetKb: null };
    case 'resize-in':
      return { format: 'jpg', unitW: 4, unitH: 6, dpi: 300, targetKb: null };
    case 'convert-dpi':
      return { format: 'jpg', dpi: 300, targetKb: null, pxW: natW, pxH: natH };
    case 'social-resize':
      return { format: 'jpg', socialId: 'ig-post', fitMode: 'cover', targetKb: null };
    case 'to-jpg':
      return { format: 'jpg', targetKb: null, quality: 0.92 };
    case 'to-png':
      return { format: 'png', targetKb: null };
    case 'to-webp':
      return { format: 'webp', targetKb: null, quality: 0.88 };
    default:
      return {};
  }
}

interface ImageToolsStudioProps {
  onOpenSubscription: () => void;
}

export function ImageToolsStudio({ onOpenSubscription }: ImageToolsStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const isUnlocked = hasActiveAccess;

  const [category, setCategory] = useState<ImageToolCategoryId>('all');
  const [search, setSearch] = useState('');
  const [activeToolId, setActiveToolId] = useState<ImageToolId | null>(null);

  // Shared uploaded image so users can smoothly switch across tools without re-uploading
  const [baseImg, setBaseImg] = useState<HTMLImageElement | null>(null);
  const [baseName, setBaseName] = useState<string>('');
  const [editor, setEditor] = useState<SingleEditorState>(DEFAULT_EDITOR_STATE);
  const [exporting, setExporting] = useState(false);
  const [lastOutputInfo, setLastOutputInfo] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const requirePro = useCallback(
    (action: () => void | Promise<void>) => {
      if (!isUnlocked) {
        onOpenSubscription();
        return;
      }
      void action();
    },
    [isUnlocked, onOpenSubscription]
  );

  const handleTrack = useCallback(
    (label: string, count = 1) => {
      trackWork('passport_photo', `Image Tools: ${label}`, count);
    },
    [trackWork]
  );

  const activeTool: ImageToolDef | null = useMemo(
    () => IMAGE_TOOLS_CATALOG.find((t) => t.id === activeToolId) ?? null,
    [activeToolId]
  );

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return IMAGE_TOOLS_CATALOG.filter((t) => {
      if (category !== 'all' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.titleBn.toLowerCase().includes(q) ||
        t.titleEn.toLowerCase().includes(q) ||
        t.desc.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const openTool = (id: ImageToolId) => {
    setActiveToolId(id);
    setLastOutputInfo(null);
    setEditor((prev) => ({
      ...DEFAULT_EDITOR_STATE,
      ...getInitialToolPatch(id, baseImg),
      personName: prev.personName,
      photoDate: prev.photoDate,
      wmText: prev.wmText,
    }));
  };

  const replaceBaseImage = (img: HTMLImageElement, name: string) => {
    setBaseImg(img);
    setBaseName(name);
    setLastOutputInfo(null);
    if (activeToolId) {
      setEditor((prev) => ({
        ...prev,
        pxW: img.width,
        pxH: img.height,
        ...(['reduce-kb', 'resize-px', 'convert-dpi'].includes(activeToolId)
          ? { pxW: img.width, pxH: img.height }
          : {}),
      }));
    }
  };

  const getOfficialPreset = (toolId: ImageToolId) => {
    if (toolId === 'pan-photo' || toolId === 'ssc-photo' || toolId === 'upsc-photo' || toolId === 'wbpsc-photo') {
      const list = OFFICIAL_PRESETS[toolId];
      return list.find((p) => p.id === editor.officialPresetId) ?? list[0];
    }
    return null;
  };

  // Compute exact output canvas dimensions for the active single-image tool
  const computeOutputSize = useCallback(
    (img: HTMLImageElement, toolId: ImageToolId): { w: number; h: number; dpi: number; targetKb: number | null } => {
      if (toolId === 'pan-photo' || toolId === 'ssc-photo' || toolId === 'upsc-photo' || toolId === 'wbpsc-photo') {
        const list = OFFICIAL_PRESETS[toolId];
        const preset = list.find((p) => p.id === editor.officialPresetId) ?? list[0];
        return { w: preset.w, h: preset.h, dpi: preset.dpi, targetKb: preset.targetKb };
      }
      if (toolId === 'resize-cm') {
        return {
          w: Math.max(20, Math.min(5000, unitToPixels(editor.unitW, 'cm', editor.dpi))),
          h: Math.max(20, Math.min(5000, unitToPixels(editor.unitH, 'cm', editor.dpi))),
          dpi: editor.dpi,
          targetKb: editor.targetKb,
        };
      }
      if (toolId === 'resize-mm') {
        return {
          w: Math.max(20, Math.min(5000, unitToPixels(editor.unitW, 'mm', editor.dpi))),
          h: Math.max(20, Math.min(5000, unitToPixels(editor.unitH, 'mm', editor.dpi))),
          dpi: editor.dpi,
          targetKb: editor.targetKb,
        };
      }
      if (toolId === 'resize-in') {
        return {
          w: Math.max(20, Math.min(5000, unitToPixels(editor.unitW, 'in', editor.dpi))),
          h: Math.max(20, Math.min(5000, unitToPixels(editor.unitH, 'in', editor.dpi))),
          dpi: editor.dpi,
          targetKb: editor.targetKb,
        };
      }
      if (toolId === 'a4-image') {
        // 210x297mm @ selected DPI (cap at 3508px long edge to keep browser fast)
        const rawW = unitToPixels(editor.a4Landscape ? 297 : 210, 'mm', Math.min(300, editor.dpi));
        const rawH = unitToPixels(editor.a4Landscape ? 210 : 297, 'mm', Math.min(300, editor.dpi));
        return { w: rawW, h: rawH, dpi: editor.dpi, targetKb: editor.targetKb };
      }
      if (toolId === 'social-resize') {
        const s = SOCIAL_PRESETS.find((x) => x.id === editor.socialId) ?? SOCIAL_PRESETS[0];
        return { w: s.w, h: s.h, dpi: 96, targetKb: editor.targetKb };
      }
      if (toolId === 'resize-px' || toolId === 'name-date-photo') {
        return {
          w: Math.max(20, Math.min(4500, Math.round(editor.pxW))),
          h: Math.max(20, Math.min(4500, Math.round(editor.pxH))),
          dpi: editor.dpi,
          targetKb: editor.targetKb,
        };
      }
      if (toolId === 'rotate-image') {
        const rad = (editor.rotateDeg * Math.PI) / 180;
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        const w = Math.round(img.width * cos + img.height * sin);
        const h = Math.round(img.width * sin + img.height * cos);
        return { w: Math.min(3500, w), h: Math.min(3500, h), dpi: editor.dpi, targetKb: editor.targetKb };
      }
      if (toolId === 'add-border') {
        const extra = (editor.borderW + editor.borderPad) * 2;
        return { w: img.width + extra, h: img.height + extra, dpi: editor.dpi, targetKb: editor.targetKb };
      }
      return { w: img.width, h: img.height, dpi: editor.dpi, targetKb: editor.targetKb };
    },
    [editor]
  );

  // Render active single-image canvas
  const drawSingleCanvas = useCallback(
    (targetCanvas: HTMLCanvasElement, img: HTMLImageElement, toolId: ImageToolId) => {
      const { w, h } = computeOutputSize(img, toolId);
      targetCanvas.width = w;
      targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, w, h);

      const isTransparentRound = toolId === 'round-corners' && editor.transparentCorners;
      const isTransparentPng = toolId === 'to-png';

      if (!isTransparentRound && !isTransparentPng) {
        ctx.fillStyle = toolId === 'add-border' ? editor.borderColor : editor.bgColor;
        ctx.fillRect(0, 0, w, h);
      }

      if (toolId === 'round-corners') {
        const r = Math.max(0, Math.min(Math.min(w, h) / 2, editor.cornerRadius));
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.arcTo(w, 0, w, h, r);
        ctx.arcTo(w, h, 0, h, r);
        ctx.arcTo(0, h, 0, 0, r);
        ctx.arcTo(0, 0, w, 0, r);
        ctx.closePath();
        ctx.clip();
      }

      // Compute content draw box
      let bx = 0;
      let by = 0;
      let bw = w;
      let bh = h;
      if (toolId === 'add-border') {
        bx = editor.borderW;
        by = editor.borderW;
        bw = Math.max(10, w - editor.borderW * 2);
        bh = Math.max(10, h - editor.borderW * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx, by, bw, bh);
        bx += editor.borderPad;
        by += editor.borderPad;
        bw = Math.max(10, bw - editor.borderPad * 2);
        bh = Math.max(10, bh - editor.borderPad * 2);
      } else if (toolId === 'a4-image') {
        const pad = Math.round(Math.min(w, h) * 0.03);
        bx = pad;
        by = pad;
        bw = w - pad * 2;
        bh = h - pad * 2;
      }

      const stripH = toolId === 'name-date-photo' ? Math.max(54, Math.round(h * 0.16)) : 0;
      const drawAreaH = bh - stripH;

      // Filter string
      const filters: string[] = [];
      if (toolId === 'grayscale' || editor.grayscale) filters.push('grayscale(100%)');
      if (toolId === 'grayscale' || toolId === 'color-adjust') {
        filters.push(`brightness(${editor.brightness}%)`);
        filters.push(`contrast(${editor.contrast}%)`);
        filters.push(`saturate(${editor.saturate}%)`);
        if (editor.sepia > 0) filters.push(`sepia(${editor.sepia}%)`);
        if (editor.invert) filters.push('invert(100%)');
      }
      if (toolId === 'blur-image' && editor.blurPx > 0) {
        filters.push(`blur(${editor.blurPx}px)`);
      }

      ctx.save();
      ctx.filter = filters.length ? filters.join(' ') : 'none';

      // Decide cover vs contain
      const useContain =
        toolId === 'a4-image' ||
        (toolId === 'social-resize' && editor.fitMode === 'contain');
      const useCover =
        toolId === 'pan-photo' ||
        toolId === 'ssc-photo' ||
        toolId === 'upsc-photo' ||
        toolId === 'wbpsc-photo' ||
        toolId === 'name-date-photo' ||
        (toolId === 'social-resize' && editor.fitMode === 'cover');

      ctx.translate(bx + bw / 2, by + drawAreaH / 2);
      if (toolId === 'rotate-image') {
        ctx.rotate((editor.rotateDeg * Math.PI) / 180);
      }
      if (toolId === 'flip-image') {
        ctx.scale(editor.flipH ? -1 : 1, editor.flipV ? -1 : 1);
      }

      if (toolId === 'rotate-image') {
        ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
      } else if (useContain) {
        const s = Math.min(bw / img.width, drawAreaH / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else if (useCover) {
        ctx.beginPath();
        ctx.rect(-bw / 2, -drawAreaH / 2, bw, drawAreaH);
        ctx.clip();
        const s = Math.max(bw / img.width, drawAreaH / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else {
        ctx.drawImage(img, -bw / 2, -drawAreaH / 2, bw, drawAreaH);
      }
      ctx.restore();

      if (toolId === 'pixelate-image') {
        if (editor.pixelRegionOnly) {
          applyPixelateEffect(ctx, w, h, editor.pixelBlock, { x: 0.25, y: 0.35, rw: 0.5, rh: 0.3 });
        } else {
          applyPixelateEffect(ctx, w, h, editor.pixelBlock);
        }
      }

      if (toolId === 'name-date-photo') {
        ctx.fillStyle = editor.stripBg;
        ctx.fillRect(0, h - stripH, w, stripH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, h - stripH);
        ctx.lineTo(w, h - stripH);
        ctx.stroke();

        ctx.fillStyle = editor.stripText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const nameSize = Math.max(12, Math.round(stripH * 0.32));
        const dateSize = Math.max(11, Math.round(stripH * 0.26));
        ctx.font = `700 ${nameSize}px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(editor.personName.trim() || 'NAME', w / 2, h - stripH * 0.64, w - 16);
        ctx.font = `600 ${dateSize}px "Plus Jakarta Sans", monospace`;
        ctx.fillText(`DOP: ${editor.photoDate.trim() || ''}`, w / 2, h - stripH * 0.26, w - 16);
      }

      if (toolId === 'text-watermark' && editor.wmText.trim()) {
        ctx.save();
        ctx.globalAlpha = editor.wmOpacity;
        ctx.fillStyle = editor.wmColor;
        const fSize = Math.max(12, Math.round(editor.wmSize * (Math.min(w, h) / 600)));
        ctx.font = `700 ${fSize}px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;

        if (editor.wmTiled) {
          ctx.translate(w / 2, h / 2);
          ctx.rotate((-24 * Math.PI) / 180);
          const diag = Math.ceil(Math.sqrt(w * w + h * h));
          const stepX = Math.max(160, Math.round(ctx.measureText(editor.wmText).width + 90));
          const stepY = Math.max(110, fSize * 3.4);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let y = -diag / 2; y <= diag / 2; y += stepY) {
            for (let x = -diag / 2; x <= diag / 2; x += stepX) {
              ctx.fillText(editor.wmText, x, y);
            }
          }
        } else {
          const pad = Math.round(Math.min(w, h) * 0.04);
          if (editor.wmPos === 'center') {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(editor.wmText, w / 2, h / 2);
          } else if (editor.wmPos === 'tl') {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(editor.wmText, pad, pad);
          } else if (editor.wmPos === 'tr') {
            ctx.textAlign = 'right';
            ctx.textBaseline = 'top';
            ctx.fillText(editor.wmText, w - pad, pad);
          } else if (editor.wmPos === 'bl') {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'bottom';
            ctx.fillText(editor.wmText, pad, h - pad);
          } else {
            ctx.textAlign = 'right';
            ctx.textBaseline = 'bottom';
            ctx.fillText(editor.wmText, w - pad, h - pad);
          }
        }
        ctx.restore();
      }

      if (toolId === 'round-corners') {
        ctx.restore();
      }
    },
    [computeOutputSize, editor]
  );

  // Trigger live preview redraw for single-image tools
  const isSpecialSubTool =
    activeToolId === 'crop-image' ||
    activeToolId === 'join-images' ||
    activeToolId === 'merge-photo-sig' ||
    activeToolId === 'favicon-gen' ||
    activeToolId === 'img-to-pdf';

  useEffect(() => {
    if (!activeToolId || isSpecialSubTool || !previewCanvasRef.current) return;
    if (!baseImg) return;
    drawSingleCanvas(previewCanvasRef.current, baseImg, activeToolId);
  }, [activeToolId, baseImg, drawSingleCanvas, isSpecialSubTool]);

  const handleExportSingle = async (overrideFmt?: 'jpg' | 'png' | 'webp') => {
    if (!baseImg || !activeToolId) return;
    setExporting(true);
    try {
      const scratch = document.createElement('canvas');
      drawSingleCanvas(scratch, baseImg, activeToolId);
      if (!isUnlocked) {
        await applyShopLogoWatermark(scratch);
      }
      const { dpi, targetKb } = computeOutputSize(baseImg, activeToolId);
      const fmt = overrideFmt ?? editor.format;
      const blob = await exportCanvasWithSettings(scratch, {
        format: fmt,
        targetKb: fmt === 'png' ? null : targetKb,
        quality: editor.quality,
        dpi,
      });
      setLastOutputInfo(`${scratch.width}×${scratch.height}px · ${dpi} DPI · ${formatBytes(blob.size)}`);
      downloadBlob(blob, `internetzone-${activeToolId}.${fmt}`);
      handleTrack(activeTool?.titleEn ?? activeToolId, 1);
    } finally {
      setExporting(false);
    }
  };

  /* ──────────────── Hub Grid View ──────────────── */
  if (!activeTool) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-lg bg-green-100 text-green-800 flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5" />
              </span>
              ইমেজ টুলস / Image Tools (৩০টি)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              KB কমপ্রেস (5KB–2MB), রিসাইজ (px/cm/mm/in), রিয়েল DPI, ক্রপ, রোটেট, ব্লার, পিক্সেলেট, PAN/SSC/UPSC, ফটো+সিগনেচার, ফ্যাভিকন ও ফরম্যাট কনভার্টার — ১০০% ব্রাউজারে।
            </p>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="টুল খুঁজুন (KB, PAN, Crop...)"
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
            />
          </div>
        </div>

        <SubscriptionNotice toolName="ইমেজ টুলস (৩০টি)" onOpenSubscription={onOpenSubscription} />

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {IMAGE_TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                category === cat.id
                  ? 'bg-green-700 text-white border-green-700 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50 hover:border-green-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* 30 Tools Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredTools.map((tool) => {
            const Icon = TOOL_ICONS[tool.id];
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => openTool(tool.id)}
                className="group text-left bg-white border border-slate-200 hover:border-green-600 rounded-xl p-4 flex items-start gap-3.5 transition-all hover:shadow-sm"
              >
                <div className="w-10 h-10 rounded-lg bg-green-50 text-green-800 group-hover:bg-green-700 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 group-hover:text-green-800 leading-snug">
                      {tool.titleBn}
                    </div>
                    {tool.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-yellow-200 text-green-950 shrink-0">
                        {tool.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-medium text-green-800/80">{tool.titleEn}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{tool.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {filteredTools.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            কোনো টুল পাওয়া যায়নি। অন্য নাম লিখে খুঁজুন।
          </div>
        )}

        <div className="bg-green-50/70 border border-green-200 rounded-xl px-4 py-3 text-xs text-green-950 space-y-1.5">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-green-700" />
            <span>সব ৩০টি ইমেজ টুল আপনার ব্রাউজারেই প্রসেস হয়। কোনো ছবি আমাদের সার্ভারে আপলোড বা সেভ হয় না।</span>
          </div>
          <div className="text-[11px] text-green-900/90 pl-6 leading-relaxed">
            <strong>সাপোর্টেড ফরম্যাট:</strong> {SUPPORTED_FORMAT_LABEL}
          </div>
        </div>
      </div>
    );
  }

  /* ──────────────── Active Tool Workspace ──────────────── */
  const activeOutputMeta = baseImg && !isSpecialSubTool ? computeOutputSize(baseImg, activeTool.id) : null;
  const officialPresetList =
    activeTool.id === 'pan-photo' ||
    activeTool.id === 'ssc-photo' ||
    activeTool.id === 'upsc-photo' ||
    activeTool.id === 'wbpsc-photo'
      ? OFFICIAL_PRESETS[activeTool.id]
      : null;

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              setActiveToolId(null);
              setLastOutputInfo(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-lg shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            সব ৩০টি টুল
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{activeTool.titleBn}</h2>
            <div className="text-xs text-slate-500 truncate">{activeTool.titleEn} · {activeTool.desc}</div>
          </div>
        </div>

        {/* Quick Tool Switcher */}
        <select
          value={activeTool.id}
          onChange={(e) => openTool(e.target.value as ImageToolId)}
          className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg max-w-[240px]"
        >
          {IMAGE_TOOLS_CATALOG.map((t) => (
            <option key={t.id} value={t.id}>
              {t.titleBn} ({t.titleEn})
            </option>
          ))}
        </select>
      </div>

      <SubscriptionNotice toolName={activeTool.titleBn} onOpenSubscription={onOpenSubscription} />

      {/* Specialized Sub-Tools */}
      {activeTool.id === 'crop-image' && (
        <VisualCropSubTool
          img={baseImg}
          onReplaceImage={replaceBaseImage}
          onCommitCrop={(cropped) => {
            setBaseImg(cropped);
            openTool('reduce-kb');
          }}
          isUnlocked={isUnlocked}
          onRequirePro={requirePro}
          onTrack={handleTrack}
        />
      )}
      {activeTool.id === 'join-images' && (
        <JoinImagesSubTool isUnlocked={isUnlocked} onRequirePro={requirePro} onTrack={handleTrack} />
      )}
      {activeTool.id === 'merge-photo-sig' && (
        <MergePhotoSigSubTool isUnlocked={isUnlocked} onRequirePro={requirePro} onTrack={handleTrack} />
      )}
      {activeTool.id === 'favicon-gen' && (
        <FaviconGeneratorSubTool
          img={baseImg}
          onReplaceImage={replaceBaseImage}
          isUnlocked={isUnlocked}
          onRequirePro={requirePro}
          onTrack={handleTrack}
        />
      )}
      {activeTool.id === 'img-to-pdf' && (
        <ImageToPdfSubTool isUnlocked={isUnlocked} onRequirePro={requirePro} onTrack={handleTrack} />
      )}

      {/* Unified Single-Image Editor for remaining 25 tools */}
      {!isSpecialSubTool && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-4 cursor-pointer hover:border-green-600 transition-colors">
              <Upload className="w-5 h-5 text-green-700 mb-1" />
              <span className="text-xs font-bold text-slate-900">
                {baseImg ? 'অন্য ছবি আপলোড করুন' : 'ছবি আপলোড করুন'}
              </span>
              {baseName && (
                <span className="text-[11px] text-slate-500 mt-0.5 truncate max-w-full">{baseName}</span>
              )}
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setUploadError(null);
                  try {
                    replaceBaseImage(await loadImageFromFile(f), f.name);
                  } catch (err) {
                    setUploadError(err instanceof Error ? err.message : 'ফাইলটি খোলা যায়নি।');
                  }
                }}
              />
            </label>
            {uploadError && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2 leading-snug">
                {uploadError}
              </div>
            )}

            {/* ── Tool-Specific Controls ── */}
            {activeTool.id === 'reduce-kb' && (
              <div className="space-y-3">
                <div className="text-xs font-bold text-slate-800">টার্গেট সাইজ (5KB – 2MB)</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {KB_PRESETS.map((p) => (
                    <button
                      key={p.kb}
                      type="button"
                      onClick={() => setEditor((s) => ({ ...s, targetKb: p.kb }))}
                      className={`py-1.5 text-[11px] font-bold rounded border ${
                        editor.targetKb === p.kb
                          ? 'bg-green-700 text-white border-green-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <label className="block text-xs space-y-1">
                  <span className="text-slate-600">কাস্টম KB লিখুন</span>
                  <input
                    type="number"
                    min={2}
                    max={5000}
                    value={editor.targetKb ?? 50}
                    onChange={(e) => setEditor((s) => ({ ...s, targetKb: Math.max(2, Number(e.target.value) || 50) }))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </label>
              </div>
            )}

            {activeTool.id === 'resize-px' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-slate-600">Width (px)</span>
                    <input
                      type="number"
                      min={20}
                      max={4500}
                      value={editor.pxW}
                      onChange={(e) => {
                        const nw = Math.max(20, Number(e.target.value) || 20);
                        const nh =
                          editor.lockAspect && baseImg
                            ? Math.round((nw / baseImg.width) * baseImg.height)
                            : editor.pxH;
                        setEditor((s) => ({ ...s, pxW: nw, pxH: nh }));
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600">Height (px)</span>
                    <input
                      type="number"
                      min={20}
                      max={4500}
                      value={editor.pxH}
                      onChange={(e) => {
                        const nh = Math.max(20, Number(e.target.value) || 20);
                        const nw =
                          editor.lockAspect && baseImg
                            ? Math.round((nh / baseImg.height) * baseImg.width)
                            : editor.pxW;
                        setEditor((s) => ({ ...s, pxW: nw, pxH: nh }));
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </label>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editor.lockAspect}
                    onChange={(e) => setEditor((s) => ({ ...s, lockAspect: e.target.checked }))}
                    className="accent-green-700 w-4 h-4"
                  />
                  Aspect Ratio ঠিক রাখুন
                </label>
              </div>
            )}

            {(activeTool.id === 'resize-cm' || activeTool.id === 'resize-mm' || activeTool.id === 'resize-in') && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-slate-600">
                      Width ({activeTool.id === 'resize-cm' ? 'cm' : activeTool.id === 'resize-mm' ? 'mm' : 'inch'})
                    </span>
                    <input
                      type="number"
                      step={0.1}
                      min={0.5}
                      value={editor.unitW}
                      onChange={(e) => setEditor((s) => ({ ...s, unitW: Math.max(0.2, Number(e.target.value) || 1) }))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600">
                      Height ({activeTool.id === 'resize-cm' ? 'cm' : activeTool.id === 'resize-mm' ? 'mm' : 'inch'})
                    </span>
                    <input
                      type="number"
                      step={0.1}
                      min={0.5}
                      value={editor.unitH}
                      onChange={(e) => setEditor((s) => ({ ...s, unitH: Math.max(0.2, Number(e.target.value) || 1) }))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </label>
                </div>
                <div className="space-y-1">
                  <span className="text-slate-600">DPI রেজোলিউশন</span>
                  <div className="grid grid-cols-4 gap-1">
                    {[150, 200, 300, 600].map((d) => (
                      <button key={d} type="button" onClick={() => setEditor((s) => ({ ...s, dpi: d }))} className={`py-1.5 text-[11px] font-bold rounded border ${editor.dpi === d ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTool.id === 'convert-dpi' && (
              <div className="space-y-2.5 text-xs">
                <div className="font-semibold text-slate-700">নতুন DPI সিলেক্ট করুন</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[72, 96, 150, 200, 300, 600].map((d) => (
                    <button key={d} type="button" onClick={() => setEditor((s) => ({ ...s, dpi: d }))} className={`py-2 text-xs font-bold rounded-lg border ${editor.dpi === d ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200 hover:bg-green-50'}`}>
                      {d} DPI
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  ডাউনলোড করা JPG/PNG ফাইলের আসল DPI মেটাডেটা আপডেট হবে।
                </p>
              </div>
            )}

            {activeTool.id === 'rotate-image' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-4 gap-1.5">
                  {[90, 180, 270, 0].map((deg) => (
                    <button key={deg} type="button" onClick={() => setEditor((s) => ({ ...s, rotateDeg: deg }))} className={`py-2 font-bold rounded-lg border ${editor.rotateDeg === deg ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                      {deg}°
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span>সূক্ষ্ম কোণ (Fine Rotate)</span>
                    <span className="font-mono">{editor.rotateDeg}°</span>
                  </div>
                  <input type="range" min={-180} max={180} value={editor.rotateDeg} onChange={(e) => setEditor((s) => ({ ...s, rotateDeg: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
              </div>
            )}

            {activeTool.id === 'flip-image' && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setEditor((s) => ({ ...s, flipH: !s.flipH }))} className={`py-2.5 text-xs font-bold rounded-lg border ${editor.flipH ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                  ডান-বাম (Horizontal)
                </button>
                <button type="button" onClick={() => setEditor((s) => ({ ...s, flipV: !s.flipV }))} className={`py-2.5 text-xs font-bold rounded-lg border ${editor.flipV ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                  উপর-নিচ (Vertical)
                </button>
              </div>
            )}

            {(activeTool.id === 'grayscale' || activeTool.id === 'color-adjust') && (
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between mb-0.5"><span>ব্রাইটনেস</span><span className="font-mono">{editor.brightness}%</span></div>
                  <input type="range" min={50} max={180} value={editor.brightness} onChange={(e) => setEditor((s) => ({ ...s, brightness: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                <div>
                  <div className="flex justify-between mb-0.5"><span>কনট্রাস্ট</span><span className="font-mono">{editor.contrast}%</span></div>
                  <input type="range" min={50} max={200} value={editor.contrast} onChange={(e) => setEditor((s) => ({ ...s, contrast: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                {activeTool.id === 'color-adjust' && (
                  <>
                    <div>
                      <div className="flex justify-between mb-0.5"><span>স্যাচুরেশন</span><span className="font-mono">{editor.saturate}%</span></div>
                      <input type="range" min={0} max={220} value={editor.saturate} onChange={(e) => setEditor((s) => ({ ...s, saturate: Number(e.target.value) }))} className="w-full accent-green-700" />
                    </div>
                    <div>
                      <div className="flex justify-between mb-0.5"><span>সেপিয়া</span><span className="font-mono">{editor.sepia}%</span></div>
                      <input type="range" min={0} max={100} value={editor.sepia} onChange={(e) => setEditor((s) => ({ ...s, sepia: Number(e.target.value) }))} className="w-full accent-green-700" />
                    </div>
                    <div className="flex items-center gap-4 pt-1">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={editor.grayscale} onChange={(e) => setEditor((s) => ({ ...s, grayscale: e.target.checked }))} className="accent-green-700" />
                        Grayscale
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={editor.invert} onChange={(e) => setEditor((s) => ({ ...s, invert: e.target.checked }))} className="accent-green-700" />
                        Invert
                      </label>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTool.id === 'add-border' && (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1"><span>বর্ডার পুরুত্ব</span><span className="font-mono">{editor.borderW}px</span></div>
                  <input type="range" min={2} max={100} value={editor.borderW} onChange={(e) => setEditor((s) => ({ ...s, borderW: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                <div>
                  <div className="flex justify-between mb-1"><span>ভেতরের প্যাডিং</span><span className="font-mono">{editor.borderPad}px</span></div>
                  <input type="range" min={0} max={60} value={editor.borderPad} onChange={(e) => setEditor((s) => ({ ...s, borderPad: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                <div className="flex items-center justify-between">
                  <span>বর্ডার রঙ</span>
                  <input type="color" value={editor.borderColor} onChange={(e) => setEditor((s) => ({ ...s, borderColor: e.target.value }))} className="w-10 h-7 rounded border border-slate-300" />
                </div>
              </div>
            )}

            {activeTool.id === 'round-corners' && (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1"><span>কোণা গোল (Radius)</span><span className="font-mono">{editor.cornerRadius}px</span></div>
                  <input type="range" min={4} max={400} value={editor.cornerRadius} onChange={(e) => setEditor((s) => ({ ...s, cornerRadius: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editor.transparentCorners} onChange={(e) => setEditor((s) => ({ ...s, transparentCorners: e.target.checked, format: e.target.checked ? 'png' : 'jpg' }))} className="accent-green-700 w-4 h-4" />
                  স্বচ্ছ কোণা (Transparent PNG)
                </label>
                {!editor.transparentCorners && (
                  <div className="flex items-center justify-between">
                    <span>কোণার ব্যাকগ্রাউন্ড</span>
                    <input type="color" value={editor.bgColor} onChange={(e) => setEditor((s) => ({ ...s, bgColor: e.target.value }))} className="w-10 h-7 rounded border border-slate-300" />
                  </div>
                )}
              </div>
            )}

            {activeTool.id === 'text-watermark' && (
              <div className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-slate-600">ওয়াটারমার্ক লেখা</span>
                  <input type="text" value={editor.wmText} onChange={(e) => setEditor((s) => ({ ...s, wmText: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between mb-1"><span>সাইজ</span><span className="font-mono">{editor.wmSize}</span></div>
                    <input type="range" min={14} max={120} value={editor.wmSize} onChange={(e) => setEditor((s) => ({ ...s, wmSize: Number(e.target.value) }))} className="w-full accent-green-700" />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1"><span>স্বচ্ছতা</span><span className="font-mono">{Math.round(editor.wmOpacity * 100)}%</span></div>
                    <input type="range" min={0.1} max={1} step={0.05} value={editor.wmOpacity} onChange={(e) => setEditor((s) => ({ ...s, wmOpacity: Number(e.target.value) }))} className="w-full accent-green-700" />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span>লেখার রঙ</span>
                  <input type="color" value={editor.wmColor} onChange={(e) => setEditor((s) => ({ ...s, wmColor: e.target.value }))} className="w-10 h-7 rounded border border-slate-300" />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editor.wmTiled} onChange={(e) => setEditor((s) => ({ ...s, wmTiled: e.target.checked }))} className="accent-green-700 w-4 h-4" />
                  পুরো ছবিতে তির্যকভাবে (Tiled)
                </label>
                {!editor.wmTiled && (
                  <select value={editor.wmPos} onChange={(e) => setEditor((s) => ({ ...s, wmPos: e.target.value as SingleEditorState['wmPos'] }))} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg">
                    <option value="center">মাঝখানে</option>
                    <option value="br">নিচে ডানে</option>
                    <option value="bl">নিচে বামে</option>
                    <option value="tr">উপরে ডানে</option>
                    <option value="tl">উপরে বামে</option>
                  </select>
                )}
              </div>
            )}

            {activeTool.id === 'blur-image' && (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span>ব্লার মাত্রা</span><span className="font-mono">{editor.blurPx}px</span></div>
                <input type="range" min={0} max={30} value={editor.blurPx} onChange={(e) => setEditor((s) => ({ ...s, blurPx: Number(e.target.value) }))} className="w-full accent-green-700" />
              </div>
            )}

            {activeTool.id === 'pixelate-image' && (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1"><span>পিক্সেল ব্লক সাইজ</span><span className="font-mono">{editor.pixelBlock}px</span></div>
                  <input type="range" min={2} max={48} value={editor.pixelBlock} onChange={(e) => setEditor((s) => ({ ...s, pixelBlock: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editor.pixelRegionOnly} onChange={(e) => setEditor((s) => ({ ...s, pixelRegionOnly: e.target.checked }))} className="accent-green-700 w-4 h-4" />
                  শুধু মাঝখানের অংশ ঢাকুন
                </label>
              </div>
            )}

            {activeTool.id === 'name-date-photo' && (
              <div className="space-y-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-slate-600">প্রার্থীর নাম (Name)</span>
                  <input type="text" value={editor.personName} onChange={(e) => setEditor((s) => ({ ...s, personName: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg" />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-600">তারিখ (DOP)</span>
                  <input type="text" value={editor.photoDate} onChange={(e) => setEditor((s) => ({ ...s, photoDate: e.target.value }))} className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between border border-slate-200 rounded-lg px-2 py-1">
                    <span>স্ট্রিপ রঙ</span>
                    <input type="color" value={editor.stripBg} onChange={(e) => setEditor((s) => ({ ...s, stripBg: e.target.value }))} className="w-7 h-5" />
                  </label>
                  <label className="flex items-center justify-between border border-slate-200 rounded-lg px-2 py-1">
                    <span>লেখা</span>
                    <input type="color" value={editor.stripText} onChange={(e) => setEditor((s) => ({ ...s, stripText: e.target.value }))} className="w-7 h-5" />
                  </label>
                </div>
                <select value={editor.targetKb ?? 50} onChange={(e) => setEditor((s) => ({ ...s, targetKb: Number(e.target.value) }))} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono">
                  {[20, 30, 50, 80, 100, 200].map((k) => (
                    <option key={k} value={k}>টার্গেট সর্বোচ্চ {k} KB</option>
                  ))}
                </select>
              </div>
            )}

            {activeTool.id === 'a4-image' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setEditor((s) => ({ ...s, a4Landscape: false }))} className={`py-2 font-bold rounded-lg border ${!editor.a4Landscape ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                    Portrait (লম্বা)
                  </button>
                  <button type="button" onClick={() => setEditor((s) => ({ ...s, a4Landscape: true }))} className={`py-2 font-bold rounded-lg border ${editor.a4Landscape ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                    Landscape (চওড়া)
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[200, 300, 600].map((d) => (
                    <button key={d} type="button" onClick={() => setEditor((s) => ({ ...s, dpi: d }))} className={`py-1.5 font-bold rounded border ${editor.dpi === d ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}>
                      {d} DPI
                    </button>
                  ))}
                </div>
              </div>
            )}

            {officialPresetList && (
              <div className="space-y-2 text-xs">
                <div className="font-semibold text-slate-700">অফিসিয়াল প্রিসেট বেছে নিন</div>
                <div className="space-y-1.5">
                  {officialPresetList.map((preset) => {
                    const selected = (getOfficialPreset(activeTool.id)?.id ?? '') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEditor((s) => ({ ...s, officialPresetId: preset.id }))}
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                          selected
                            ? 'bg-green-50 border-green-600 text-green-950 font-semibold'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs">{preset.label}</div>
                        <div className="text-[10px] text-slate-500">{preset.note}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTool.id === 'social-resize' && (
              <div className="space-y-3 text-xs">
                <select value={editor.socialId} onChange={(e) => setEditor((s) => ({ ...s, socialId: e.target.value }))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg">
                  {SOCIAL_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setEditor((s) => ({ ...s, fitMode: 'cover' }))} className={`py-2 font-bold rounded-lg border ${editor.fitMode === 'cover' ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                    ভরাট (Cover)
                  </button>
                  <button type="button" onClick={() => setEditor((s) => ({ ...s, fitMode: 'contain' }))} className={`py-2 font-bold rounded-lg border ${editor.fitMode === 'contain' ? 'bg-green-700 text-white border-green-700' : 'bg-white border-slate-200'}`}>
                    সম্পূর্ণ ছবি (Fit)
                  </button>
                </div>
              </div>
            )}

            {(activeTool.id === 'to-jpg' || activeTool.id === 'to-webp') && (
              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1"><span>কোয়ালিটি</span><span className="font-mono">{Math.round(editor.quality * 100)}%</span></div>
                  <input type="range" min={0.2} max={1} step={0.05} value={editor.quality} onChange={(e) => setEditor((s) => ({ ...s, quality: Number(e.target.value) }))} className="w-full accent-green-700" />
                </div>
                {activeTool.id === 'to-jpg' && (
                  <div className="flex items-center justify-between">
                    <span>স্বচ্ছ অংশের রঙ</span>
                    <input type="color" value={editor.bgColor} onChange={(e) => setEditor((s) => ({ ...s, bgColor: e.target.value }))} className="w-10 h-7 rounded border border-slate-300" />
                  </div>
                )}
              </div>
            )}

            {/* Common Output Format & Download Bar */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              {!['to-jpg', 'to-png', 'to-webp'].includes(activeTool.id) && (
                <div className="flex items-center gap-1.5">
                  {(['jpg', 'png', 'webp'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setEditor((s) => ({ ...s, format: f }))}
                      className={`flex-1 py-1.5 text-[11px] font-bold uppercase rounded-md border ${
                        editor.format === f
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={!baseImg || exporting}
                onClick={() => requirePro(() => handleExportSingle())}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300 shadow-sm"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                ডাউনলোড ({editor.format.toUpperCase()})
              </button>

              {activeOutputMeta && (
                <div className="text-[11px] text-slate-600 text-center font-mono tabular-nums">
                  আউটপুট: {activeOutputMeta.w}×{activeOutputMeta.h}px · {activeOutputMeta.dpi} DPI
                  {activeOutputMeta.targetKb ? ` · ≤${activeOutputMeta.targetKb}KB` : ''}
                </div>
              )}

              {lastOutputInfo && (
                <div className="text-xs font-semibold text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-center font-mono">
                  তৈরি: {lastOutputInfo}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  setEditor({
                    ...DEFAULT_EDITOR_STATE,
                    ...getInitialToolPatch(activeTool.id, baseImg),
                  })
                }
                className="w-full inline-flex items-center justify-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-900 py-1"
              >
                <RefreshCw className="w-3 h-3" />
                রিসেট করুন
              </button>
            </div>
          </div>

          {/* Live Preview Pane */}
          <div className="relative lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-6 flex flex-col items-center justify-center min-h-[400px] overflow-hidden">
            {!baseImg ? (
              <div className="text-center space-y-2 text-slate-500">
                <SlidersHorizontal className="w-10 h-10 mx-auto text-slate-300" />
                <div className="text-sm font-semibold">কাজ শুরু করতে একটি ছবি আপলোড করুন</div>
                <div className="text-xs">একবার ছবি দিলে সব টুলে একই ছবি দিয়ে দ্রুত কাজ করা যাবে।</div>
              </div>
            ) : (
              <div className="relative flex items-center justify-center max-w-full">
                <canvas
                  ref={previewCanvasRef}
                  className="max-w-full max-h-[600px] border border-slate-200 shadow-sm bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px]"
                />
                <WatermarkOverlay active={!isUnlocked} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
