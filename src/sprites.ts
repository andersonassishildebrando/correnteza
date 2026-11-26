/**
 * Arte 100% procedural em vetor (Canvas2D), pre-renderizada em texturas na inicializacao.
 * Nenhum grafico do cartucho original e usado.
 */
import { BIOMES, Biome } from './biomes';
import { mulberry, Rng, TAU } from './util';

export function mk(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d')!];
}
function disc(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); }
function star(g: CanvasRenderingContext2D, x: number, y: number, n: number, ro: number, ri: number, rot: number) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro; const a = rot + (i * Math.PI) / n; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath();
}
/** silhueta solida de um sprite (sombra / flash de dano) */
export function silhouette(src: HTMLCanvasElement, color: string) {
  const [c, g] = mk(src.width, src.height);
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------------- vegetacao / casas ----------------
function blobTree(cols: string[], rng: Rng, rim = '') {
  const S = 128; const [c, g] = mk(S, S);
  const cx = S / 2 - 8, cy = S / 2 - 8;
  const parts: number[][] = [];
  const n = 6 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) { const a = rng() * TAU, d = rng() * 15; parts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d, 14 + rng() * 11]); }
  g.fillStyle = 'rgba(0,0,0,0.32)'; g.beginPath(); for (const [x, y, r] of parts) disc(g, x + 12, y + 14, r + 2); g.fill();
  g.fillStyle = cols[0]; g.beginPath(); for (const [x, y, r] of parts) disc(g, x, y, r); g.fill();
  g.fillStyle = cols[1]; g.beginPath(); for (const [x, y, r] of parts) disc(g, x - 3, y - 4, r * 0.76); g.fill();
  g.fillStyle = cols[2]; g.beginPath(); for (const [x, y, r] of parts) if (rng() < 0.7) disc(g, x - 7, y - 8, r * 0.4); g.fill();
  if (rim) {
    g.strokeStyle = rim; g.globalAlpha = 0.55; g.lineWidth = 2.5;
    for (const [x, y, r] of parts) { g.beginPath(); g.arc(x, y, r - 1.5, 0.2, 1.4); g.stroke(); }
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 30; i++) {
    const [x, y, r] = parts[i % n]; const a = rng() * TAU, d = rng() * r * 0.8;
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)';
    g.beginPath(); disc(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.5 + rng() * 2); g.fill();
  }
  return c;
}
function pineTree(cols: string[], rng: Rng) {
  const S = 120; const [c, g] = mk(S, S);
  const cx = S / 2 - 6, cy = S / 2 - 6, rot = rng() * TAU, R = 30 + rng() * 10;
  g.fillStyle = 'rgba(40,60,90,0.3)'; star(g, cx + 12, cy + 14, 11, R, R * 0.7, rot); g.fill();
  for (let L = 0; L < 3; L++) {
    const r = R * (1 - L * 0.3);
    g.fillStyle = cols[L]; star(g, cx - L * 2, cy - L * 3, 11, r, r * 0.64, rot + L * 0.3); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 9; i++) { const a = rng() * TAU, d = 6 + rng() * R * 0.7; g.beginPath(); disc(g, cx + Math.cos(a) * d - 2, cy + Math.sin(a) * d - 3, 2 + rng() * 3); g.fill(); }
  return c;
}
function rockSprite(cols: string[], rng: Rng) {
  const S = 120; const [c, g] = mk(S, S);
  const cx = S / 2 - 6, cy = S / 2 - 6, n = 7 + Math.floor(rng() * 3);
  const pts: number[][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rng() * 0.4, r = 18 + rng() * 14; pts.push([Math.cos(a) * r * 1.2, Math.sin(a) * r]); }
  const poly = (ox: number, oy: number, s: number) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, cx + ox + x * s, cy + oy + y * s)); g.closePath(); };
  g.fillStyle = 'rgba(0,0,0,0.32)'; poly(10, 12, 1); g.fill();
  const gr = g.createLinearGradient(cx - 30, cy - 30, cx + 30, cy + 30);
  gr.addColorStop(0, cols[2]); gr.addColorStop(0.5, cols[1]); gr.addColorStop(1, cols[0]);
  g.fillStyle = gr; poly(0, 0, 1); g.fill(); g.strokeStyle = cols[0]; g.lineWidth = 2; g.stroke();
  g.globalAlpha = 0.45; g.fillStyle = cols[2]; poly(-5, -5, 0.55); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(cx - 8, cy - 2); g.lineTo(cx + 2, cy + 4); g.lineTo(cx + 12, cy + 2); g.stroke();
  return c;
}
function houseSprite(roof: [string, string], rng: Rng, snow: boolean, lamp: boolean) {
  const S = 120; const [c, g] = mk(S, S);
  const w = 50 + rng() * 26, h = 34 + rng() * 14;
  const x0 = S / 2 - w / 2 - 6, y0 = S / 2 - h / 2 - 6;
  g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(x0 + 10, y0 + 12, w, h);
  g.fillStyle = roof[0]; g.fillRect(x0, y0, w, h / 2);
  g.fillStyle = roof[1]; g.fillRect(x0, y0 + h / 2, w, h / 2);
  g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1;
  for (let y = y0 + 5; y < y0 + h; y += 5) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); g.stroke(); }
  if (snow) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x0 + 2, y0 + 2, w - 4, h / 2 - 3); g.fillStyle = 'rgba(235,242,250,0.75)'; g.fillRect(x0 + 2, y0 + h / 2 + 1, w - 4, h / 2 - 4); }
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.strokeRect(x0, y0, w, h);
  g.fillStyle = '#5a4a44'; g.fillRect(x0 + w * 0.7, y0 + 4, 8, 8);
  if (lamp) {
    const gr = g.createRadialGradient(x0 + w + 8, y0 + h, 0, x0 + w + 8, y0 + h, 22);
    gr.addColorStop(0, 'rgba(255,220,140,0.9)'); gr.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = gr; g.fillRect(x0 + w - 16, y0 + h - 24, 48, 48);
  }
  return c;
}

// ---------------- texturas de terreno ----------------
function landTile(b: Biome, rng: Rng) {
  const S = 512; const [c, g] = mk(S, S);
  g.fillStyle = b.land[0]; g.fillRect(0, 0, S, S);
  const wrap = (fn: (ox: number, oy: number) => void) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) fn(ox, oy); };
  if (b.style === 'canyon') {
    for (let i = 0; i < 16; i++) {
      const y0 = rng() * S, amp = 6 + rng() * 14, n = 1 + Math.floor(rng() * 3), ph = rng() * TAU;
      g.strokeStyle = rng() < 0.5 ? b.land[1] : b.land[2]; g.globalAlpha = 0.25 + rng() * 0.2; g.lineWidth = 4 + rng() * 10;
      wrap((_ox, oy) => { g.beginPath(); for (let x = 0; x <= S; x += 8) g.lineTo(x, y0 + oy + Math.sin((x / S) * TAU * n + ph) * amp); g.stroke(); });
    }
  }
  for (let i = 0; i < 260; i++) {
    const x = rng() * S, y = rng() * S, r = 10 + rng() * 46, ry = r * (0.6 + rng() * 0.5);
    g.fillStyle = rng() < 0.5 ? b.land[1] : b.land[2]; g.globalAlpha = 0.1 + rng() * 0.18;
    wrap((ox, oy) => { g.beginPath(); g.ellipse(x + ox, y + oy, r, ry, 0, 0, TAU); g.fill(); });
  }
  for (let i = 0; i < 2400; i++) {
    const x = rng() * S, y = rng() * S, len = 3 + rng() * 5, a = -Math.PI / 2 + (rng() - 0.5) * 1.2;
    g.strokeStyle = rng() < 0.6 ? b.land[3] : b.land[1]; g.globalAlpha = 0.18 + rng() * 0.22; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  if (b.style === 'snow') {
    g.fillStyle = '#ffffff';
    for (let i = 0; i < 400; i++) { g.globalAlpha = 0.4 + rng() * 0.6; g.fillRect(rng() * S, rng() * S, 1.5, 1.5); }
  }
  if (b.style === 'dusk') {
    for (let i = 0; i < 40; i++) {
      const x = rng() * S, y = rng() * S;
      g.globalAlpha = 0.5; g.fillStyle = rng() < 0.5 ? '#ffe08a' : '#a8ffcf';
      g.fillRect(x, y, 2, 2);
    }
  }
  g.globalAlpha = 1;
  return c;
}
function rippleTile(rng: Rng) {
  const S = 256; const [c, g] = mk(S, S);
  g.strokeStyle = '#ffffff'; g.lineCap = 'round';
  for (let i = 0; i < 140; i++) {
    const x = rng() * S, y = rng() * S, len = 10 + rng() * 36;
    g.globalAlpha = 0.05 + rng() * 0.16; g.lineWidth = 1.5 + rng() * 2;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + len / 2, y + oy - 3, x + ox + len, y + oy); g.stroke();
    }
  }
  return c;
}

// ---------------- brilhos / nuvens ----------------
function glow(c0: string, c1: string, S = 128) {
  const [c, g] = mk(S, S);
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, c0); gr.addColorStop(0.35, c1); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return c;
}
function clouds(rng: Rng): [HTMLCanvasElement, HTMLCanvasElement] {
  const puffs: number[][] = [];
  for (let i = 0; i < 22; i++) { const a = rng() * TAU, d = rng(); puffs.push([320 + Math.cos(a) * d * 200, 190 + Math.sin(a) * d * 90, 50 + rng() * 70]); }
  const draw = (rgb: string, al: number) => {
    const [c, g] = mk(640, 380);
    for (const [x, y, r] of puffs) {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  };
  return [draw('255,255,255', 0.85), draw('0,0,0', 0.5)];
}

// ---------------- veiculos ----------------
function shipSprite() {
  const [c, g] = mk(200, 80); g.translate(100, 40);
  const hull = (ox: number, oy: number) => {
    g.beginPath(); g.moveTo(-82 + ox, -20 + oy); g.lineTo(38 + ox, -22 + oy); g.quadraticCurveTo(88 + ox, oy, 38 + ox, 22 + oy);
    g.lineTo(-82 + ox, 20 + oy); g.quadraticCurveTo(-90 + ox, oy, -82 + ox, -20 + oy); g.closePath();
  };
  g.fillStyle = 'rgba(0,0,0,0.28)'; hull(6, 8); g.fill();
  const gr = g.createLinearGradient(0, -24, 0, 24);
  gr.addColorStop(0, '#828c96'); gr.addColorStop(0.5, '#5a636c'); gr.addColorStop(1, '#353b42');
  g.fillStyle = gr; hull(0, 0); g.fill(); g.strokeStyle = '#1d2126'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#8c949c'; g.beginPath(); g.moveTo(-72, -13); g.lineTo(36, -14); g.quadraticCurveTo(66, 0, 36, 14); g.lineTo(-72, 13); g.closePath(); g.fill();
  g.fillStyle = '#c8322a'; g.fillRect(-80, -17, 7, 34);
  g.fillStyle = '#d4d9de'; g.beginPath(); g.roundRect(-46, -12, 46, 24, 4); g.fill(); g.strokeStyle = '#4a525a'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#1e2a36'; g.fillRect(-7, -9, 4, 18);
  g.fillStyle = '#3a4148'; g.beginPath(); disc(g, -24, 0, 5); g.fill();
  g.fillStyle = '#3a4148'; g.beginPath(); disc(g, 28, 0, 9); g.fill();
  g.strokeStyle = '#262b30'; g.lineWidth = 5; g.beginPath(); g.moveTo(30, 0); g.lineTo(58, 0); g.stroke();
  g.fillStyle = '#f0f0f0'; g.font = 'bold 9px Arial'; g.fillText('07', -66, 4);
  return c;
}
function boatSprite() {
  const [c, g] = mk(140, 56); g.translate(70, 28);
  const hull = (ox: number, oy: number) => {
    g.beginPath(); g.moveTo(-56 + ox, -16 + oy); g.lineTo(20 + ox, -17 + oy); g.quadraticCurveTo(64 + ox, -6 + oy, 62 + ox, oy);
    g.quadraticCurveTo(64 + ox, 6 + oy, 20 + ox, 17 + oy); g.lineTo(-56 + ox, 16 + oy); g.closePath();
  };
  g.fillStyle = 'rgba(0,0,0,0.28)'; hull(5, 7); g.fill();
  const gr = g.createLinearGradient(0, -18, 0, 18); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#bfc9d2');
  g.fillStyle = gr; hull(0, 0); g.fill(); g.strokeStyle = '#2a3036'; g.lineWidth = 2.5; g.stroke();
  g.fillStyle = '#f07a1a'; g.fillRect(-56, -16, 76, 5); g.fillRect(-56, 11, 76, 5);
  g.fillStyle = '#2a5a8a'; g.beginPath(); g.moveTo(6, -11); g.lineTo(22, -8); g.lineTo(22, 8); g.lineTo(6, 11); g.closePath(); g.fill();
  g.fillStyle = '#3a3f46'; g.fillRect(-32, -8, 30, 16);
  g.fillStyle = '#1e1e22'; g.fillRect(-62, -10, 7, 8); g.fillRect(-62, 2, 7, 8);
  return c;
}
function heliSprite() {
  const [c, g] = mk(170, 100); g.translate(88, 50);
  g.fillStyle = '#3e4a26'; g.beginPath(); g.roundRect(-76, -4, 64, 8, 3); g.fill();
  g.fillStyle = '#34401e'; g.fillRect(-82, -13, 9, 26);
  g.strokeStyle = 'rgba(30,30,30,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-78, -20); g.lineTo(-78, 20); g.stroke();
  g.strokeStyle = '#2a2f22'; g.lineWidth = 3.5; g.lineCap = 'round';
  for (const y of [-21, 21]) { g.beginPath(); g.moveTo(-22, y); g.lineTo(32, y); g.stroke(); g.beginPath(); g.moveTo(-8, y); g.lineTo(-8, y * 0.7); g.moveTo(18, y); g.lineTo(18, y * 0.7); g.stroke(); }
  const gr = g.createRadialGradient(0, -6, 4, 6, 0, 40);
  gr.addColorStop(0, '#8a9a50'); gr.addColorStop(1, '#3e4a24');
  g.fillStyle = gr; g.beginPath(); g.ellipse(6, 0, 38, 20, 0, 0, TAU); g.fill(); g.strokeStyle = '#232a14'; g.lineWidth = 2; g.stroke();
  const gl = g.createLinearGradient(20, -10, 40, 10); gl.addColorStop(0, '#d2f0ff'); gl.addColorStop(1, '#2b5f8f');
  g.fillStyle = gl; g.beginPath(); g.ellipse(30, 0, 14, 12, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(27, -5, 5, 2.5, -0.4, 0, TAU); g.fill();
  g.fillStyle = '#c8322a'; g.fillRect(-22, -19, 6, 38);
  g.fillStyle = '#2a2f22'; g.beginPath(); disc(g, 4, 0, 6); g.fill();
  return c;
}
function jetSprite() {
  const [c, g] = mk(190, 120); g.translate(95, 60);
  const wing = (s: number) => { g.beginPath(); g.moveTo(22, -6 * s); g.lineTo(-26, -48 * s); g.lineTo(-42, -48 * s); g.lineTo(-24, -6 * s); g.closePath(); };
  const tail = (s: number) => { g.beginPath(); g.moveTo(-46, -6 * s); g.lineTo(-66, -26 * s); g.lineTo(-76, -26 * s); g.lineTo(-66, -5 * s); g.closePath(); };
  const gw = g.createLinearGradient(0, -48, 0, 48); gw.addColorStop(0, '#5c6370'); gw.addColorStop(0.5, '#3c424c'); gw.addColorStop(1, '#5c6370');
  g.fillStyle = gw; g.strokeStyle = '#1a1d22'; g.lineWidth = 2;
  for (const s of [1, -1]) { wing(s); g.fill(); g.stroke(); tail(s); g.fill(); g.stroke(); }
  g.fillStyle = '#c02a24'; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-26, -48 * s); g.lineTo(-42, -48 * s); g.lineTo(-38, -40 * s); g.lineTo(-24, -40 * s); g.closePath(); g.fill(); }
  const gf = g.createLinearGradient(0, -10, 0, 10); gf.addColorStop(0, '#8a929e'); gf.addColorStop(0.5, '#5a626e'); gf.addColorStop(1, '#3a404a');
  g.fillStyle = gf; g.beginPath(); g.moveTo(82, 0); g.quadraticCurveTo(50, -10, -52, -8); g.lineTo(-74, -5); g.lineTo(-74, 5); g.lineTo(-52, 8); g.quadraticCurveTo(50, 10, 82, 0); g.closePath(); g.fill(); g.stroke();
  const gc = g.createLinearGradient(30, -5, 52, 5); gc.addColorStop(0, '#ffe08a'); gc.addColorStop(1, '#9a6010');
  g.fillStyle = gc; g.beginPath(); g.ellipse(40, 0, 13, 5, 0, 0, TAU); g.fill();
  return c;
}
function fuelSprite() {
  const [c, g] = mk(100, 152); g.translate(50, 76);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.roundRect(-32, -60, 76, 132, 8); g.fill();
  g.fillStyle = '#5c636c'; g.beginPath(); g.roundRect(-38, -66, 76, 132, 8); g.fill(); g.strokeStyle = '#2c3036'; g.lineWidth = 3; g.stroke();
  g.strokeStyle = '#e8b020'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.roundRect(-33, -61, 66, 122, 6); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#3a3f46'; g.fillRect(-4, -44, 8, 64);
  for (const sx of [-16, 16]) {
    const gt = g.createLinearGradient(sx - 12, 0, sx + 12, 0);
    gt.addColorStop(0, '#9aa2aa'); gt.addColorStop(0.45, '#ffffff'); gt.addColorStop(1, '#8a929a');
    g.fillStyle = gt; g.beginPath(); g.roundRect(sx - 12, -56, 24, 84, 12); g.fill(); g.strokeStyle = '#4a5058'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#d0282a'; g.fillRect(sx - 12, -34, 24, 7); g.fillRect(sx - 12, 4, 24, 7);
  }
  g.fillStyle = '#d0282a'; g.beginPath(); disc(g, 0, 47, 14); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, 37); g.bezierCurveTo(8, 47, 8, 55, 0, 56); g.bezierCurveTo(-8, 55, -8, 47, 0, 37); g.fill();
  return c;
}
function turretSprite() {
  const [c, g] = mk(110, 110); g.translate(55, 55);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); disc(g, 8, 10, 42); g.fill();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    g.fillStyle = i % 2 ? '#b8a57a' : '#a8956a'; g.beginPath(); g.ellipse(Math.cos(a) * 38, Math.sin(a) * 38, 10, 7, a + Math.PI / 2, 0, TAU); g.fill();
    g.strokeStyle = '#6a5a3a'; g.lineWidth = 1.5; g.stroke();
  }
  const gr = g.createLinearGradient(-26, -26, 26, 26); gr.addColorStop(0, '#a8aeb4'); gr.addColorStop(1, '#50565c');
  g.fillStyle = gr;
  g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.lineTo(Math.cos(a) * 28, Math.sin(a) * 28); } g.closePath(); g.fill();
  g.strokeStyle = '#30353a'; g.lineWidth = 2.5; g.stroke();
  return c;
}
function carSprite(col: string) {
  const [c, g] = mk(78, 44); g.translate(39, 22);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.roundRect(-27, -10, 60, 28, 8); g.fill();
  g.fillStyle = col; g.beginPath(); g.roundRect(-30, -14, 60, 28, 8); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#1e2832'; g.beginPath(); g.roundRect(5, -11, 11, 22, 3); g.fill(); g.beginPath(); g.roundRect(-22, -10, 7, 20, 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(-14, -11, 18, 22);
  g.fillStyle = '#ffe9a0'; g.fillRect(27, -11, 3, 5); g.fillRect(27, 6, 3, 5);
  return c;
}

// ---------------- conjunto de sprites ----------------
const R = mulberry(1987);
const ship = shipSprite(), boat = boatSprite(), heli = heliSprite(), jet = jetSprite(), fuel = fuelSprite();
const [cloudA, cloudAS] = clouds(R), [cloudB, cloudBS] = clouds(R), [cloudC, cloudCS] = clouds(R);
export const SP = {
  ship, boat, heli, jet, fuel, turret: turretSprite(),
  cars: ['#d8382c', '#2c7ad8', '#e8c02a', '#f2f2f2', '#2aa862'].map(carSprite),
  white: { ship: silhouette(ship, '#fff'), boat: silhouette(boat, '#fff'), heli: silhouette(heli, '#fff'), jet: silhouette(jet, '#fff'), fuel: silhouette(fuel, '#fff') } as Record<string, HTMLCanvasElement>,
  heliShadow: silhouette(heli, 'rgba(0,0,0,0.3)'),
  jetShadow: silhouette(jet, 'rgba(0,0,0,0.28)'),
  ripple: rippleTile(R), ripple2: rippleTile(R),
  clouds: [cloudA, cloudB, cloudC], cloudShadows: [cloudAS, cloudBS, cloudCS],
  glowWhite: glow('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)'),
  glowFire: glow('rgba(255,240,200,1)', 'rgba(255,130,30,0.55)'),
  glowBlue: glow('rgba(225,245,255,1)', 'rgba(80,170,255,0.5)'),
  glowRed: glow('rgba(255,230,220,1)', 'rgba(255,60,40,0.6)'),
  glowGreen: glow('rgba(230,255,230,1)', 'rgba(60,230,120,0.55)'),
  glowGold: glow('rgba(255,250,220,1)', 'rgba(255,200,40,0.55)'),
  smoke: glow('rgba(70,66,62,0.6)', 'rgba(70,66,62,0.35)'),
};

export interface BiomeArt { land: HTMLCanvasElement; trees: HTMLCanvasElement[]; houses: HTMLCanvasElement[]; pattern?: CanvasPattern }
const artCache: BiomeArt[] = [];
export function biomeArt(i: number): BiomeArt {
  if (artCache[i]) return artCache[i];
  const b = BIOMES[i];
  const r = mulberry(500 + i * 31);
  const trees: HTMLCanvasElement[] = [];
  for (let v = 0; v < 6; v++) {
    const cols = b.trees[v % b.trees.length];
    if (b.tree === 'pine') trees.push(pineTree(cols, r));
    else if (b.tree === 'rock') trees.push(v % 3 === 2 ? blobTree(cols, r) : rockSprite(cols, r));
    else trees.push(blobTree(cols, r, b.tree === 'dusk' ? '#8ab0ff' : ''));
  }
  const houses = [0, 1, 2, 3].map((v) => houseSprite(b.roofs[v % b.roofs.length], r, b.style === 'snow', b.style === 'dusk'));
  artCache[i] = { land: landTile(b, r), trees, houses };
  return artCache[i];
}

// ---------------- navio de guerra do jogador (desenho dinamico) ----------------
/** inclinacao (rad) do casco ao virar */
export const SHIP_YAW = 0.2;
/** pontos de colisao do casco (coordenadas de tela, proa para cima) */
export const SHIP_HULL: [number, number][] = [[0, -76], [-14, -48], [14, -48], [-25, -10], [25, -10], [-25, 30], [25, 30], [-17, 62], [17, 62]];
const hullPath = (g: CanvasRenderingContext2D, k = 1) => {
  g.beginPath();
  g.moveTo(0, -78 * k);
  g.bezierCurveTo(12 * k, -60 * k, 26 * k, -36 * k, 26 * k, -12 * k);
  g.lineTo(26 * k, 44 * k);
  g.quadraticCurveTo(25 * k, 62 * k, 16 * k, 64 * k);
  g.lineTo(-16 * k, 64 * k);
  g.quadraticCurveTo(-25 * k, 62 * k, -26 * k, 44 * k);
  g.lineTo(-26 * k, -12 * k);
  g.bezierCurveTo(-26 * k, -36 * k, -12 * k, -60 * k, 0, -78 * k);
  g.closePath();
};
const turret = (g: CanvasRenderingContext2D, y: number, r: number, dir: number) => {
  g.fillStyle = '#2b333c';
  g.fillRect(-4.5, y, 3, -dir * (r + 14)); g.fillRect(1.5, y, 3, -dir * (r + 14));
  const gt = g.createRadialGradient(-2, y - 2, 1, 0, y, r);
  gt.addColorStop(0, '#c9d2da'); gt.addColorStop(1, '#6d7884');
  g.fillStyle = gt; g.beginPath(); g.arc(0, y, r, 0, TAU); g.fill();
  g.strokeStyle = '#2b333c'; g.lineWidth = 1.5; g.stroke();
};
export function drawShip(g: CanvasRenderingContext2D, x: number, y: number, bank: number, mode: 'normal' | 'white', scale = 1, t = 0) {
  g.save(); g.translate(x, y); g.scale(scale, scale); g.rotate(bank * SHIP_YAW);
  if (mode === 'white') { g.fillStyle = '#ffffff'; hullPath(g); g.fill(); g.restore(); return; }
  // casco: linha d'agua escura + costado cinza naval com luz lateral
  g.fillStyle = 'rgba(10,20,30,0.45)'; hullPath(g, 1.08); g.fill();
  const gh = g.createLinearGradient(-26, 0, 26, 0);
  gh.addColorStop(0, bank < 0 ? '#9aa5b0' : '#5b6672'); gh.addColorStop(0.5, '#a9b4bf'); gh.addColorStop(1, bank > 0 ? '#9aa5b0' : '#5b6672');
  g.fillStyle = gh; hullPath(g); g.fill(); g.strokeStyle = '#27303a'; g.lineWidth = 2.5; g.stroke();
  // conves
  g.fillStyle = '#7d8893'; hullPath(g, 0.8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
  for (let yy = -40; yy < 50; yy += 9) { g.beginPath(); g.moveTo(-16, yy); g.lineTo(16, yy); g.stroke(); }
  // faixa vermelha e numero do casco na proa
  g.fillStyle = '#c8262c'; g.beginPath(); g.moveTo(0, -78); g.bezierCurveTo(5, -71, 8, -66, 10, -62); g.lineTo(-10, -62); g.bezierCurveTo(-8, -66, -5, -71, 0, -78); g.fill();
  // canhoes: torre de proa (dupla) e torre de popa
  turret(g, -40, 10, 1);
  turret(g, 46, 9, -1);
  // superestrutura / ponte de comando
  const gs = g.createLinearGradient(-15, 0, 15, 0);
  gs.addColorStop(0, '#8e99a4'); gs.addColorStop(0.5, '#e4eaef'); gs.addColorStop(1, '#8e99a4');
  g.fillStyle = gs; g.beginPath(); g.roundRect(-15, -22, 30, 40, 5); g.fill(); g.strokeStyle = '#27303a'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#1b3550'; g.fillRect(-12, -20, 24, 5);
  g.fillStyle = 'rgba(160,220,255,0.7)'; g.fillRect(-10, -19, 6, 2);
  // radar giratorio
  g.save(); g.translate(0, -2); g.rotate(t * 3);
  g.fillStyle = '#2b333c'; g.fillRect(-11, -2, 22, 4);
  g.restore();
  g.fillStyle = '#d8dee4'; g.beginPath(); g.arc(0, -2, 3.5, 0, TAU); g.fill();
  // chamine
  g.fillStyle = '#4a545e'; g.beginPath(); g.roundRect(-8, 20, 16, 16, 5); g.fill();
  g.fillStyle = '#15191d'; g.beginPath(); g.ellipse(0, 28, 5, 6, 0, 0, TAU); g.fill();
  // luzes de navegacao
  g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(-24, 8, 2.5, 0, TAU); g.fill();
  g.fillStyle = '#3bff7a'; g.beginPath(); g.arc(24, 8, 2.5, 0, TAU); g.fill();
  g.restore();
}

export function drawRotor(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(220,225,230,0.12)'; g.beginPath(); g.arc(0, 0, 64, 0, TAU); g.fill();
  g.rotate(t * 28);
  g.strokeStyle = 'rgba(25,28,30,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-64, 0); g.lineTo(64, 0); g.moveTo(0, -64); g.lineTo(0, 64); g.stroke();
  g.restore();
}
