import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { FarmerCardData } from './farmerCardEngine';
import { applyShopLogoWatermark } from './watermark';

export const AGRISTACK_LOGO_PATH = '/assets/aistudio/Agristack_header_logo__1__210eb96d.png';

export type FarmerNewDesignId =
  | 'royal'
  | 'contour'
  | 'aurora'
  | 'teal-curve'
  | 'mustard'
  | 'blue-slant'
  | 'alpona'
  | 'tiles'
  | 'sunrise'
  | 'leaf-panel'
  | 'black-gold'
  | 'green-wave';

export type FarmerDpiOption = 300 | 600;

export interface FarmerNewDesignMeta {
  id: FarmerNewDesignId;
  nameEn: string;
  nameBn: string;
  swatch: string;
  swatch2: string;
  dark?: boolean;
}

export const FARMER_NEW_DESIGNS: FarmerNewDesignMeta[] = [
  { id: 'royal', nameEn: 'Sapphire Gold', nameBn: 'স্যাফায়ার গোল্ড', swatch: '#0b2545', swatch2: '#e2b857' },
  { id: 'contour', nameEn: 'Botanical Sage', nameBn: 'বোটানিক্যাল সেজ', swatch: '#1b5e3c', swatch2: '#c9eccf' },
  { id: 'aurora', nameEn: 'Twilight Prism', nameBn: 'টুইলাইট প্রিজম', swatch: '#0f766e', swatch2: '#c026d3' },
  { id: 'teal-curve', nameEn: 'Ocean Amber Arc', nameBn: 'ওশান অ্যাম্বার আর্ক', swatch: '#0b4f6c', swatch2: '#f59e0b' },
  { id: 'mustard', nameEn: 'Honey Espresso', nameBn: 'হানি এসপ্রেসো', swatch: '#f59e0b', swatch2: '#1f1b16' },
  { id: 'blue-slant', nameEn: 'Cobalt Emerald', nameBn: 'কোবাল্ট এমারেল্ড', swatch: '#1e3a8a', swatch2: '#10b981' },
  { id: 'alpona', nameEn: 'Royal Wine Lotus', nameBn: 'রয়্যাল ওয়াইন লোটাস', swatch: '#6d102a', swatch2: '#cfa043' },
  { id: 'tiles', nameEn: 'Emerald Bento', nameBn: 'এমারেল্ড বেন্টো', swatch: '#047857', swatch2: '#fbbf24' },
  { id: 'sunrise', nameEn: 'Golden Dawn', nameBn: 'গোল্ডেন ডন', swatch: '#ea580c', swatch2: '#166534' },
  { id: 'leaf-panel', nameEn: 'Jade Split', nameBn: 'জেড স্প্লিট', swatch: '#064e3b', swatch2: '#a3e635' },
  { id: 'black-gold', nameEn: 'Obsidian Rose Gold', nameBn: 'অবসিডিয়ান রোজ গোল্ড', swatch: '#111a1e', swatch2: '#e6b878', dark: true },
  { id: 'green-wave', nameEn: 'Saffron Emerald Wave', nameBn: 'স্যাফরন এমারেল্ড ওয়েভ', swatch: '#059669', swatch2: '#f59e0b' },
];

const SANS_FONT = '"Hind Siliguri", "Plus Jakarta Sans", sans-serif';
const SERIF_FONT = '"Playfair Display", Georgia, "Hind Siliguri", serif';
const FOOTER_TEXT =
  'সরকার প্রদত্ত কার্ড নয় • শুধু নিজের ব্যবহারের জন্য | Not a Government-issued card • For personal use only';

const bW = 1011;
const bH = 638;
const footerH = 40;

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;

function loadAgriStackLogo(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (cachedLogoPromise) return cachedLogoPromise;
  cachedLogoPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      cachedLogoPromise = null;
      resolve(null);
    };
    img.src = AGRISTACK_LOGO_PATH;
  });
  return cachedLogoPromise;
}

export function formatAadhaarDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 12);
  if (!digits) return '';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Draw the AgriStack header logo inside a crisp pill/badge so it stays high-contrast on both
 * dark and light card headers without stretching or distorting aspect ratio.
 */
function drawAgriStackBadge(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  opts?: {
    bg?: string;
    border?: string;
    borderWidth?: number;
    radius?: number;
    padX?: number;
    padY?: number;
    shadow?: boolean;
  }
) {
  const bg = opts?.bg ?? 'rgba(255,255,255,0.97)';
  const border = opts?.border ?? 'rgba(15,23,42,0.12)';
  const borderWidth = opts?.borderWidth ?? 1.5;
  const radius = opts?.radius ?? Math.min(14, h * 0.28);
  const padX = opts?.padX ?? 12;
  const padY = opts?.padY ?? 6;

  ctx.save();
  if (opts?.shadow !== false) {
    ctx.shadowColor = 'rgba(0,0,0,0.16)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
  }
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();

  if (borderWidth > 0 && border) {
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.strokeStyle = border;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
  }

  const innerW = Math.max(10, w - padX * 2);
  const innerH = Math.max(10, h - padY * 2);

  if (logo && logo.naturalWidth > 0 && logo.naturalHeight > 0) {
    const ratio = logo.naturalWidth / logo.naturalHeight;
    let dw = innerW;
    let dh = dw / ratio;
    if (dh > innerH) {
      dh = innerH;
      dw = dh * ratio;
    }
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(logo, dx, dy, dw, dh);
  } else {
    // Graceful text fallback if logo image hasn't finished loading
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.round(h * 0.44)}px ${SANS_FONT}`;
    ctx.fillStyle = '#064e3b';
    ctx.fillText('AgriStack', x + w / 2, y + h / 2 + 1);
    ctx.restore();
  }
}

function drawPhotoCover(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  darkBg = false
) {
  if (photo && photo.width > 0 && photo.height > 0) {
    const scale = Math.max(w / photo.width, h / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.drawImage(photo, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = darkBg ? '#1f2b30' : '#e5e7eb';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = darkBg ? '#9ca3af' : '#64748b';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ফটো নেই', x + w / 2, y + h / 2);
  }
}

function drawPhotoInRect(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  borderColor?: string,
  borderWidth = 4,
  darkBg = false
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.clip();
  drawPhotoCover(ctx, photo, x, y, w, h, darkBg);
  ctx.restore();
  if (borderColor && borderWidth > 0) {
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
  }
}

function drawPhotoCircle(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  borderColor?: string,
  borderWidth = 5
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  drawPhotoCover(ctx, photo, cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
  if (borderColor && borderWidth > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
  }
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  bg: string,
  textColor = '#ffffff',
  topAccent?: string,
  topAccentH = 3
) {
  if (topAccent) {
    ctx.fillStyle = topAccent;
    ctx.fillRect(0, bH - footerH - topAccentH, bW, topAccentH);
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, bH - footerH, bW, footerH);
  ctx.fillStyle = textColor;
  ctx.font = `600 16.5px ${SANS_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(FOOTER_TEXT, bW / 2, bH - footerH / 2 + 1, bW - 36);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 8
) {
  const words = text.split(/\s+/);
  let line = '';
  let cy = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineHeight;
      lineCount++;
      if (lineCount >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && lineCount < maxLines) {
    ctx.fillText(line, x, cy);
  }
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
  lw = 5
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function drawDotMatrix(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  step: number,
  r: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  for (let x = ox; x <= ox + w; x += step) {
    for (let y = oy; y <= oy + h; y += step) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawDiamondPattern(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  w: number,
  h: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  for (let x = ox - h; x < ox + w + h; x += size) {
    ctx.beginPath();
    ctx.moveTo(x, oy);
    ctx.lineTo(x + h, oy + h);
    ctx.moveTo(x, oy + h);
    ctx.lineTo(x + h, oy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAlponaCorner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  alpha = 0.65
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.54, 0, Math.PI * 2);
  ctx.stroke();
  const petals = 12;
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / petals);
    ctx.beginPath();
    ctx.ellipse(radius * 0.74, 0, radius * 0.21, radius * 0.085, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radius * 1.01, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawWheatStalk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  tilt: number,
  color: string,
  alpha = 0.9
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, height);
  ctx.stroke();
  const grains = 6;
  for (let i = 0; i < grains; i++) {
    const gy = i * (height * 0.115) + 8;
    ctx.save();
    ctx.translate(0, gy);
    ctx.rotate(-0.45);
    ctx.beginPath();
    ctx.ellipse(-8.5, 0, 9.5, 3.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(0, gy);
    ctx.rotate(0.45);
    ctx.beginPath();
    ctx.ellipse(8.5, 0, 9.5, 3.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawBackBottomRow(
  ctx: CanvasRenderingContext2D,
  data: FarmerCardData,
  aadhaar: string,
  labelColor: string,
  valueColor: string,
  lineColor: string,
  xLeft = 36,
  xRight = bW - 36,
  yLine = 498
) {
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(xLeft, yLine);
  ctx.lineTo(xRight, yLine);
  ctx.stroke();

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = labelColor;
  ctx.font = `600 15px ${SANS_FONT}`;
  ctx.fillText('তারিখ / Date', xLeft, yLine + 10);
  ctx.fillStyle = valueColor;
  ctx.font = `700 27px ${SANS_FONT}`;
  ctx.fillText(data.consentDate || '—', xLeft, yLine + 30);

  if (aadhaar) {
    const midX = (xLeft + xRight) / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = labelColor;
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('আধার নম্বর / Aadhaar No.', midX, yLine + 10);
    ctx.fillStyle = valueColor;
    ctx.font = `700 23px ${SANS_FONT}`;
    ctx.fillText(aadhaar, midX, yLine + 33);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = labelColor;
  ctx.font = `600 15px ${SANS_FONT}`;
  ctx.fillText('কৃষকের নাম / Farmer Name', xRight, yLine + 10);
  ctx.fillStyle = valueColor;
  ctx.font = `700 25px ${SANS_FONT}`;
  const dispName = (data.nameEn || data.nameBn || '—').slice(0, 26);
  ctx.fillText(dispName, xRight, yLine + 31);
}

const CONSENT_P1 =
  'I agree to share my identity information and Aadhaar number with the State and Central Governments for e-KYC or Yes/No authentication with UIDAI for AgriStack, and consent to seed my data into the Farmer Registry for delivering government services and welfare benefits, including Direct Benefit Transfer (DBT).';
const CONSENT_P2 =
  'Furthermore, I give my consent to use my data available in Pradhan Mantri Kisan Samman Nidhi, Pradhan Mantri Fasal Bima Yojana, State Direct Benefit Transfer Project, and other schemes of the Agriculture Department, as well as Record of Rights data of the Revenue Department, for the creation of required Farmer Registry databases to be used for the Digital Public Infrastructure.';

function drawStandardFieldRows(
  ctx: CanvasRenderingContext2D,
  data: FarmerCardData,
  aadhaar: string,
  opts: {
    x: number;
    w: number;
    yStart: number;
    rowH: number;
    labelColor: string;
    valueColor: string;
    lineColor: string;
    showOuterGrid?: boolean;
    stripeBg?: string;
  }
) {
  const { x, w, yStart, rowH, labelColor, valueColor, lineColor, showOuterGrid, stripeBg } = opts;
  const r1y = yStart;
  const r2y = yStart + rowH;
  const r3y = yStart + rowH * 2;
  const r3h = Math.round(rowH * 1.15);

  if (stripeBg) {
    ctx.fillStyle = stripeBg;
    ctx.fillRect(x, r2y, w, rowH);
  }

  const c1 = [
    { frac: 0.19, label: 'লিঙ্গ / Gender', val: data.gender || '—' },
    { frac: 0.19, label: 'শ্রেণি / Category', val: data.category || '—' },
    { frac: 0.22, label: 'জন্ম তারিখ / DOB', val: data.dob || '—' },
    { frac: 0.15, label: 'বয়স / Age', val: data.age || '—' },
    { frac: 0.25, label: 'Identifier Name', val: data.identifierNameBn || '—', sub: data.identifierNameEn || '' },
  ];

  const c2 = [
    { frac: 0.23, label: 'মোবাইল / Mobile', val: data.mobile || '—' },
    { frac: 0.18, label: 'ইমেল / Email', val: data.email || '—' },
    { frac: 0.15, label: 'ধরন / Type', val: data.farmerType || 'Owner' },
    { frac: 0.44, label: 'পেশা / Occupation', val: data.occupation || 'Farmer' },
  ];

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = showOuterGrid ? 1.4 : 1.1;

  if (showOuterGrid) {
    ctx.strokeRect(x, r1y, w, rowH * 2 + r3h);
  }
  ctx.beginPath();
  ctx.moveTo(x, r2y);
  ctx.lineTo(x + w, r2y);
  ctx.moveTo(x, r3y);
  ctx.lineTo(x + w, r3y);
  ctx.stroke();

  let cx = x;
  c1.forEach((cell, idx) => {
    const cw = w * cell.frac;
    if (showOuterGrid && idx > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, r1y);
      ctx.lineTo(cx, r2y);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = labelColor;
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText(cell.label, cx + 10, r1y + 7, cw - 16);
    ctx.fillStyle = valueColor;
    ctx.font = cell.sub ? `600 17.5px ${SANS_FONT}` : `700 21.5px ${SANS_FONT}`;
    ctx.fillText(cell.val, cx + 10, r1y + 27, cw - 16);
    if (cell.sub) {
      ctx.font = `500 13.5px ${SANS_FONT}`;
      ctx.fillText(cell.sub, cx + 10, r1y + 46, cw - 16);
    }
    cx += cw;
  });

  cx = x;
  c2.forEach((cell, idx) => {
    const cw = w * cell.frac;
    if (showOuterGrid && idx > 0) {
      ctx.beginPath();
      ctx.moveTo(cx, r2y);
      ctx.lineTo(cx, r3y);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = labelColor;
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText(cell.label, cx + 10, r2y + 7, cw - 16);
    ctx.fillStyle = valueColor;
    ctx.font = `700 20.5px ${SANS_FONT}`;
    ctx.fillText(cell.val, cx + 10, r2y + 27, cw - 16);
    cx += cw;
  });

  const addrMaxW = aadhaar ? w * 0.65 - 16 : w - 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = labelColor;
  ctx.font = `600 14.5px ${SANS_FONT}`;
  ctx.fillText('ঠিকানা / Address', x + 10, r3y + 7);
  ctx.fillStyle = valueColor;
  ctx.font = `600 18.5px ${SANS_FONT}`;
  ctx.fillText(data.addressEn || '—', x + 10, r3y + 27, addrMaxW);
  ctx.font = `500 17.5px ${SANS_FONT}`;
  ctx.fillText(data.addressBn || '', x + 10, r3y + 48, addrMaxW);

  if (aadhaar) {
    const ax = x + w * 0.68;
    if (showOuterGrid) {
      ctx.beginPath();
      ctx.moveTo(ax, r3y);
      ctx.lineTo(ax, r3y + r3h);
      ctx.stroke();
    }
    ctx.fillStyle = labelColor;
    ctx.font = `600 13.5px ${SANS_FONT}`;
    ctx.fillText('আধার নম্বর / Aadhaar No.', ax + 12, r3y + 10);
    ctx.fillStyle = valueColor;
    ctx.font = `700 23.5px ${SANS_FONT}`;
    ctx.fillText(aadhaar, ax + 12, r3y + 33, w * 0.32 - 20);
  }
}

// ===========================================================================
// 1. SAPPHIRE GOLD (refreshed arch header + striped grid + AgriStack badge)
// ===========================================================================
function renderRoyal(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(0, 0, bW, bH);

  // Subtle curved sapphire header with champagne trim
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, 108);
  ctx.quadraticCurveTo(bW / 2, 134, 0, 108);
  ctx.closePath();
  ctx.fillStyle = '#d9b04c';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, 101);
  ctx.quadraticCurveTo(bW / 2, 127, 0, 101);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, 0, bW, 120);
  hg.addColorStop(0, '#0b2545');
  hg.addColorStop(0.5, '#134074');
  hg.addColorStop(1, '#0d2b52');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.clip();
  drawDiamondPattern(ctx, 0, 0, bW, 130, 56, 'rgba(232,196,104,0.12)');
  ctx.restore();

  // Outer fine gold frame inside card
  drawRoundedRect(ctx, 16, 126, bW - 32, bH - footerH - 138, 16);
  ctx.strokeStyle = 'rgba(202,162,72,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  if (side === 'front') {
    // AgriStack logo badge left, FARMER ID title center-right
    drawAgriStackBadge(ctx, logo, 34, 24, 198, 56, {
      border: '#e2b857',
      borderWidth: 2.2,
    });

    const titleGrad = ctx.createLinearGradient(0, 24, 0, 88);
    titleGrad.addColorStop(0, '#fff3c4');
    titleGrad.addColorStop(1, '#d8aa45');
    ctx.fillStyle = titleGrad;
    ctx.font = `800 58px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FARMER ID', 562, 54);

    // Subtle right emblem badge text
    ctx.fillStyle = '#f5dea0';
    ctx.font = `700 13px ${SANS_FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('DIGITAL PROFILE', bW - 38, 42);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `500 12px ${SANS_FONT}`;
    ctx.fillText('CR80 PRINT EDITION', bW - 38, 62);

    // Photo on the RIGHT with champagne double frame
    drawRoundedRect(ctx, 796, 146, 178, 210, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    drawPhotoInRect(ctx, photo, 804, 154, 162, 194, 10, '#c89b3c', 3);
    drawCornerBrackets(ctx, 790, 140, 190, 222, 22, '#134074', 4.5);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0b2545';
    ctx.font = `700 44px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 38, 146, 728);
    ctx.fillStyle = '#334155';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 38, 200, 728);

    ctx.strokeStyle = '#d9b04c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, 246);
    ctx.lineTo(758, 246);
    ctx.stroke();

    ctx.fillStyle = '#5a6375';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 38, 260);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 38, 288, 360);

    ctx.fillStyle = '#5a6375';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 416, 260);
    drawRoundedRect(ctx, 412, 284, 346, 54, 12);
    ctx.fillStyle = '#0b2545';
    ctx.fill();
    ctx.strokeStyle = '#e2b857';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `700 36px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 412 + 173, 312, 326);

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 34,
      w: bW - 68,
      yStart: 368,
      rowH: 67,
      labelColor: '#4c5b75',
      valueColor: '#0f172a',
      lineColor: '#c3cede',
      showOuterGrid: true,
      stripeBg: 'rgba(19,64,116,0.05)',
    });
  } else {
    drawAgriStackBadge(ctx, logo, 34, 24, 190, 54, {
      border: '#e2b857',
      borderWidth: 2,
    });
    ctx.fillStyle = '#fff3c4';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('জমির তথ্য / Land Ownership Summary', bW - 38, 52, 720);

    drawRoundedRect(ctx, 40, 148, 530, 96, 14);
    ctx.fillStyle = '#eef3fa';
    ctx.fill();
    ctx.strokeStyle = '#134074';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4c5b75';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 305, 174);
    ctx.fillStyle = '#0b2545';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 252, 218);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 426, 224);

    drawRoundedRect(ctx, 598, 148, 372, 96, 14);
    ctx.fillStyle = '#0b2545';
    ctx.fill();
    ctx.strokeStyle = '#e2b857';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#f5dea0';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 784, 174);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 784, 218);

    ctx.strokeStyle = '#d9b04c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 272);
    ctx.lineTo(324, 272);
    ctx.moveTo(687, 272);
    ctx.lineTo(bW - 40, 272);
    ctx.stroke();
    ctx.fillStyle = '#0b2545';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('◆  সম্মতিপত্র / Consent (Annexure)  ◆', bW / 2, 272);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1e293b';
    ctx.font = `500 18.5px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 42, 298, bW - 84, 25, 4);
    wrapText(ctx, CONSENT_P2, 42, 400, bW - 84, 25, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#4c5b75', '#0b2545', '#cbd5e1', 42, bW - 42, 496);
  }

  drawFooter(ctx, '#0b2545', '#fff8dc', '#e2b857', 3);
}

// ===========================================================================
// 2. BOTANICAL SAGE (refreshed forest waves + diagonal contour + AgriStack)
// ===========================================================================
function drawSageWaves(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = 'rgba(27,94,60,0.12)';
  ctx.lineWidth = 2;
  for (let i = -3; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 48);
    ctx.bezierCurveTo(340, i * 48 - 70, 680, i * 48 + 70, bW, i * 48 - 20);
    ctx.stroke();
  }
  ctx.restore();
  drawDotMatrix(ctx, 28, 18, 150, 72, 16, 2, 'rgba(27,94,60,0.14)');
}

function renderContour(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  const bg = ctx.createLinearGradient(0, 0, bW, bH);
  bg.addColorStop(0, '#edf8ef');
  bg.addColorStop(1, '#dcf1df');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, bW, bH);
  drawSageWaves(ctx);

  // Forest top accent bar
  ctx.fillStyle = '#1b5e3c';
  ctx.fillRect(0, 0, bW, 8);

  if (side === 'front') {
    // AgriStack logo badge + FARMER ID left
    drawAgriStackBadge(ctx, logo, 34, 24, 198, 54, {
      border: '#1b5e3c',
      borderWidth: 1.8,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#14532d';
    ctx.font = `800 54px ${SANS_FONT}`;
    ctx.fillText('FARMER ID', 252, 52);

    // Emerald rounded photo top-right with double outline
    drawPhotoInRect(ctx, photo, 766, 26, 212, 264, 28, '#1b5e3c', 5);
    drawRoundedRect(ctx, 756, 18, 232, 280, 32);
    ctx.strokeStyle = 'rgba(27,94,60,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#14532d';
    ctx.font = `700 44px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 34, 102, 700);
    ctx.fillStyle = '#1f2937';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 34, 158, 700);

    drawRoundedRect(ctx, 34, 210, 320, 82, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();
    ctx.strokeStyle = '#9dd4ae';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#2d6a4f';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 48, 222);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 48, 248, 294);

    drawRoundedRect(ctx, 370, 210, 368, 82, 14);
    ctx.fillStyle = '#1b5e3c';
    ctx.fill();
    ctx.fillStyle = '#bbf7d0';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('ফার্মার আইডি / Farmer ID', 554, 222);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 36px ${SANS_FONT}`;
    ctx.fillText(data.farmerId || '—', 554, 244, 342);

    // Lower white card
    drawRoundedRect(ctx, 26, 312, bW - 52, 268, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.strokeStyle = '#b7e0c2';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 34,
      w: bW - 68,
      yStart: 324,
      rowH: 77,
      labelColor: '#2d6a4f',
      valueColor: '#0f172a',
      lineColor: '#d4eadb',
    });
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#14532d';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 36, 56);
    drawAgriStackBadge(ctx, logo, bW - 224, 26, 188, 54, {
      border: '#1b5e3c',
      borderWidth: 1.8,
    });

    drawRoundedRect(ctx, 34, 102, 554, 100, 18);
    ctx.fillStyle = '#1b5e3c';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#bbf7d0';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 311, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 260, 174);
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('Hectare', 432, 180);

    drawRoundedRect(ctx, 610, 102, 366, 100, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1b5e3c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#2d6a4f';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 793, 128);
    ctx.fillStyle = '#14532d';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 793, 174);

    drawRoundedRect(ctx, 26, 222, bW - 52, 358, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    ctx.strokeStyle = '#b7e0c2';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#14532d';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 46, 248);
    ctx.strokeStyle = '#9dd4ae';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(324, 248);
    ctx.lineTo(bW - 46, 248);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1e293b';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 46, 274, bW - 92, 26, 4);
    wrapText(ctx, CONSENT_P2, 46, 384, bW - 92, 26, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#2d6a4f', '#14532d', '#d4eadb', 46, bW - 46, 496);
  }

  drawFooter(ctx, '#14532d', '#f0fdf4', '#6aa84f', 3);
}

// ===========================================================================
// 3. TWILIGHT PRISM (refreshed teal-indigo-magenta glass card + AgriStack)
// ===========================================================================
function drawPrismBg(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, bW, bH);
  g.addColorStop(0, '#0f766e');
  g.addColorStop(0.5, '#4338ca');
  g.addColorStop(1, '#a21caf');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, bW, bH);

  // Diagonal frosted glass light ribbons
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(560, 0);
  ctx.lineTo(760, 0);
  ctx.lineTo(420, bH);
  ctx.lineTo(220, bH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  ctx.moveTo(810, 0);
  ctx.lineTo(940, 0);
  ctx.lineTo(660, bH);
  ctx.lineTo(530, bH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const glow = ctx.createRadialGradient(880, 120, 20, 880, 120, 310);
  glow.addColorStop(0, 'rgba(244,114,182,0.45)');
  glow.addColorStop(1, 'rgba(244,114,182,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, bW, bH);
}

function renderAurora(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  drawPrismBg(ctx);

  if (side === 'front') {
    drawPhotoInRect(ctx, photo, 34, 28, 198, 244, 26, 'rgba(255,255,255,0.95)', 6);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 62px ${SANS_FONT}`;
    ctx.fillText('FARMER ID', 260, 62);

    // AgriStack logo badge top-right
    drawAgriStackBadge(ctx, logo, bW - 236, 32, 202, 58, {
      border: 'rgba(255,255,255,0.9)',
      borderWidth: 2,
    });

    // Top frosted card
    drawRoundedRect(ctx, 258, 114, 718, 158, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fill();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#4c1d95';
    ctx.font = `700 40px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 286, 128, 354);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 25px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 286, 178, 354);

    ctx.fillStyle = '#64748b';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 286, 214);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 286, 236, 354);

    ctx.fillStyle = '#64748b';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('ফার্মার আইডি / Farmer ID', 804, 134);
    drawRoundedRect(ctx, 654, 162, 300, 58, 29);
    const pillG = ctx.createLinearGradient(654, 162, 954, 220);
    pillG.addColorStop(0, '#4338ca');
    pillG.addColorStop(1, '#9333ea');
    ctx.fillStyle = pillG;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 804, 192, 276);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f766e';
    ctx.font = `700 14px ${SANS_FONT}`;
    ctx.fillText('DIGITAL KRISHAK CARD', 804, 236);

    // Lower frosted white panel
    drawRoundedRect(ctx, 30, 292, bW - 60, 288, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 42,
      w: bW - 84,
      yStart: 306,
      rowH: 81,
      labelColor: '#5b5377',
      valueColor: '#0f172a',
      lineColor: '#e2dbf0',
    });
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 36, 50);
    drawAgriStackBadge(ctx, logo, bW - 224, 22, 190, 54, {
      border: 'rgba(255,255,255,0.88)',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 34, 92, 546, 98, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5f3ff';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 307, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 256, 162);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 428, 168);

    drawRoundedRect(ctx, 606, 92, 370, 98, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5f3ff';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 791, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 791, 162);

    drawRoundedRect(ctx, 30, 210, bW - 60, 368, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#4338ca';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 52, 236);
    ctx.strokeStyle = '#c4b5fd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(328, 236);
    ctx.lineTo(bW - 52, 236);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 52, 264, bW - 104, 26, 4);
    wrapText(ctx, CONSENT_P2, 52, 376, bW - 104, 26, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#5b5377', '#312e81', '#e5e0f4', 52, bW - 52, 492);
  }

  drawFooter(ctx, '#1e1b4b', '#f8fafc');
}

// ===========================================================================
// 4. OCEAN AMBER ARC (flipped curved panel to LEFT + amber accent + dots)
// ===========================================================================
function drawOceanLeftCurve(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // Amber outer curve
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(324, 0);
  ctx.bezierCurveTo(388, 195, 272, 400, 326, bH);
  ctx.lineTo(0, bH);
  ctx.closePath();
  ctx.fillStyle = '#f59e0b';
  ctx.fill();

  // Sky tint inner stripe
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(310, 0);
  ctx.bezierCurveTo(374, 195, 258, 400, 312, bH);
  ctx.lineTo(0, bH);
  ctx.closePath();
  ctx.fillStyle = '#bae6fd';
  ctx.fill();

  // Deep ocean panel
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(294, 0);
  ctx.bezierCurveTo(358, 195, 242, 400, 296, bH);
  ctx.lineTo(0, bH);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, 0, 310, bH);
  tg.addColorStop(0, '#0b4f6c');
  tg.addColorStop(1, '#082f49');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.clip();
  drawDotMatrix(ctx, 18, 300, 300, 300, 24, 2.2, 'rgba(255,255,255,0.11)');
  ctx.restore();
}

function renderTealCurve(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, bW, bH);
  drawOceanLeftCurve(ctx);

  if (side === 'front') {
    // Left ocean panel: circular photo + Farmer ID pill + mobile + enrollment
    drawPhotoCircle(ctx, photo, 152, 138, 108, '#f59e0b', 6);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 152, 268);

    drawRoundedRect(ctx, 26, 296, 250, 56, 28);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.fillStyle = '#082f49';
    ctx.font = `800 31px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 151, 325, 228);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('মোবাইল / Mobile', 150, 378);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.mobile || '—', 150, 404, 240);

    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 150, 460);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 19px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 150, 488, 254);

    // Right white panel: Header + AgriStack logo badge + clean details grid
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0b4f6c';
    ctx.font = `800 50px ${SERIF_FONT}`;
    ctx.fillText('FARMER ID', 376, 26);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(376, 86, 130, 6);

    drawAgriStackBadge(ctx, logo, bW - 224, 26, 190, 54, {
      border: '#cbd5e1',
      borderWidth: 1.6,
    });

    ctx.fillStyle = '#0b4f6c';
    ctx.font = `700 40px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 376, 110, 600);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 376, 162, 600);

    const drawMiniCell = (lx: number, ly: number, mw: number, label: string, val: string, sub?: string) => {
      ctx.fillStyle = '#475569';
      ctx.font = `600 14.5px ${SANS_FONT}`;
      ctx.fillText(label, lx, ly, mw);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 21px ${SANS_FONT}`;
      ctx.fillText(val, lx, ly + 22, mw);
      if (sub) {
        ctx.font = `500 14px ${SANS_FONT}`;
        ctx.fillText(sub, lx, ly + 44, mw);
      }
    };
    const drawLine = (y: number) => {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(376, y);
      ctx.lineTo(978, y);
      ctx.stroke();
    };
    drawMiniCell(376, 218, 175, 'লিঙ্গ / Gender', data.gender || '—');
    drawMiniCell(562, 218, 190, 'শ্রেণি / Category', data.category || '—');
    drawMiniCell(768, 218, 210, 'জন্ম তারিখ / DOB', data.dob || '—');
    drawLine(278);

    drawMiniCell(376, 290, 140, 'বয়স / Age', data.age || '—');
    drawMiniCell(538, 290, 260, 'Identifier Name', data.identifierNameBn || '—', data.identifierNameEn || '');
    drawMiniCell(816, 290, 162, 'ধরন / Type', data.farmerType || 'Owner');
    drawLine(368);

    drawMiniCell(376, 380, 195, 'ইমেল / Email', data.email || '—');
    drawMiniCell(584, 380, 394, 'পেশা / Occupation', data.occupation || 'Farmer');
    drawLine(444);

    drawMiniCell(376, 456, aadhaar ? 345 : 600, 'ঠিকানা / Address', data.addressEn || '—', data.addressBn || '');
    if (aadhaar) {
      drawMiniCell(738, 456, 240, 'আধার / Aadhaar No.', aadhaar);
    }
  } else {
    // Back left ocean summary
    drawAgriStackBadge(ctx, logo, 54, 28, 190, 52, {
      border: '#f59e0b',
      borderWidth: 2,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য', 148, 102);
    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('Land Ownership Summary', 148, 144);

    drawRoundedRect(ctx, 28, 190, 240, 134, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,158,11,0.7)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ', 148, 208);
    ctx.fillText('Total Land Area', 148, 228);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 120, 266);
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('Hectare', 222, 276);

    drawRoundedRect(ctx, 28, 352, 240, 134, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bae6fd';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা', 148, 372);
    ctx.fillText('Lands Owned', 148, 392);
    ctx.fillStyle = '#fbbf24';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 148, 420);

    // Back right consent
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0b4f6c';
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 376, 48);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(656, 48);
    ctx.lineTo(976, 48);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 18.5px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 376, 80, 600, 26, 6);
    wrapText(ctx, CONSENT_P2, 376, 250, 600, 26, 7);

    drawBackBottomRow(ctx, data, aadhaar, '#475569', '#0b4f6c', '#cbd5e1', 376, 976, 496);
  }

  drawFooter(ctx, '#082f49', '#f8fafc', '#f59e0b', 3);
}

// ===========================================================================
// 5. HONEY ESPRESSO (warm amber gradient + diamond notch ticket strip)
// ===========================================================================
function drawHoneyBase(ctx: CanvasRenderingContext2D, stripLabel: string) {
  const bg = ctx.createLinearGradient(140, 0, bW, bH);
  bg.addColorStop(0, '#fcd34d');
  bg.addColorStop(1, '#f59e0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, bW, bH);

  drawWheatStalk(ctx, 900, 120, 440, 0.24, '#fef3c7', 0.45);
  drawWheatStalk(ctx, 972, 165, 390, 0.14, '#fef3c7', 0.4);

  // Dark espresso left strip with diamond cut edge
  ctx.fillStyle = '#1f1b16';
  ctx.fillRect(0, 0, 142, bH);
  ctx.fillStyle = '#fcd34d';
  for (let y = 20; y < bH - footerH; y += 28) {
    ctx.beginPath();
    ctx.moveTo(142, y - 7);
    ctx.lineTo(150, y);
    ctx.lineTo(142, y + 7);
    ctx.lineTo(134, y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.translate(72, 300);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 62px ${SANS_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(stripLabel, 0, 0);
  ctx.restore();
}

function renderMustard(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  drawHoneyBase(ctx, side === 'front' ? 'FARMER ID' : 'LAND DETAILS');

  if (side === 'front') {
    // Top row: AgriStack logo badge + subtle tag
    drawAgriStackBadge(ctx, logo, 180, 18, 190, 50, {
      border: '#1f1b16',
      borderWidth: 2,
    });
    drawRoundedRect(ctx, 384, 29, 178, 28, 14);
    ctx.fillStyle = '#1f1b16';
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 13px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DIGITAL KRISHAK ID', 473, 44);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1f1b16';
    ctx.font = `700 44px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 180, 78, 558);
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 180, 134, 558);

    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Farmer Enrollment Number', 180, 176);
    ctx.font = `700 25px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 180, 199, 558);

    drawRoundedRect(ctx, 180, 236, 556, 54, 12);
    ctx.fillStyle = '#1f1b16';
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = `700 36px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 180 + 278, 264, 520);

    drawPhotoInRect(ctx, photo, 764, 24, 208, 260, 14, '#1f1b16', 5.5);

    drawRoundedRect(ctx, 174, 306, 804, 274, 16);
    ctx.fillStyle = 'rgba(255,252,240,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(31,27,22,0.3)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 180,
      w: 792,
      yStart: 314,
      rowH: 78,
      labelColor: '#5c4410',
      valueColor: '#1f1b16',
      lineColor: 'rgba(31,27,22,0.28)',
    });
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1f1b16';
    ctx.font = `700 30px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 180, 44, 590);

    drawAgriStackBadge(ctx, logo, bW - 220, 18, 184, 50, {
      border: '#1f1b16',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 180, 82, 476, 102, 14);
    ctx.fillStyle = '#1f1b16';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 418, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 368, 152);
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('Hectare', 536, 158);

    drawRoundedRect(ctx, 678, 82, 298, 102, 14);
    ctx.fillStyle = '#fffcf0';
    ctx.fill();
    ctx.strokeStyle = '#1f1b16';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#5c4410';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 827, 108);
    ctx.fillStyle = '#1f1b16';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 827, 152);

    drawRoundedRect(ctx, 178, 200, 798, 378, 16);
    ctx.fillStyle = 'rgba(255,252,240,0.88)';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f1b16';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 198, 226);
    ctx.strokeStyle = '#1f1b16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(476, 226);
    ctx.lineTo(956, 226);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 198, 254, 758, 26, 4);
    wrapText(ctx, CONSENT_P2, 198, 372, 758, 26, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#5c4410', '#1f1b16', 'rgba(31,27,22,0.35)', 198, 956, 496);
  }

  drawFooter(ctx, '#1f1b16', '#fde68a');
}

// ===========================================================================
// 6. COBALT EMERALD (full angled header bar + emerald cut + dot texture)
// ===========================================================================
function drawCobaltAngledHeader(ctx: CanvasRenderingContext2D, h: number) {
  ctx.save();
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, h + 10);
  ctx.lineTo(0, h - 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, h + 2);
  ctx.lineTo(0, h - 12);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, 0, bW, h);
  hg.addColorStop(0, '#0f2966');
  hg.addColorStop(0.6, '#1e40af');
  hg.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.clip();
  drawDotMatrix(ctx, 30, 14, bW - 60, h, 24, 1.8, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = 'rgba(16,185,129,0.28)';
  ctx.beginPath();
  ctx.moveTo(740, 0);
  ctx.lineTo(800, 0);
  ctx.lineTo(756, h + 10);
  ctx.lineTo(696, h + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderBlueSlant(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, bW, bH);
  drawCobaltAngledHeader(ctx, 108);

  if (side === 'front') {
    drawAgriStackBadge(ctx, logo, 34, 22, 198, 56, {
      border: '#10b981',
      borderWidth: 2.2,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 54px ${SANS_FONT}`;
    ctx.fillText('FARMER ID', 256, 52);

    // Overlapping photo right
    drawPhotoInRect(ctx, photo, 774, 22, 204, 250, 26, '#ffffff', 6);
    drawRoundedRect(ctx, 774, 22, 204, 250, 26);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = `700 42px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 32, 122, 710);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 32, 176, 710);

    ctx.fillStyle = '#475569';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 32, 224);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 24px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 32, 250, 356);

    drawRoundedRect(ctx, 404, 226, 342, 54, 14);
    ctx.fillStyle = '#1e3a8a';
    ctx.fill();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 12px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('FARMER ID', 575, 232);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 30px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 575, 260, 320);

    // Slanted details ribbon
    ctx.beginPath();
    ctx.moveTo(32, 294);
    ctx.lineTo(368, 294);
    ctx.lineTo(388, 326);
    ctx.lineTo(32, 326);
    ctx.closePath();
    ctx.fillStyle = '#1e3a8a';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(376, 294);
    ctx.lineTo(392, 294);
    ctx.lineTo(412, 326);
    ctx.lineTo(396, 326);
    ctx.closePath();
    ctx.fillStyle = '#10b981';
    ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(32, 324, bW - 64, 3);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 17px ${SANS_FONT}`;
    ctx.fillText('কৃষকের বিবরণ / Farmer Details', 48, 311);

    const drawSlantTile = (tx: number, ty: number, tw: number, th: number, label: string, val: string, sub?: string) => {
      drawRoundedRect(ctx, tx, ty, tw, th, 10);
      ctx.fillStyle = '#eff6ff';
      ctx.fill();
      ctx.strokeStyle = '#bfdbfe';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#1e40af';
      ctx.font = `600 13.5px ${SANS_FONT}`;
      ctx.fillText(label, tx + 10, ty + 6, tw - 18);
      ctx.fillStyle = '#0f172a';
      ctx.font = sub ? `600 17px ${SANS_FONT}` : `700 20px ${SANS_FONT}`;
      ctx.fillText(val, tx + 10, ty + 25, tw - 18);
      if (sub) {
        ctx.font = `500 13px ${SANS_FONT}`;
        ctx.fillText(sub, tx + 10, ty + 44, tw - 18);
      }
    };

    drawSlantTile(32, 338, 166, 66, 'লিঙ্গ / Gender', data.gender || '—');
    drawSlantTile(206, 338, 190, 66, 'শ্রেণি / Category', data.category || '—');
    drawSlantTile(404, 338, 196, 66, 'জন্ম তারিখ / DOB', data.dob || '—');
    drawSlantTile(608, 338, 128, 66, 'বয়স / Age', data.age || '—');
    drawSlantTile(744, 338, 236, 66, 'Identifier Name', data.identifierNameBn || '—', data.identifierNameEn || '');

    drawSlantTile(32, 412, 214, 66, 'মোবাইল / Mobile', data.mobile || '—');
    drawSlantTile(254, 412, 168, 66, 'ইমেল / Email', data.email || '—');
    drawSlantTile(430, 412, 134, 66, 'ধরন / Type', data.farmerType || 'Owner');
    drawSlantTile(572, 412, 408, 66, 'পেশা / Occupation', data.occupation || 'Farmer');

    drawSlantTile(32, 486, aadhaar ? 626 : bW - 64, 88, 'ঠিকানা / Address', data.addressEn || '—', data.addressBn || '');
    if (aadhaar) {
      drawSlantTile(670, 486, 310, 88, 'আধার নম্বর / Aadhaar No.', aadhaar);
    }
  } else {
    drawAgriStackBadge(ctx, logo, 34, 22, 190, 54, {
      border: '#10b981',
      borderWidth: 2,
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', bW - 36, 48, 720);

    drawRoundedRect(ctx, 34, 136, 550, 98, 20);
    ctx.fillStyle = '#eff6ff';
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1e40af';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 309, 162);
    ctx.fillStyle = '#0f2966';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 258, 206);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 430, 212);

    drawRoundedRect(ctx, 610, 136, 366, 98, 20);
    ctx.fillStyle = '#1e3a8a';
    ctx.fill();
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 793, 162);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 793, 206);

    ctx.beginPath();
    ctx.moveTo(34, 250);
    ctx.lineTo(372, 250);
    ctx.lineTo(392, 282);
    ctx.lineTo(34, 282);
    ctx.closePath();
    ctx.fillStyle = '#1e3a8a';
    ctx.fill();
    ctx.fillStyle = '#10b981';
    ctx.fillRect(34, 280, bW - 68, 3);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 50, 267);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 36, 300, bW - 72, 26, 4);
    wrapText(ctx, CONSENT_P2, 36, 404, bW - 72, 26, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#475569', '#0f2966', '#cbd5e1', 36, bW - 36, 496);
  }

  drawFooter(ctx, '#0f2966', '#ffffff', '#10b981', 3);
}

// ===========================================================================
// 7. ROYAL WINE LOTUS (ivory cream bg + diamond trim + AgriStack badge)
// ===========================================================================
function renderAlpona(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#fffbf2';
  ctx.fillRect(0, 0, bW, bH);

  const hg = ctx.createLinearGradient(0, 0, bW, 0);
  hg.addColorStop(0, '#4c0519');
  hg.addColorStop(0.5, '#881337');
  hg.addColorStop(1, '#4c0519');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, bW, 110);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, bW, 110);
  ctx.clip();
  drawAlponaCorner(ctx, 20, 22, 134, '#fde68a', 0.42);
  drawAlponaCorner(ctx, bW - 20, 22, 134, '#fde68a', 0.42);
  ctx.restore();

  // Gold diamond border below header
  ctx.fillStyle = '#cfa043';
  ctx.fillRect(0, 108, bW, 5);
  for (let x = 18; x < bW; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 113);
    ctx.lineTo(x + 7, 121);
    ctx.lineTo(x, 128);
    ctx.lineTo(x - 7, 121);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle decorative lotus frame around body
  drawRoundedRect(ctx, 18, 134, bW - 36, bH - footerH - 146, 16);
  ctx.strokeStyle = 'rgba(207,160,67,0.45)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawAlponaCorner(ctx, bW / 2, side === 'front' ? 430 : 390, 155, '#881337', 0.06);

  if (side === 'front') {
    drawAgriStackBadge(ctx, logo, 34, 24, 192, 54, {
      border: '#e5bc62',
      borderWidth: 2,
    });

    ctx.fillStyle = '#fff3cf';
    ctx.font = `800 58px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FARMER ID', bW / 2 + 40, 56);

    // Center circular photo overlapping
    ctx.beginPath();
    ctx.arc(bW / 2, 206, 98, 0, Math.PI * 2);
    ctx.fillStyle = '#fffbf2';
    ctx.fill();
    drawPhotoCircle(ctx, photo, bW / 2, 206, 86, '#cfa043', 4);

    // Left: Enrollment + Name Bn
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#73575d';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 202, 146);
    ctx.fillStyle = '#1f0d12';
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 202, 174, 324);

    ctx.strokeStyle = '#e5c690';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(54, 214);
    ctx.lineTo(356, 214);
    ctx.stroke();

    ctx.fillStyle = '#881337';
    ctx.font = `700 40px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 202, 228, 330);

    // Right: Farmer ID pill + Name En
    ctx.fillStyle = '#73575d';
    ctx.font = `600 14.5px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 808, 146);

    drawRoundedRect(ctx, 640, 172, 334, 52, 26);
    ctx.fillStyle = '#881337';
    ctx.fill();
    ctx.strokeStyle = '#e5bc62';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 807, 199, 310);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#6d102a';
    ctx.font = `700 30px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 807, 240, 330);

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 34,
      w: bW - 68,
      yStart: 326,
      rowH: 76,
      labelColor: '#73575d',
      valueColor: '#1f0d12',
      lineColor: '#e2c9ce',
    });
  } else {
    drawAgriStackBadge(ctx, logo, 34, 24, 188, 52, {
      border: '#e5bc62',
      borderWidth: 2,
    });
    ctx.fillStyle = '#fff3cf';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('জমির তথ্য / Land Ownership Summary', bW - 38, 52, 720);

    drawRoundedRect(ctx, 42, 154, 514, 92, 46);
    ctx.fillStyle = '#fef8eb';
    ctx.fill();
    ctx.strokeStyle = '#cfa043';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#73575d';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 299, 178);
    ctx.fillStyle = '#881337';
    ctx.font = `700 44px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 252, 218);
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('Hectare', 418, 224);

    drawRoundedRect(ctx, 608, 154, 360, 92, 46);
    ctx.fillStyle = '#881337';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 788, 178);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 48px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 788, 218);

    ctx.strokeStyle = '#cfa043';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(40, 274);
    ctx.lineTo(328, 274);
    ctx.moveTo(683, 274);
    ctx.lineTo(bW - 40, 274);
    ctx.stroke();
    ctx.fillStyle = '#881337';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('◆  সম্মতিপত্র / Consent (Annexure)  ◆', bW / 2, 274);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1f0d12';
    ctx.font = `500 18.5px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 42, 300, bW - 84, 25, 4);
    wrapText(ctx, CONSENT_P2, 42, 400, bW - 84, 25, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#73575d', '#4c0519', '#e2c9ce', 42, bW - 42, 496);
  }

  drawFooter(ctx, '#4c0519', '#fef3c7', '#cfa043', 3);
}

// ===========================================================================
// 8. EMERALD BENTO (refreshed emerald-teal tiles + AgriStack inside header)
// ===========================================================================
function renderTiles(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, bW, bH);
  drawDotMatrix(ctx, 18, 16, bW - 36, bH - footerH - 20, 28, 1.4, 'rgba(15,23,42,0.06)');

  if (side === 'front') {
    // Emerald-teal header pill with AgriStack logo embedded
    drawRoundedRect(ctx, 26, 20, 690, 110, 24);
    const hg = ctx.createLinearGradient(26, 20, 716, 130);
    hg.addColorStop(0, '#047857');
    hg.addColorStop(1, '#0d9488');
    ctx.fillStyle = hg;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 58px ${SANS_FONT}`;
    ctx.fillText('FARMER ID', 52, 76);

    drawAgriStackBadge(ctx, logo, 492, 45, 202, 60, {
      border: 'rgba(255,255,255,0.9)',
      borderWidth: 2,
    });

    // Top-right rounded photo
    drawPhotoInRect(ctx, photo, 730, 20, 256, 250, 24, '#047857', 4);

    // Amber Farmer ID tile + Soft teal Enrollment tile
    drawRoundedRect(ctx, 26, 146, 336, 124, 20);
    ctx.fillStyle = '#fde68a';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#78350f';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 48, 166);
    ctx.fillStyle = '#18181b';
    ctx.font = `700 38px ${SANS_FONT}`;
    ctx.fillText(data.farmerId || '—', 48, 204, 294);

    drawRoundedRect(ctx, 376, 146, 340, 124, 20);
    ctx.fillStyle = '#ccfbf1';
    ctx.fill();
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#115e59';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 398, 166);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 398, 210, 300);

    // Slate-emerald name bar
    drawRoundedRect(ctx, 26, 284, bW - 52, 56, 16);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 46, 313, 500);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', bW - 46, 313, 420);

    const drawTile = (tx: number, ty: number, tw: number, th: number, bg: string, label: string, val: string, sub?: string) => {
      drawRoundedRect(ctx, tx, ty, tw, th, 14);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#475569';
      ctx.font = `600 14px ${SANS_FONT}`;
      ctx.fillText(label, tx + 14, ty + 8, tw - 24);
      ctx.fillStyle = '#0f172a';
      ctx.font = sub ? `600 17px ${SANS_FONT}` : `700 20px ${SANS_FONT}`;
      ctx.fillText(val, tx + 14, ty + 27, tw - 24);
      if (sub) {
        ctx.font = `500 14px ${SANS_FONT}`;
        ctx.fillText(sub, tx + 14, ty + 46, tw - 24);
      }
    };

    drawTile(26, 352, 166, 68, '#d1fae5', 'লিঙ্গ / Gender', data.gender || '—');
    drawTile(204, 352, 196, 68, '#e0f2fe', 'শ্রেণি / Category', data.category || '—');
    drawTile(412, 352, 200, 68, '#fef3c7', 'জন্ম তারিখ / DOB', data.dob || '—');
    drawTile(624, 352, 134, 68, '#fce7f3', 'বয়স / Age', data.age || '—');
    drawTile(770, 352, 214, 68, '#ede9fe', 'Identifier Name', data.identifierNameBn || '—', data.identifierNameEn || '');

    drawTile(26, 428, 202, 64, '#ffedd5', 'মোবাইল / Mobile', data.mobile || '—');
    drawTile(240, 428, 158, 64, '#f3e8ff', 'ইমেল / Email', data.email || '—');
    drawTile(410, 428, 146, 64, '#cffafe', 'ধরন / Type', data.farmerType || 'Owner');
    drawTile(568, 428, 416, 64, '#dcfce7', 'পেশা / Occupation', data.occupation || 'Farmer');

    drawTile(26, 500, aadhaar ? 630 : bW - 52, 78, '#e2e8f0', 'ঠিকানা / Address', data.addressEn || '—', data.addressBn || '');
    if (aadhaar) {
      drawTile(668, 500, 316, 78, '#fef3c7', 'আধার নম্বর / Aadhaar No.', aadhaar);
    }
  } else {
    drawRoundedRect(ctx, 26, 20, bW - 52, 92, 22);
    const hg = ctx.createLinearGradient(26, 20, bW - 26, 112);
    hg.addColorStop(0, '#047857');
    hg.addColorStop(1, '#0d9488');
    ctx.fillStyle = hg;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 50, 66, 690);

    drawAgriStackBadge(ctx, logo, bW - 242, 38, 194, 56, {
      border: 'rgba(255,255,255,0.9)',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 26, 132, 560, 102, 20);
    ctx.fillStyle = '#d1fae5';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#065f46';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 306, 158);
    ctx.fillStyle = '#064e3b';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 256, 202);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 428, 208);

    drawRoundedRect(ctx, 610, 132, 374, 102, 20);
    ctx.fillStyle = '#fde68a';
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 797, 158);
    ctx.fillStyle = '#18181b';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 797, 202);

    drawRoundedRect(ctx, 26, 250, bW - 52, 36, 10);
    ctx.fillStyle = '#ccfbf1';
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.fillRect(26, 250, 9, 36);
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 46, 269);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 34, 300, bW - 68, 25, 4);
    wrapText(ctx, CONSENT_P2, 34, 404, bW - 68, 25, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#475569', '#0f172a', '#cbd5e1', 34, bW - 34, 498);
  }

  drawFooter(ctx, '#0f172a', '#f0fdfa');
}

// ===========================================================================
// 9. GOLDEN DAWN (warmer sunrise + curved horizon + AgriStack badge)
// ===========================================================================
function drawGoldenDawnBanner(ctx: CanvasRenderingContext2D, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, h - 8);
  ctx.quadraticCurveTo(bW / 2, h + 18, 0, h - 8);
  ctx.closePath();
  ctx.clip();

  const sky = ctx.createLinearGradient(0, 0, bW, h);
  sky.addColorStop(0, '#9a3412');
  sky.addColorStop(0.45, '#ea580c');
  sky.addColorStop(1, '#f59e0b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, bW, h + 20);

  const sunX = 560;
  const sunY = h - 38;
  const sg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 140);
  sg.addColorStop(0, 'rgba(255,250,205,0.95)');
  sg.addColorStop(0.5, 'rgba(253,224,71,0.35)');
  sg.addColorStop(1, 'rgba(253,224,71,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 140, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef9c3';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.moveTo(0, h - 18);
  ctx.quadraticCurveTo(280, h - 62, 590, h - 34);
  ctx.quadraticCurveTo(840, h - 54, bW, h - 22);
  ctx.lineTo(bW, h + 30);
  ctx.lineTo(0, h + 30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.moveTo(0, h - 8);
  ctx.quadraticCurveTo(460, h - 34, bW, h - 10);
  ctx.lineTo(bW, h + 30);
  ctx.lineTo(0, h + 30);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function renderSunrise(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#fffaf3';
  ctx.fillRect(0, 0, bW, bH);

  if (side === 'front') {
    drawGoldenDawnBanner(ctx, 174);

    ctx.save();
    ctx.shadowColor = 'rgba(120,40,0,0.4)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 60px ${SANS_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('FARMER ID', 260, 30);
    ctx.restore();

    drawAgriStackBadge(ctx, logo, bW - 234, 30, 198, 56, {
      border: '#fde68a',
      borderWidth: 2,
    });

    drawPhotoCircle(ctx, photo, 130, 128, 104, '#fffaf3', 9);
    ctx.beginPath();
    ctx.arc(130, 128, 105, 0, Math.PI * 2);
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#9a3412';
    ctx.font = `700 42px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 258, 182, 720);
    ctx.fillStyle = '#1f2937';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 258, 236, 720);

    ctx.fillStyle = '#78350f';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 32, 274);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 25px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 32, 299, 466);

    drawRoundedRect(ctx, 514, 288, 462, 54, 27);
    ctx.fillStyle = '#fff7ed';
    ctx.fill();
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#9a3412';
    ctx.font = `700 34px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 514 + 231, 316, 434);

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 30,
      w: bW - 60,
      yStart: 360,
      rowH: 69,
      labelColor: '#7c5338',
      valueColor: '#1f1108',
      lineColor: '#fed7aa',
      stripeBg: 'rgba(251,146,60,0.06)',
    });
  } else {
    drawGoldenDawnBanner(ctx, 126);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 36px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য', 36, 18);
    ctx.font = `600 20px ${SANS_FONT}`;
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('Land Ownership Summary', 36, 66);

    drawAgriStackBadge(ctx, logo, bW - 228, 24, 192, 54, {
      border: '#fde68a',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 36, 150, 550, 98, 22);
    ctx.fillStyle = '#ffedd5';
    ctx.fill();
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9a3412';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 311, 174);
    ctx.fillStyle = '#7c2d12';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 260, 218);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 432, 224);

    drawRoundedRect(ctx, 616, 150, 358, 98, 22);
    ctx.fillStyle = '#dcfce7';
    ctx.fill();
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#166534';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 795, 174);
    ctx.fillStyle = '#14532d';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 795, 218);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#9a3412';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 36, 272);
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(316, 272);
    ctx.lineTo(bW - 36, 272);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1f1108';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 36, 298, bW - 72, 25, 4);
    wrapText(ctx, CONSENT_P2, 36, 404, bW - 72, 25, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#7c5338', '#7c2d12', '#fed7aa', 36, bW - 36, 496);
  }

  drawFooter(ctx, '#7c2d12', '#fff7ed', '#f59e0b', 3);
}

// ===========================================================================
// 10. JADE SPLIT (curved S-edge left jade panel + lime accent + AgriStack)
// ===========================================================================
function drawJadeSplitBg(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // Lime accent curve edge
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(318, 0);
  ctx.bezierCurveTo(354, 180, 292, 410, 326, bH);
  ctx.lineTo(0, bH);
  ctx.closePath();
  ctx.fillStyle = '#a3e635';
  ctx.fill();

  // Deep jade panel
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(308, 0);
  ctx.bezierCurveTo(344, 180, 282, 410, 316, bH);
  ctx.lineTo(0, bH);
  ctx.closePath();
  const lg = ctx.createLinearGradient(0, 0, 320, bH);
  lg.addColorStop(0, '#064e3b');
  lg.addColorStop(1, '#047857');
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.clip();
  drawDotMatrix(ctx, 18, 22, 280, 560, 28, 1.8, 'rgba(163,230,53,0.14)');
  ctx.restore();
}

function renderLeafPanel(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, bW, bH);
  drawJadeSplitBg(ctx);

  if (side === 'front') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 54px ${SANS_FONT}`;
    ctx.fillText('FARMER', 156, 28);
    ctx.fillStyle = '#bef264';
    ctx.font = `800 58px ${SANS_FONT}`;
    ctx.fillText('ID', 156, 84);

    drawPhotoInRect(ctx, photo, 56, 160, 200, 248, 28, '#ffffff', 6);

    ctx.fillStyle = '#d1fae5';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 156, 434);
    drawRoundedRect(ctx, 28, 464, 256, 56, 28);
    ctx.fillStyle = '#a3e635';
    ctx.fill();
    ctx.fillStyle = '#064e3b';
    ctx.font = `800 31px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 156, 493, 236);

    // AgriStack logo badge top-right of white content area
    drawAgriStackBadge(ctx, logo, bW - 226, 24, 192, 54, {
      border: '#bbf7d0',
      borderWidth: 1.8,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#064e3b';
    ctx.font = `700 40px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 352, 26, 424);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 352, 82, 620);

    drawRoundedRect(ctx, 352, 130, 622, 68, 16);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#065f46';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('ফার্মার এনরোলমেন্ট নম্বর / Farmer Enrollment Number', 372, 142);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 372, 165, 580);

    const drawCol = (lx: number, ly: number, lw: number, label: string, val: string, sub?: string) => {
      ctx.fillStyle = '#4b6b5a';
      ctx.font = `600 14.5px ${SANS_FONT}`;
      ctx.fillText(label, lx, ly, lw);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 21.5px ${SANS_FONT}`;
      ctx.fillText(val, lx, ly + 22, lw);
      if (sub) {
        ctx.font = `500 14.5px ${SANS_FONT}`;
        ctx.fillText(sub, lx, ly + 44, lw);
      }
    };
    const drawSep = (y: number) => {
      ctx.strokeStyle = '#d1fae5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(352, y);
      ctx.lineTo(974, y);
      ctx.stroke();
    };

    drawCol(352, 214, 186, 'লিঙ্গ / Gender', data.gender || '—');
    drawCol(548, 214, 198, 'শ্রেণি / Category', data.category || '—');
    drawCol(760, 214, 214, 'জন্ম তারিখ / DOB', data.dob || '—');
    drawSep(280);

    drawCol(352, 292, 270, 'বয়স / Age', data.age || '—');
    drawCol(640, 292, 334, 'Identifier Name', data.identifierNameBn || '—', data.identifierNameEn || '');
    drawSep(366);

    drawCol(352, 378, 340, 'মোবাইল / Mobile', data.mobile || '—');
    drawCol(712, 378, 262, 'ধরন / Type', data.farmerType || 'Owner');
    drawSep(440);

    drawCol(352, 450, 166, 'ইমেল / Email', data.email || '—');
    drawCol(534, 450, 440, 'পেশা / Occupation', data.occupation || 'Farmer');
    drawSep(508);

    drawCol(352, 516, aadhaar ? 390 : 622, 'ঠিকানা / Address', data.addressEn || '—', data.addressBn || '');
    if (aadhaar) {
      drawCol(752, 516, 222, 'আধার / Aadhaar No.', aadhaar);
    }
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য', 156, 60);
    ctx.fillStyle = '#bef264';
    ctx.font = `700 20px ${SANS_FONT}`;
    ctx.fillText('Land Ownership', 156, 102);
    ctx.fillText('Summary', 156, 128);

    drawRoundedRect(ctx, 28, 162, 256, 146, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fill();
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#d1fae5';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ', 156, 194);
    ctx.fillText('Total Land Area', 156, 214);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 118, 262);
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('Hectare', 224, 266);

    drawRoundedRect(ctx, 28, 334, 256, 146, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d1fae5';
    ctx.font = `600 16px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা', 156, 368);
    ctx.fillText('Lands Owned', 156, 388);
    ctx.fillStyle = '#bef264';
    ctx.font = `700 54px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 156, 436);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#064e3b';
    ctx.font = `700 21px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 352, 48);

    drawAgriStackBadge(ctx, logo, bW - 224, 22, 190, 52, {
      border: '#bbf7d0',
      borderWidth: 1.8,
    });

    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(352, 82);
    ctx.lineTo(974, 82);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 18.5px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 352, 102, 622, 26, 6);
    wrapText(ctx, CONSENT_P2, 352, 264, 622, 26, 7);

    drawBackBottomRow(ctx, data, aadhaar, '#4b6b5a', '#064e3b', '#d1fae5', 352, 974, 496);
  }

  drawFooter(ctx, '#022c22', '#ecfdf5', '#a3e635', 3);
}

// ===========================================================================
// 11. OBSIDIAN ROSE GOLD (dark slate + bevelled rose-gold frame + AgriStack)
// ===========================================================================
function renderBlackGold(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  const bg = ctx.createLinearGradient(0, 0, bW, bH);
  bg.addColorStop(0, '#0f171a');
  bg.addColorStop(1, '#1c262b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, bW, bH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, bW, bH - footerH);
  ctx.clip();
  drawDiamondPattern(ctx, 0, 0, bW, bH, 68, 'rgba(230,184,120,0.07)');
  ctx.restore();

  // Double rose-gold border frame
  drawRoundedRect(ctx, 14, 14, bW - 28, bH - footerH - 28, 22);
  ctx.strokeStyle = '#d9ab66';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  drawRoundedRect(ctx, 22, 22, bW - 44, bH - footerH - 44, 16);
  ctx.strokeStyle = 'rgba(230,184,120,0.32)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (side === 'front') {
    const tg = ctx.createLinearGradient(0, 34, 0, 102);
    tg.addColorStop(0, '#ffefd1');
    tg.addColorStop(1, '#c9934c');
    ctx.fillStyle = tg;
    ctx.font = `800 58px ${SERIF_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('FARMER ID', 46, 38);

    // AgriStack logo badge neatly between title and photo
    drawAgriStackBadge(ctx, logo, 540, 42, 198, 56, {
      border: '#d9ab66',
      borderWidth: 2,
    });

    ctx.fillStyle = '#d9ab66';
    ctx.fillRect(46, 110, 692, 2.5);

    drawPhotoInRect(ctx, photo, 780, 42, 178, 218, 16, '#d9ab66', 4, true);

    ctx.fillStyle = '#d8cbb4';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 46, 130);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 46, 158, 356);

    ctx.fillStyle = '#d8cbb4';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', 420, 130);
    drawRoundedRect(ctx, 416, 154, 326, 52, 12);
    const idG = ctx.createLinearGradient(416, 154, 742, 206);
    idG.addColorStop(0, '#f3d296');
    idG.addColorStop(1, '#c9934c');
    ctx.fillStyle = idG;
    ctx.fill();
    ctx.fillStyle = '#111a1e';
    ctx.font = `800 33px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 416 + 163, 181, 306);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#f3d296';
    ctx.font = `700 42px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 46, 218, 700);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 46, 272, 700);

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 42,
      w: bW - 84,
      yStart: 320,
      rowH: 73,
      labelColor: '#cbbfa8',
      valueColor: '#ffffff',
      lineColor: 'rgba(217,171,102,0.42)',
      stripeBg: 'rgba(255,255,255,0.03)',
    });
  } else {
    ctx.fillStyle = '#f3d296';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 46, 62, 680);
    drawAgriStackBadge(ctx, logo, bW - 236, 36, 190, 54, {
      border: '#d9ab66',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 46, 112, 538, 102, 16);
    ctx.fillStyle = 'rgba(217,171,102,0.08)';
    ctx.fill();
    ctx.strokeStyle = '#d9ab66';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8cbb4';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 315, 138);
    ctx.fillStyle = '#ffefd1';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 265, 184);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 432, 190);

    drawRoundedRect(ctx, 608, 112, 358, 102, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d8cbb4';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 787, 138);
    ctx.fillStyle = '#ffefd1';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 787, 184);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3d296';
    ctx.font = `700 20px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 46, 246);
    ctx.strokeStyle = 'rgba(217,171,102,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(324, 246);
    ctx.lineTo(bW - 46, 246);
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#f1f5f9';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 46, 274, bW - 92, 26, 4);
    wrapText(ctx, CONSENT_P2, 46, 382, bW - 92, 26, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#cbbfa8', '#ffefd1', 'rgba(217,171,102,0.45)', 46, bW - 46, 488);
  }

  drawFooter(ctx, '#0a1012', '#f3d296', '#d9ab66', 2);
}

// ===========================================================================
// 12. SAFFRON EMERALD WAVE (double reverse wave + saffron trim + AgriStack)
// ===========================================================================
function drawSaffronEmeraldWave(ctx: CanvasRenderingContext2D, h: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, h + 14);
  ctx.bezierCurveTo(680, h - 32, 340, h + 28, 0, h - 4);
  ctx.closePath();
  ctx.fillStyle = '#f59e0b';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(bW, 0);
  ctx.lineTo(bW, h + 2);
  ctx.bezierCurveTo(680, h - 44, 340, h + 16, 0, h - 16);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, 0, bW, h);
  hg.addColorStop(0, '#065f46');
  hg.addColorStop(0.55, '#059669');
  hg.addColorStop(1, '#047857');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.clip();
  drawDotMatrix(ctx, 20, 14, bW - 40, h, 26, 1.8, 'rgba(255,255,255,0.12)');
  ctx.restore();
}

function renderGreenWave(
  ctx: CanvasRenderingContext2D,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaar: string,
  logo: HTMLImageElement | null
) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, bW, bH);

  if (side === 'front') {
    drawSaffronEmeraldWave(ctx, 138);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 60px ${SANS_FONT}`;
    ctx.fillText('FARMER ID', 246, 28);

    drawAgriStackBadge(ctx, logo, bW - 234, 30, 198, 56, {
      border: '#fde68a',
      borderWidth: 2,
    });

    drawPhotoInRect(ctx, photo, 28, 26, 194, 240, 26, '#ffffff', 7);
    drawRoundedRect(ctx, 28, 26, 194, 240, 26);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#065f46';
    ctx.font = `700 42px ${SANS_FONT}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', 246, 166, 720);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 28px ${SANS_FONT}`;
    ctx.fillText(data.nameEn || '', 246, 220, 720);

    ctx.fillStyle = '#476355';
    ctx.font = `600 15px ${SANS_FONT}`;
    ctx.fillText('এনরোলমেন্ট নম্বর / Enrollment No.', 32, 278);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillText(data.enrollmentNumber || '—', 32, 306, 466);

    drawRoundedRect(ctx, 514, 296, 462, 54, 14);
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#064e3b';
    ctx.font = `800 34px ${SANS_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', 514 + 231, 324, 436);

    drawRoundedRect(ctx, 26, 366, bW - 52, 218, 18);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawStandardFieldRows(ctx, data, aadhaar, {
      x: 34,
      w: bW - 68,
      yStart: 372,
      rowH: 66,
      labelColor: '#065f46',
      valueColor: '#0f172a',
      lineColor: '#bbf7d0',
    });
  } else {
    drawSaffronEmeraldWave(ctx, 114);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${SANS_FONT}`;
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 36, 48, 690);

    drawAgriStackBadge(ctx, logo, bW - 228, 22, 192, 52, {
      border: '#fde68a',
      borderWidth: 2,
    });

    drawRoundedRect(ctx, 36, 138, 550, 102, 20);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#065f46';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area', 311, 162);
    ctx.fillStyle = '#064e3b';
    ctx.font = `700 46px ${SANS_FONT}`;
    ctx.fillText(data.totalLandArea || '0.000', 260, 208);
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.fillText('Hectare', 432, 214);

    drawRoundedRect(ctx, 616, 138, 358, 102, 20);
    ctx.fillStyle = '#fef3c7';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = `600 17px ${SANS_FONT}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 795, 162);
    ctx.fillStyle = '#78350f';
    ctx.font = `700 50px ${SANS_FONT}`;
    ctx.fillText(data.landsOwned || '1', 795, 208);

    drawRoundedRect(ctx, 26, 256, bW - 52, 36, 10);
    ctx.fillStyle = '#ecfdf5';
    ctx.fill();
    ctx.fillStyle = '#059669';
    ctx.fillRect(26, 256, 9, 36);
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${SANS_FONT}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 46, 275);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#0f172a';
    ctx.font = `500 19px ${SANS_FONT}`;
    wrapText(ctx, CONSENT_P1, 34, 304, bW - 68, 25, 4);
    wrapText(ctx, CONSENT_P2, 34, 408, bW - 68, 25, 4);

    drawBackBottomRow(ctx, data, aadhaar, '#476355', '#065f46', '#bbf7d0', 34, bW - 34, 498);
  }

  drawFooter(ctx, '#064e3b', '#ffffff', '#f59e0b', 3);
}

/**
 * Render any of the 12 refreshed Farmer ID designs (each with the AgriStack logo badge) onto a canvas.
 * - `scale = 2` -> 600 DPI CR80 (2022 × 1275 px)
 * - `scale = 1` -> 300 DPI CR80 (1011 × 638 px)
 * - `scale = 0.45` -> fast crisp gallery thumbnail
 */
export async function renderFarmerNewDesignSide(
  canvas: HTMLCanvasElement,
  side: 'front' | 'back',
  designId: FarmerNewDesignId,
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaarNumber = '',
  scale: 0.45 | 1 | 2 = 1,
  watermark = false
): Promise<void> {
  const [, logo] = await Promise.all([
    typeof document !== 'undefined' && document.fonts ? document.fonts.ready : Promise.resolve(),
    loadAgriStackLogo(),
  ]);

  const W = scale === 2 ? 2022 : Math.round(bW * scale);
  const H = scale === 2 ? 1275 : Math.round(bH * scale);
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const formattedAadhaar = formatAadhaarDisplay(aadhaarNumber);

  ctx.save();
  ctx.scale(W / bW, H / bH);

  switch (designId) {
    case 'royal':
      renderRoyal(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'contour':
      renderContour(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'aurora':
      renderAurora(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'teal-curve':
      renderTealCurve(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'mustard':
      renderMustard(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'blue-slant':
      renderBlueSlant(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'alpona':
      renderAlpona(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'tiles':
      renderTiles(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'sunrise':
      renderSunrise(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'leaf-panel':
      renderLeafPanel(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'black-gold':
      renderBlackGold(ctx, side, data, photo, formattedAadhaar, logo);
      break;
    case 'green-wave':
      renderGreenWave(ctx, side, data, photo, formattedAadhaar, logo);
      break;
  }

  ctx.restore();

  if (watermark) {
    await applyShopLogoWatermark(canvas, { opacity: 0.36 });
  }
}

/**
 * Export a 2-page CR80 (85.6 × 54 mm) or single-page A4 side-by-side PDF at 300 or 600 DPI.
 */
export async function exportFarmerNewDesignPdf(
  designId: FarmerNewDesignId,
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaarNumber = '',
  dpi: FarmerDpiOption = 600,
  layout: 'cr80' | 'a4' = 'cr80',
  watermark = false
): Promise<Blob> {
  const scale: 1 | 2 = dpi === 600 ? 2 : 1;
  const frontCanvas = document.createElement('canvas');
  const backCanvas = document.createElement('canvas');

  await renderFarmerNewDesignSide(frontCanvas, 'front', designId, data, photo, aadhaarNumber, scale, watermark);
  await renderFarmerNewDesignSide(backCanvas, 'back', designId, data, photo, aadhaarNumber, scale, watermark);

  const frontBytes = await fetch(frontCanvas.toDataURL('image/png')).then((r) => r.arrayBuffer());
  const backBytes = await fetch(backCanvas.toDataURL('image/png')).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const frontImg = await pdfDoc.embedPng(frontBytes);
  const backImg = await pdfDoc.embedPng(backBytes);

  // Exact CR80 dimensions in points (85.6 × 54 mm)
  const cardWPt = (85.6 / 25.4) * 72; // 242.65 pt
  const cardHPt = (54 / 25.4) * 72; // 153.07 pt

  if (layout === 'cr80') {
    const p1 = pdfDoc.addPage([cardWPt, cardHPt]);
    p1.drawImage(frontImg, { x: 0, y: 0, width: cardWPt, height: cardHPt });
    const p2 = pdfDoc.addPage([cardWPt, cardHPt]);
    p2.drawImage(backImg, { x: 0, y: 0, width: cardWPt, height: cardHPt });
  } else {
    const a4W = 595.28;
    const a4H = 841.89;
    const gap = 24;
    const startX = (a4W - (cardWPt * 2 + gap)) / 2;
    const startY = a4H - cardHPt - 60;
    const page = pdfDoc.addPage([a4W, a4H]);
    page.drawImage(frontImg, { x: startX, y: startY, width: cardWPt, height: cardHPt });
    page.drawImage(backImg, { x: startX + cardWPt + gap, y: startY, width: cardWPt, height: cardHPt });
  }

  const outBytes = await pdfDoc.save();
  return new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
}

/**
 * Bundle all 12 designs into a single ZIP file (CR80 PDFs at selected DPI).
 */
export async function exportAllFarmerNewDesignsZip(
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  aadhaarNumber = '',
  dpi: FarmerDpiOption = 600,
  watermark = false,
  onProgress?: (current: number, total: number, name: string) => void
): Promise<Blob> {
  const zip = new JSZip();
  const safeId = (data.farmerId || data.enrollmentNumber || 'farmer').replace(/[^a-zA-Z0-9_-]/g, '');

  for (let i = 0; i < FARMER_NEW_DESIGNS.length; i++) {
    const d = FARMER_NEW_DESIGNS[i];
    onProgress?.(i + 1, FARMER_NEW_DESIGNS.length, d.nameBn);
    const pdfBlob = await exportFarmerNewDesignPdf(d.id, data, photo, aadhaarNumber, dpi, 'cr80', watermark);
    zip.file(
      `farmer-card-${d.id}-${watermark ? 'WATERMARK' : `${dpi}dpi`}-${safeId}.pdf`,
      pdfBlob
    );
  }

  return await zip.generateAsync({ type: 'blob' });
}
