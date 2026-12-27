import { PDFDocument } from 'pdf-lib';
import { loadImageFromDataUrl, renderPdfPagesToImages } from './clientTools';
import { applyShopLogoWatermark } from './watermark';

export interface FarmerCardData {
  enrollmentNumber: string;
  farmerId: string;
  nameBn: string;
  nameEn: string;
  gender: string;
  category: string;
  dob: string;
  age: string;
  identifierNameBn: string;
  identifierNameEn: string;
  mobile: string;
  email: string;
  farmerType: string;
  occupation: string;
  addressEn: string;
  addressBn: string;
  totalLandArea: string;
  landsOwned: string;
  consentDate: string;
}

export const EMPTY_FARMER_DATA: FarmerCardData = {
  enrollmentNumber: '',
  farmerId: '',
  nameBn: '',
  nameEn: '',
  gender: '',
  category: '',
  dob: '',
  age: '',
  identifierNameBn: '',
  identifierNameEn: '',
  mobile: '',
  email: '',
  farmerType: 'Owner',
  occupation: 'Land owning FarmerAgriculture',
  addressEn: '',
  addressBn: '',
  totalLandArea: '',
  landsOwned: '1',
  consentDate: '',
};

export interface FarmerCardTheme {
  id: string;
  name: string;
  nameBn: string;
  swatch: string;
  headerBg: string;
  headerBg2: string;
  headerText: string;
  headerSub: string;
  accentBar: string;
  idBoxBg: string;
  idBoxBorder: string;
  idText: string;
  sectionBg: string;
  sectionBar: string;
  sectionText: string;
  statLeftBg: string;
  statLeftBorder: string;
  statLeftText: string;
  statRightBg: string;
  statRightBorder: string;
  statRightText: string;
  photoBorder: string;
  cardBg: string;
  cardBgBottom: string;
  primaryText: string;
  labelText: string;
  footerBg: string;
  footerText: string;
}

export const FARMER_CARD_THEMES: FarmerCardTheme[] = [
  {
    id: 'green',
    name: 'Emerald Green',
    nameBn: 'সবুজ (ক্লাসিক)',
    swatch: '#0a6c3a',
    headerBg: '#0b6e3a',
    headerBg2: '#064e2b',
    headerText: '#ffffff',
    headerSub: '#dcfce7',
    accentBar: '#e2b13c',
    idBoxBg: '#fffbeb',
    idBoxBorder: '#c9971c',
    idText: '#14201a',
    sectionBg: '#e4f0e8',
    sectionBar: '#0a6c3a',
    sectionText: '#064e2b',
    statLeftBg: '#e8f3ec',
    statLeftBorder: '#8fbda0',
    statLeftText: '#0b5d34',
    statRightBg: '#fdf4dc',
    statRightBorder: '#d7b45c',
    statRightText: '#8c5a10',
    photoBorder: '#0a6c3a',
    cardBg: '#ffffff',
    cardBgBottom: '#f8fbf9',
    primaryText: '#111827',
    labelText: '#4b5563',
    footerBg: '#064e2b',
    footerText: '#ffffff',
  },
  {
    id: 'royal-blue',
    name: 'Royal Blue',
    nameBn: 'রয়্যাল ব্লু',
    swatch: '#1d4ed8',
    headerBg: '#1e40af',
    headerBg2: '#172554',
    headerText: '#ffffff',
    headerSub: '#dbeafe',
    accentBar: '#f59e0b',
    idBoxBg: '#fffbeb',
    idBoxBorder: '#d97706',
    idText: '#0f172a',
    sectionBg: '#e8f0fe',
    sectionBar: '#1d4ed8',
    sectionText: '#1e3a8a',
    statLeftBg: '#e8f0fe',
    statLeftBorder: '#93c5fd',
    statLeftText: '#1e40af',
    statRightBg: '#fef3c7',
    statRightBorder: '#f59e0b',
    statRightText: '#92400e',
    photoBorder: '#1e40af',
    cardBg: '#ffffff',
    cardBgBottom: '#f8fafc',
    primaryText: '#0f172a',
    labelText: '#475569',
    footerBg: '#172554',
    footerText: '#ffffff',
  },
  {
    id: 'saffron',
    name: 'Saffron Gold',
    nameBn: 'গেরুয়া গোল্ড',
    swatch: '#c2410c',
    headerBg: '#c2410c',
    headerBg2: '#7c2d12',
    headerText: '#ffffff',
    headerSub: '#ffedd5',
    accentBar: '#facc15',
    idBoxBg: '#fffbeb',
    idBoxBorder: '#b45309',
    idText: '#1c1917',
    sectionBg: '#fff1e6',
    sectionBar: '#c2410c',
    sectionText: '#7c2d12',
    statLeftBg: '#fff1e6',
    statLeftBorder: '#fdba74',
    statLeftText: '#9a3412',
    statRightBg: '#fef9c3',
    statRightBorder: '#eab308',
    statRightText: '#854d0e',
    photoBorder: '#c2410c',
    cardBg: '#ffffff',
    cardBgBottom: '#fffbf5',
    primaryText: '#1c1917',
    labelText: '#57534e',
    footerBg: '#7c2d12',
    footerText: '#ffffff',
  },
  {
    id: 'teal',
    name: 'Modern Teal',
    nameBn: 'মডার্ন টিল',
    swatch: '#0f766e',
    headerBg: '#0f766e',
    headerBg2: '#134e4a',
    headerText: '#ffffff',
    headerSub: '#ccfbf1',
    accentBar: '#fbbf24',
    idBoxBg: '#f0fdfa',
    idBoxBorder: '#0d9488',
    idText: '#042f2e',
    sectionBg: '#e6f7f5',
    sectionBar: '#0f766e',
    sectionText: '#115e59',
    statLeftBg: '#e6f7f5',
    statLeftBorder: '#5eead4',
    statLeftText: '#0f766e',
    statRightBg: '#fef3c7',
    statRightBorder: '#d97706',
    statRightText: '#92400e',
    photoBorder: '#0f766e',
    cardBg: '#ffffff',
    cardBgBottom: '#f7fcfb',
    primaryText: '#0f172a',
    labelText: '#475569',
    footerBg: '#134e4a',
    footerText: '#ffffff',
  },
  {
    id: 'maroon',
    name: 'Heritage Maroon',
    nameBn: 'মেরুন হেরিটেজ',
    swatch: '#881337',
    headerBg: '#881337',
    headerBg2: '#4c0519',
    headerText: '#ffffff',
    headerSub: '#ffe4e6',
    accentBar: '#d4a346',
    idBoxBg: '#fff8ec',
    idBoxBorder: '#b78328',
    idText: '#1f1215',
    sectionBg: '#f9ecef',
    sectionBar: '#881337',
    sectionText: '#881337',
    statLeftBg: '#f9ecef',
    statLeftBorder: '#e2a3b3',
    statLeftText: '#881337',
    statRightBg: '#fcf3de',
    statRightBorder: '#d4a346',
    statRightText: '#855814',
    photoBorder: '#881337',
    cardBg: '#ffffff',
    cardBgBottom: '#fcf8f9',
    primaryText: '#1f1215',
    labelText: '#5c4b50',
    footerBg: '#4c0519',
    footerText: '#ffffff',
  },
  {
    id: 'indigo',
    name: 'Slate Indigo',
    nameBn: 'ইন্ডিগো প্রো',
    swatch: '#4338ca',
    headerBg: '#4338ca',
    headerBg2: '#1e1b4b',
    headerText: '#ffffff',
    headerSub: '#e0e7ff',
    accentBar: '#38bdf8',
    idBoxBg: '#eef2ff',
    idBoxBorder: '#4f46e5',
    idText: '#1e1b4b',
    sectionBg: '#eceefe',
    sectionBar: '#4338ca',
    sectionText: '#312e81',
    statLeftBg: '#eceefe',
    statLeftBorder: '#a5b4fc',
    statLeftText: '#3730a3',
    statRightBg: '#e0f2fe',
    statRightBorder: '#38bdf8',
    statRightText: '#075985',
    photoBorder: '#4338ca',
    cardBg: '#ffffff',
    cardBgBottom: '#f8f9ff',
    primaryText: '#0f172a',
    labelText: '#475569',
    footerBg: '#1e1b4b',
    footerText: '#ffffff',
  },
  {
    id: 'olive',
    name: 'Harvest Olive',
    nameBn: 'অলিভ গোল্ড',
    swatch: '#4d6b1a',
    headerBg: '#4d6b1a',
    headerBg2: '#2d3f0f',
    headerText: '#ffffff',
    headerSub: '#ecfccb',
    accentBar: '#d9a441',
    idBoxBg: '#fefce8',
    idBoxBorder: '#a16207',
    idText: '#1a2409',
    sectionBg: '#eff5e4',
    sectionBar: '#4d6b1a',
    sectionText: '#365314',
    statLeftBg: '#eff5e4',
    statLeftBorder: '#a3c16e',
    statLeftText: '#3f6212',
    statRightBg: '#fef9c3',
    statRightBorder: '#ca8a04',
    statRightText: '#854d0e',
    photoBorder: '#4d6b1a',
    cardBg: '#ffffff',
    cardBgBottom: '#fafcf5',
    primaryText: '#1a2409',
    labelText: '#4b5563',
    footerBg: '#2d3f0f',
    footerText: '#ffffff',
  },
  {
    id: 'obsidian',
    name: 'Dark Obsidian',
    nameBn: 'ডার্ক প্রিমিয়াম',
    swatch: '#1f2937',
    headerBg: '#1f2937',
    headerBg2: '#0f172a',
    headerText: '#ffffff',
    headerSub: '#cbd5e1',
    accentBar: '#eab308',
    idBoxBg: '#fefce8',
    idBoxBorder: '#ca8a04',
    idText: '#0f172a',
    sectionBg: '#eef2f6',
    sectionBar: '#0f172a',
    sectionText: '#0f172a',
    statLeftBg: '#eef2f6',
    statLeftBorder: '#94a3b8',
    statLeftText: '#0f172a',
    statRightBg: '#fef3c7',
    statRightBorder: '#d97706',
    statRightText: '#92400e',
    photoBorder: '#1f2937',
    cardBg: '#ffffff',
    cardBgBottom: '#f8fafc',
    primaryText: '#0f172a',
    labelText: '#475569',
    footerBg: '#0f172a',
    footerText: '#f8fafc',
  },
];

export interface ParseProgress {
  percent: number;
  label: string;
}

/**
 * Auto-crop the embedded Farmer Photograph from top-right region of Page 1 canvas,
 * trimming surrounding white background margin automatically.
 */
async function extractFarmerPhotoFromPage1(pageDataUrl: string): Promise<HTMLImageElement | null> {
  try {
    const pageImg = await loadImageFromDataUrl(pageDataUrl);
    const rx = Math.round(pageImg.width * 0.77);
    const ry = Math.round(pageImg.height * 0.13);
    const rw = Math.round(pageImg.width * 0.13);
    const rh = Math.round(pageImg.height * 0.115);

    const scan = document.createElement('canvas');
    scan.width = rw;
    scan.height = rh;
    const sctx = scan.getContext('2d');
    if (!sctx) return null;
    sctx.drawImage(pageImg, rx, ry, rw, rh, 0, 0, rw, rh);

    const imgData = sctx.getImageData(0, 0, rw, rh);
    const d = imgData.data;

    // Find bounding box of non-white photo content (ignore thin single-pixel noise / borders)
    const isContent = (x: number, y: number) => {
      const i = (y * rw + x) * 4;
      return d[i] < 236 || d[i + 1] < 236 || d[i + 2] < 236;
    };

    let minX = rw;
    let minY = rh;
    let maxX = 0;
    let maxY = 0;
    let foundPixels = 0;

    for (let x = 2; x < rw - 2; x++) {
      let colHits = 0;
      for (let y = 2; y < rh - 2; y++) {
        if (isContent(x, y)) colHits++;
      }
      if (colHits >= 6) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        foundPixels += colHits;
      }
    }

    for (let y = 2; y < rh - 2; y++) {
      let rowHits = 0;
      for (let x = 2; x < rw - 2; x++) {
        if (isContent(x, y)) rowHits++;
      }
      if (rowHits >= 6) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    // If very little non-white area, skip photo
    if (foundPixels < rw * rh * 0.05 || maxX <= minX + 15 || maxY <= minY + 15) {
      return null;
    }

    // Shave 2px edge anti-aliasing halo for razor-clean frame fit
    const sx = Math.min(maxX - 10, minX + 2);
    const sy = Math.min(maxY - 10, minY + 2);
    const cw = Math.max(10, maxX - sx - 1);
    const ch = Math.max(10, maxY - sy - 1);
    const out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(scan, sx, sy, cw, ch, 0, 0, cw, ch);
    return await loadImageFromDataUrl(out.toDataURL('image/png'));
  } catch {
    return null;
  }
}

/**
 * Crop a horizontal band from Page 1, upscale 2×, boost contrast, and strip long
 * vertical/horizontal table grid lines so Tesseract reads digits & table cells cleanly.
 */
async function cropBandForOcr(
  pageImg: HTMLImageElement,
  rxPct: number,
  ryPct: number,
  rwPct: number,
  rhPct: number,
  stripGridLines = true
): Promise<string> {
  const sx = Math.round(pageImg.width * rxPct);
  const sy = Math.round(pageImg.height * ryPct);
  const sw = Math.round(pageImg.width * rwPct);
  const sh = Math.round(pageImg.height * rhPct);

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = sw * scale;
  canvas.height = sh * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(pageImg, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  const w = canvas.width;
  const h = canvas.height;

  // Convert to crisp grayscale + mark dark pixels
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const gray = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
    const crisp = gray > 205 ? 255 : gray < 135 ? 0 : Math.round(((gray - 135) / 70) * 255);
    d[idx] = crisp;
    d[idx + 1] = crisp;
    d[idx + 2] = crisp;
    d[idx + 3] = 255;
    if (crisp < 140) dark[i] = 1;
  }

  if (stripGridLines) {
    // Remove long horizontal table borders (> 22% of crop width)
    const hThresh = Math.round(w * 0.22);
    for (let y = 0; y < h; y++) {
      let run = 0;
      for (let x = 0; x <= w; x++) {
        const isD = x < w && dark[y * w + x] === 1;
        if (isD) {
          run++;
        } else {
          if (run >= hThresh) {
            for (let kx = x - run; kx < x; kx++) {
              const p = (y * w + kx) * 4;
              d[p] = 255;
              d[p + 1] = 255;
              d[p + 2] = 255;
            }
          }
          run = 0;
        }
      }
    }

    // Remove long vertical table borders (> 45% of crop height)
    const vThresh = Math.round(h * 0.45);
    for (let x = 0; x < w; x++) {
      let run = 0;
      for (let y = 0; y <= h; y++) {
        const isD = y < h && dark[y * w + x] === 1;
        if (isD) {
          run++;
        } else {
          if (run >= vThresh) {
            for (let ky = y - run; ky < y; ky++) {
              const p = (ky * w + x) * 4;
              d[p] = 255;
              d[p + 1] = 255;
              d[p + 2] = 255;
            }
          }
          run = 0;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function calcAgeFromDob(dobStr: string): string {
  const m = dobStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (yyyy < 1900 || yyyy > new Date().getFullYear()) return '';
  const now = new Date();
  let age = now.getFullYear() - yyyy;
  if (now.getMonth() + 1 < mm || (now.getMonth() + 1 === mm && now.getDate() < dd)) {
    age--;
  }
  return age >= 0 && age <= 125 ? String(age) : '';
}

function cleanVal(raw: string): string {
  return raw
    .replace(/^[\s:|\-_.]+/, '')
    .replace(/[\s|]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractMatch(text: string, regexes: RegExp[]): string {
  for (const r of regexes) {
    const m = text.match(r);
    if (m && m[1]) {
      const cleaned = cleanVal(m[1]);
      if (cleaned) return cleaned;
    }
  }
  return '';
}

function parseFarmerText(
  page1Text: string,
  page2Text: string,
  idBandText = '',
  detailsBandText = ''
): FarmerCardData {
  const combined = `${page1Text}\n${page2Text}`.replace(/\r/g, '');
  const idSource = `${idBandText}\n${page1Text}`.replace(/\r/g, '');
  const detailSource = `${detailsBandText}\n${page1Text}`.replace(/\r/g, '');
  const lines = page1Text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);

  // Extract Bengali chunks helper
  const onlyBengali = (s: string) =>
    (s.match(/[\u0980-\u09FF][\u0980-\u09FF\s,.\u09F0-\u09FF-]*/g) || []).join(' ').trim();

  // Enrollment number (typically 19_319_2243_315525_005092)
  const enrollmentNumber = extractMatch(idSource, [
    /(\d{2}_\d{3}_\d{4}_\d{5,8}_\d{4,8})/,
    /(\d{2}\s*_\s*\d{3}\s*_\s*\d{4}\s*_\s*\d{5,8}\s*_\s*\d{4,8})/,
    /enrollment\s*number[:\s|]*\n?\s*([0-9_]{10,32})/i,
  ]).replace(/\s+/g, '');

  // Farmer ID (10-13 digit standalone number, typically right under Farmer ID:)
  let farmerId = extractMatch(idSource, [
    /Farmer\s*[I1l!|]D[\s:|;\-_]*\n?\s*(\d{9,14})/i,
    /Farmer\s*ID[\s:|;\-_]*\n?\s*([\d ]{10,18})/i,
  ]).replace(/\D/g, '');
  if (!farmerId && idBandText) {
    // Dedicated ID band only has enrollment no + farmer ID
    const cleanIdBand = idBandText.replace(/\d{2}_\d{3}_\d{4}_\d{5,8}_\d{4,8}/g, ' ');
    const standalone = cleanIdBand.match(/\b(\d{10,14})\b/);
    if (standalone && standalone[1]) {
      farmerId = standalone[1];
    }
  }
  if (!farmerId) {
    // Fallback: look for an 11-12 digit number in full page 1 (excluding enrollment/mobile)
    const cleanP1 = page1Text.replace(/\d{2}_\d{3}_\d{4}_\d{5,8}_\d{4,8}/g, ' ');
    const fallback11 = cleanP1.match(/\b(\d{11,13})\b/);
    if (fallback11 && fallback11[1]) {
      farmerId = fallback11[1];
    }
  }

  // Names (English + Bengali)
  let nameEn = extractMatch(detailSource, [
    /Farmer\s*Name\s*as\s*per\s*Aadhaar\s*in\s*English[\s:|;\-_]*([A-Z][A-Z\s.]{1,40}?)(?:\s+Farmer['’]s|\n|\||$)/i,
  ]);
  if (!nameEn) {
    nameEn = extractMatch(page1Text, [
      /Farmer\s*Name\s*[:\s|]+([A-Z][A-Z\s.]{2,35})(?:\n|$)/i,
    ]);
  }
  if (!nameEn) {
    nameEn = extractMatch(page2Text, [/Farmer\s*Name\s*\n\s*([A-Z][A-Z\s.]{2,35})/i]);
  }

  let nameBn = '';
  const nameLine = lines.find((l) => /Local\s*Language/i.test(l) && /Farmer/i.test(l));
  if (nameLine) {
    nameBn = onlyBengali(nameLine);
  }
  if (!nameBn) {
    nameBn = extractMatch(page1Text, [
      /Farmer['’]s\s*Name\s*in\s*Local\s*Language[\s:|;\-_]*([\u0980-\u09FF\s.]+)/i,
    ]);
  }

  // Gender (resilient to table bars & OCR symbols)
  const genderRaw = extractMatch(detailSource, [
    /Gender[\s:|;\-_]*\b(Male|Female|Transgender|Other)\b/i,
    /\b(Female|Male|Transgender)\b/i,
  ]);
  const gender = genderRaw
    ? genderRaw.charAt(0).toUpperCase() + genderRaw.slice(1).toLowerCase()
    : '';

  // Caste Category (resilient to table bars, case, OCR noise)
  const categoryRaw = extractMatch(detailSource, [
    /Cast[e]?\s*Categor[yv][\s:|;\-_]*([A-Za-z]+(?:\s*[-–(]\s*[A-Za-z0-9]+\s*\)?)?)/i,
    /Categor[yv][\s:|;\-_]*\b(General|Gen|SC|ST|OBC(?:\s*[-–]?\s*[AB])?|EWS|Minority|Unreserved)\b/i,
    /\b(General|OBC-A|OBC-B|OBC|EWS)\b/i,
    /\b(SC|ST)\b/,
  ]);
  const category =
    categoryRaw.toLowerCase() === 'gen' ? 'General' : categoryRaw;

  // DOB (tolerate spaces inside slashes/dashes)
  const dobRaw = extractMatch(detailSource, [
    /Date\s*of\s*B[il1]rth[\s:|;\-_]*(\d{1,2}\s*[/\-.,]\s*\d{1,2}\s*[/\-.,]\s*\d{4})/i,
    /DOB[\s:|;\-_]*(\d{1,2}\s*[/\-.,]\s*\d{1,2}\s*[/\-.,]\s*\d{4})/i,
    /\b(\d{1,2}\s*[/\-.]\s*\d{1,2}\s*[/\-.]\s*(?:19|20)\d{2})\b/,
  ]);
  const dob = dobRaw
    ? dobRaw
        .replace(/\s+/g, '')
        .replace(/[-.,]/g, '/')
        .replace(/^(\d)\//, '0$1/')
        .replace(/\/(\d)\//, '/0$1/')
    : '';

  // Age (read directly OR calculate from DOB automatically!)
  let age = extractMatch(detailSource, [
    /\bAge[\s:|;\-_]*(\d{1,3})\b/i,
    /\bA9e[\s:|;\-_]*(\d{1,3})\b/i,
  ]);
  if (!age && detailsBandText) {
    // Strip DOB so year digits never match
    const stripped = detailsBandText.replace(/\d{1,2}\s*[/\-.,]\s*\d{1,2}\s*[/\-.,]\s*\d{4}/g, ' ');
    const ageNum = stripped.match(/\b([1-9]\d|1[01]\d)\b/);
    if (ageNum && ageNum[1]) age = ageNum[1];
  }
  if (!age && dob) {
    age = calcAgeFromDob(dob);
  }

  // Identifier Name (English + Bengali)
  const identifierNameEn = extractMatch(page1Text, [
    /Identifier\s*Name\s*In\s*English\s+([A-Z][A-Z\s.]{1,40}?)(?:\s+Identifier|\n|$)/i,
  ]);

  let identifierNameBn = '';
  const idLine = lines.find((l) => /Identifier/i.test(l) && /Local\s*Language/i.test(l));
  if (idLine) {
    identifierNameBn = onlyBengali(idLine);
  }
  if (!identifierNameBn) {
    identifierNameBn = extractMatch(page1Text, [
      /Identifier\s*Name\s*in\s*Local\s*Language\s+([\u0980-\u09FF\s.]+)/i,
    ]);
  }

  // Contact Details
  const mobile = extractMatch(page1Text, [
    /Mobile\s*Number\s+(\d{10})/i,
    /\b([6-9]\d{9})\b/,
  ]);

  const email = extractMatch(page1Text, [
    /Email\s*Address\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i,
  ]);

  // Address (English + Bengali)
  const addressEn = extractMatch(page1Text, [
    /Address\s*In\s*English\s+([A-Za-z0-9,.\-/ ]{4,80}?)(?:\s+Address\s*In\s*Local|\n|$)/i,
  ]);

  let addressBn = '';
  const addrLine = lines.find((l) => /Address/i.test(l) && /Local\s*Language/i.test(l));
  if (addrLine) {
    addressBn = onlyBengali(addrLine);
  }
  if (!addressBn) {
    addressBn = extractMatch(page1Text, [
      /Address\s*In\s*Local\s*Language\s+([\u0980-\u09FF0-9,.\s\-/]+)/i,
    ]);
  }

  // Farmer Type & Occupation
  const farmerType =
    extractMatch(page1Text, [/Farmer\s*type\s+([A-Za-z ]{3,25}?)(?:\s+Occupations|\n|$)/i]) || 'Owner';

  const occupation =
    extractMatch(page1Text, [/Occupations?\s+([A-Za-z ]{3,45}?)(?:\n|$)/i]) ||
    'Land owning FarmerAgriculture';

  // Land Ownership Summary
  const totalLandArea = extractMatch(combined, [
    /Total\s*Land\s*Area\s*Owned\s*\(?Hectare\)?\s*([0-9]+\.[0-9]+)/i,
    /Total\s*Land\s*Area\s*[:\s]*([0-9]+\.[0-9]+)/i,
  ]);

  const landsOwned =
    extractMatch(combined, [
      /Number\s*of\s*Lands\s*Owned\s+(\d+)/i,
      /Lands\s*Owned\s+(\d+)/i,
    ]) || '1';

  // Consent date (from Page 2)
  const consentDate = extractMatch(page2Text || combined, [
    /Date[:\s]+(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4})/i,
  ]);

  return {
    enrollmentNumber,
    farmerId,
    nameBn,
    nameEn,
    gender,
    category,
    dob,
    age,
    identifierNameBn,
    identifierNameEn,
    mobile,
    email,
    farmerType,
    occupation,
    addressEn,
    addressBn,
    totalLandArea,
    landsOwned,
    consentDate,
  };
}

/**
 * Full 100% free client-side PDF analyzer for Farmer Registration Form PDFs.
 * Supports BOTH native text PDFs AND raster/image-only PDFs (via browser Tesseract OCR eng+ben).
 */
export async function parseFarmerRegistrationPdf(
  file: File,
  onProgress?: (p: ParseProgress) => void
): Promise<{ data: FarmerCardData; photo: HTMLImageElement | null; usedOcr: boolean }> {
  onProgress?.({ percent: 8, label: 'PDF পেজ পড়া হচ্ছে...' });

  const { pages } = await renderPdfPagesToImages(file, { scale: 2.5, maxPages: 2 });
  if (pages.length === 0) {
    throw new Error('PDF থেকে কোনো পেজ পাওয়া যায়নি।');
  }

  onProgress?.({ percent: 22, label: 'ফার্মারের ছবি ক্রপ করা হচ্ছে...' });
  const photo = await extractFarmerPhotoFromPage1(pages[0].dataUrl);

  // Step 1: Check native selectable text via pdfjs
  let page1Text = '';
  let page2Text = '';
  try {
    const pdfjs = await import('pdfjs-dist');
    const buf = await file.arrayBuffer();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const p1 = await doc.getPage(1);
    const t1 = await p1.getTextContent();
    page1Text = t1.items.map((it) => ('str' in it ? it.str : '')).join(' ').trim();
    if (doc.numPages >= 2) {
      const p2 = await doc.getPage(2);
      const t2 = await p2.getTextContent();
      page2Text = t2.items.map((it) => ('str' in it ? it.str : '')).join(' ').trim();
    }
  } catch {
    // Fall through to OCR
  }

  if (page1Text.length > 80) {
    onProgress?.({ percent: 100, label: 'তথ্য অটো-এক্সট্রাক্ট সম্পন্ন!' });
    return {
      data: parseFarmerText(page1Text, page2Text),
      photo,
      usedOcr: false,
    };
  }

  // Step 2: Image-only PDF (e.g. jsPDF generated) -> Dual-pass free client-side OCR
  // Pass A: Full page eng+ben for Bengali names, identifier & address
  // Pass B: High-contrast border-stripped pure English OCR on ID block & Farmer Details row
  onProgress?.({ percent: 28, label: 'AI OCR প্রস্তুত হচ্ছে (ইংরেজি + বাংলা)...' });
  const Tesseract = await import('tesseract.js');
  const page1Img = await loadImageFromDataUrl(pages[0].dataUrl);

  const idBandUrl = await cropBandForOcr(page1Img, 0.1, 0.09, 0.36, 0.14, false);
  const detailsBandUrl = await cropBandForOcr(page1Img, 0.11, 0.25, 0.78, 0.08, true);

  let idBandText = '';
  let detailsBandText = '';

  const engWorker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.({
          percent: 32 + Math.round((m.progress || 0) * 14),
          label: 'Farmer ID, Gender, Category, DOB, Age পড়া হচ্ছে...',
        });
      }
    },
  });
  try {
    if (idBandUrl) {
      const rId = await engWorker.recognize(idBandUrl);
      idBandText = rId.data.text || '';
    }
    if (detailsBandUrl) {
      const rDet = await engWorker.recognize(detailsBandUrl);
      detailsBandText = rDet.data.text || '';
    }
  } finally {
    await engWorker.terminate();
  }

  onProgress?.({ percent: 48, label: 'বাংলা নাম ও ঠিকানা বিশ্লেষণ হচ্ছে...' });
  const worker = await Tesseract.createWorker(['eng', 'ben'], 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        const pct = 50 + Math.round((m.progress || 0) * 38);
        onProgress?.({ percent: Math.min(89, pct), label: `PDF বিশ্লেষণ হচ্ছে (${pct}%)...` });
      } else if (m.status.includes('loading')) {
        onProgress?.({ percent: 49, label: 'বাংলা ও ইংরেজি OCR মডেল লোড হচ্ছে...' });
      }
    },
  });

  try {
    const res1 = await worker.recognize(pages[0].dataUrl);
    page1Text = res1.data.text || '';

    if (pages[1]) {
      onProgress?.({ percent: 91, label: 'জমির ও সম্মতিপত্র পেজ পড়া হচ্ছে...' });
      const res2 = await worker.recognize(pages[1].dataUrl);
      page2Text = res2.data.text || '';
    }
  } finally {
    await worker.terminate();
  }

  onProgress?.({ percent: 100, label: 'PDF বিশ্লেষণ সম্পন্ন! প্রয়োজন হলে নিচে এডিট করুন।' });
  return {
    data: parseFarmerText(page1Text, page2Text, idBandText, detailsBandText),
    photo,
    usedOcr: true,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 6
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

const FONT_STACK = '"Hind Siliguri", "Plus Jakarta Sans", sans-serif';
const AGRISTACK_LOGO_PATH = '/assets/aistudio/Agristack_header_logo__1__210eb96d.png';

let cachedAgriStackLogoPromise: Promise<HTMLImageElement | null> | null = null;

function loadAgriStackLogo(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!cachedAgriStackLogoPromise) {
    cachedAgriStackLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => {
        cachedAgriStackLogoPromise = null;
        resolve(null);
      };
      img.src = AGRISTACK_LOGO_PATH;
    });
  }
  return cachedAgriStackLogoPromise;
}

function drawAgriStackCornerLogo(
  ctx: CanvasRenderingContext2D,
  logo: HTMLImageElement | null,
  bW: number,
  headerH: number
) {
  if (!logo || logo.width <= 0 || logo.height <= 0) return;

  const badgeW = 196;
  const badgeH = 62;
  const badgeX = bW - badgeW - 22;
  const badgeY = (headerH - badgeH) / 2;

  ctx.save();
  // Clean white rounded badge so dark green & yellow logo reads crisply on every theme color
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 12);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const padX = 12;
  const padY = 8;
  const maxW = badgeW - padX * 2;
  const maxH = badgeH - padY * 2;
  const ratio = Math.min(maxW / logo.width, maxH / logo.height);
  const drawW = logo.width * ratio;
  const drawH = logo.height * ratio;
  const dx = badgeX + (badgeW - drawW) / 2;
  const dy = badgeY + (badgeH - drawH) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(logo, dx, dy, drawW, drawH);
  ctx.restore();
}

/**
 * Render exact CR80 (85.6 × 54 mm) Farmer Card Front or Back side.
 * Use scale = 2 for 600 DPI export (2022 × 1275 px) or scale = 1 for crisp live preview (1011 × 638 px).
 */
export async function renderFarmerCardSide(
  canvas: HTMLCanvasElement,
  side: 'front' | 'back',
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  theme: FarmerCardTheme,
  dpiScale: 1 | 2 = 1,
  watermark = false
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }
  const agriStackLogo = await loadAgriStackLogo();

  // Exact CR80 ratio 85.6 : 54 -> 1011 × 638 @ 300 DPI, 2022 × 1275 @ 600 DPI
  const W = dpiScale === 2 ? 2022 : 1011;
  const H = dpiScale === 2 ? 1275 : 638;
  canvas.width = W;
  canvas.height = H;
  const s = W / 1011; // base design unit scale

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(s, s);

  const bW = 1011;
  const bH = 638;

  // Card soft gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, bH);
  bgGrad.addColorStop(0, theme.cardBg);
  bgGrad.addColorStop(1, theme.cardBgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, bW, bH);

  // Header band
  const headerH = 108;
  const hGrad = ctx.createLinearGradient(0, 0, bW, headerH);
  hGrad.addColorStop(0, theme.headerBg);
  hGrad.addColorStop(1, theme.headerBg2);
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, bW, headerH);

  // Subtle gold accent divider below header
  ctx.fillStyle = theme.accentBar;
  ctx.fillRect(0, headerH, bW, 6);

  // Footer band
  const footerH = 44;
  ctx.fillStyle = theme.accentBar;
  ctx.fillRect(0, bH - footerH - 4, bW, 4);
  ctx.fillStyle = theme.footerBg;
  ctx.fillRect(0, bH - footerH, bW, footerH);

  ctx.fillStyle = theme.footerText;
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    'সরকার প্রদত্ত কার্ড নয় • শুধু নিজের ব্যবহারের জন্য | Not a Government-issued card • For personal use only',
    bW / 2,
    bH - footerH / 2 + 1
  );

  if (side === 'front') {
    // Header title (keep generous clearance for top-right AgriStack logo badge)
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 42px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ফার্মার রেজিস্ট্রেশন ফর্ম', bW / 2 - 42, 44, 680);

    ctx.fillStyle = theme.headerSub;
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText('F A R M E R   R E G I S T R A T I O N   F O R M', bW / 2 - 42, 84, 660);

    drawAgriStackCornerLogo(ctx, agriStackLogo, bW, headerH);

    // Left photo box
    const px = 32;
    const py = 128;
    const pw = 166;
    const ph = 198;

    drawRoundedRect(ctx, px, py, pw, ph, 14);
    ctx.fillStyle = '#e5e7eb';
    ctx.fill();
    ctx.save();
    drawRoundedRect(ctx, px + 3, py + 3, pw - 6, ph - 6, 11);
    ctx.clip();
    if (photo) {
      // Cover fit photo cleanly
      const scale = Math.max((pw - 6) / photo.width, (ph - 6) / photo.height);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.drawImage(photo, px + 3 + (pw - 6 - dw) / 2, py + 3 + (ph - 6 - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#64748b';
      ctx.font = `500 15px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText('ফটো নেই', px + pw / 2, py + ph / 2);
    }
    ctx.restore();
    drawRoundedRect(ctx, px, py, pw, ph, 14);
    ctx.strokeStyle = theme.photoBorder;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Right top enrollment & Farmer ID
    const rx = 224;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText('ফার্মার এনরোলমেন্ট নম্বর / Farmer Enrollment Number', rx, 130);

    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 32px ${FONT_STACK}`;
    ctx.fillText(data.enrollmentNumber || '—', rx, 154);

    // Farmer ID gold box
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText('ফার্মার আইডি / Farmer ID', rx, 212);

    const idBx = 466;
    const idBy = 196;
    const idBw = 514;
    const idBh = 50;
    drawRoundedRect(ctx, idBx, idBy, idBw, idBh, 10);
    ctx.fillStyle = theme.idBoxBg;
    ctx.fill();
    ctx.strokeStyle = theme.idBoxBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = theme.idText;
    ctx.font = `700 34px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.farmerId || '—', idBx + idBw / 2, idBy + idBh / 2 + 1);

    // Farmer Names
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.sectionText;
    ctx.font = `700 32px ${FONT_STACK}`;
    ctx.fillText(data.nameBn || data.nameEn || '—', rx, 258);

    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 26px ${FONT_STACK}`;
    ctx.fillText((data.nameEn || '').toUpperCase() || '—', rx, 298);

    // Section Strip 1: Farmer Details
    const s1y = 336;
    drawRoundedRect(ctx, 30, s1y, bW - 60, 32, 6);
    ctx.fillStyle = theme.sectionBg;
    ctx.fill();
    ctx.fillStyle = theme.sectionBar;
    ctx.fillRect(30, s1y, 8, 32);

    ctx.fillStyle = theme.sectionText;
    ctx.font = `700 19px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('কৃষকের বিবরণ / Farmer Details', 48, s1y + 17);

    // Details row 1
    ctx.textBaseline = 'top';
    const d1y = 376;
    const cols1 = [
      { label: 'লিঙ্গ / Gender', val: data.gender || '—', x: 34 },
      { label: 'শ্রেণি / Category', val: data.category || '—', x: 212 },
      { label: 'জন্ম তারিখ / DOB', val: data.dob || '—', x: 400 },
      { label: 'বয়স / Age', val: data.age || '—', x: 632 },
    ];
    cols1.forEach((c) => {
      ctx.fillStyle = theme.labelText;
      ctx.font = `500 16px ${FONT_STACK}`;
      ctx.fillText(c.label, c.x, d1y);
      ctx.fillStyle = theme.primaryText;
      ctx.font = `600 22px ${FONT_STACK}`;
      ctx.fillText(c.val, c.x, d1y + 22);
    });

    // Identifier name column
    ctx.fillStyle = theme.labelText;
    ctx.font = `500 16px ${FONT_STACK}`;
    ctx.fillText('Identifier Name', 772, d1y);
    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText(data.identifierNameBn || '—', 772, d1y + 19);
    ctx.font = `500 16px ${FONT_STACK}`;
    ctx.fillText((data.identifierNameEn || '').toUpperCase(), 772, d1y + 42);

    // Section Strip 2: Contact & Residential Details
    const s2y = 434;
    drawRoundedRect(ctx, 30, s2y, bW - 60, 32, 6);
    ctx.fillStyle = theme.sectionBg;
    ctx.fill();
    ctx.fillStyle = theme.sectionBar;
    ctx.fillRect(30, s2y, 8, 32);

    ctx.fillStyle = theme.sectionText;
    ctx.font = `700 19px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('যোগাযোগ ও বাসস্থান / Contact & Residential Details', 48, s2y + 17);

    ctx.textBaseline = 'top';
    const d2y = 472;
    const cols2 = [
      { label: 'মোবাইল / Mobile', val: data.mobile || '—', x: 34 },
      { label: 'ইমেল / Email', val: data.email || '—', x: 230 },
      { label: 'কৃষকের ধরন / Type', val: data.farmerType || 'Owner', x: 382 },
      { label: 'পেশা / Occupation', val: data.occupation || 'Farmer', x: 610 },
    ];
    cols2.forEach((c) => {
      ctx.fillStyle = theme.labelText;
      ctx.font = `500 15px ${FONT_STACK}`;
      ctx.fillText(c.label, c.x, d2y);
      ctx.fillStyle = theme.primaryText;
      ctx.font = `600 20px ${FONT_STACK}`;
      ctx.fillText(c.val.length > 30 ? `${c.val.slice(0, 29)}…` : c.val, c.x, d2y + 20);
    });

    // Address bottom row
    ctx.fillStyle = theme.labelText;
    ctx.font = `500 15px ${FONT_STACK}`;
    ctx.fillText('ঠিকানা / Address', 34, 522);
    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 19px ${FONT_STACK}`;
    ctx.fillText((data.addressEn || '—').slice(0, 74), 34, 540);
    ctx.font = `500 18px ${FONT_STACK}`;
    ctx.fillText((data.addressBn || '').slice(0, 74), 34, 562);
  } else {
    // BACK SIDE: Land Ownership Summary + Consent (Annexure)
    ctx.fillStyle = theme.headerText;
    ctx.font = `700 36px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('জমির তথ্য / Land Ownership Summary', 32, headerH / 2 + 2, bW - 266);

    drawAgriStackCornerLogo(ctx, agriStackLogo, bW, headerH);

    // Two prominent stat cards
    const cardY = 136;
    const cardH = 112;

    // Left: Total Land Area Owned
    drawRoundedRect(ctx, 32, cardY, 564, cardH, 16);
    ctx.fillStyle = theme.statLeftBg;
    ctx.fill();
    ctx.strokeStyle = theme.statLeftBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('মোট জমির পরিমাণ / Total Land Area Owned', 32 + 564 / 2, cardY + 14);

    ctx.fillStyle = theme.statLeftText;
    ctx.font = `700 50px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`${data.totalLandArea || '0.000'}`, 32 + 225, cardY + 74);
    ctx.font = `700 22px ${FONT_STACK}`;
    ctx.fillText('Hectare', 32 + 425, cardY + 78);

    // Right: Lands Owned
    drawRoundedRect(ctx, 622, cardY, 357, cardH, 16);
    ctx.fillStyle = theme.statRightBg;
    ctx.fill();
    ctx.strokeStyle = theme.statRightBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('জমির সংখ্যা / Lands Owned', 622 + 357 / 2, cardY + 14);

    ctx.fillStyle = theme.statRightText;
    ctx.font = `700 56px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(data.landsOwned || '1', 622 + 357 / 2, cardY + 74);

    // Consent section strip
    const csy = 268;
    drawRoundedRect(ctx, 30, csy, bW - 60, 32, 6);
    ctx.fillStyle = theme.sectionBg;
    ctx.fill();
    ctx.fillStyle = theme.sectionBar;
    ctx.fillRect(30, csy, 8, 32);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.sectionText;
    ctx.font = `700 19px ${FONT_STACK}`;
    ctx.fillText('সম্মতিপত্র / Consent (Annexure)', 48, csy + 17);

    // Consent paragraphs
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.primaryText;
    ctx.font = `500 18px ${FONT_STACK}`;
    wrapText(
      ctx,
      'I agree to share my identity information and Aadhaar number with the State and Central Governments for e-KYC or Yes/No authentication with UIDAI for AgriStack, and consent to seed my data into the Farmer Registry for delivering government services and welfare benefits, including Direct Benefit Transfer (DBT).',
      34,
      316,
      bW - 68,
      24,
      4
    );

    wrapText(
      ctx,
      'Furthermore, I give my consent to use my data available in Pradhan Mantri Kisan Samman Nidhi, Pradhan Mantri Fasal Bima Yojana, State Direct Benefit Transfer Project, and other schemes of the Agriculture Department, as well as Record of Rights data of the Revenue Department, for the creation of required Farmer Registry databases to be used for the Digital Public Infrastructure.',
      34,
      416,
      bW - 68,
      24,
      4
    );

    // Subtle divider above signature row
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(34, 514);
    ctx.lineTo(bW - 34, 514);
    ctx.stroke();

    // Bottom signature row: Date (left) & Farmer Name (right)
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 16px ${FONT_STACK}`;
    ctx.fillText('তারিখ / Date', 34, 524);
    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText(data.consentDate || '—', 34, 546);

    ctx.textAlign = 'right';
    ctx.fillStyle = theme.labelText;
    ctx.font = `600 16px ${FONT_STACK}`;
    ctx.fillText('কৃষকের নাম / Farmer Name', bW - 34, 524);
    ctx.fillStyle = theme.primaryText;
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText((data.nameEn || data.nameBn || '—').toUpperCase(), bW - 34, 546);
  }

  ctx.restore();

  if (watermark) {
    await applyShopLogoWatermark(canvas, { opacity: 0.36 });
  }
}

/**
 * Generate an exact 2-page 600 DPI CR80 (85.6 × 54 mm) PDF for PVC printing.
 */
export async function exportFarmerCardPdf600Dpi(
  data: FarmerCardData,
  photo: HTMLImageElement | null,
  theme: FarmerCardTheme,
  layout: 'cr80' | 'a4' = 'cr80',
  watermark = false
): Promise<Blob> {
  const frontCanvas = document.createElement('canvas');
  const backCanvas = document.createElement('canvas');

  await renderFarmerCardSide(frontCanvas, 'front', data, photo, theme, 2, watermark);
  await renderFarmerCardSide(backCanvas, 'back', data, photo, theme, 2, watermark);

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
    // A4 print sheet with Front & Back side by side with cutting border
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
