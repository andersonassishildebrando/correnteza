/**
 * Gerador procedural do rio. O mundo e dividido em secoes; cada secao termina numa ponte
 * (ponto de controle). Terreno e inimigos de cada secao sao deterministicos (semente + indice),
 * entao reiniciar numa ponte recria exatamente o mesmo trecho.
 */
import { ROW, W } from './config';
import { clamp, lerp, mulberry, range, smooth, Rng } from './util';

export const SEC_ROWS = 240;
export const NECK = 190;
/** variacao maxima (px por linha) das margens vinda dos pontos de controle */
const MAX_SLOPE = 9;
export type Kind = 'ship' | 'boat' | 'heli' | 'fuel' | 'jet' | 'turret' | 'car' | 'bridge' | 'power' | 'bullet';
export interface Spawn { kind: Kind; x: number; wy: number; dir: number; v: number }
export interface Decor { x: number; wy: number; house: boolean; v: number; s: number }
export interface Section { k: number; s0: number; s1: number; bridge: number; spawns: Spawn[]; decor: Decor[] }

/** bioma visual de uma secao (muda a cada 3 pontes) */
export const biomeOf = (k: number) => Math.floor(Math.max(0, k) / 3) % 5;
const CX = W / 2;

export class River {
  L: number[] = [];
  R: number[] = [];
  IL: number[] = [];
  IR: number[] = [];
  sections: Section[] = [];

  constructor(private seed: number, private density = 1) {}

  ensureRow(r: number) { while (this.L.length <= r + 4) this.gen(this.sections.length); }
  bridgeRow(k: number) { return k * SEC_ROWS + SEC_ROWS - 10; }
  sectionOfRow(r: number) { return Math.max(0, Math.floor(r / SEC_ROWS)); }
  /** faixa visual (bioma): os limites ficam exatamente sobre as pontes */
  bandOfRow(r: number) { const k = Math.floor(r / SEC_ROWS); return r > this.bridgeRow(k) ? k + 1 : Math.max(0, k); }

  private idx(wy: number): [number, number] {
    const r = wy / ROW;
    const i = clamp(Math.floor(r), 0, this.L.length - 2);
    return [i, clamp(r - i, 0, 1)];
  }
  sample(wy: number) {
    const [i, t] = this.idx(wy);
    return {
      l: lerp(this.L[i], this.L[i + 1], t), r: lerp(this.R[i], this.R[i + 1], t),
      il: lerp(this.IL[i], this.IL[i + 1], t), ir: lerp(this.IR[i], this.IR[i + 1], t),
      island: this.IR[i] - this.IL[i] > 8 && this.IR[i + 1] - this.IL[i + 1] > 8,
    };
  }
  waterAt(x: number, wy: number) {
    const s = this.sample(wy);
    if (x < s.l || x > s.r) return false;
    if (s.island && x > s.il && x < s.ir) return false;
    return true;
  }
  channelsAt(wy: number): [number, number][] {
    const s = this.sample(wy);
    return s.island ? [[s.l, s.il], [s.ir, s.r]] : [[s.l, s.r]];
  }
  private rowChannels(r: number): [number, number][] {
    return this.IR[r] - this.IL[r] > 8 ? [[this.L[r], this.IL[r]], [this.IR[r], this.R[r]]] : [[this.L[r], this.R[r]]];
  }

  private gen(k: number) {
    const rng = mulberry(this.seed * 1009 + k * 7919 + 13);
    const s0 = k * SEC_ROWS, s1 = s0 + SEC_ROWS;
    const diff = Math.min(1, k / 14);
    type P = { r: number; cx: number; hw: number; iw: number; io: number };
    const neck = (r: number): P => ({ r, cx: 0, hw: NECK, iw: 0, io: 0 });
    const pts: P[] = [neck(s0), neck(s0 + 16)];
    const edges = (p: P) => [p.cx - p.hw, p.cx + p.hw, p.iw > 10 ? p.cx + p.io - p.iw : p.cx + p.io, p.iw > 10 ? p.cx + p.io + p.iw : p.cx + p.io];
    /** linhas minimas entre dois pontos de controle (smoothstep tem inclinacao maxima 1.5x a media) */
    const span = (a: P, b: P) => {
      const ea = edges(a), eb = edges(b);
      let d = 0;
      for (let i = 0; i < 4; i++) if (i < 2 || a.iw > 10 || b.iw > 10) d = Math.max(d, Math.abs(eb[i] - ea[i]));
      return Math.ceil((1.5 * d) / MAX_SLOPE);
    };
    if (k === 0) pts.push({ r: s0 + 60, cx: 0, hw: 420, iw: 0, io: 0 });
    let r = pts[pts.length - 1].r;
    for (;;) {
      r += 14 + Math.floor(rng() * 16);
      if (r > s1 - 40) break;
      const prev = pts[pts.length - 1];
      const roll = rng();
      let hw: number;
      if (roll < (k === 0 ? 0.03 : 0.12 + 0.22 * diff)) hw = range(rng, 150, 210);
      else if (roll < 0.55) hw = range(rng, 260, 460);
      else hw = range(rng, 470, 700);
      const maxC = Math.max(0, 840 - hw);
      const cx = clamp(prev.cx + range(rng, -260, 260), -maxC, maxC);
      let iw = 0, io = 0;
      if (hw > 440 && rng() < 0.6) {
        io = range(rng, -1, 1) * Math.min(60, hw - 400);
        iw = range(rng, 60, Math.max(60, hw - 210 - Math.abs(io)));
      }
      // limita a inclinacao das margens: o aviao precisa conseguir acompanhar a curva
      r = Math.max(r, prev.r + span(prev, { r, cx, hw, iw, io }));
      if (r > s1 - 40) break;
      pts.push({ r, cx, hw, iw, io });
    }
    while (pts.length > 2 && pts[pts.length - 1].r + span(pts[pts.length - 1], neck(0)) > s1 - 22) pts.pop();
    pts.push(neck(s1 - 22), neck(s1 + 1));

    let pi = 0;
    for (let rr = s0; rr < s1; rr++) {
      while (pi < pts.length - 2 && rr >= pts[pi + 1].r) pi++;
      const a = pts[pi], b = pts[pi + 1];
      const t = smooth(clamp((rr - a.r) / Math.max(1, b.r - a.r), 0, 1));
      const cx = lerp(a.cx, b.cx, t), hw = lerp(a.hw, b.hw, t), iw = lerp(a.iw, b.iw, t), io = lerp(a.io, b.io, t);
      const fade = clamp(Math.min(rr - (s0 + 16), s1 - 22 - rr) / 10, 0, 1);
      const L = CX + cx - hw + fade * (10 * Math.sin(rr * 0.17 + k) + 4 * Math.sin(rr * 0.43 + 2 * k));
      const R = CX + cx + hw + fade * (10 * Math.sin(rr * 0.15 + 1.7 * k) + 4 * Math.sin(rr * 0.39 + k));
      this.L[rr] = clamp(L, 40, W - 300);
      this.R[rr] = clamp(R, this.L[rr] + 200, W - 40);
      if (iw > 10) {
        const ic = CX + cx + io;
        this.IL[rr] = ic - iw + fade * 5 * Math.sin(rr * 0.5 + k);
        this.IR[rr] = ic + iw + fade * 5 * Math.sin(rr * 0.41 + 3 * k);
      } else { this.IL[rr] = 0; this.IR[rr] = 0; }
    }
    const sec: Section = { k, s0, s1, bridge: this.bridgeRow(k), spawns: [], decor: [] };
    this.sections[k] = sec;
    this.spawns(sec, rng, diff);
    this.decor(sec, rng);
  }

  private spawns(sec: Section, rng: Rng, diff: number) {
    const { k, s0, s1 } = sec;
    const count = clamp(Math.round((7 + k * 0.7) * this.density), 7, 19);
    const a = s0 + (k === 0 ? 44 : 30), b = s1 - 34;
    const step = (b - a) / count;
    let fuels = 0;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(a + step * (i + rng() * 0.7));
      const chs = this.rowChannels(r);
      const ch = chs[Math.floor(rng() * chs.length)];
      const roll = rng();
      let kind: Kind;
      if (roll < 0.2) kind = 'fuel';
      else if (k >= 1 && roll < 0.29) kind = 'jet';
      else if (k >= 2 && roll < 0.38) kind = 'boat';
      else if (roll < 0.68) kind = 'heli';
      else kind = 'ship';
      if (kind === 'fuel') fuels++;
      const half = kind === 'ship' ? 90 : kind === 'heli' ? 70 : kind === 'boat' ? 66 : 44;
      const lo = ch[0] + half + 8, hi = ch[1] - half - 8;
      const x = lo < hi ? range(rng, lo, hi) : (ch[0] + ch[1]) / 2;
      sec.spawns.push({ kind, x, wy: r * ROW + 8, dir: rng() < 0.5 ? -1 : 1, v: rng() });
    }
    // garante combustivel suficiente
    for (let i = 0; fuels < 2 && i < sec.spawns.length; i += 3) {
      const s = sec.spawns[i];
      if (s.kind !== 'fuel' && s.kind !== 'jet') { s.kind = 'fuel'; fuels++; }
    }
    if (k >= 1) {
      const n = 1 + Math.floor(diff * 3 + rng());
      for (let i = 0; i < n; i++) {
        const r = Math.floor(range(rng, s0 + 40, s1 - 40));
        const left = rng() < 0.5;
        const L = this.L[r], R = this.R[r];
        if (left && L > 230) sec.spawns.push({ kind: 'turret', x: L - range(rng, 80, 140), wy: r * ROW, dir: 1, v: 0 });
        else if (!left && R < W - 230) sec.spawns.push({ kind: 'turret', x: R + range(rng, 80, 140), wy: r * ROW, dir: 1, v: 0 });
      }
    }
  }

  private decor(sec: Section, rng: Rng) {
    const { k } = sec;
    const a = k === 0 ? -40 : this.bridgeRow(k - 1) + 5, b = sec.bridge - 5;
    const at = (r: number) => clamp(r, 0, this.L.length - 1);
    for (let r = a; r < b; r += 2) {
      const i = at(r);
      const L = this.L[i], R = this.R[i];
      for (const [x0, x1] of [[-30, L - 54], [R + 54, W + 30]] as [number, number][]) {
        const w = x1 - x0;
        if (w < 30) continue;
        const n = Math.floor((w / 240) * rng() * 2.4 + rng() * 0.6);
        for (let j = 0; j < n; j++) {
          const house = rng() < 0.03 && w > 220;
          sec.decor.push({ x: range(rng, x0, x1), wy: r * ROW + rng() * ROW * 2, house, v: Math.floor(rng() * (house ? 4 : 6)), s: house ? 1 : 0.7 + rng() * 0.6 });
        }
      }
      const il = this.IL[i], ir = this.IR[i];
      if (ir - il > 120 && rng() < 0.55) sec.decor.push({ x: range(rng, il + 45, ir - 45), wy: r * ROW + rng() * ROW * 2, house: false, v: Math.floor(rng() * 6), s: 0.65 + rng() * 0.5 });
    }
    // casas a beira da estrada da ponte
    const br = sec.bridge - 7;
    for (let j = 0; j < 4; j++) {
      const left = j % 2 === 0;
      const L = this.L[br], R = this.R[br];
      const x = left ? range(rng, 40, L - 90) : range(rng, R + 90, W - 40);
      if ((left && L > 160) || (!left && R < W - 160)) sec.decor.push({ x, wy: br * ROW, house: true, v: Math.floor(rng() * 4), s: 1 });
    }
    sec.decor.sort((p, q) => q.wy - p.wy);
  }
}
