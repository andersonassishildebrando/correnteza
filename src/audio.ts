/**
 * Audio 100% procedural (Web Audio): sequenciador com lookahead, instrumentos sintetizados e efeitos.
 * Todas as musicas sao composicoes originais.
 */
import { settings } from './store';

interface Song { bpm: number; chords: number[][]; lead: string[]; loop: boolean; style: 'title' | 'game' | 'jingle'; leadVol: number }

const NOTE: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
function midi(s: string): number | null {
  const m = /^([A-G][#b]?)(\d)$/.exec(s);
  return m ? 12 * (parseInt(m[2], 10) + 1) + NOTE[m[1]] : null;
}
function parseLead(bars: string[]) {
  const map = new Map<number, [number, number]>();
  bars.forEach((bar, bi) => {
    let st = bi * 16;
    for (const tok of bar.trim().split(/\s+/)) {
      const [n, d] = tok.split(':');
      const len = parseInt(d, 10);
      const m = midi(n);
      if (m !== null) map.set(st, [m, len]);
      st += len;
    }
  });
  return map;
}

// acordes: [baixo, notas do arpejo...]
const Am = [45, 57, 60, 64], F = [41, 57, 60, 65], C = [48, 55, 60, 64], G = [43, 55, 59, 62], E = [40, 56, 59, 64];
const Dm = [38, 57, 62, 65], Bb = [46, 58, 62, 65], A = [45, 57, 61, 64];

const SONGS: Record<string, Song> = {
  title: {
    bpm: 112, style: 'title', loop: true, leadVol: 0.16,
    chords: [Am, F, C, G, Am, F, G, E],
    lead: [
      'E5:4 A5:4 B5:2 C6:2 B5:2 A5:2', 'C6:6 A5:2 F5:4 A5:4', 'G5:4 E5:4 G5:2 C6:2 E6:4', 'D6:8 B5:4 G5:4',
      'E6:4 D6:2 C6:2 B5:4 C6:4', 'A5:6 C6:2 F6:4 E6:4', 'D6:4 B5:4 G5:2 A5:2 B5:4', 'G#5:8 E5:4 R:4',
    ],
  },
  game: {
    bpm: 138, style: 'game', loop: true, leadVol: 0.09,
    chords: [Dm, Bb, F, C, Dm, Bb, C, A],
    lead: [
      'D5:2 F5:2 A5:4 G5:2 F5:2 E5:4', 'F5:2 G5:2 A5:4 Bb5:4 A5:4', 'C6:6 A5:2 F5:8', 'G5:4 E5:4 C5:4 E5:4',
      'D5:2 F5:2 A5:2 D6:2 C6:4 A5:4', 'Bb5:6 A5:2 G5:4 F5:4', 'E5:4 G5:4 C6:4 Bb5:4', 'A5:8 C#6:4 E6:4',
    ],
  },
  gameover: { bpm: 96, style: 'jingle', loop: false, leadVol: 0.18, chords: [Dm, A], lead: ['A4:4 G4:4 F4:4 E4:4', 'D4:4 E4:2 C#4:2 D4:8'] },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicG!: GainNode;
  private sfxG!: GainNode;
  private delay!: DelayNode;
  private noise!: AudioBuffer;
  private song: Song | null = null;
  private songName = '';
  private leadMap = new Map<number, [number, number]>();
  private step = 0;
  private nextTime = 0;
  private wanted: string | null = null;
  private eng: { osc: OscillatorNode; osc2: OscillatorNode; filt: BiquadFilterNode; gain: GainNode; nf: BiquadFilterNode; ng: GainNode } | null = null;
  private last: Record<string, number> = {};

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new C();
    } catch { return; }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(c.destination);
    this.musicG = c.createGain(); this.musicG.connect(this.master);
    this.sfxG = c.createGain(); this.sfxG.connect(this.master);
    this.delay = c.createDelay(1); this.delay.delayTime.value = 0.32;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const dl = c.createGain(); dl.gain.value = 0.35;
    this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(dl); dl.connect(this.musicG);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // motor do aviao
    const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 60;
    const osc2 = c.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 30;
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 400; filt.Q.value = 2;
    const gain = c.createGain(); gain.gain.value = 0;
    const ns = c.createBufferSource(); ns.buffer = this.noise; ns.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.8;
    const ng = c.createGain(); ng.gain.value = 0;
    osc.connect(filt); osc2.connect(filt); filt.connect(gain); gain.connect(this.sfxG);
    ns.connect(nf); nf.connect(ng); ng.connect(this.sfxG);
    osc.start(); osc2.start(); ns.start();
    this.eng = { osc, osc2, filt, gain, nf, ng };
    this.applyVolumes();
    setInterval(() => this.schedule(), 25);
    if (this.wanted) { const w = this.wanted; this.wanted = null; this.playMusic(w); }
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.musicG.gain.value = (settings.music / 10) * 0.55;
    this.sfxG.gain.value = (settings.sfx / 10) * 0.85;
  }

  playMusic(name: string | null) {
    if (!this.ctx) { this.wanted = name; return; }
    if (name === this.songName && this.song) return;
    this.songName = name ?? '';
    if (!name) { this.song = null; return; }
    this.song = SONGS[name];
    this.leadMap = parseLead(this.song.lead);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
  }

  setEngine(on: boolean, speed: number) {
    if (!this.ctx || !this.eng) return;
    const t = this.ctx.currentTime;
    const e = this.eng;
    e.osc.frequency.setTargetAtTime(52 + speed * 46, t, 0.08);
    e.osc2.frequency.setTargetAtTime(26 + speed * 23, t, 0.08);
    e.filt.frequency.setTargetAtTime(260 + speed * 900, t, 0.1);
    e.nf.frequency.setTargetAtTime(700 + speed * 1400, t, 0.1);
    e.gain.gain.setTargetAtTime(on ? 0.05 : 0, t, 0.12);
    e.ng.gain.setTargetAtTime(on ? 0.03 + speed * 0.03 : 0, t, 0.12);
  }

  private schedule() {
    if (!this.ctx || !this.song) return;
    const spb = 60 / this.song.bpm / 4;
    while (this.song && this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, spb);
      this.nextTime += spb;
      this.step++;
      if (this.step >= this.song.chords.length * 16) {
        if (this.song.loop) this.step = 0;
        else { this.song = null; this.songName = ''; }
      }
    }
  }

  private playStep(st: number, t: number, spb: number) {
    const s = this.song!;
    const ch = s.chords[Math.floor(st / 16) % s.chords.length];
    const pos = st % 16;
    if (s.style !== 'jingle') {
      if (pos % 8 === 0 || (s.style === 'game' && pos === 10)) this.kick(t);
      if (pos === 4 || pos === 12) this.snare(t);
      if (s.style === 'game' ? true : pos % 2 === 1) this.hat(t, pos % 4 === 2 ? 1 : 0.55);
      if (s.style === 'game') { if (pos % 2 === 0) this.bass(ch[0] + (pos % 4 === 2 ? 12 : 0), t, spb * 1.6); }
      else if (pos % 4 === 0 || pos === 14) this.bass(ch[0], t, spb * 3);
      this.arp(ch[1 + (pos % 3)] + 12, t, s.style === 'game' ? 0.035 : 0.05);
    } else if (pos === 0 || pos === 8) this.bass(ch[0] + 12, t, spb * 7);
    const ln = this.leadMap.get(st);
    if (ln) this.lead(ln[0], t, ln[1] * spb * 0.95, s.leadVol);
  }

  // ---------- instrumentos ----------
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(peak * 0.6, t + a, dur * 0.4);
    g.gain.setTargetAtTime(0.0001, t + dur, rel);
  }
  private lead(m: number, t: number, dur: number, vol: number) {
    const c = this.ctx!;
    const o1 = c.createOscillator(); o1.type = 'square'; o1.frequency.value = mtof(m);
    const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = mtof(m) * 1.004;
    const vib = c.createOscillator(); vib.frequency.value = 5.5;
    const vg = c.createGain(); vg.gain.value = mtof(m) * 0.006;
    vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.setTargetAtTime(1500, t, 0.15);
    const g = c.createGain();
    this.env(g, t, 0.012, vol, dur, 0.06);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.musicG); g.connect(this.delay);
    const end = t + dur + 0.5;
    for (const o of [o1, o2, vib]) { o.start(t); o.stop(end); }
  }
  private bass(m: number, t: number, dur: number) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(1100, t); f.frequency.setTargetAtTime(260, t, 0.07);
    const g = c.createGain();
    this.env(g, t, 0.005, 0.22, dur, 0.04);
    o.connect(f); f.connect(g); g.connect(this.musicG);
    o.start(t); o.stop(t + dur + 0.3);
  }
  private arp(m: number, t: number, vol: number) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(this.musicG); g.connect(this.delay);
    o.start(t); o.stop(t + 0.2);
  }
  private noiseHit(t: number, type: BiquadFilterType, freq: number, vol: number, dur: number, out: AudioNode, q = 0.7) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
    return f;
  }
  private kick(t: number) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = c.createGain(); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + 0.3);
  }
  private snare(t: number) {
    this.noiseHit(t, 'highpass', 1400, 0.22, 0.16, this.musicG);
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 190;
    const g = c.createGain(); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g); g.connect(this.musicG); o.start(t); o.stop(t + 0.1);
  }
  private hat(t: number, v: number) { this.noiseHit(t, 'highpass', 7500, 0.05 * v, 0.04, this.musicG); }

  // ---------- efeitos ----------
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, t0 = 0) {
    const c = this.ctx!;
    const t = c.currentTime + t0;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxG); o.start(t); o.stop(t + dur + 0.02);
  }
  private boom(size: number) {
    const c = this.ctx!;
    const t = c.currentTime;
    const f = this.noiseHit(t, 'lowpass', 2600, 0.55, 0.5 * size, this.sfxG, 1);
    f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(160, t + 0.45 * size);
    this.tone('sine', 110, 32, 0.4 * size, 0.6);
  }

  sfx(name: string) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.03) return; // evita empilhar o mesmo som
    this.last[name] = now;
    switch (name) {
      case 'shot': this.tone('square', 1500, 320, 0.09, 0.07); this.noiseHit(now, 'highpass', 3000, 0.06, 0.05, this.sfxG); break;
      case 'boom': this.boom(1); break;
      case 'bigboom': this.boom(1.8); this.tone('sawtooth', 90, 30, 0.6, 0.18); break;
      case 'crash': this.boom(2.2); this.tone('sawtooth', 300, 40, 0.9, 0.2); break;
      case 'splash': { const f = this.noiseHit(now, 'bandpass', 1400, 0.3, 0.35, this.sfxG, 1.2); f.frequency.exponentialRampToValueAtTime(400, now + 0.3); break; }
      case 'hit': this.tone('square', 600, 200, 0.06, 0.08); break;
      case 'refuel': this.tone('sine', 520, 900, 0.07, 0.07); break;
      case 'alarm': this.tone('square', 880, 870, 0.1, 0.05); this.tone('square', 660, 650, 0.1, 0.05, 0.13); break;
      case 'pickup': [0, 4, 7, 12].forEach((s, i) => this.tone('triangle', mtof(76 + s), mtof(76 + s), 0.12, 0.12, i * 0.06)); break;
      case 'life': [0, 4, 7, 12, 16].forEach((s, i) => this.tone('square', mtof(72 + s), mtof(72 + s), 0.14, 0.07, i * 0.08)); break;
      case 'shield': this.tone('sine', 300, 1200, 0.25, 0.12); break;
      case 'shieldbreak': this.tone('sawtooth', 1200, 200, 0.3, 0.12); this.noiseHit(now, 'highpass', 4000, 0.15, 0.2, this.sfxG); break;
      case 'enemyshot': this.tone('sawtooth', 520, 240, 0.12, 0.05); break;
      case 'jet': { const f = this.noiseHit(now, 'bandpass', 400, 0.22, 1.1, this.sfxG, 2); f.frequency.exponentialRampToValueAtTime(2400, now + 0.9); break; }
      case 'move': this.tone('square', 660, 660, 0.04, 0.04); break;
      case 'select': this.tone('square', 880, 1320, 0.1, 0.06); break;
      case 'bridge': this.boom(2); this.tone('square', 220, 110, 0.5, 0.06); this.tone('square', 233, 116, 0.5, 0.05); break;
    }
  }
}

export const audio = new AudioEngine();
