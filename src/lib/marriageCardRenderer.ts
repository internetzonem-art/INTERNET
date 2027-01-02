import { PDFDocument } from 'pdf-lib';
import {
  MarriageCardData,
  MarriageCardFormat,
  MarriageCardTemplate,
  MarriageEmblem,
} from './marriageCardTemplates';

const SANS_FONT = '"Hind Siliguri", "Plus Jakarta Sans", sans-serif';
const SERIF_FONT = '"Playfair Display", Georgia, "Hind Siliguri", serif';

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

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxW: number,
  lineH: number,
  maxLines = 3
): number {
  const clean = text.trim();
  if (!clean) return startY;
  const words = clean.split(/\s+/);
  let line = '';
  let y = startY;
  let lines = 0;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, y, maxW);
      line = words[i];
      y += lineH;
      lines++;
      if (lines >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, cx, y, maxW);
    y += lineH;
  }
  return y;
}

function drawBackgroundPattern(
  ctx: CanvasRenderingContext2D,
  t: MarriageCardTemplate,
  w: number,
  h: number
) {
  if (t.pattern === 'none') return;
  ctx.save();
  const strokeCol = t.isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.045)';
  const accentCol = t.isDark ? 'rgba(253,230,138,0.07)' : 'rgba(180,138,52,0.065)';

  switch (t.pattern) {
    case 'dots': {
      ctx.fillStyle = accentCol;
      for (let x = 24; x < w; x += 36) {
        for (let y = 24; y < h; y += 36) {
          ctx.beginPath();
          ctx.arc(x, y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'diamond': {
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.2;
      const step = 64;
      for (let x = -h; x < w + h; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h, h);
        ctx.moveTo(x, h);
        ctx.lineTo(x + h, 0);
        ctx.stroke();
      }
      break;
    }
    case 'rays': {
      ctx.fillStyle = accentCol;
      const cx = w / 2;
      const cy = h * 0.16;
      for (let i = 0; i < 24; i++) {
        const a1 = (i * Math.PI * 2) / 24;
        const a2 = a1 + Math.PI / 48;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a1) * h * 1.3, cy + Math.sin(a1) * h * 1.3);
        ctx.lineTo(cx + Math.cos(a2) * h * 1.3, cy + Math.sin(a2) * h * 1.3);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'waves': {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.6;
      for (let y = 20; y < h; y += 44) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const yy = y + Math.sin((x / w) * Math.PI * 6) * 8;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
    }
    case 'lattice': {
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.3;
      const s = 54;
      for (let x = 0; x < w + s; x += s) {
        for (let y = 0; y < h + s; y += s) {
          ctx.beginPath();
          ctx.moveTo(x, y - s * 0.35);
          ctx.lineTo(x + s * 0.35, y);
          ctx.lineTo(x, y + s * 0.35);
          ctx.lineTo(x - s * 0.35, y);
          ctx.closePath();
          ctx.stroke();
        }
      }
      break;
    }
    case 'petals': {
      ctx.fillStyle = accentCol;
      for (let i = 0; i < 18; i++) {
        const px = ((i * 197 + 60) % (w - 80)) + 40;
        const py = ((i * 263 + 50) % (h - 80)) + 40;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((i * 0.9) % Math.PI);
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'stars': {
      ctx.fillStyle = t.isDark ? 'rgba(253,230,138,0.28)' : 'rgba(180,138,52,0.16)';
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 173 + 41) % (w - 60)) + 30;
        const sy = ((i * 229 + 37) % (h - 60)) + 30;
        const sr = (i % 3) + 1.4;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'silk': {
      ctx.strokeStyle = t.isDark ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.03)';
      ctx.lineWidth = 3;
      for (let x = -h; x < w + h; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h * 0.4, h);
        ctx.stroke();
      }
      break;
    }
    case 'arch-grid': {
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.3;
      const aw = 90;
      const ah = 110;
      for (let row = 0; row * ah < h + ah; row++) {
        const shift = row % 2 === 0 ? 0 : aw / 2;
        for (let col = -1; col * aw < w + aw; col++) {
          const ax = col * aw + shift;
          const ay = row * ah;
          ctx.beginPath();
          ctx.arc(ax + aw / 2, ay + aw / 2, aw / 2, Math.PI, 0);
          ctx.lineTo(ax + aw, ay + ah);
          ctx.moveTo(ax, ay + aw / 2);
          ctx.lineTo(ax, ay + ah);
          ctx.stroke();
        }
      }
      break;
    }
  }
  ctx.restore();
}

function drawCornerMandala(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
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
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 12);
    ctx.beginPath();
    ctx.ellipse(r * 0.72, 0, r * 0.22, r * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.99, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  t: MarriageCardTemplate,
  w: number,
  h: number,
  pad: number
) {
  const c1 = t.isDark ? t.primary : t.secondary;
  const c2 = t.primary;
  ctx.save();

  switch (t.frame) {
    case 'double-ornate': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad + 12, pad + 12, w - (pad + 12) * 2, h - (pad + 12) * 2);
      const corners: [number, number][] = [
        [pad + 12, pad + 12],
        [w - pad - 12, pad + 12],
        [pad + 12, h - pad - 12],
        [w - pad - 12, h - pad - 12],
      ];
      corners.forEach(([x, y]) => {
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'corner-lotus': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(pad + 6, pad + 6, w - (pad + 6) * 2, h - (pad + 6) * 2);
      drawCornerMandala(ctx, pad + 8, pad + 8, 56, c1, 0.72);
      drawCornerMandala(ctx, w - pad - 8, pad + 8, 56, c1, 0.72);
      drawCornerMandala(ctx, pad + 8, h - pad - 8, 56, c1, 0.72);
      drawCornerMandala(ctx, w - pad - 8, h - pad - 8, 56, c1, 0.72);
      break;
    }
    case 'arch-mihrab': {
      const mx = pad + 10;
      const my = pad + 10;
      const mw = w - mx * 2;
      const mh = h - my * 2;
      const apex = my + 12;
      const shoulder = my + Math.min(180, mh * 0.16);
      ctx.beginPath();
      ctx.moveTo(mx, mh + my);
      ctx.lineTo(mx, shoulder);
      ctx.quadraticCurveTo(mx, my + 24, w / 2 - 42, my + 28);
      ctx.quadraticCurveTo(w / 2 - 12, apex, w / 2, apex - 8);
      ctx.quadraticCurveTo(w / 2 + 12, apex, w / 2 + 42, my + 28);
      ctx.quadraticCurveTo(mx + mw, my + 24, mx + mw, shoulder);
      ctx.lineTo(mx + mw, mh + my);
      ctx.closePath();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      break;
    }
    case 'scallop-lace': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2;
      ctx.strokeRect(pad + 10, pad + 10, w - (pad + 10) * 2, h - (pad + 10) * 2);
      ctx.fillStyle = c1;
      const step = 30;
      for (let x = pad + 20; x < w - pad - 15; x += step) {
        ctx.beginPath();
        ctx.arc(x, pad + 10, 4.5, 0, Math.PI * 2);
        ctx.arc(x, h - pad - 10, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let y = pad + 28; y < h - pad - 20; y += step) {
        ctx.beginPath();
        ctx.arc(pad + 10, y, 4.5, 0, Math.PI * 2);
        ctx.arc(w - pad - 10, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'geometric-jali': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.8;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(pad + 18, pad + 18, w - (pad + 18) * 2, h - (pad + 18) * 2);
      ctx.fillStyle = c1;
      for (let x = pad + 24; x < w - pad - 18; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, pad + 3);
        ctx.lineTo(x + 6, pad + 9);
        ctx.lineTo(x, pad + 15);
        ctx.lineTo(x - 6, pad + 9);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x, h - pad - 15);
        ctx.lineTo(x + 6, h - pad - 9);
        ctx.lineTo(x, h - pad - 3);
        ctx.lineTo(x - 6, h - pad - 9);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'royal-bevel': {
      const b = 30;
      ctx.beginPath();
      ctx.moveTo(pad + b, pad);
      ctx.lineTo(w - pad - b, pad);
      ctx.lineTo(w - pad, pad + b);
      ctx.lineTo(w - pad, h - pad - b);
      ctx.lineTo(w - pad - b, h - pad);
      ctx.lineTo(pad + b, h - pad);
      ctx.lineTo(pad, h - pad - b);
      ctx.lineTo(pad, pad + b);
      ctx.closePath();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(pad + 12, pad + 12, w - (pad + 12) * 2, h - (pad + 12) * 2);
      break;
    }
    case 'floral-band': {
      drawRoundedRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 26);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 4;
      ctx.stroke();
      drawRoundedRect(ctx, pad + 12, pad + 12, w - (pad + 12) * 2, h - (pad + 12) * 2, 20);
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Small side leaf accents
      [h * 0.25, h * 0.5, h * 0.75].forEach((ly) => {
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.ellipse(pad, ly, 6, 12, 0.3, 0, Math.PI * 2);
        ctx.ellipse(w - pad, ly, 6, 12, -0.3, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
    case 'diamond-frame': {
      ctx.strokeStyle = c1;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(pad + 8, pad + 8, w - (pad + 8) * 2, h - (pad + 8) * 2);
      const pts: [number, number][] = [
        [w / 2, pad + 8],
        [w / 2, h - pad - 8],
        [pad + 8, h / 2],
        [w - pad - 8, h / 2],
      ];
      pts.forEach(([x, y]) => {
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x + 10, y);
        ctx.lineTo(x, y + 10);
        ctx.lineTo(x - 10, y);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }
    case 'temple-pillar': {
      ctx.fillStyle = c1;
      ctx.fillRect(pad, pad, 10, h - pad * 2);
      ctx.fillRect(w - pad - 10, pad, 10, h - pad * 2);
      ctx.fillRect(pad, pad, w - pad * 2, 8);
      ctx.fillRect(pad, h - pad - 8, w - pad * 2, 8);
      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(pad + 18, pad + 16, w - (pad + 18) * 2, h - (pad + 16) * 2);
      break;
    }
    case 'minimal-hairline':
    default: {
      drawRoundedRect(ctx, pad + 4, pad + 4, w - (pad + 4) * 2, h - (pad + 4) * 2, 12);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawEmblem(
  ctx: CanvasRenderingContext2D,
  emblem: MarriageEmblem,
  cx: number,
  cy: number,
  r: number,
  color: string,
  secondary: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;

  switch (emblem) {
    case 'lotus': {
      for (let i = -2; i <= 2; i++) {
        ctx.save();
        ctx.rotate(i * 0.34);
        ctx.beginPath();
        ctx.moveTo(0, r * 0.45);
        ctx.quadraticCurveTo(-r * 0.34, 0, 0, -r * 0.85);
        ctx.quadraticCurveTo(r * 0.34, 0, 0, r * 0.45);
        ctx.closePath();
        ctx.globalAlpha = i === 0 ? 0.95 : 0.65;
        ctx.fill();
        ctx.strokeStyle = secondary;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.56, r * 0.72, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'kalash': {
      // Sacred pot + coconut + mango leaves
      ctx.fillStyle = secondary;
      [-0.65, -0.32, 0.32, 0.65].forEach((ang) => {
        ctx.save();
        ctx.translate(0, -r * 0.1);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.42, r * 0.14, r * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, r * 0.25, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-r * 0.24, -r * 0.26, r * 0.48, r * 0.22);
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(0, -r * 0.4, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'diya': {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, r * 0.2);
      ctx.quadraticCurveTo(0, r * 0.85, r * 0.75, r * 0.2);
      ctx.quadraticCurveTo(0, r * 0.42, -r * 0.75, r * 0.2);
      ctx.closePath();
      ctx.fill();
      // Flame
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.18);
      ctx.quadraticCurveTo(-r * 0.32, -r * 0.2, 0, -r * 0.82);
      ctx.quadraticCurveTo(r * 0.32, -r * 0.2, 0, r * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9c4';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.12, r * 0.11, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'conch': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.76, r * 0.46, -0.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-r * 0.1 + i * r * 0.14, 0, r * 0.3 - i * r * 0.06, -1.1, 1.8);
        ctx.stroke();
      }
      break;
    }
    case 'garland': {
      ctx.beginPath();
      ctx.arc(0, -r * 0.25, r * 0.82, 0.25, Math.PI - 0.25);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let i = 0; i <= 8; i++) {
        const a = 0.25 + (i / 8) * (Math.PI - 0.5);
        ctx.fillStyle = i % 2 === 0 ? color : secondary;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.82, -r * 0.25 + Math.sin(a) * r * 0.82, r * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'crescent': {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(-r * 0.08, 0, r * 0.68, 0.55, Math.PI * 2 - 0.55);
      ctx.quadraticCurveTo(r * 0.04, 0, Math.cos(0.55) * r * 0.68 - r * 0.08, -Math.sin(0.55) * r * 0.68);
      ctx.closePath();
      ctx.fill();
      // 5-point star
      ctx.fillStyle = secondary;
      ctx.translate(r * 0.42, -r * 0.12);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r * 0.28 : r * 0.12;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'rub-el-hizb': {
      // Classic 8-point Islamic star
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-r * 0.54, -r * 0.54, r * 1.08, r * 1.08);
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = secondary;
      ctx.strokeRect(-r * 0.54, -r * 0.54, r * 1.08, r * 1.08);
      ctx.restore();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'lantern': {
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.lineTo(0, -r * 0.58);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.28);
      ctx.lineTo(0, -r * 0.62);
      ctx.lineTo(r * 0.36, -r * 0.28);
      ctx.lineTo(r * 0.36, r * 0.42);
      ctx.lineTo(0, r * 0.68);
      ctx.lineTo(-r * 0.36, r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff9c4';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.16, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'dome': {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, r * 0.45);
      ctx.lineTo(-r * 0.68, r * 0.1);
      ctx.quadraticCurveTo(-r * 0.68, -r * 0.38, 0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.68, -r * 0.38, r * 0.68, r * 0.1);
      ctx.lineTo(r * 0.68, r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(0, -r * 0.82, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-r * 0.8, r * 0.44, r * 1.6, r * 0.12);
      break;
    }
    case 'arabesque': {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.4, r * 0.18, r * 0.4, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? color : secondary;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cross': {
      ctx.fillStyle = color;
      ctx.fillRect(-r * 0.12, -r * 0.78, r * 0.24, r * 1.56);
      ctx.fillRect(-r * 0.56, -r * 0.34, r * 1.12, r * 0.22);
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.23, r * 0.38, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'dove': {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.56, r * 0.28, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, 0);
      ctx.quadraticCurveTo(-r * 0.45, -r * 0.78, r * 0.22, -r * 0.58);
      ctx.quadraticCurveTo(r * 0.06, -r * 0.15, -r * 0.1, 0);
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.arc(r * 0.54, -r * 0.06, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'dharma': {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18);
        ctx.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
        ctx.stroke();
      }
      break;
    }
    case 'rings': {
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(-r * 0.28, 0, r * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = secondary;
      ctx.beginPath();
      ctx.arc(r * 0.28, 0, r * 0.44, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'laurel': {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0.4, Math.PI - 0.4);
      ctx.stroke();
      [-1, 1].forEach((dir) => {
        for (let i = 0; i < 4; i++) {
          ctx.save();
          ctx.rotate(dir * (0.45 + i * 0.34));
          ctx.fillStyle = i % 2 === 0 ? color : secondary;
          ctx.beginPath();
          ctx.ellipse(dir * r * 0.66, 0, r * 0.11, r * 0.22, dir * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });
      break;
    }
    case 'khanda-star':
    default: {
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(-r * 0.08, -r * 0.78, r * 0.16, r * 1.56);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, -0.65, 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, Math.PI - 0.65, Math.PI + 0.65);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function drawOrnamentDivider(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  halfW: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, y);
  ctx.lineTo(cx - 22, y);
  ctx.moveTo(cx + 22, y);
  ctx.lineTo(cx + halfW, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, y - 8);
  ctx.lineTo(cx + 10, y);
  ctx.lineTo(cx, y + 8);
  ctx.lineTo(cx - 10, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCouplePhotoCircle(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  cx: number,
  cy: number,
  r: number,
  border: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  const s = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
  const dw = photo.width * s;
  const dh = photo.height * s;
  ctx.drawImage(photo, cx - dw / 2, cy - dh / 2, dw, dh);
  ctx.restore();
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.stroke();
}

export async function renderMarriageCardCanvas(
  canvas: HTMLCanvasElement,
  template: MarriageCardTemplate,
  data: MarriageCardData,
  photo: HTMLImageElement | null,
  scale = 1,
  format: MarriageCardFormat = 'a4'
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const baseW = format === 'square' ? 1080 : 1000;
  const baseH = format === 'square' ? 1080 : format === 'card5x7' ? 1400 : 1414;

  const outW = Math.round(baseW * scale);
  const outH = Math.round(baseH * scale);
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(outW / baseW, outH / baseH);

  const isSq = format === 'square';
  const pad = isSq ? 34 : 38;
  const cx = baseW / 2;

  // Base gradient background
  const bg = ctx.createLinearGradient(0, 0, baseW, baseH);
  bg.addColorStop(0, template.bg1);
  bg.addColorStop(1, template.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, baseW, baseH);

  drawBackgroundPattern(ctx, template, baseW, baseH);

  // Inner card panel for framed / arch / top-banner / ribbon variants
  if (template.layout === 'framed-ivory') {
    drawRoundedRect(ctx, pad + 30, pad + 34, baseW - (pad + 30) * 2, baseH - (pad + 34) * 2, 22);
    ctx.fillStyle = template.panelBg;
    ctx.fill();
  } else if (template.layout === 'arch-panel') {
    const px = pad + 36;
    const py = pad + 42;
    const pw = baseW - px * 2;
    const ph = baseH - py * 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.lineTo(px, py + 150);
    ctx.quadraticCurveTo(px, py, cx, py - 8);
    ctx.quadraticCurveTo(px + pw, py, px + pw, py + 150);
    ctx.lineTo(px + pw, py + ph);
    ctx.closePath();
    ctx.fillStyle = template.panelBg;
    ctx.fill();
    ctx.restore();
  } else if (template.layout === 'top-banner') {
    drawRoundedRect(ctx, pad + 26, pad + 26, baseW - (pad + 26) * 2, baseH - (pad + 26) * 2, 20);
    ctx.fillStyle = template.panelBg;
    ctx.fill();
    ctx.save();
    drawRoundedRect(ctx, pad + 26, pad + 26, baseW - (pad + 26) * 2, isSq ? 150 : 210, 20);
    ctx.clip();
    const hb = ctx.createLinearGradient(0, 0, baseW, 200);
    hb.addColorStop(0, template.primary);
    hb.addColorStop(1, template.secondary);
    ctx.fillStyle = hb;
    ctx.fillRect(0, 0, baseW, 260);
    ctx.restore();
  } else if (template.layout === 'royal-ribbon') {
    drawRoundedRect(ctx, pad + 24, pad + 24, baseW - (pad + 24) * 2, baseH - (pad + 24) * 2, 18);
    ctx.fillStyle = template.panelBg;
    ctx.fill();
  } else if (template.layout === 'split-crest') {
    drawRoundedRect(ctx, pad + 28, pad + 28, baseW - (pad + 28) * 2, baseH - (pad + 28) * 2, 18);
    ctx.fillStyle = template.panelBg;
    ctx.fill();
    ctx.fillStyle = template.secondary;
    ctx.fillRect(pad + 28, pad + 28, baseW - (pad + 28) * 2, 12);
    ctx.fillRect(pad + 28, baseH - pad - 40, baseW - (pad + 28) * 2, 12);
  }

  drawFrame(ctx, template, baseW, baseH, pad);

  const onBanner = template.layout === 'top-banner';
  const titleCol = template.isDark ? template.primary : template.primary;
  const bodyDark = template.isDark ? template.textDark : template.textDark;
  const bodyMuted = template.isDark ? template.textMuted : template.textMuted;
  const ornamentCol = template.isDark ? template.primary : template.secondary;

  const contentW = baseW - (pad + 78) * 2;
  let y = isSq ? pad + 60 : pad + 82;

  // Emblem
  drawEmblem(
    ctx,
    template.emblem,
    cx,
    y + (isSq ? 24 : 34),
    isSq ? 30 : 38,
    onBanner ? '#ffffff' : template.primary,
    onBanner ? '#fde68a' : template.secondary
  );
  y += isSq ? 66 : 90;

  // Invocation
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = onBanner ? '#fef3c7' : bodyMuted;
  ctx.font = `600 ${isSq ? 20 : 23}px ${SANS_FONT}`;
  y = wrapCenteredText(ctx, data.invocation, cx, y, contentW, isSq ? 26 : 30, 2);
  y += isSq ? 6 : 12;

  // Headline (e.g. শুভ বিবাহ / নিকা ও ওয়ালিমা)
  ctx.fillStyle = onBanner ? '#ffffff' : titleCol;
  ctx.font = `800 ${isSq ? 46 : 58}px ${SERIF_FONT}`;
  y = wrapCenteredText(ctx, data.headline, cx, y, contentW, isSq ? 52 : 66, 2);

  if (template.layout === 'top-banner') {
    y = Math.max(y, isSq ? pad + 196 : pad + 266);
  } else {
    y += isSq ? 4 : 10;
  }

  // Sub-headline
  if (data.subHeadline.trim()) {
    ctx.fillStyle = bodyMuted;
    ctx.font = `500 ${isSq ? 18 : 22}px ${SANS_FONT}`;
    y = wrapCenteredText(ctx, data.subHeadline, cx, y, contentW, isSq ? 24 : 30, 2);
  }

  y += isSq ? 8 : 16;
  drawOrnamentDivider(ctx, cx, y, isSq ? 160 : 210, ornamentCol);
  y += isSq ? 20 : 28;

  // Optional couple photo medallion
  if (photo && photo.width > 0) {
    const pr = isSq ? 64 : 84;
    drawCouplePhotoCircle(ctx, photo, cx, y + pr, pr, ornamentCol);
    y += pr * 2 + (isSq ? 22 : 34);
  } else {
    y += isSq ? 10 : 20;
  }

  // Couple section (respects Bride-first / Groom-first order!)
  const first =
    data.coupleOrder === 'groom-first'
      ? {
          tag: data.language === 'en' ? 'GROOM' : 'বর / পাত্র',
          name: data.groomName,
          parents: data.groomParents,
          addr: data.groomAddress,
        }
      : {
          tag: data.language === 'en' ? 'BRIDE' : 'কনে / পাত্রী',
          name: data.brideName,
          parents: data.brideParents,
          addr: data.brideAddress,
        };
  const second =
    data.coupleOrder === 'groom-first'
      ? {
          tag: data.language === 'en' ? 'BRIDE' : 'কনে / পাত্রী',
          name: data.brideName,
          parents: data.brideParents,
          addr: data.brideAddress,
        }
      : {
          tag: data.language === 'en' ? 'GROOM' : 'বর / পাত্র',
          name: data.groomName,
          parents: data.groomParents,
          addr: data.groomAddress,
        };

  const renderPerson = (p: typeof first, py: number): number => {
    let cur = py;
    ctx.fillStyle = ornamentCol;
    ctx.font = `700 ${isSq ? 16 : 19}px ${SANS_FONT}`;
    ctx.fillText(p.tag, cx, cur, contentW);
    cur += isSq ? 24 : 30;

    ctx.fillStyle = titleCol;
    ctx.font = `700 ${isSq ? 34 : 44}px ${SANS_FONT}`;
    cur = wrapCenteredText(ctx, p.name || '—', cx, cur, contentW, isSq ? 40 : 52, 2);

    if (p.parents.trim()) {
      ctx.fillStyle = bodyDark;
      ctx.font = `500 ${isSq ? 17 : 21}px ${SANS_FONT}`;
      cur = wrapCenteredText(ctx, p.parents, cx, cur + 2, contentW, isSq ? 23 : 28, 2);
    }
    if (p.addr.trim()) {
      ctx.fillStyle = bodyMuted;
      ctx.font = `500 ${isSq ? 15 : 19}px ${SANS_FONT}`;
      cur = wrapCenteredText(ctx, p.addr, cx, cur, contentW, isSq ? 20 : 25, 1);
    }
    return cur;
  };

  y = renderPerson(first, y);
  y += isSq ? 10 : 18;

  // Connector "&" / "এবং" badge
  ctx.save();
  ctx.strokeStyle = ornamentCol;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 120, y + 16);
  ctx.lineTo(cx - 32, y + 16);
  ctx.moveTo(cx + 32, y + 16);
  ctx.lineTo(cx + 120, y + 16);
  ctx.stroke();
  ctx.fillStyle = template.primary;
  ctx.beginPath();
  ctx.arc(cx, y + 16, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = template.isDark ? '#111827' : '#ffffff';
  ctx.font = `700 20px ${SERIF_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(data.language === 'en' ? '&' : 'ও', cx, y + 17);
  ctx.restore();
  ctx.textBaseline = 'top';
  y += isSq ? 42 : 52;

  y = renderPerson(second, y);
  y += isSq ? 16 : 28;

  // Event Box(es)
  const boxH = isSq ? 104 : 124;
  const boxX = pad + 62;
  const boxW = baseW - boxX * 2;

  const drawEventBox = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    title: string,
    date: string,
    time: string
  ) => {
    drawRoundedRect(ctx, bx, by, bw, bh, 14);
    ctx.fillStyle = template.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.035)';
    ctx.fill();
    ctx.strokeStyle = ornamentCol;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = ornamentCol;
    ctx.font = `700 ${isSq ? 16 : 19}px ${SANS_FONT}`;
    ctx.fillText(title || '—', bx + bw / 2, by + (isSq ? 14 : 18), bw - 20);

    ctx.fillStyle = bodyDark;
    ctx.font = `700 ${isSq ? 18 : 22}px ${SANS_FONT}`;
    wrapCenteredText(ctx, date || '—', bx + bw / 2, by + (isSq ? 40 : 48), bw - 20, 24, 2);

    ctx.fillStyle = bodyMuted;
    ctx.font = `600 ${isSq ? 15 : 18}px ${SANS_FONT}`;
    ctx.fillText(time || '', bx + bw / 2, by + (isSq ? 74 : 88), bw - 20);
  };

  if (data.showSecondEvent && data.secondEventTitle.trim()) {
    const gap = 20;
    const half = (boxW - gap) / 2;
    drawEventBox(boxX, y, half, boxH, data.eventTitle, data.eventDate, data.eventTime);
    drawEventBox(
      boxX + half + gap,
      y,
      half,
      boxH,
      data.secondEventTitle,
      data.secondEventDate,
      data.secondEventTime
    );
  } else {
    drawEventBox(boxX, y, boxW, boxH, data.eventTitle, data.eventDate, data.eventTime);
  }
  y += boxH + (isSq ? 16 : 28);

  // Venue
  ctx.fillStyle = ornamentCol;
  ctx.font = `700 ${isSq ? 15 : 18}px ${SANS_FONT}`;
  ctx.fillText(data.language === 'en' ? 'VENUE' : 'অনুষ্ঠানস্থল', cx, y, contentW);
  y += isSq ? 22 : 28;
  ctx.fillStyle = titleCol;
  ctx.font = `700 ${isSq ? 22 : 28}px ${SANS_FONT}`;
  y = wrapCenteredText(ctx, data.venueName || '—', cx, y, contentW, isSq ? 28 : 34, 1);
  if (data.venueAddress.trim()) {
    ctx.fillStyle = bodyMuted;
    ctx.font = `500 ${isSq ? 16 : 20}px ${SANS_FONT}`;
    y = wrapCenteredText(ctx, data.venueAddress, cx, y + 2, contentW, isSq ? 22 : 26, 2);
  }

  // Message
  if (data.message.trim() && !isSq) {
    y += 14;
    drawOrnamentDivider(ctx, cx, y, 110, ornamentCol);
    y += 16;
    ctx.fillStyle = bodyDark;
    ctx.font = `500 20px ${SANS_FONT}`;
    y = wrapCenteredText(ctx, data.message, cx, y, contentW - 40, 28, 2);
  }

  // RSVP Footer anchored near bottom
  const rsvpY = baseH - pad - (isSq ? 92 : 122);
  ctx.strokeStyle = ornamentCol;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 180, rsvpY - 12);
  ctx.lineTo(cx + 180, rsvpY - 12);
  ctx.stroke();

  ctx.fillStyle = bodyMuted;
  ctx.font = `600 ${isSq ? 15 : 18}px ${SANS_FONT}`;
  ctx.fillText(data.rsvpTitle || 'বিনীত', cx, rsvpY, contentW);
  ctx.fillStyle = titleCol;
  ctx.font = `700 ${isSq ? 21 : 26}px ${SANS_FONT}`;
  ctx.fillText(data.rsvpName || '', cx, rsvpY + (isSq ? 22 : 26), contentW);
  if (data.rsvpPhone.trim()) {
    ctx.fillStyle = bodyMuted;
    ctx.font = `600 ${isSq ? 15 : 18}px ${SANS_FONT}`;
    ctx.fillText(`📞 ${data.rsvpPhone}`, cx, rsvpY + (isSq ? 48 : 58), contentW);
  }

  ctx.restore();
}

export async function exportMarriageCardPdf(
  template: MarriageCardTemplate,
  data: MarriageCardData,
  photo: HTMLImageElement | null,
  format: MarriageCardFormat = 'a4'
): Promise<Blob> {
  const c = document.createElement('canvas');
  await renderMarriageCardCanvas(c, template, data, photo, 2, format);
  const pngBytes = await fetch(c.toDataURL('image/png')).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const img = await pdfDoc.embedPng(pngBytes);

  // Exact print sizes in points (1 in = 72 pt)
  let pw = 595.28; // A4 width (210 mm)
  let ph = 841.89; // A4 height (297 mm)
  if (format === 'card5x7') {
    pw = 5 * 72; // 360 pt
    ph = 7 * 72; // 504 pt
  } else if (format === 'square') {
    pw = 6 * 72; // 432 pt
    ph = 6 * 72; // 432 pt
  }

  const page = pdfDoc.addPage([pw, ph]);
  page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
  const bytes = await pdfDoc.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

export async function exportMarriageCardImage(
  template: MarriageCardTemplate,
  data: MarriageCardData,
  photo: HTMLImageElement | null,
  mime: 'image/png' | 'image/jpeg',
  format: MarriageCardFormat = 'a4'
): Promise<Blob> {
  const c = document.createElement('canvas');
  await renderMarriageCardCanvas(c, template, data, photo, 1.5, format);
  return await new Promise<Blob>((resolve, reject) => {
    c.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('ইমেজ তৈরি করা যায়নি।'))),
      mime,
      mime === 'image/jpeg' ? 0.94 : undefined
    );
  });
}
