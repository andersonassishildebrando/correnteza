import { SP } from './sprites';
import { FONT_DISPLAY } from './config';
import { rnd, TAU } from './util';

type K = 'fire' | 'smoke' | 'spark' | 'ring' | 'debris' | 'foam' | 'flash' | 'drop';
interface P { k: K; x: number; wy: number; vx: number; vy: number; life: number; max: number; size: number; grow: number; rot: number; vr: number; drag: number; a: number }
interface Pop { text: string; x: number; wy: number; t: number; col: string; size: number }

export class FX {
  ps: P[] = [];
  pops: Pop[] = [];

  add(k: K, x: number, wy: number, o: Partial<P> = {}) {
    this.ps.push({ k, x, wy, vx: 0, vy: 0, life: 0, max: 0.5, size: 20, grow: 0, rot: Math.random() * TAU, vr: 0, drag: 0, a: 1, ...o });
    if (this.ps.length > 1800) this.ps.splice(0, 300);
  }
  private burst(k: K, x: number, wy: number, n: number, spd: [number, number], size: [number, number], life: [number, number], o: Partial<P> = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rnd(spd[0], spd[1]);
      this.add(k, x, wy, { ...o, vx: Math.cos(a) * s, vy: Math.sin(a) * s, size: rnd(size[0], size[1]), max: rnd(life[0], life[1]), vr: o.vr ? rnd(-o.vr, o.vr) : 0 });
    }
  }
  explosion(x: number, wy: number, s = 1, water = false) {
    this.add('flash', x, wy, { size: 300 * s, max: 0.22 });
    this.burst('smoke', x, wy, Math.round(9 * s), [20, 140 * s], [44 * s, 96 * s], [0.9, 1.8], { grow: 0.9, drag: 1.6, a: 0.85 });
    this.burst('fire', x, wy, Math.round(16 * s), [60, 380 * s], [36 * s, 80 * s], [0.3, 0.75], { grow: 1.2, drag: 3.2 });
    this.burst('spark', x, wy, Math.round(14 * s), [400, 1000 * s], [3, 6], [0.25, 0.55], { drag: 2.5 });
    this.burst('debris', x, wy, Math.round(7 * s), [160, 520 * s], [6, 14 * s], [0.6, 1.2], { drag: 2.2, vr: 9 });
    if (water) this.splash(x, wy, s);
  }
  splash(x: number, wy: number, s = 1) {
    for (let i = 0; i < 3; i++) this.add('ring', x, wy, { size: 14 * s, grow: (110 + i * 70) * s, max: 0.8 + i * 0.25, a: 0.8 });
    this.burst('drop', x, wy, Math.round(18 * s), [120, 420 * s], [3, 7], [0.4, 0.8], { drag: 3 });
    this.burst('foam', x, wy, Math.round(8 * s), [10, 90 * s], [18 * s, 34 * s], [0.8, 1.5], { grow: 0.8, drag: 2, a: 0.6 });
  }
  wake(x: number, wy: number, s = 1) { this.add('foam', x + rnd(-5, 5), wy + rnd(-12, 12), { size: rnd(8, 14) * s, grow: 1.3, max: rnd(0.8, 1.4), a: 0.45 }); }
  puff(x: number, wy: number) {
    this.burst('smoke', x, wy, 3, [10, 60], [14, 26], [0.4, 0.7], { grow: 1.2, drag: 2, a: 0.6 });
    this.burst('spark', x, wy, 5, [200, 500], [2, 4], [0.15, 0.3], { drag: 3 });
  }
  hit(x: number, wy: number) {
    this.add('flash', x, wy, { size: 90, max: 0.12 });
    this.burst('spark', x, wy, 8, [300, 700], [2, 4], [0.15, 0.35], { drag: 3 });
  }
  popup(text: string, x: number, wy: number, col = '#ffffff', size = 34) { this.pops.push({ text, x, wy, t: 0, col, size }); }

  update(dt: number) {
    for (const p of this.ps) {
      p.life += dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.wy += p.vy * dt; p.rot += p.vr * dt;
      if (p.k === 'ring') p.size += p.grow * dt; else p.size *= 1 + p.grow * dt;
    }
    this.ps = this.ps.filter((p) => p.life < p.max);
    for (const q of this.pops) { q.t += dt; q.wy += 70 * dt; }
    this.pops = this.pops.filter((q) => q.t < 1.1);
  }

  /** pass 0: espuma/aneis (sob as embarcacoes); pass 1: resto */
  draw(g: CanvasRenderingContext2D, sy: (wy: number) => number, pass: 0 | 1) {
    g.save();
    for (const p of this.ps) {
      const u = p.life / p.max, y = sy(p.wy), s = p.size;
      if (pass === 0) {
        if (p.k === 'foam') { g.globalAlpha = p.a * (1 - u); g.drawImage(SP.glowWhite, p.x - s, y - s, s * 2, s * 2); }
        else if (p.k === 'ring') { g.globalAlpha = p.a * (1 - u); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.ellipse(p.x, y, s, s * 0.8, 0, 0, TAU); g.stroke(); }
        continue;
      }
      if (p.k === 'smoke') { g.globalAlpha = p.a * (1 - u); g.drawImage(SP.smoke, p.x - s, y - s, s * 2, s * 2); }
      else if (p.k === 'debris') { g.globalAlpha = 1 - u * u; g.fillStyle = '#2a2420'; g.save(); g.translate(p.x, y); g.rotate(p.rot); g.fillRect(-s / 2, -s / 3, s, s * 0.66); g.restore(); }
      else if (p.k === 'drop') { g.globalAlpha = 0.9 * (1 - u); g.fillStyle = '#eaf8ff'; g.beginPath(); g.arc(p.x, y, s * (1 - u * 0.5), 0, TAU); g.fill(); }
    }
    if (pass === 1) {
      g.globalCompositeOperation = 'lighter';
      for (const p of this.ps) {
        const u = p.life / p.max, y = sy(p.wy), s = p.size;
        if (p.k === 'fire') { g.globalAlpha = Math.pow(1 - u, 0.8); g.drawImage(SP.glowFire, p.x - s, y - s, s * 2, s * 2); }
        else if (p.k === 'flash') { g.globalAlpha = (1 - u) * (1 - u); g.drawImage(SP.glowWhite, p.x - s, y - s, s * 2, s * 2); }
        else if (p.k === 'spark') {
          g.globalAlpha = 1 - u; g.strokeStyle = '#ffd890'; g.lineWidth = s * 0.7;
          g.beginPath(); g.moveTo(p.x, y); g.lineTo(p.x - p.vx * 0.03, y + p.vy * 0.03); g.stroke();
        }
      }
    }
    g.restore();
  }

  drawPops(g: CanvasRenderingContext2D, sy: (wy: number) => number) {
    g.save();
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const q of this.pops) {
      const a = q.t < 0.8 ? 1 : 1 - (q.t - 0.8) / 0.3;
      const sc = q.t < 0.1 ? 0.6 + q.t * 4 : 1;
      g.globalAlpha = Math.max(0, a);
      g.font = `${Math.round(q.size * sc)}px ${FONT_DISPLAY}`;
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 6; g.strokeText(q.text, q.x, sy(q.wy));
      g.fillStyle = q.col; g.fillText(q.text, q.x, sy(q.wy));
    }
    g.restore();
  }
}
