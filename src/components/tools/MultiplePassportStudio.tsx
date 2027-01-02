import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  Download,
  Layers,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import {
  canvasToBlob,
  downloadBlob,
  drawStyledImage,
  loadImageFromFile,
  setJpegDpi,
  setPngDpi,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import {
  BgRemovalProgress,
  blobToImage,
  removePhotoBackgroundAI,
} from '../../lib/aiBgRemoval';
import { enhancePhotoClientSide } from '../../lib/aiPhotoEnhance';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';
import { WatermarkOverlay } from '../WatermarkOverlay';
import { applyShopLogoWatermark } from '../../lib/watermark';
import { ImageCropperModal } from './ImageCropper';

const MAX_PERSONS = 6;
const MAX_SAFE_SHEET_PIXELS = 42_000_000;

type PrintQualityMode = 'original' | '300' | '600' | '900' | '1200';

const PASSPORT_PRESETS = [
  { id: 'in-pass', label: 'India Passport (35×45 mm)', wMm: 35, hMm: 45 },
  { id: 'pass-26x34', label: 'Passport Small (26×34 mm · 4×6 এ 12 কপি)', wMm: 26, hMm: 34 },
  { id: 'us-visa', label: 'US / Square (51×51 mm)', wMm: 51, hMm: 51 },
  { id: 'pan', label: 'PAN Card (25×35 mm)', wMm: 25, hMm: 35 },
  { id: 'stamp', label: 'Stamp Size (20×25 mm)', wMm: 20, hMm: 25 },
  { id: 'custom', label: 'Custom Size / Ratio (mm)', wMm: 35, hMm: 45 },
];

const PRINT_QUALITY_OPTIONS: { id: PrintQualityMode; label: string }[] = [
  { id: 'original', label: 'Original Quality (লসলেস · অটো সর্বোচ্চ DPI)' },
  { id: '300', label: '300 DPI (স্ট্যান্ডার্ড ফটো প্রিন্ট)' },
  { id: '600', label: '600 DPI (হাই কোয়ালিটি)' },
  { id: '900', label: '900 DPI (আল্ট্রা শার্প)' },
  { id: '1200', label: '1200 DPI (স্টুডিও ম্যাক্সিমাম)' },
];

interface PersonSlot {
  id: string;
  label: string;
  img: HTMLImageElement | null;
  origImg: HTMLImageElement | null;
  thumbUrl: string | null;
  sourceFile: File | null;
  bgRemoved: boolean;
  enhanced: boolean;
  copies: number;
  nameLabel: string;
  dateLabel: string;
  brightness: number;
  contrast: number;
  zoom: number;
  offsetY: number;
  bgColor: string;
}

function makeSlot(index: number, overrides: Partial<PersonSlot> = {}): PersonSlot {
  return {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    label: `ব্যক্তি ${index}`,
    img: null,
    origImg: null,
    thumbUrl: null,
    sourceFile: null,
    bgRemoved: false,
    enhanced: false,
    copies: 2,
    nameLabel: '',
    dateLabel: '',
    brightness: 105,
    contrast: 105,
    zoom: 1,
    offsetY: 0,
    bgColor: '#ffffff',
    ...overrides,
  };
}

function imageToThumbUrl(img: HTMLImageElement): string {
  const max = 140;
  const ratio = Math.min(max / Math.max(1, img.width), max / Math.max(1, img.height), 1);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * ratio));
  c.height = Math.max(1, Math.round(img.height * ratio));
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, c.width, c.height);
  }
  return c.toDataURL('image/jpeg', 0.85);
}

async function imageElementToPngBlob(img: HTMLImageElement): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(img, 0, 0);
  return canvasToBlob(c, 'image/png', 0.95);
}

function resolvePrintDpi(
  mode: PrintQualityMode,
  paper: 'A4' | '4x6',
  orientation: 'portrait' | 'landscape',
  wMm: number,
  sampleImg: HTMLImageElement | null
) {
  const baseWMm = paper === 'A4' ? 210 : 101.6;
  const baseHMm = paper === 'A4' ? 297 : 152.4;
  const sheetWMm = orientation === 'portrait' ? baseWMm : baseHMm;
  const sheetHMm = orientation === 'portrait' ? baseHMm : baseWMm;

  const requestedDpi =
    mode === 'original'
      ? Math.max(
          300,
          Math.min(1200, sampleImg ? Math.round(sampleImg.width / Math.max(0.2, wMm / 25.4)) : 600)
        )
      : Number(mode);

  const areaSqIn = (sheetWMm / 25.4) * (sheetHMm / 25.4);
  const maxSafeDpi = Math.floor(Math.sqrt(MAX_SAFE_SHEET_PIXELS / areaSqIn));
  const effectiveDpi = Math.max(150, Math.min(requestedDpi, maxSafeDpi));
  const outW = Math.round((sheetWMm / 25.4) * effectiveDpi);
  const outH = Math.round((sheetHMm / 25.4) * effectiveDpi);

  return {
    requestedDpi,
    effectiveDpi,
    capped: effectiveDpi < requestedDpi,
    outW,
    outH,
    sheetWMm,
    sheetHMm,
    isOriginal: mode === 'original',
  };
}

function buildPersonTileCanvas(
  slot: PersonSlot,
  slotIndex: number,
  wMm: number,
  hMm: number,
  cardW: number,
  cardH: number,
  borderWidth: number,
  dpi: number
): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = cardW;
  tile.height = cardH;
  const tctx = tile.getContext('2d');
  if (!tctx) return tile;

  const scaledBorder = borderWidth > 0 ? Math.max(1, Math.round(borderWidth * (dpi / 150))) : 0;

  if (slot.img) {
    const stripH =
      slot.nameLabel.trim() || slot.dateLabel.trim() ? Math.round(cardH * 0.16) : 0;
    const photoH = cardH - stripH;
    const photoCanvas = document.createElement('canvas');
    photoCanvas.width = cardW;
    photoCanvas.height = photoH;
    const pctx = photoCanvas.getContext('2d');
    if (pctx) {
      drawStyledImage(pctx, slot.img, cardW, photoH, {
        mode: 'cover',
        brightness: slot.brightness,
        contrast: slot.contrast,
        zoom: slot.zoom,
        offsetY: Math.round(slot.offsetY * (dpi / 150)),
        bgColor: slot.bgColor,
      });
    }
    tctx.drawImage(photoCanvas, 0, 0);

    if (stripH > 0) {
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, photoH, cardW, stripH);
      tctx.fillStyle = '#0f172a';
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      if (slot.nameLabel.trim() && slot.dateLabel.trim()) {
        tctx.font = `bold ${Math.round(stripH * 0.34)}px sans-serif`;
        tctx.fillText(slot.nameLabel.trim(), cardW / 2, photoH + stripH * 0.34, cardW - 6);
        tctx.font = `${Math.round(stripH * 0.3)}px sans-serif`;
        tctx.fillText(slot.dateLabel.trim(), cardW / 2, photoH + stripH * 0.72, cardW - 6);
      } else {
        tctx.font = `bold ${Math.round(stripH * 0.38)}px sans-serif`;
        tctx.fillText((slot.nameLabel || slot.dateLabel).trim(), cardW / 2, photoH + stripH / 2, cardW - 6);
      }
    }
  } else {
    tctx.fillStyle = '#f1f5f9';
    tctx.fillRect(0, 0, cardW, cardH);
    tctx.fillStyle = '#64748b';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';
    tctx.font = `bold ${Math.round(13 * (dpi / 150))}px sans-serif`;
    tctx.fillText(`#${slotIndex + 1}`, cardW / 2, cardH / 2 - Math.round(9 * (dpi / 150)));
    tctx.font = `${Math.round(10 * (dpi / 150))}px sans-serif`;
    tctx.fillText(`${wMm}×${hMm}mm`, cardW / 2, cardH / 2 + Math.round(9 * (dpi / 150)));
  }

  if (scaledBorder > 0) {
    tctx.strokeStyle = '#334155';
    tctx.lineWidth = scaledBorder;
    tctx.strokeRect(
      scaledBorder / 2,
      scaledBorder / 2,
      cardW - scaledBorder,
      cardH - scaledBorder
    );
  }
  return tile;
}

function renderMultiPassportSheet(params: {
  persons: PersonSlot[];
  wMm: number;
  hMm: number;
  paper: 'A4' | '4x6';
  orientation: 'portrait' | 'landscape';
  borderWidth: number;
  dpi: number;
  separateRows: boolean;
  targetCanvas?: HTMLCanvasElement;
}) {
  const {
    persons,
    wMm,
    hMm,
    paper,
    orientation,
    borderWidth,
    dpi,
    separateRows,
    targetCanvas,
  } = params;

  const mmToPx = (mm: number) => Math.round((mm / 25.4) * dpi);
  const baseWMm = paper === 'A4' ? 210 : 101.6;
  const baseHMm = paper === 'A4' ? 297 : 152.4;
  const sheetWMm = orientation === 'portrait' ? baseWMm : baseHMm;
  const sheetHMm = orientation === 'portrait' ? baseHMm : baseWMm;

  const sheetW = mmToPx(sheetWMm);
  const sheetH = mmToPx(sheetHMm);
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, placed: 0, requested: 0, capacity: 0, cols: 0, maxRows: 0, sheetWMm, sheetHMm };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const gapMm = paper === '4x6' ? 2 : 4;
  const padMm = paper === '4x6' ? 3 : 8;
  const cols = Math.max(1, Math.floor((sheetWMm - padMm * 2 + gapMm + 0.05) / (wMm + gapMm)));
  const maxRows = Math.max(1, Math.floor((sheetHMm - padMm * 2 + gapMm + 0.05) / (hMm + gapMm)));
  const capacity = cols * maxRows;

  const cardW = mmToPx(wMm);
  const cardH = mmToPx(hMm);
  const gap = mmToPx(gapMm);
  const pad = mmToPx(padMm);

  const tiles = persons.map((p, idx) =>
    buildPersonTileCanvas(p, idx, wMm, hMm, cardW, cardH, borderWidth, dpi)
  );

  const requested = persons.reduce((sum, p) => sum + Math.max(0, Math.round(p.copies)), 0);
  const gridFullW = cols * cardW + (cols - 1) * gap;
  const startX = Math.max(pad, Math.round((sheetW - gridFullW) / 2));
  const startY = pad;

  let placed = 0;

  if (separateRows) {
    let row = 0;
    for (let i = 0; i < persons.length && row < maxRows; i++) {
      const count = Math.max(0, Math.round(persons[i].copies));
      if (count <= 0) continue;
      let col = 0;
      for (let k = 0; k < count; k++) {
        if (col >= cols) {
          col = 0;
          row++;
        }
        if (row >= maxRows) break;
        const x = startX + col * (cardW + gap);
        const y = startY + row * (cardH + gap);
        ctx.drawImage(tiles[i], x, y);
        placed++;
        col++;
      }
      row++;
    }
  } else {
    // Center row horizontally if fewer than cols total placed
    const flatTiles: HTMLCanvasElement[] = [];
    for (let i = 0; i < persons.length; i++) {
      const count = Math.max(0, Math.round(persons[i].copies));
      for (let k = 0; k < count; k++) {
        flatTiles.push(tiles[i]);
      }
    }
    const drawList = flatTiles.slice(0, capacity);
    const usedCols = Math.min(cols, Math.max(1, drawList.length));
    const packedW = usedCols * cardW + (usedCols - 1) * gap;
    const packedStartX = Math.max(pad, Math.round((sheetW - packedW) / 2));

    for (let idx = 0; idx < drawList.length; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = packedStartX + c * (cardW + gap);
      const y = startY + r * (cardH + gap);
      ctx.drawImage(drawList[idx], x, y);
      placed++;
    }
  }

  return { canvas, placed, requested, capacity, cols, maxRows, sheetWMm, sheetHMm };
}

function printExactSheetUrl(imgUrl: string, sheetWMm: number, sheetHMm: number, revokeAfter = false) {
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
    if (revokeAfter) URL.revokeObjectURL(imgUrl);
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Internetzone Multiple Passport Print</title>
<style>
  @page { size: ${sheetWMm}mm ${sheetHMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${sheetWMm}mm;
    height: ${sheetHMm}mm;
    background: #ffffff;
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
  <img id="iz-print-img" src="${imgUrl}" alt="Multiple Passport Sheet" />
</body>
</html>`);
  doc.close();

  const imgEl = doc.getElementById('iz-print-img') as HTMLImageElement | null;
  const triggerPrint = () => {
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (revokeAfter) URL.revokeObjectURL(imgUrl);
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

interface MultiplePassportStudioProps {
  onOpenSubscription: () => void;
}

export function MultiplePassportStudio({ onOpenSubscription }: MultiplePassportStudioProps) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [persons, setPersons] = useState<PersonSlot[]>(() => [
    makeSlot(1, { copies: 4 }),
    makeSlot(2, { copies: 4 }),
  ]);
  const [activeId, setActiveId] = useState<string>(() => '');
  const [presetId, setPresetId] = useState('in-pass');
  const [customWMm, setCustomWMm] = useState(35);
  const [customHMm, setCustomHMm] = useState(45);
  const [paper, setPaper] = useState<'A4' | '4x6'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [borderWidth, setBorderWidth] = useState(2);
  const [separateRows, setSeparateRows] = useState(false);
  const [printQuality, setPrintQuality] = useState<PrintQualityMode>('300');
  const [sheetInfo, setSheetInfo] = useState({
    placed: 0,
    requested: 0,
    capacity: 0,
    cols: 0,
    maxRows: 0,
  });
  const [exporting, setExporting] = useState(false);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [aiProgress, setAiProgress] = useState<{ personId: string; p: BgRemovalProgress } | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [error, setError] = useState('');
  const [appliedFlash, setAppliedFlash] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePerson = persons.find((p) => p.id === activeId) ?? persons[0];

  useEffect(() => {
    if (!activeId && persons[0]) {
      setActiveId(persons[0].id);
    }
  }, [activeId, persons]);

  const basePreset = PASSPORT_PRESETS.find((p) => p.id === presetId) ?? PASSPORT_PRESETS[0];
  const preset =
    presetId === 'custom'
      ? {
          id: 'custom',
          label: `Custom (${Math.max(10, Math.min(180, customWMm))}×${Math.max(10, Math.min(250, customHMm))} mm)`,
          wMm: Math.max(10, Math.min(180, customWMm || 35)),
          hMm: Math.max(10, Math.min(250, customHMm || 45)),
        }
      : basePreset;

  const updatePerson = (id: string, patch: Partial<PersonSlot>) => {
    setPersons((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addPersonSlot = () => {
    if (persons.length >= MAX_PERSONS) return;
    const next = makeSlot(persons.length + 1, { copies: 2 });
    setPersons((prev) => [...prev, next]);
    setActiveId(next.id);
  };

  const removePersonSlot = (id: string) => {
    if (persons.length <= 1) {
      updatePerson(id, {
        img: null,
        origImg: null,
        thumbUrl: null,
        sourceFile: null,
        bgRemoved: false,
        enhanced: false,
        nameLabel: '',
        dateLabel: '',
      });
      return;
    }
    setPersons((prev) => {
      const remaining = prev
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, label: `ব্যক্তি ${idx + 1}` }));
      if (activeId === id && remaining[0]) {
        setActiveId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleSingleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePerson) return;
    setError('');
    try {
      const loaded = await loadImageFromFile(file);
      updatePerson(activePerson.id, {
        img: loaded,
        origImg: loaded,
        thumbUrl: imageToThumbUrl(loaded),
        sourceFile: file,
        bgRemoved: false,
        enhanced: false,
        zoom: 1,
        offsetY: 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ছবি লোড ব্যর্থ হয়েছে।');
    }
  };

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, MAX_PERSONS);
    e.target.value = '';
    if (files.length === 0) return;
    setError('');
    try {
      const loadedSlots: PersonSlot[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const loaded = await loadImageFromFile(file);
        loadedSlots.push(
          makeSlot(i + 1, {
            img: loaded,
            origImg: loaded,
            thumbUrl: imageToThumbUrl(loaded),
            sourceFile: file,
            copies: paper === '4x6' ? Math.max(1, Math.floor(12 / files.length)) : 4,
          })
        );
      }
      setPersons(loadedSlots);
      if (loadedSlots[0]) setActiveId(loadedSlots[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'একাধিক ছবি লোড ব্যর্থ হয়েছে।');
    }
  };

  const handleEnhanceActive = async () => {
    if (!activePerson?.img) return;
    setError('');
    setEnhancingId(activePerson.id);
    try {
      const out = await enhancePhotoClientSide(activePerson.img, {
        mode: 'portrait',
        strength: 72,
      });
      updatePerson(activePerson.id, {
        img: out,
        thumbUrl: imageToThumbUrl(out),
        sourceFile: null,
        enhanced: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI ফটো এনহ্যান্স ব্যর্থ হয়েছে।');
    } finally {
      setEnhancingId(null);
    }
  };

  const handleAiBgRemoveActive = async () => {
    if (!activePerson || (!activePerson.img && !activePerson.sourceFile)) return;
    setError('');
    const targetId = activePerson.id;
    try {
      const target: File | Blob =
        activePerson.sourceFile ??
        (activePerson.img ? await imageElementToPngBlob(activePerson.img) : (() => { throw new Error('No image'); })());
      const blob = await removePhotoBackgroundAI(target, {
        model: 'isnet_quint8',
        onProgress: (p) => setAiProgress({ personId: targetId, p }),
      });
      const cutout = await blobToImage(blob);
      updatePerson(targetId, {
        img: cutout,
        thumbUrl: imageToThumbUrl(cutout),
        bgRemoved: true,
        bgColor: activePerson.bgColor === '#ffffff' ? '#dbeafe' : activePerson.bgColor,
      });
      setAiProgress(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? `AI ব্যাকগ্রাউন্ড রিমুভ ব্যর্থ: ${err.message}`
          : 'AI মডেল লোড করতে ইন্টারনেট সংযোগ পরীক্ষা করুন।'
      );
      setAiProgress(null);
    }
  };

  const applyColorsToAll = () => {
    if (!activePerson) return;
    setPersons((prev) =>
      prev.map((p) => ({
        ...p,
        brightness: activePerson.brightness,
        contrast: activePerson.contrast,
        bgColor: activePerson.bgColor,
      }))
    );
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1500);
  };

  const setEqualCopiesAll = (n: number) => {
    setPersons((prev) => prev.map((p) => ({ ...p, copies: n })));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const result = renderMultiPassportSheet({
      persons,
      wMm: preset.wMm,
      hMm: preset.hMm,
      paper,
      orientation,
      borderWidth,
      dpi: 150,
      separateRows,
      targetCanvas: canvas,
    });
    setSheetInfo({
      placed: result.placed,
      requested: result.requested,
      capacity: result.capacity,
      cols: result.cols,
      maxRows: result.maxRows,
    });
    if (!hasActiveAccess) {
      void applyShopLogoWatermark(canvas, { opacity: 0.34 });
    }
  }, [persons, preset, paper, orientation, borderWidth, separateRows, hasActiveAccess]);

  const sampleImg = persons.find((p) => p.img)?.img ?? null;
  const qualitySpec = resolvePrintDpi(printQuality, paper, orientation, preset.wMm, sampleImg);

  const requirePro = (action: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('passport_photo', `Multiple Passport (${persons.length} persons)`);
    action();
  };

  const buildPrintCanvas = async () => {
    const spec = resolvePrintDpi(printQuality, paper, orientation, preset.wMm, sampleImg);
    const result = renderMultiPassportSheet({
      persons,
      wMm: preset.wMm,
      hMm: preset.hMm,
      paper,
      orientation,
      borderWidth,
      dpi: spec.effectiveDpi,
      separateRows,
    });
    if (!hasActiveAccess) {
      await applyShopLogoWatermark(result.canvas, { opacity: 0.34 });
    }
    return { ...result, spec };
  };

  const exportSheet = (format: 'png' | 'jpeg') => {
    requirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, spec } = await buildPrintCanvas();
          const tag = spec.isOriginal
            ? `original-${spec.effectiveDpi}dpi`
            : `${spec.effectiveDpi}dpi`;
          if (format === 'png') {
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer());
            const withDpi = setPngDpi(raw, spec.effectiveDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/png' }),
              `internetzone-multi-passport-${persons.length}p-${paper}-${tag}.png`
            );
          } else {
            const jpegQ = spec.isOriginal ? 1.0 : 0.98;
            const raw = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', jpegQ)).arrayBuffer());
            const withDpi = setJpegDpi(raw, spec.effectiveDpi);
            downloadBlob(
              new Blob([withDpi.buffer as ArrayBuffer], { type: 'image/jpeg' }),
              `internetzone-multi-passport-${persons.length}p-${paper}-${tag}.jpg`
            );
          }
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  const exportExactPdf = () => {
    requirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, sheetWMm, sheetHMm, spec } = await buildPrintCanvas();
          const pdfDoc = await PDFDocument.create();
          const pageW = (sheetWMm * 72) / 25.4;
          const pageH = (sheetHMm * 72) / 25.4;
          const page = pdfDoc.addPage([pageW, pageH]);
          const embedded = spec.isOriginal
            ? await pdfDoc.embedPng(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer())
            : await pdfDoc.embedJpg(await (await canvasToBlob(canvas, 'image/jpeg', 0.98)).arrayBuffer());
          page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
          const bytes = await pdfDoc.save();
          const tag = spec.isOriginal
            ? `original-${spec.effectiveDpi}dpi`
            : `${spec.effectiveDpi}dpi`;
          downloadBlob(
            new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
            `internetzone-multi-passport-${persons.length}p-${paper}-${tag}.pdf`
          );
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  const handleExactPrint = () => {
    requirePro(() => {
      void (async () => {
        setExporting(true);
        try {
          const { canvas, sheetWMm, sheetHMm, spec } = await buildPrintCanvas();
          const usePng = spec.isOriginal && canvas.width * canvas.height <= 22_000_000;
          const blob = usePng
            ? new Blob(
                [
                  setPngDpi(
                    new Uint8Array(await (await canvasToBlob(canvas, 'image/png', 1)).arrayBuffer()),
                    spec.effectiveDpi
                  ).buffer as ArrayBuffer,
                ],
                { type: 'image/png' }
              )
            : new Blob(
                [
                  setJpegDpi(
                    new Uint8Array(
                      await (await canvasToBlob(canvas, 'image/jpeg', spec.isOriginal ? 1.0 : 0.98)).arrayBuffer()
                    ),
                    spec.effectiveDpi
                  ).buffer as ArrayBuffer,
                ],
                { type: 'image/jpeg' }
              );
          const url = URL.createObjectURL(blob);
          printExactSheetUrl(url, sheetWMm, sheetHMm, true);
        } finally {
          setExporting(false);
        }
      })();
    });
  };

  const activeAiBusy =
    aiProgress &&
    aiProgress.personId === activePerson?.id &&
    (aiProgress.p.stage === 'loading' || aiProgress.p.stage === 'processing');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
          <Users className="w-6 h-6 text-green-700" />
          মাল্টিপল পাসপোর্ট ফটো মেকার (সর্বোচ্চ ৬ জন)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          একই A4 বা 4×6 পেজে একসাথে সর্বোচ্চ ৬ জন আলাদা মানুষের পাসপোর্ট ছবি সাজান · ক্রপ, AI এনহ্যান্স, AI ব্যাকগ্রাউন্ড রিমুভ, নাম/তারিখ, 300–1200 DPI ও Original Quality প্রিন্ট
        </p>
      </div>

      <SubscriptionNotice
        toolName="মাল্টিপল পাসপোর্ট ফটো মেকার"
        onOpenSubscription={onOpenSubscription}
      />

      {/* Person Slots Bar (Max 6) */}
      <div className="bg-white border border-green-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800">
            ব্যক্তি তালিকা ({persons.length} / {MAX_PERSONS} জন) — এডিট করতে যেকোনো ব্যক্তির উপর ক্লিক করুন
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              একসাথে ছবি আপলোড (সর্বোচ্চ ৬টি)
              <input
                type="file"
                accept={UNIVERSAL_IMAGE_ACCEPT}
                multiple
                onChange={handleBatchUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              disabled={persons.length >= MAX_PERSONS}
              onClick={addPersonSlot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন ব্যক্তি যোগ করুন
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {persons.map((p, idx) => {
            const isSelected = activePerson?.id === p.id;
            return (
              <div
                key={p.id}
                onClick={() => setActiveId(p.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setActiveId(p.id);
                }}
                className={`relative rounded-xl border-2 p-2 cursor-pointer transition-all flex items-center gap-2.5 ${
                  isSelected
                    ? 'border-green-700 bg-green-50 ring-2 ring-green-200'
                    : 'border-slate-200 bg-white hover:border-green-400'
                }`}
              >
                <div className="w-11 h-14 rounded-md bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {p.thumbUrl ? (
                    <img
                      src={p.thumbUrl}
                      alt={p.label}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[11px] font-bold text-slate-400">#{idx + 1}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {p.nameLabel.trim() || `ব্যক্তি ${idx + 1}`}
                  </div>
                  <div className="text-[11px] text-green-800 font-semibold font-mono tabular-nums">
                    {p.copies} কপি
                  </div>
                  <div className="flex items-center gap-1">
                    {p.enhanced && <span className="text-[9px] bg-amber-100 text-amber-900 px-1 rounded">HD</span>}
                    {p.bgRemoved && <span className="text-[9px] bg-green-200 text-green-900 px-1 rounded">BG</span>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removePersonSlot(p.id);
                  }}
                  title="মুছে ফেলুন"
                  className="p-1 text-slate-400 hover:text-red-600 rounded shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-4 space-y-4">
          {/* Active Person Editor */}
          {activePerson && (
            <div className="bg-white border border-green-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h2 className="text-sm font-bold text-green-950">
                  এডিট করছেন: {activePerson.label}
                </h2>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-600">কপি:</span>
                  <input
                    type="number"
                    min={0}
                    max={36}
                    value={activePerson.copies}
                    onChange={(e) =>
                      updatePerson(activePerson.id, {
                        copies: Math.max(0, Math.min(36, Math.round(Number(e.target.value) || 0))),
                      })
                    }
                    className="w-14 px-2 py-1 text-xs font-mono font-bold text-center border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:border-green-600 hover:bg-green-50/40 transition-colors">
                <Upload className="w-5 h-5 text-green-700 mb-1.5" />
                <span className="text-xs font-semibold text-slate-800">
                  {activePerson.img
                    ? `${activePerson.label}-এর ছবি পরিবর্তন করুন`
                    : `${activePerson.label}-এর ছবি আপলোড করুন`}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">JPG / PNG — শুধুমাত্র ব্রাউজারে</span>
                <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handleSingleUpload} className="hidden" />
              </label>

              {error && <p className="text-xs text-red-600">{error}</p>}

              {activePerson.img && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5 text-green-700" />
                      কাস্টম ক্রপ
                    </button>
                    <button
                      type="button"
                      disabled={enhancingId === activePerson.id}
                      onClick={() => void handleEnhanceActive()}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 rounded-lg hover:bg-amber-100 disabled:opacity-60 transition-colors"
                    >
                      {enhancingId === activePerson.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                      )}
                      {activePerson.enhanced ? 'এনহ্যান্সড ✓' : 'AI এনহ্যান্স'}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(activeAiBusy)}
                    onClick={() => void handleAiBgRemoveActive()}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100 disabled:opacity-60 transition-colors"
                  >
                    {activeAiBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    {activeAiBusy && aiProgress
                      ? aiProgress.p.label
                      : activePerson.bgRemoved
                      ? 'AI ব্যাকগ্রাউন্ড রিমুভ হয়েছে (আবার চালান)'
                      : 'AI দিয়ে ব্যাকগ্রাউন্ড রিমুভ করুন'}
                  </button>

                  {activeAiBusy && aiProgress && (
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-600 transition-all duration-200"
                        style={{ width: `${aiProgress.p.percent}%` }}
                      />
                    </div>
                  )}

                  {activePerson.origImg && (activePerson.bgRemoved || activePerson.enhanced) && (
                    <button
                      type="button"
                      onClick={() =>
                        updatePerson(activePerson.id, {
                          img: activePerson.origImg,
                          thumbUrl: activePerson.origImg ? imageToThumbUrl(activePerson.origImg) : null,
                          bgRemoved: false,
                          enhanced: false,
                        })
                      }
                      className="w-full text-[11px] text-slate-500 hover:text-slate-900 underline"
                    >
                      আসল ছবিতে ফিরে যান
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    নাম (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={activePerson.nameLabel}
                    onChange={(e) => updatePerson(activePerson.id, { nameLabel: e.target.value })}
                    placeholder="RAHUL DAS"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    তারিখ / DOP (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={activePerson.dateLabel}
                    onChange={(e) => updatePerson(activePerson.id, { dateLabel: e.target.value })}
                    placeholder="26-12-2026"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <SliderField
                  label="ব্রাইটনেস"
                  value={activePerson.brightness}
                  min={60}
                  max={160}
                  onChange={(v) => updatePerson(activePerson.id, { brightness: v })}
                  suffix="%"
                />
                <SliderField
                  label="কনট্রাস্ট"
                  value={activePerson.contrast}
                  min={60}
                  max={160}
                  onChange={(v) => updatePerson(activePerson.id, { contrast: v })}
                  suffix="%"
                />
                <SliderField
                  label="জুম"
                  value={Math.round(activePerson.zoom * 100)}
                  min={80}
                  max={220}
                  onChange={(v) => updatePerson(activePerson.id, { zoom: v / 100 })}
                  suffix="%"
                />
                <SliderField
                  label="উপর-নিচ পজিশন"
                  value={activePerson.offsetY}
                  min={-120}
                  max={120}
                  onChange={(v) => updatePerson(activePerson.id, { offsetY: v })}
                  suffix="px"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-slate-700">ব্যাকগ্রাউন্ড রঙ</span>
                <div className="flex items-center gap-1.5">
                  {['#ffffff', '#e0f2fe', '#dbeafe', '#f1f5f9'].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updatePerson(activePerson.id, { bgColor: col })}
                      className={`w-6 h-6 rounded border ${
                        activePerson.bgColor === col
                          ? 'border-green-700 ring-2 ring-green-200'
                          : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: col }}
                      title={col}
                    />
                  ))}
                  <input
                    type="color"
                    value={activePerson.bgColor}
                    onChange={(e) => updatePerson(activePerson.id, { bgColor: e.target.value })}
                    className="w-6 h-6 p-0 border border-slate-200 rounded cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    updatePerson(activePerson.id, {
                      brightness: 100,
                      contrast: 100,
                      zoom: 1,
                      offsetY: 0,
                    })
                  }
                  className="text-[11px] font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  রিসেট
                </button>
                <button
                  type="button"
                  onClick={applyColorsToAll}
                  className="ml-auto text-[11px] font-semibold text-green-800 hover:underline inline-flex items-center gap-1"
                >
                  {appliedFlash && <Check className="w-3 h-3 text-green-700" />}
                  {appliedFlash ? 'সবাইকে প্রয়োগ হয়েছে!' : 'রঙ ও BG সবাইকে দিন'}
                </button>
              </div>
            </div>
          )}

          {/* Shared Sheet & Print Settings */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-slate-900">পেপার ও প্রিন্ট সেটিংস</h2>

            <button
              type="button"
              onClick={() => {
                setPresetId('pass-26x34');
                setCustomWMm(26);
                setCustomHMm(34);
                setPaper('4x6');
                setOrientation('portrait');
              }}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                paper === '4x6' && orientation === 'portrait' && preset.wMm === 26 && preset.hMm === 34
                  ? 'bg-green-600 text-white border-green-600'
                  : 'bg-green-50 text-green-900 border-green-300 hover:bg-green-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              26×34 mm · 4×6 পেজ (12 কপি গ্রিড)
            </button>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ছবির সাইজ</label>
              <select
                value={presetId}
                onChange={(e) => {
                  const next = e.target.value;
                  setPresetId(next);
                  const found = PASSPORT_PRESETS.find((p) => p.id === next);
                  if (found && next !== 'custom') {
                    setCustomWMm(found.wMm);
                    setCustomHMm(found.hMm);
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PASSPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {presetId === 'custom' && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    প্রস্থ (mm)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    step={0.5}
                    value={customWMm}
                    onChange={(e) => setCustomWMm(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    উচ্চতা (mm)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={250}
                    step={0.5}
                    value={customHMm}
                    onChange={(e) => setCustomHMm(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md bg-white font-mono"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">পেপার সাইজ</label>
                <select
                  value={paper}
                  onChange={(e) => setPaper(e.target.value as 'A4' | '4x6')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="A4">A4 Sheet</option>
                  <option value="4x6">4×6 Photo Paper</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ওরিয়েন্টেশন</label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="portrait">Portrait (লম্বা)</option>
                  <option value="landscape">Landscape (আড়াআড়ি)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 font-medium">সবাইকে সমান কপি:</span>
              <div className="flex gap-1">
                {[2, 3, 4, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEqualCopiesAll(n)}
                    className="px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-green-100 text-slate-800 rounded"
                  >
                    {n}টি
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={separateRows}
                onChange={(e) => setSeparateRows(e.target.checked)}
                className="accent-green-700 rounded"
              />
              প্রতিটি ব্যক্তির ছবি আলাদা নতুন সারি (Row) থেকে শুরু হোক
            </label>

            <SliderField
              label="বর্ডার থিকনেস"
              value={borderWidth}
              min={0}
              max={8}
              onChange={setBorderWidth}
              suffix="px"
            />

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                প্রিন্ট কোয়ালিটি (Original / DPI)
              </label>
              <select
                value={printQuality}
                onChange={(e) => {
                  const next = e.target.value as PrintQualityMode;
                  setPrintQuality(next);
                  if (next === 'original') {
                    setPersons((prev) =>
                      prev.map((p) => ({ ...p, brightness: 100, contrast: 100 }))
                    );
                  }
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {PRINT_QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                আউটপুট: {qualitySpec.outW}×{qualitySpec.outH} px · {qualitySpec.effectiveDpi} DPI
                {qualitySpec.isOriginal ? ' · Lossless PNG' : ' · Exact DPI Metadata'}
                {qualitySpec.capped ? ` (${paper}-এর নিরাপদ সর্বোচ্চ)` : ''}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                disabled={exporting}
                onClick={() => exportSheet('png')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                PNG ({qualitySpec.isOriginal ? 'Original' : `${qualitySpec.effectiveDpi} DPI`})
              </button>
              <button
                disabled={exporting}
                onClick={() => exportSheet('jpeg')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                JPG ({qualitySpec.effectiveDpi} DPI)
              </button>
              <button
                disabled={exporting}
                onClick={exportExactPdf}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                PDF ডাউনলোড ({paper} · {preset.wMm}×{preset.hMm} mm)
              </button>
              <button
                disabled={exporting}
                onClick={handleExactPrint}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5" />
                সরাসরি প্রিন্ট ({paper} · মার্জিন ০)
              </button>
            </div>
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
            <span>
              লাইভ শিট প্রিভিউ · {paper} ({orientation === 'portrait' ? 'Portrait' : 'Landscape'}) ·{' '}
              {preset.wMm}×{preset.hMm} mm ·{' '}
              <strong className="text-green-800">{sheetInfo.placed} কপি</strong> বসেছে (সর্বোচ্চ{' '}
              {sheetInfo.capacity} কপি, {sheetInfo.cols}×{sheetInfo.maxRows} গ্রিড)
            </span>
            {sheetInfo.requested > sheetInfo.capacity && (
              <span className="text-amber-700 font-semibold">
                মোট {sheetInfo.requested} কপি দিয়েছেন — বাকি {sheetInfo.requested - sheetInfo.capacity}টি কাট হচ্ছে (A4 নিন বা কপি কমান)
              </span>
            )}
          </div>

          <div className="relative bg-slate-100 rounded-lg p-4 flex items-center justify-center overflow-hidden min-h-[440px]">
            <canvas
              ref={canvasRef}
              className="print-area max-w-full max-h-[680px] bg-white shadow-sm border border-slate-200"
            />
            <WatermarkOverlay active={!hasActiveAccess} />
          </div>
        </div>
      </div>

      {cropOpen && activePerson?.img && (
        <ImageCropperModal
          image={activePerson.img}
          title={`${activePerson.label}-এর ছবি কাস্টম ক্রপ করুন`}
          initialAspect={
            presetId === 'custom'
              ? 'custom'
              : presetId === 'pass-26x34'
              ? 'pass-26x34'
              : presetId === 'us-visa'
              ? 'square'
              : presetId === 'pan'
              ? 'pan'
              : 'passport'
          }
          customRatio={presetId === 'custom' ? preset.wMm / preset.hMm : null}
          customRatioLabel={`কাস্টম ${preset.wMm}×${preset.hMm}`}
          onApply={(cropped) => {
            updatePerson(activePerson.id, {
              img: cropped,
              thumbUrl: imageToThumbUrl(cropped),
              origImg: activePerson.bgRemoved ? activePerson.origImg : cropped,
              sourceFile: activePerson.bgRemoved ? activePerson.sourceFile : null,
              zoom: 1,
              offsetY: 0,
            });
            setCropOpen(false);
          }}
          onCancel={() => setCropOpen(false)}
        />
      )}
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-green-700"
      />
    </div>
  );
}
