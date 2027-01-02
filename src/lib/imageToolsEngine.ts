import JSZip from 'jszip';
import { canvasToBlob, downloadBlob } from './clientTools';

export type ImageToolCategoryId =
  | 'all'
  | 'compress'
  | 'basic'
  | 'effects'
  | 'official'
  | 'resize'
  | 'dpi'
  | 'social'
  | 'convert'
  | 'pdf';

export type ImageToolId =
  | 'reduce-kb'
  | 'resize-px'
  | 'crop-image'
  | 'rotate-image'
  | 'flip-image'
  | 'grayscale'
  | 'add-border'
  | 'round-corners'
  | 'text-watermark'
  | 'join-images'
  | 'blur-image'
  | 'pixelate-image'
  | 'color-adjust'
  | 'merge-photo-sig'
  | 'name-date-photo'
  | 'a4-image'
  | 'pan-photo'
  | 'ssc-photo'
  | 'upsc-photo'
  | 'wbpsc-photo'
  | 'resize-cm'
  | 'resize-mm'
  | 'resize-in'
  | 'convert-dpi'
  | 'social-resize'
  | 'favicon-gen'
  | 'to-jpg'
  | 'to-png'
  | 'to-webp'
  | 'img-to-pdf';

export interface ImageToolDef {
  id: ImageToolId;
  category: Exclude<ImageToolCategoryId, 'all'>;
  titleBn: string;
  titleEn: string;
  desc: string;
  badge?: string;
}

export const IMAGE_TOOL_CATEGORIES: { id: ImageToolCategoryId; label: string }[] = [
  { id: 'all', label: 'সব (৩০)' },
  { id: 'compress', label: 'কমপ্রেস ও KB' },
  { id: 'basic', label: 'বেসিক এডিট' },
  { id: 'effects', label: 'ইফেক্টস' },
  { id: 'official', label: 'অফিসিয়াল ও ফর্ম' },
  { id: 'resize', label: 'রিসাইজ (cm/mm/in)' },
  { id: 'dpi', label: 'DPI ও কোয়ালিটি' },
  { id: 'social', label: 'সোশ্যাল মিডিয়া' },
  { id: 'convert', label: 'ফরম্যাট কনভার্ট' },
  { id: 'pdf', label: 'ইমেজ → PDF' },
];

export const IMAGE_TOOLS_CATALOG: ImageToolDef[] = [
  // 1. Most Used / Compression (2)
  {
    id: 'reduce-kb',
    category: 'compress',
    titleBn: 'KB অনুযায়ী সাইজ কমান',
    titleEn: 'Reduce Image Size in KB',
    desc: '5KB থেকে 2MB পর্যন্ত ১-ক্লিক প্রিসেট বা কাস্টম KB টার্গেটে ছবি কমপ্রেস।',
    badge: 'জনপ্রিয়',
  },
  {
    id: 'resize-px',
    category: 'compress',
    titleBn: 'পিক্সেল রিসাইজ (PX)',
    titleEn: 'Resize in Pixels',
    desc: 'নির্দিষ্ট Width × Height (px) দিয়ে রিসাইজ ও Aspect Ratio লক।',
  },

  // 2. Basic Editing (8)
  {
    id: 'crop-image',
    category: 'basic',
    titleBn: 'ছবি ক্রপ করুন',
    titleEn: 'Crop Image',
    desc: 'ফ্রি ড্র্যাগ ক্রপ অথবা 1:1, 4:3, 16:9, পাসপোর্ট ও A4 অনুপাতে ক্রপ।',
  },
  {
    id: 'rotate-image',
    category: 'basic',
    titleBn: 'ছবি ঘোরান (Rotate)',
    titleEn: 'Rotate Image',
    desc: '90°, 180°, 270° অথবা সূক্ষ্ম অ্যাঙ্গেল (-45° থেকে +45°) ঘোরান।',
  },
  {
    id: 'flip-image',
    category: 'basic',
    titleBn: 'ছবি ফ্লিপ / মিরর',
    titleEn: 'Flip Image',
    desc: 'ডান-বাম (Horizontal) বা উপর-নিচ (Vertical) উল্টে দিন।',
  },
  {
    id: 'grayscale',
    category: 'basic',
    titleBn: 'সাদা-কালো (Grayscale)',
    titleEn: 'Grayscale Image',
    desc: 'রঙিন ছবিকে পরিষ্কার সাদা-কালো বা হাই-কনট্রাস্ট Xerox লুক দিন।',
  },
  {
    id: 'add-border',
    category: 'basic',
    titleBn: 'বর্ডার যোগ করুন',
    titleEn: 'Add Border',
    desc: 'পছন্দের রঙ, পুরুত্ব ও প্যাডিং সহ ছবির চারপাশে সুন্দর বর্ডার।',
  },
  {
    id: 'round-corners',
    category: 'basic',
    titleBn: 'গোল কোণা (Round Corners)',
    titleEn: 'Round Corners',
    desc: 'ছবির চার কোণা গোল করুন (ট্রান্সপারেন্ট PNG বা রঙিন ব্যাকগ্রাউন্ড)।',
  },
  {
    id: 'text-watermark',
    category: 'basic',
    titleBn: 'টেক্সট ওয়াটারমার্ক',
    titleEn: 'Add Text Watermark',
    desc: 'নাম, দোকানের নাম বা কাস্টম লেখা কোণে বা পুরো ছবিতে টাইল আকারে।',
  },
  {
    id: 'join-images',
    category: 'basic',
    titleBn: 'একাধিক ছবি জোড়া',
    titleEn: 'Join Multiple Images',
    desc: '২ বা ততোধিক ছবি পাশাপাশি বা উপর-নিচে একটি ফ্রেমে যুক্ত করুন।',
    badge: 'মাল্টি-ফটো',
  },

  // 3. Effects (3)
  {
    id: 'blur-image',
    category: 'effects',
    titleBn: 'ছবি ব্লার (Blur)',
    titleEn: 'Blur Image',
    desc: 'প্রাইভেসি বা ব্যাকগ্রাউন্ড ইফেক্টের জন্য স্মুথ ব্লার ফিল্টার।',
  },
  {
    id: 'pixelate-image',
    category: 'effects',
    titleBn: 'পিক্সেলেট (Pixelate)',
    titleEn: 'Pixelate Image',
    desc: 'মোবাইল নম্বর, মুখ বা গোপন অংশ ব্লক/পিক্সেলেট করে ঢাকুন।',
  },
  {
    id: 'color-adjust',
    category: 'effects',
    titleBn: 'ব্রাইটনেস ও কালার এডিট',
    titleEn: 'Brightness, Contrast & Filter',
    desc: 'আলো, কনট্রাস্ট, স্যাচুরেশন, সেপিয়া ও ইনভার্ট কালার অ্যাডজাস্ট।',
  },

  // 4. Official & Form-Filling (7)
  {
    id: 'merge-photo-sig',
    category: 'official',
    titleBn: 'ফটো ও সিগনেচার মার্জ',
    titleEn: 'Merge Photo & Signature',
    desc: 'পাসপোর্ট ছবি ও সিগনেচার একসাথে একটি ফাইলে নির্দিষ্ট KB-তে যুক্ত।',
    badge: 'ফর্ম রেডি',
  },
  {
    id: 'name-date-photo',
    category: 'official',
    titleBn: 'ছবিতে নাম ও তারিখ',
    titleEn: 'Name & Date on Photo',
    desc: 'চাকরির ফর্মের জন্য ছবির নিচে নাম ও ছবি তোলার তারিখ বসান।',
  },
  {
    id: 'a4-image',
    category: 'official',
    titleBn: 'A4 ইমেজ সাইজ',
    titleEn: 'A4 Image Size Setup',
    desc: '200 / 300 / 600 DPI-তে A4 প্রিন্ট সাইজে ছবি ফিট ও ডাউনলোড।',
  },
  {
    id: 'pan-photo',
    category: 'official',
    titleBn: 'PAN কার্ড ফটো ও সিগনেচার',
    titleEn: 'PAN Card Photo (UTI/NSDL)',
    desc: 'NSDL (213×213px 300 DPI) ও UTI (3.5×2.5cm) মাপে নিখুঁত ফটো/সই।',
  },
  {
    id: 'ssc-photo',
    category: 'official',
    titleBn: 'SSC ফটো ও সিগনেচার',
    titleEn: 'SSC Photo Resize',
    desc: '3.5×4.5 cm (20–50 KB) ফটো ও 4×2 cm (10–20 KB) সিগনেচার।',
  },
  {
    id: 'upsc-photo',
    category: 'official',
    titleBn: 'UPSC ফটো ও সিগনেচার',
    titleEn: 'UPSC Photo Resize',
    desc: '350×350px থেকে 1000×1000px স্কয়ার মাপে 20–300 KB আউটপুট।',
  },
  {
    id: 'wbpsc-photo',
    category: 'official',
    titleBn: 'WBPSC / রেল / ব্যাংক',
    titleEn: 'WBPSC / Rail / Bank Photo',
    desc: 'রাজ্য ও কেন্দ্রীয় চাকরির পরীক্ষার রেডি প্রিসেট মাপ ও KB লিমিট।',
  },

  // 5. General Resizing Units (3)
  {
    id: 'resize-cm',
    category: 'resize',
    titleBn: 'সেন্টিমিটারে রিসাইজ (CM)',
    titleEn: 'Resize in Centimeters',
    desc: 'সঠিক cm মাপ ও নির্বাচিত DPI দিয়ে আসল প্রিন্ট রেজোলিউশন।',
  },
  {
    id: 'resize-mm',
    category: 'resize',
    titleBn: 'মিলিমিটারে রিসাইজ (MM)',
    titleEn: 'Resize in Millimeters',
    desc: 'আইডি কার্ড ও ফর্মের জন্য সঠিক mm মাপ ও DPI সেটআপ।',
  },
  {
    id: 'resize-in',
    category: 'resize',
    titleBn: 'ইঞ্চিতে রিসাইজ (Inch)',
    titleEn: 'Resize in Inches',
    desc: '4×6, 5×7 বা কাস্টম ইঞ্চি মাপে নিখুঁত DPI সহ রিসাইজ।',
  },

  // 6. DPI & Quality (1)
  {
    id: 'convert-dpi',
    category: 'dpi',
    titleBn: 'DPI কনভার্টার (200/300/600)',
    titleEn: 'Convert Image DPI',
    desc: 'JPG/PNG ফাইলের আসল DPI মেটাডেটা (72–600 DPI) পরিবর্তন করুন।',
    badge: 'রিয়েল DPI',
  },

  // 7. Social Media (1)
  {
    id: 'social-resize',
    category: 'social',
    titleBn: 'সোশ্যাল মিডিয়া রিসাইজ',
    titleEn: 'Social Media Resize',
    desc: 'Instagram, YouTube থাম্বনেইল, WhatsApp DP, Facebook কভার প্রিসেট।',
  },

  // 8. Format Conversions (4)
  {
    id: 'favicon-gen',
    category: 'convert',
    titleBn: 'ফ্যাভিকন জেনারেটর',
    titleEn: 'Favicon Generator',
    desc: '16, 32, 48, 180, 192 ও 512px PNG আইকন ও ZIP ডাউনলোড।',
  },
  {
    id: 'to-jpg',
    category: 'convert',
    titleBn: 'ইমেজ → JPG কনভার্টার',
    titleEn: 'Image to JPG',
    desc: 'PNG বা WebP ছবিকে ব্যাকগ্রাউন্ড রঙ সহ JPG-তে রূপান্তর।',
  },
  {
    id: 'to-png',
    category: 'convert',
    titleBn: 'ইমেজ → PNG কনভার্টার',
    titleEn: 'Image to PNG',
    desc: 'JPG বা WebP ছবিকে লসলেস পরিষ্কার PNG-তে রূপান্তর।',
  },
  {
    id: 'to-webp',
    category: 'convert',
    titleBn: 'ইমেজ → WebP কনভার্টার',
    titleEn: 'Image to WebP',
    desc: 'ওয়েবসাইটের জন্য হালকা ও হাই-কোয়ালিটি WebP ফরম্যাট তৈরি।',
  },

  // 9. Image to PDF (1)
  {
    id: 'img-to-pdf',
    category: 'pdf',
    titleBn: 'ইমেজ → PDF কনভার্টার',
    titleEn: 'Image to PDF',
    desc: 'এক বা একাধিক ছবি সাজিয়ে A4 / Letter / Fit সাইজে PDF তৈরি।',
  },
];

export const KB_PRESETS: { label: string; kb: number }[] = [
  { label: '5 KB', kb: 5 },
  { label: '10 KB', kb: 10 },
  { label: '15 KB', kb: 15 },
  { label: '20 KB', kb: 20 },
  { label: '25 KB', kb: 25 },
  { label: '30 KB', kb: 30 },
  { label: '40 KB', kb: 40 },
  { label: '50 KB', kb: 50 },
  { label: '60 KB', kb: 60 },
  { label: '70 KB', kb: 70 },
  { label: '80 KB', kb: 80 },
  { label: '90 KB', kb: 90 },
  { label: '100 KB', kb: 100 },
  { label: '150 KB', kb: 150 },
  { label: '200 KB', kb: 200 },
  { label: '300 KB', kb: 300 },
  { label: '500 KB', kb: 500 },
  { label: '1 MB', kb: 1024 },
  { label: '2 MB', kb: 2048 },
];

export const SOCIAL_PRESETS: { id: string; label: string; w: number; h: number }[] = [
  { id: 'ig-post', label: 'Instagram Post (1080×1080)', w: 1080, h: 1080 },
  { id: 'ig-story', label: 'Instagram Story / Reels (1080×1920)', w: 1080, h: 1920 },
  { id: 'wa-dp', label: 'WhatsApp DP (500×500)', w: 500, h: 500 },
  { id: 'yt-thumb', label: 'YouTube Thumbnail (1280×720)', w: 1280, h: 720 },
  { id: 'fb-cover', label: 'Facebook Cover (820×312)', w: 820, h: 312 },
  { id: 'fb-post', label: 'Facebook Post (1200×630)', w: 1200, h: 630 },
  { id: 'linkedin-banner', label: 'LinkedIn Banner (1584×396)', w: 1584, h: 396 },
  { id: 'x-header', label: 'X / Twitter Header (1500×500)', w: 1500, h: 500 },
];

export interface OfficialPreset {
  id: string;
  label: string;
  w: number;
  h: number;
  dpi: number;
  targetKb: number;
  note: string;
}

export const OFFICIAL_PRESETS: Record<'pan-photo' | 'ssc-photo' | 'upsc-photo' | 'wbpsc-photo', OfficialPreset[]> = {
  'pan-photo': [
    { id: 'nsdl-photo', label: 'NSDL ফটো (213×213px · 300 DPI)', w: 213, h: 213, dpi: 300, targetKb: 30, note: 'সর্বোচ্চ 30 KB, JPG' },
    { id: 'nsdl-sig', label: 'NSDL সিগনেচার (400×200px · 600 DPI)', w: 400, h: 200, dpi: 600, targetKb: 60, note: 'সর্বোচ্চ 60 KB, JPG' },
    { id: 'uti-photo', label: 'UTI ফটো (3.5×2.5cm · 300 DPI)', w: 413, h: 295, dpi: 300, targetKb: 30, note: 'সর্বোচ্চ 30 KB, JPG' },
    { id: 'uti-sig', label: 'UTI সিগনেচার (4.5×2cm · 300 DPI)', w: 531, h: 236, dpi: 300, targetKb: 60, note: 'সর্বোচ্চ 60 KB, JPG' },
  ],
  'ssc-photo': [
    { id: 'ssc-photo-std', label: 'SSC ফটো (3.5×4.5cm · 200 DPI)', w: 276, h: 354, dpi: 200, targetKb: 45, note: '20–50 KB লিমিট' },
    { id: 'ssc-photo-300', label: 'SSC ফটো HD (3.5×4.5cm · 300 DPI)', w: 413, h: 531, dpi: 300, targetKb: 48, note: '20–50 KB লিমিট' },
    { id: 'ssc-sig-std', label: 'SSC সিগনেচার (4×2cm · 200 DPI)', w: 315, h: 157, dpi: 200, targetKb: 18, note: '10–20 KB লিমিট' },
  ],
  'upsc-photo': [
    { id: 'upsc-photo-550', label: 'UPSC ফটো (550×550px · 300 DPI)', w: 550, h: 550, dpi: 300, targetKb: 150, note: '20–300 KB স্কয়ার' },
    { id: 'upsc-photo-350', label: 'UPSC ফটো (350×350px · 300 DPI)', w: 350, h: 350, dpi: 300, targetKb: 80, note: '20–300 KB স্কয়ার' },
    { id: 'upsc-photo-1000', label: 'UPSC ফটো HD (1000×1000px)', w: 1000, h: 1000, dpi: 300, targetKb: 280, note: 'সর্বোচ্চ 300 KB' },
    { id: 'upsc-sig', label: 'UPSC সিগনেচার (550×350px)', w: 550, h: 350, dpi: 300, targetKb: 100, note: '20–300 KB' },
  ],
  'wbpsc-photo': [
    { id: 'wbpsc-photo', label: 'WBPSC ফটো (3.5×4.5cm · 300 DPI)', w: 413, h: 531, dpi: 300, targetKb: 95, note: 'সর্বোচ্চ 100 KB' },
    { id: 'wbpsc-sig', label: 'WBPSC সিগনেচার (6×3cm · 300 DPI)', w: 709, h: 354, dpi: 300, targetKb: 45, note: 'সর্বোচ্চ 50 KB' },
    { id: 'ibps-photo', label: 'IBPS / ব্যাংক ফটো (200×230px)', w: 200, h: 230, dpi: 200, targetKb: 45, note: '20–50 KB' },
    { id: 'ibps-sig', label: 'IBPS / ব্যাংক সিগনেচার (140×60px)', w: 140, h: 60, dpi: 200, targetKb: 18, note: '10–20 KB' },
    { id: 'rrb-photo', label: 'রেল (RRB) ফটো (320×240px)', w: 320, h: 240, dpi: 200, targetKb: 48, note: '30–70 KB' },
  ],
};

export function unitToPixels(value: number, unit: 'px' | 'cm' | 'mm' | 'in', dpi: number): number {
  const safeVal = Math.max(0.1, value || 1);
  const safeDpi = Math.max(36, Math.min(1200, dpi || 300));
  if (unit === 'px') return Math.round(safeVal);
  if (unit === 'in') return Math.round(safeVal * safeDpi);
  if (unit === 'cm') return Math.round((safeVal / 2.54) * safeDpi);
  return Math.round((safeVal / 25.4) * safeDpi);
}

/**
 * Patch real JFIF APP0 DPI metadata (units=1 dots/inch) into a JPEG blob.
 */
export async function injectJpegDpi(blob: Blob, dpi: number): Promise<Blob> {
  const safeDpi = Math.max(36, Math.min(1200, Math.round(dpi)));
  const buf = new Uint8Array(await blob.arrayBuffer());
  if (buf.length < 20 || buf[0] !== 0xff || buf[1] !== 0xd8) return blob;

  // Check for existing APP0 JFIF segment right after SOI
  if (
    buf[2] === 0xff &&
    buf[3] === 0xe0 &&
    buf[6] === 0x4a && // 'J'
    buf[7] === 0x46 && // 'F'
    buf[8] === 0x49 && // 'I'
    buf[9] === 0x46 && // 'F'
    buf[10] === 0x00
  ) {
    const out = new Uint8Array(buf);
    out[13] = 1; // dots per inch
    out[14] = (safeDpi >> 8) & 0xff;
    out[15] = safeDpi & 0xff;
    out[16] = (safeDpi >> 8) & 0xff;
    out[17] = safeDpi & 0xff;
    return new Blob([out], { type: 'image/jpeg' });
  }

  // Insert APP0 JFIF header if missing
  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01,
    0x01,
    (safeDpi >> 8) & 0xff, safeDpi & 0xff,
    (safeDpi >> 8) & 0xff, safeDpi & 0xff,
    0x00, 0x00,
  ]);
  const out = new Uint8Array(buf.length + app0.length);
  out.set(buf.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(buf.subarray(2), 2 + app0.length);
  return new Blob([out], { type: 'image/jpeg' });
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Inject real pHYs DPI chunk into a PNG blob so print apps detect exact DPI.
 */
export async function injectPngDpi(blob: Blob, dpi: number): Promise<Blob> {
  const safeDpi = Math.max(36, Math.min(1200, Math.round(dpi)));
  const buf = new Uint8Array(await blob.arrayBuffer());
  // PNG signature is 8 bytes, IHDR chunk is 25 bytes (4 len + 4 type + 13 data + 4 crc)
  if (buf.length < 33 || buf[0] !== 0x89 || buf[1] !== 0x50) return blob;

  const ppm = Math.round(safeDpi / 0.0254);
  const physChunk = new Uint8Array(21);
  const view = new DataView(physChunk.buffer);
  view.setUint32(0, 9, false); // data length
  physChunk[4] = 0x70; // 'p'
  physChunk[5] = 0x48; // 'H'
  physChunk[6] = 0x59; // 'Y'
  physChunk[7] = 0x73; // 's'
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  physChunk[16] = 1; // unit: meter
  view.setUint32(17, crc32(physChunk.subarray(4, 17)), false);

  const insertAt = 33;
  const out = new Uint8Array(buf.length + physChunk.length);
  out.set(buf.subarray(0, insertAt), 0);
  out.set(physChunk, insertAt);
  out.set(buf.subarray(insertAt), insertAt + physChunk.length);
  return new Blob([out], { type: 'image/png' });
}

/**
 * Binary-search JPEG/WebP quality to fit under targetKb and stamp real DPI header if requested.
 */
export async function exportCanvasWithSettings(
  canvas: HTMLCanvasElement,
  opts: {
    format: 'jpg' | 'png' | 'webp';
    targetKb?: number | null;
    quality?: number;
    dpi?: number;
  }
): Promise<Blob> {
  const mime =
    opts.format === 'png'
      ? 'image/png'
      : opts.format === 'webp'
      ? 'image/webp'
      : 'image/jpeg';

  let blob: Blob;
  if (opts.format !== 'png' && opts.targetKb && opts.targetKb > 0) {
    const targetBytes = opts.targetKb * 1024;
    let minQ = 0.05;
    let maxQ = 0.96;
    blob = await canvasToBlob(canvas, mime, maxQ);
    if (blob.size > targetBytes) {
      let bestUnder: Blob | null = null;
      let smallest = blob;
      for (let i = 0; i < 9; i++) {
        const mid = (minQ + maxQ) / 2;
        const candidate = await canvasToBlob(canvas, mime, mid);
        if (candidate.size < smallest.size) smallest = candidate;
        if (candidate.size <= targetBytes) {
          bestUnder = candidate;
          minQ = mid;
        } else {
          maxQ = mid;
        }
      }
      blob = bestUnder ?? smallest;
    }
  } else {
    blob = await canvasToBlob(canvas, mime, opts.quality ?? 0.92);
  }

  if (opts.dpi && opts.dpi > 0) {
    if (opts.format === 'jpg') blob = await injectJpegDpi(blob, opts.dpi);
    else if (opts.format === 'png') blob = await injectPngDpi(blob, opts.dpi);
  }
  return blob;
}

/**
 * Pixelate either the entire canvas or a normalized rectangle region.
 */
export function applyPixelateEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  blockSize: number,
  region?: { x: number; y: number; rw: number; rh: number }
): void {
  const b = Math.max(2, Math.min(60, Math.round(blockSize)));
  const rx = region ? Math.max(0, Math.round(region.x * w)) : 0;
  const ry = region ? Math.max(0, Math.round(region.y * h)) : 0;
  const rw = region ? Math.max(1, Math.min(w - rx, Math.round(region.rw * w))) : w;
  const rh = region ? Math.max(1, Math.min(h - ry, Math.round(region.rh * h))) : h;

  const sw = Math.max(1, Math.round(rw / b));
  const sh = Math.max(1, Math.round(rh / b));
  const tiny = document.createElement('canvas');
  tiny.width = sw;
  tiny.height = sh;
  const tctx = tiny.getContext('2d');
  if (!tctx) return;
  tctx.drawImage(ctx.canvas, rx, ry, rw, rh, 0, 0, sw, sh);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tiny, 0, 0, sw, sh, rx, ry, rw, rh);
  ctx.restore();
}

export async function generateFaviconsZip(
  img: HTMLImageElement,
  roundPct: number,
  bgColor: string,
  transparentBg: boolean
): Promise<void> {
  const sizes = [16, 32, 48, 180, 192, 512];
  const zip = new JSZip();

  for (const s of sizes) {
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    if (!ctx) continue;

    const r = Math.round((s * Math.max(0, Math.min(50, roundPct))) / 100);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.arcTo(s, 0, s, s, r);
    ctx.arcTo(s, s, 0, s, r);
    ctx.arcTo(0, s, 0, 0, r);
    ctx.arcTo(0, 0, s, 0, r);
    ctx.closePath();
    ctx.clip();

    if (!transparentBg) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, s, s);
    }

    const scale = Math.max(s / img.width, s / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (s - dw) / 2, (s - dh) / 2, dw, dh);

    const blob = await canvasToBlob(c, 'image/png', 1);
    zip.file(`favicon-${s}x${s}.png`, blob);
  }

  const htmlSnippet = `<!-- Internetzone Favicon Tags -->
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
<link rel="apple-touch-icon" sizes="180x180" href="/favicon-180x180.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
<link rel="icon" type="image/png" sizes="512x512" href="/favicon-512x512.png">
`;
  zip.file('favicon-html-tags.txt', htmlSnippet);

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(zipBlob, 'internetzone-favicons.zip');
}
