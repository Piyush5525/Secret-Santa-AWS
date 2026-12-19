import * as THREE from 'three';
import { colors } from '../../styles/tokens';

/**
 * Procedural canvas textures. Created once and cached so every scene shares
 * the same GPU uploads.
 */
const cache = new Map<string, THREE.Texture>();

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Deep red wrapping paper with a subtle damask-like dotted weave. */
export function wrappingPaper(base: string = colors.red, accent = 'rgba(255,214,150,0.2)') {
  return make(`wrap-${base}-${accent}`, 512, 512, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    // paper fibre noise
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        const ox = (y / 64) % 2 ? 32 : 0;
        ctx.beginPath();
        // tiny four-point star motif
        const cx = x + ox + 16;
        const cy = y + 16;
        ctx.moveTo(cx, cy - 7);
        ctx.lineTo(cx + 2, cy - 2);
        ctx.lineTo(cx + 7, cy);
        ctx.lineTo(cx + 2, cy + 2);
        ctx.lineTo(cx, cy + 7);
        ctx.lineTo(cx - 2, cy + 2);
        ctx.lineTo(cx - 7, cy);
        ctx.lineTo(cx - 2, cy - 2);
        ctx.closePath();
        ctx.stroke();
      }
    }
  });
}

/** Satin ribbon sheen: fine lengthwise threads. */
export function satin() {
  return make('satin', 64, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, '#9c7840');
    g.addColorStop(0.5, '#f2d9a4');
    g.addColorStop(1, '#9c7840');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    for (let x = 0; x < 64; x += 2) {
      ctx.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.06})`;
      ctx.fillRect(x, 0, 1, 256);
    }
  });
}

/** Red / white spiral stripes for candy canes. */
export function candyStripe() {
  const tex = make('candy', 256, 64, (ctx) => {
    ctx.fillStyle = '#FBF6EC';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = colors.red;
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 0);
      ctx.lineTo(x + 14 + 32, 64);
      ctx.lineTo(x + 32, 64);
      ctx.closePath();
      ctx.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

/** Engraved face for the golden gift tag. */
export function tagFace(kind: 'front' | 'back') {
  return make(`tag-${kind}`, 512, 768, (ctx) => {
    ctx.clearRect(0, 0, 512, 768);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const engrave = (text: string, y: number, size: number, style = '') => {
      ctx.font = `${style} ${size}px "Cormorant Garamond", Georgia, serif`;
      ctx.fillStyle = 'rgba(70,45,10,0.55)';
      ctx.fillText(text, 256, y + 2);
      ctx.fillStyle = 'rgba(255,240,205,0.5)';
      ctx.fillText(text, 256, y - 1);
    };
    // decorative border
    ctx.strokeStyle = 'rgba(80,52,14,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(46, 200, 420, 520);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(62, 216, 388, 488);
    if (kind === 'front') {
      engrave('To', 330, 70, 'italic');
      ctx.strokeStyle = 'rgba(80,52,14,0.45)';
      ctx.beginPath();
      ctx.moveTo(140, 470);
      ctx.lineTo(372, 470);
      ctx.stroke();
      engrave('Someone special', 430, 46, 'italic');
      engrave('✦', 560, 44);
      engrave('SECRET SANTA', 630, 30);
    } else {
      engrave('?', 450, 330, '500');
    }
  });
}

export function clearTextureCache() {
  cache.forEach((t) => t.dispose());
  cache.clear();
}
