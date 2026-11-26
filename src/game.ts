import { W, H, ROW, PLANE_Y, HUD_H, SPEED_NORMAL, SPEED_FAST, SPEED_SLOW, MAX_VX, RULES, Mode, Rules, FONT, FONT_DISPLAY, BOT } from './config';
import { River, Kind, SEC_ROWS, biomeOf } from './river';
import { BIOMES } from './biomes';
import { SP, biomeArt, drawShip, drawRotor, mk, SHIP_HULL, SHIP_YAW } from './sprites';
import { FX } from './fx';
import { audio } from './audio';
import { input } from './input';
import { clamp, lerp, rnd, TAU } from './util';
import { settings } from './store';

export interface Ent {
  kind: Kind; x: number; wy: number; w: number; h: number; dir: number; speed: number;
  active: boolean; alive: boolean; hp: number; t: number; section: number; act: number;
  cd: number; flash: number; pts: number; v: number; vx: number; vy: number; ang: number; sub: string;
}
interface Shot { x: number; wy: number; alive: boolean; dx: number }
interface Cloud { x: number; wy: number; v: number; s: number }

const DEF: Record<Kind, { w: number; h: number; pts: number; hp: number }> = {
  ship: { w: 170, h: 50, pts: 30, hp: 1 },
  boat: { w: 124, h: 40, pts: 120, hp: 1 },
  heli: { w: 130, h: 70, pts: 60, hp: 1 },
  fuel: { w: 78, h: 134, pts: 80, hp: 1 },
  jet: { w: 160, h: 60, pts: 100, hp: 1 },
  turret: { w: 84, h: 84, pts: 250, hp: 2 },
  car: { w: 62, h: 30, pts: 50, hp: 1 },
  bridge: { w: 400, h: 64, pts: 500, hp: 1 },
  power: { w: 70, h: 70, pts: 0, hp: 1 },
  bullet: { w: 20, h: 20, pts: 0, hp: 1 },
};
const POWER_INFO: Record<string, { label: string; col: string; glow: HTMLCanvasElement }> = {
  twin: { label: 'TIRO DUPLO', col: '#ffd24a', glow: SP.glowGold },
  shield: { label: 'ESCUDO', col: '#6ad0ff', glow: SP.glowBlue },
  fuel: { label: '+COMBUSTÍVEL', col: '#6aff9a', glow: SP.glowGreen },
};

export type WState = 'ready' | 'play' | 'dead' | 'over';

export interface WorldOpts { demo?: boolean; auto?: boolean; startSection?: number; seed?: number }

let vignette: HTMLCanvasElement | null = null;
function getVignette() {
  if (vignette) return vignette;
  const [c, g] = mk(W, H);
  const gr = g.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.45, H * 1.05);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,10,0.5)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  vignette = c;
  return c;
}

export class World {
  rules: Rules;
  river: River;
  ents: Ent[] = [];
  shots: Shot[] = [];
  fx = new FX();
  clouds: Cloud[] = [];
  cy = 0;
  speed = 0;
  plane = { x: W / 2, vx: 0, bank: 0, inv: 0, shield: false, twin: 0 };
  fuel = 1;
  score = 0;
  lives: number;
  bridges = 0;
  checkpoint = 0;
  state: WState = 'ready';
  stateT = 0;
  time = 0;
  shake = 0;
  flashA = 0;
  fireCd = 0;
  refueling = false;
  private refuelT = 0;
  private alarmT = 0;
  private nextLife = 10000;
  private band = -1;
  private bestBand = -1;
  private instantiated = new Set<number>();
  banner: { title: string; sub: string; t: number } | null = null;
  onOver: (() => void) | null = null;
  demo: boolean;
  auto: boolean;

  constructor(public mode: Mode, opts: WorldOpts = {}) {
    this.rules = RULES[mode];
    this.demo = !!opts.demo;
    this.auto = !!opts.auto || this.demo;
    this.river = new River(opts.seed ?? 7, this.rules.density);
    this.lives = this.rules.lives;
    this.checkpoint = opts.startSection ?? 0;
    for (let i = 0; i < 5; i++) this.clouds.push({ x: rnd(0, W), wy: rnd(-200, H + 1200), v: i % 3, s: rnd(0.8, 1.4) });
    this.placeAtCheckpoint();
  }

  get planeWy() { return this.cy + (H - PLANE_Y); }
  sy = (wy: number) => H - (wy - this.cy);

  // ---------------------------------------------------------------- ciclo de vida
  private placeAtCheckpoint() {
    const k = this.checkpoint;
    this.river.ensureRow((k + 2) * SEC_ROWS);
    this.cy = k * SEC_ROWS * ROW + 110 - (H - PLANE_Y);
    this.plane.x = W / 2; this.plane.vx = 0; this.plane.bank = 0;
    this.plane.inv = this.demo ? 0 : this.rules.inv;
    this.fuel = 1;
    this.speed = 0;
    this.shots = [];
    this.ents = this.ents.filter((e) => e.section < k && e.wy > this.cy - 200 && e.kind !== 'bullet');
    for (const s of [...this.instantiated]) if (s >= k) this.instantiated.delete(s);
    this.ents = this.ents.filter((e) => e.section < k);
    this.state = 'ready';
    this.stateT = 0;
  }

  continueGame() {
    this.score = 0;
    this.lives = this.rules.lives;
    this.nextLife = 10000;
    this.plane.shield = false; this.plane.twin = 0;
    this.placeAtCheckpoint();
  }

  private instantiate(k: number) {
    this.instantiated.add(k);
    const sec = this.river.sections[k];
    for (const s of sec.spawns) {
      if (s.kind === 'turret' && this.mode === 'classic' && k < 2) continue;
      const e = this.mkEnt(s.kind, s.x, s.wy, k);
      e.dir = s.dir;
      const diff = Math.min(1, k / 12);
      if (s.kind === 'ship') { e.speed = 90 + diff * 80 + s.v * 40; e.act = 260 + s.v * 520; }
      if (s.kind === 'heli') { e.speed = 140 + diff * 90 + s.v * 40; e.act = 240 + s.v * 520; }
      if (s.kind === 'boat') { e.speed = 240 + diff * 80; e.act = 900; }
      if (s.kind === 'jet') { e.speed = 640 + diff * 260; e.act = 760; }
      if (s.kind === 'turret') e.cd = 1 + s.v;
      this.ents.push(e);
    }
    const br = this.mkEnt('bridge', W / 2, sec.bridge * ROW, k);
    const s = this.river.sample(br.wy);
    br.w = s.r - s.l + 60;
    br.hp = this.mode === 'arcade' && k >= 6 && k % 3 === 2 ? 3 : 1; // pontes blindadas no fim de cada bioma
    br.sub = br.hp > 1 ? 'armored' : '';
    this.ents.push(br);
    const cars = 1 + (k % 2);
    for (let i = 0; i < cars; i++) {
      const c = this.mkEnt('car', rnd(0, W), sec.bridge * ROW + (i % 2 ? 14 : -14), k);
      c.dir = i % 2 ? -1 : 1; c.speed = rnd(120, 200); c.v = Math.floor(rnd(0, SP.cars.length));
      this.ents.push(c);
    }
  }

  private mkEnt(kind: Kind, x: number, wy: number, section: number): Ent {
    const d = DEF[kind];
    return { kind, x, wy, w: d.w, h: d.h, dir: 1, speed: 0, active: false, alive: true, hp: d.hp, t: Math.random() * 10, section, act: 600, cd: 0, flash: 0, pts: d.pts, v: 0, vx: 0, vy: 0, ang: 0, sub: '' };
  }

  // ---------------------------------------------------------------- update
  update(dt: number) {
    this.time += dt;
    this.stateT += dt;
    const rowTop = Math.floor((this.cy + H + 1800) / ROW);
    this.river.ensureRow(rowTop + SEC_ROWS);
    const k0 = this.river.sectionOfRow(Math.floor(this.cy / ROW));
    const k1 = this.river.sectionOfRow(rowTop);
    for (let k = Math.max(k0, this.checkpoint); k <= k1; k++) if (!this.instantiated.has(k)) this.instantiate(k);

    if (this.state === 'ready') {
      this.speed = 0;
      this.plane.bank *= 0.9;
      const go = this.auto ? this.stateT > 0.8 : this.stateT > 0.35 && (input.any || input.held('fire') || input.ax !== 0 || input.ay !== 0);
      if (go) { this.state = 'play'; this.stateT = 0; }
      const b = this.river.bandOfRow(Math.floor(this.planeWy / ROW));
      if (b !== this.band) this.enterBand(b);
    } else if (this.state === 'play') this.updatePlay(dt);
    else if (this.state === 'dead') {
      this.speed = 0;
      if (this.stateT > 2.3) {
        if (!this.demo) this.lives--;
        if (this.lives <= 0) { this.state = 'over'; this.stateT = 0; this.onOver?.(); }
        else this.placeAtCheckpoint();
      }
    }

    for (const e of this.ents) if (e.alive) this.updEnt(e, dt);
    this.ents = this.ents.filter((e) => e.alive && e.wy > this.cy - 420);
    this.updShots(dt);
    this.fx.update(dt);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > 3.4) this.banner = null; }
    this.shake = Math.max(0, this.shake - dt * 60);
    this.flashA = Math.max(0, this.flashA - dt * 2.5);
    audio.setEngine(!this.demo && this.state === 'play', this.speed / SPEED_FAST);
  }

  private enterBand(b: number) {
    const first = this.band < 0;
    const prevBiome = this.band < 0 ? -1 : biomeOf(this.band);
    this.band = b;
    if (this.demo) return;
    if (first || (biomeOf(b) !== prevBiome && b > this.bestBand)) {
      this.banner = { title: `SETOR ${Math.floor(b / 3) + 1}`, sub: BIOMES[biomeOf(b)].name, t: 0 };
    }
    this.bestBand = Math.max(this.bestBand, b);
  }

  private ctrl() {
    if (this.auto) return this.autopilot();
    return { ax: input.ax, fast: input.ay < -0.3, slow: input.ay > 0.3, fire: input.held('fire') };
  }

  private updatePlay(dt: number) {
    const p = this.plane;
    const c = this.ctrl();
    p.vx += (c.ax * MAX_VX - p.vx) * Math.min(1, dt * 9);
    p.x = clamp(p.x + p.vx * dt, 30, W - 30);
    p.bank += (p.vx / MAX_VX - p.bank) * Math.min(1, dt * 10);
    const target = c.fast ? SPEED_FAST : c.slow ? SPEED_SLOW : SPEED_NORMAL;
    this.speed += (target - this.speed) * Math.min(1, dt * (this.stateT < 1 ? 2 : 3.2));
    this.cy += this.speed * dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.twin > 0) p.twin -= dt;

    // combustivel
    const drain = this.rules.drain * (0.75 + 0.25 * (this.speed / SPEED_NORMAL));
    if (!this.demo) this.fuel -= drain * dt;
    else this.fuel = Math.max(this.fuel - drain * dt, 0.3);
    this.refueling = false;

    // tiro
    this.fireCd -= dt;
    const twin = p.twin > 0;
    const maxShots = this.rules.maxShots * (twin ? 2 : 1);
    if (c.fire && this.fireCd <= 0 && this.shots.length < maxShots) {
      const wy = this.planeWy + 60;
      const bx = p.x + Math.sin(p.bank * SHIP_YAW) * 60;
      if (twin) { this.shots.push({ x: bx - 16, wy, alive: true, dx: -40 }, { x: bx + 16, wy, alive: true, dx: 40 }); }
      else this.shots.push({ x: bx, wy, alive: true, dx: 0 });
      this.fx.add('flash', bx, wy - 8, { size: 70, max: 0.08 });
      this.fx.add('smoke', bx, wy - 6, { size: 12, grow: 1.4, max: 0.5, a: 0.4, vy: -40 });
      this.fireCd = this.rules.cooldown;
      audio.sfx('shot');
    }

    // banda / bioma
    const b = this.river.bandOfRow(Math.floor(this.planeWy / ROW));
    if (b !== this.band) this.enterBand(b);

    // colisao com as margens
    const ca = Math.cos(p.bank * SHIP_YAW), sa = Math.sin(p.bank * SHIP_YAW);
    for (const [hx, hy] of SHIP_HULL) {
      const dx = hx * ca - hy * sa, dy = -(hx * sa + hy * ca);
      if (!this.river.waterAt(p.x + dx, this.planeWy + dy)) { this.crash('bank'); return; }
    }
    // esteira do navio (popa) e espuma da proa
    const foamN = dt * (10 + this.speed * 0.06);
    if (Math.random() < foamN) this.fx.wake(p.x - sa * 60 + rnd(-14, 14), this.planeWy - ca * 62, 1.3);
    if (Math.random() < foamN * 0.6) this.fx.wake(p.x + sa * 70 + rnd(-10, 10), this.planeWy + ca * 64, 0.9);
    // colisao com entidades
    const pwy = this.planeWy;
    for (const e of this.ents) {
      if (!e.alive) continue;
      if (e.kind === 'car' || e.kind === 'turret') continue;
      if (e.kind === 'jet' && !e.active) continue;
      if (e.kind === 'bridge') {
        if (Math.abs(e.wy - pwy) < e.h / 2 + 36) { this.crash('hit', e); return; }
        continue;
      }
      const hx = e.kind === 'bullet' ? 14 : e.w * 0.4;
      const hy = e.kind === 'bullet' ? 14 : e.h * 0.4;
      if (Math.abs(e.x - p.x) < hx + 30 && Math.abs(e.wy - pwy) < hy + 36) {
        if (e.kind === 'fuel') { this.refueling = true; continue; }
        if (e.kind === 'power') { this.pickup(e); continue; }
        this.crash('hit', e);
        if (this.state !== 'play') return;
      }
    }
    if (this.refueling) {
      this.fuel = Math.min(1, this.fuel + 0.42 * dt);
      this.refuelT -= dt;
      if (this.refuelT <= 0 && this.fuel < 1) { this.refuelT = 0.1; audio.sfx('refuel'); }
    }
    if (this.fuel < 0.25 && !this.demo) {
      this.alarmT -= dt;
      if (this.alarmT <= 0) { this.alarmT = 0.55; audio.sfx('alarm'); }
    }
    if (this.fuel <= 0) { this.fuel = 0; this.crash('fuel'); }
  }

  private crash(cause: 'bank' | 'hit' | 'fuel', e?: Ent) {
    const p = this.plane;
    if (cause === 'hit' && e && e.kind !== 'bridge') {
      if (p.inv > 0) { this.kill(e, false); return; }
      if (p.shield) {
        p.shield = false; p.inv = 1.2;
        audio.sfx('shieldbreak');
        this.shake = Math.max(this.shake, 14);
        this.kill(e, true);
        return;
      }
    }
    if (BOT) {
      const sm = this.river.sample(this.planeWy);
      console.log(`BOT crash ${cause} ${e?.kind ?? ''} x=${p.x.toFixed(0)} wy=${this.planeWy.toFixed(0)} rio=[${sm.l.toFixed(0)},${sm.r.toFixed(0)}] ilha=${sm.island ? `[${sm.il.toFixed(0)},${sm.ir.toFixed(0)}]` : '-'} ex=${e?.x.toFixed(0) ?? ''} ewy=${e?.wy.toFixed(0) ?? ''}`);
    }
    this.state = 'dead';
    this.stateT = 0;
    this.fx.explosion(p.x, this.planeWy, 1.7, true);
    this.fx.explosion(p.x + rnd(-30, 30), this.planeWy + rnd(-30, 30), 0.9);
    audio.sfx('crash');
    this.shake = 28;
    this.flashA = 0.45;
    this.shots = [];
    p.twin = 0; p.shield = false;
    if (e && e.kind !== 'bridge' && e.kind !== 'bullet') this.kill(e, false);
    if (e && e.kind === 'bullet') e.alive = false;
  }

  private pickup(e: Ent) {
    e.alive = false;
    const info = POWER_INFO[e.sub];
    if (e.sub === 'twin') this.plane.twin = 14;
    if (e.sub === 'shield') { this.plane.shield = true; audio.sfx('shield'); }
    if (e.sub === 'fuel') this.fuel = Math.min(1, this.fuel + 0.45);
    audio.sfx('pickup');
    this.fx.popup(info.label, e.x, e.wy + 40, info.col, 30);
    this.fx.add('flash', e.x, e.wy, { size: 160, max: 0.25 });
  }

  addScore(n: number, x: number, wy: number) {
    if (this.demo) return;
    this.score += n;
    this.fx.popup(String(n), x, wy + 30, n >= 500 ? '#ffd24a' : '#ffffff', n >= 500 ? 44 : 30);
    while (this.score >= this.nextLife) {
      this.nextLife += 10000;
      this.lives++;
      audio.sfx('life');
      this.fx.popup('VIDA EXTRA!', this.plane.x, this.planeWy + 120, '#7dff9a', 40);
    }
  }

  private kill(e: Ent, score = true) {
    e.alive = false;
    const water = e.kind === 'ship' || e.kind === 'boat' || e.kind === 'fuel';
    if (score && e.pts) this.addScore(e.pts, e.x, e.wy);
    switch (e.kind) {
      case 'bridge': {
        const s = this.river.sample(e.wy);
        for (let i = 0; i <= 6; i++) this.fx.explosion(lerp(s.l, s.r, i / 6), e.wy + rnd(-16, 16), 1.1, true);
        this.shake = Math.max(this.shake, 24); this.flashA = Math.max(this.flashA, 0.35);
        audio.sfx('bridge');
        this.bridges++;
        this.checkpoint = Math.max(this.checkpoint, e.section + 1);
        this.dead.push({ k: e.section });
        break;
      }
      case 'fuel': this.fx.explosion(e.x, e.wy, 1.5, true); audio.sfx('bigboom'); this.shake = Math.max(this.shake, 12); break;
      case 'car': this.fx.explosion(e.x, e.wy, 0.6); audio.sfx('boom'); break;
      case 'bullet': this.fx.hit(e.x, e.wy); break;
      case 'power': break;
      default:
        this.fx.explosion(e.x, e.wy, e.kind === 'jet' ? 1.2 : 1, water);
        audio.sfx('boom');
        if (water) audio.sfx('splash');
        this.shake = Math.max(this.shake, 8);
    }
    if (this.rules.powerups && !this.demo && (e.kind === 'heli' || e.kind === 'boat' || e.kind === 'turret') && score) {
      const chance = e.kind === 'heli' ? 0.16 : 0.3;
      if (Math.random() < chance) {
        const pw = this.mkEnt('power', e.x, e.wy, e.section);
        const r = Math.random();
        pw.sub = r < 0.4 ? 'twin' : r < 0.7 ? 'shield' : 'fuel';
        if (this.river.waterAt(pw.x, pw.wy)) this.ents.push(pw);
      }
    }
  }
  /** pontes destruidas (para desenhar os destrocos) */
  dead: { k: number }[] = [];
  bridgeDown(k: number) { return this.dead.some((d) => d.k === k); }

  private updEnt(e: Ent, dt: number) {
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    const dy = e.wy - this.planeWy;
    const playing = this.state === 'play';
    switch (e.kind) {
      case 'ship': case 'boat': case 'heli': {
        if (!e.active && dy < e.act && playing) e.active = true;
        if (!e.active) break;
        if (e.kind === 'boat' && Math.random() < dt * 0.7) e.dir = -e.dir;
        const nx = e.x + e.dir * e.speed * dt;
        const edge = nx + e.dir * (e.w / 2 + 4);
        const ok = edge > 0 && edge < W && this.river.waterAt(edge, e.wy) && this.river.waterAt(edge, e.wy + e.h * 0.35) && this.river.waterAt(edge, e.wy - e.h * 0.35);
        if (ok) e.x = nx; else e.dir = -e.dir;
        if (e.kind !== 'heli' && Math.random() < dt * 22) this.fx.wake(e.x - e.dir * e.w * 0.45, e.wy, e.kind === 'boat' ? 1.3 : 1);
        if (e.kind === 'heli' && e.section >= 3 && this.mode === 'arcade' && playing) {
          e.cd -= dt;
          if (e.cd <= 0 && dy > 200 && dy < 800) { e.cd = rnd(2.6, 4); this.enemyShot(e.x, e.wy, 380); }
        }
        break;
      }
      case 'jet':
        if (!e.active && dy < e.act && playing) { e.active = true; e.x = e.dir > 0 ? -140 : W + 140; audio.sfx('jet'); }
        if (e.active) { e.x += e.dir * e.speed * dt; if (e.x < -320 || e.x > W + 320) e.alive = false; }
        break;
      case 'turret': {
        const y = this.sy(e.wy);
        if (y > 60 && y < PLANE_Y - 90) {
          e.ang = Math.atan2(this.sy(this.planeWy) - y, this.plane.x - e.x);
          if (playing) {
            e.cd -= dt;
            if (e.cd <= 0) { e.cd = Math.max(1.4, 2.8 - e.section * 0.08); this.enemyShot(e.x + Math.cos(e.ang) * 40, e.wy - Math.sin(e.ang) * 40, 460); }
          }
        }
        break;
      }
      case 'car': {
        e.x += e.dir * e.speed * dt;
        if (e.x < -120) e.x = W + 100;
        if (e.x > W + 120) e.x = -100;
        if (this.bridgeDown(e.section) && this.river.waterAt(e.x, e.wy)) { e.alive = false; this.fx.splash(e.x, e.wy, 0.7); }
        break;
      }
      case 'bullet':
        e.x += e.vx * dt; e.wy += e.vy * dt;
        if (e.t > 4 || e.x < -40 || e.x > W + 40) e.alive = false;
        break;
      case 'power':
        e.x += Math.sin(e.t * 2) * 24 * dt;
        break;
    }
  }

  private enemyShot(x: number, wy: number, speed: number) {
    const b = this.mkEnt('bullet', x, wy, -1);
    const dx = this.plane.x - x, dy = this.planeWy - wy;
    const d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * speed; b.vy = (dy / d) * speed;
    b.t = 0;
    this.ents.push(b);
    audio.sfx('enemyshot');
  }

  private updShots(dt: number) {
    const top = this.cy + H + 60;
    for (const s of this.shots) {
      s.wy += (this.speed + 1550) * dt;
      if (this.rules.guided && this.state === 'play') s.x = this.plane.x;
      else s.x += s.dx * dt;
      if (s.wy > top) { s.alive = false; continue; }
      for (const e of this.ents) {
        if (!e.alive || e.kind === 'power' || e.kind === 'bullet') continue;
        if (e.kind === 'jet' && !e.active) continue;
        let hit = false;
        if (e.kind === 'bridge') hit = Math.abs(s.wy - e.wy) < e.h / 2 + 10;
        else hit = Math.abs(s.x - e.x) < e.w * 0.45 + 5 && s.wy + 30 > e.wy - e.h * 0.45 && s.wy - 12 < e.wy + e.h * 0.45;
        if (hit) {
          s.alive = false;
          e.hp--;
          if (e.hp <= 0) this.kill(e);
          else { e.flash = 0.12; this.fx.hit(s.x, s.wy + 20); audio.sfx('hit'); }
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.alive);
  }

  // ---------------------------------------------------------------- piloto automatico (demo / ?bot)
  private autopilot() {
    const p = this.plane, pwy = this.planeWy;
    // traca um caminho viavel canal a canal, do perto para o longe
    let ref = p.x;
    const refs: number[] = [];
    const DS: number[] = [];
    for (let d = 20; d <= 600; d += 20) DS.push(d);
    for (const d of DS) {
      const chs = this.river.channelsAt(pwy + d);
      let best = chs[0], bd = 1e9;
      for (const c of chs) {
        const out = ref < c[0] ? c[0] - ref : ref > c[1] ? ref - c[1] : 0;
        const sc = out * 3 + Math.abs((c[0] + c[1]) / 2 - ref) * 0.3;
        if (sc < bd) { bd = sc; best = c; }
      }
      const m = Math.min(74, (best[1] - best[0]) / 2 - 1);
      ref = clamp(ref, best[0] + m, best[1] - m);
      refs.push(ref);
    }
    const cur = this.river.channelsAt(pwy + 70).find((c) => p.x > c[0] && p.x < c[1]) ?? [p.x - 100, p.x + 100];
    let tx = refs[8];
    let fire = false;
    const wantFuel = this.fuel < 0.6;
    let aim: Ent | null = null, nearest = 600;
    for (const e of this.ents) {
      if (!e.alive) continue;
      const dy = e.wy - pwy;
      if (dy < -40 || dy > 700) continue;
      if (e.kind === 'fuel') {
        if (wantFuel && dy < 520 && e.x > cur[0] && e.x < cur[1]) tx = e.x;
        else if (!wantFuel && Math.abs(e.x - p.x) < 50) fire = true;
        continue;
      }
      if (e.kind === 'power') { if (dy < 420 && e.x > cur[0] && e.x < cur[1]) tx = e.x; continue; }
      if (e.kind === 'car' || e.kind === 'bullet') continue;
      if (e.kind === 'bridge' || Math.abs(e.x - p.x) < e.w * 0.42) fire = true;
      if (e.kind === 'turret' || e.kind === 'bridge' || (e.kind === 'jet' && !e.active)) continue;
      if (dy < nearest && e.x > cur[0] && e.x < cur[1]) { nearest = dy; aim = e; }
    }
    if (aim) {
      // alinha para atirar; se estiver perto demais, desvia
      if (nearest > 230) tx = clamp(aim.x + aim.dir * aim.speed * 0.15, cur[0] + 70, cur[1] - 70);
      else if (Math.abs(aim.x - p.x) < aim.w * 0.4 + 40) {
        const l = aim.x - aim.w / 2 - 80, r = aim.x + aim.w / 2 + 80;
        tx = l - cur[0] > cur[1] - r ? l : r;
      }
    }
    for (const e of this.ents) {
      if (!e.alive || e.kind !== 'bullet') continue;
      const dy = e.wy - pwy;
      const closing = this.speed - e.vy;
      if (dy < -20 || dy > 420 || closing <= 0) continue;
      const tHit = dy / closing;
      const bx = e.x + e.vx * tHit;
      if (Math.abs(bx - p.x) < 75) tx = bx > p.x ? p.x - 170 : p.x + 170;
    }
    const m = Math.min(66, (cur[1] - cur[0]) / 2 - 1);
    tx = clamp(tx, cur[0] + m, cur[1] - m);
    // margem de seguranca imediata
    for (const d of [30, 80, 130]) {
      if (!this.river.waterAt(p.x - 52, pwy + d)) tx = Math.max(tx, p.x + 60);
      if (!this.river.waterAt(p.x + 52, pwy + d)) tx = Math.min(tx, p.x - 60);
    }
    let narrow = 1e9;
    for (const d of [60, 140, 220, 300]) narrow = Math.min(narrow, Math.max(...this.river.channelsAt(pwy + d).map((q) => q[1] - q[0])));
    return { ax: clamp((tx - p.x) / 80 - p.vx * 0.0011, -1, 1), fast: false, slow: narrow < 330, fire };
  }

  // ---------------------------------------------------------------- render
  render(g: CanvasRenderingContext2D) {
    g.save();
    if (this.shake > 0 && settings.shake) g.translate(rnd(-1, 1) * this.shake * 0.6, rnd(-1, 1) * this.shake * 0.6);
    this.drawTerrain(g);
    this.drawRoads(g);
    const sy = this.sy;
    const on = (e: Ent) => { const y = sy(e.wy); return y > -260 && y < H + 260; };
    for (const e of this.ents) if (e.kind === 'car' && on(e)) this.drawEnt(g, e);
    for (const e of this.ents) if (e.kind === 'bridge' && on(e)) this.drawEnt(g, e);
    this.fx.draw(g, sy, 0);
    for (const e of this.ents) if ((e.kind === 'ship' || e.kind === 'boat' || e.kind === 'fuel' || e.kind === 'turret' || e.kind === 'power') && on(e)) this.drawEnt(g, e);
    const alive = this.state === 'play' || this.state === 'ready';
    if (alive) this.drawPlayer(g);
    // sombras de quem voa
    for (const e of this.ents) {
      if (!on(e)) continue;
      if (e.kind === 'heli') this.spr(g, SP.heliShadow, e.x + 40, sy(e.wy) + 56, e.dir < 0, 0.9);
      if (e.kind === 'jet' && e.active) this.spr(g, SP.jetShadow, e.x + 60, sy(e.wy) + 90, e.dir < 0, 0.85);
    }
    for (const e of this.ents) if ((e.kind === 'heli' || e.kind === 'jet' || e.kind === 'bullet') && on(e)) this.drawEnt(g, e);
    this.drawShots(g);
    this.fx.draw(g, sy, 1);
    this.drawClouds(g);
    this.fx.drawPops(g, sy);
    g.restore();
    if (this.flashA > 0) { g.fillStyle = `rgba(255,240,220,${this.flashA})`; g.fillRect(0, 0, W, H); }
    g.drawImage(getVignette(), 0, 0);
    if (!this.demo) this.drawHUD(g);
  }

  private spr(g: CanvasRenderingContext2D, c: HTMLCanvasElement, x: number, y: number, flip = false, scale = 1) {
    g.save(); g.translate(x, y);
    if (flip) g.scale(-scale, scale); else if (scale !== 1) g.scale(scale, scale);
    g.drawImage(c, -c.width / 2, -c.height / 2);
    g.restore();
  }

  private drawTerrain(g: CanvasRenderingContext2D) {
    const rv = this.river, sy = this.sy;
    const r0 = Math.floor(this.cy / ROW) - 2, r1 = Math.ceil((this.cy + H) / ROW) + 2;
    const at = (r: number) => clamp(r, 0, rv.L.length - 1);
    const path = new Path2D();
    path.moveTo(rv.L[at(r0)], sy(r0 * ROW));
    for (let r = r0 + 1; r <= r1; r++) path.lineTo(rv.L[at(r)], sy(r * ROW));
    for (let r = r1; r >= r0; r--) path.lineTo(rv.R[at(r)], sy(r * ROW));
    path.closePath();
    // ilhas
    let run: number[] = [];
    const flush = () => {
      if (run.length > 1) {
        path.moveTo(rv.IL[at(run[0])], sy(run[0] * ROW));
        for (const r of run) path.lineTo(rv.IL[at(r)], sy(r * ROW));
        for (let i = run.length - 1; i >= 0; i--) path.lineTo(rv.IR[at(run[i])], sy(run[i] * ROW));
        path.closePath();
      }
      run = [];
    };
    for (let r = r0; r <= r1; r++) { const i = at(r); if (rv.IR[i] - rv.IL[i] > 2) run.push(r); else flush(); }
    flush();

    const b0 = rv.bandOfRow(r0), b1 = rv.bandOfRow(r1);
    for (let b = b0; b <= b1; b++) {
      const rowA = b === 0 ? -1e6 : rv.bridgeRow(b - 1), rowB = rv.bridgeRow(b);
      const yTop = Math.max(-20, sy(rowB * ROW)), yBot = Math.min(H + 20, sy(rowA * ROW));
      if (yBot <= yTop) continue;
      const bi = biomeOf(b), bm = BIOMES[bi], art = biomeArt(bi);
      g.save();
      g.beginPath(); g.rect(-60, yTop, W + 120, yBot - yTop); g.clip();
      if (!art.pattern) art.pattern = g.createPattern(art.land, 'repeat')!;
      art.pattern.setTransform(new DOMMatrix([1, 0, 0, 1, 0, this.cy % 512]));
      g.fillStyle = art.pattern; g.fillRect(-60, yTop, W + 120, yBot - yTop);
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 46; g.stroke(path);
      g.strokeStyle = bm.sand; g.lineWidth = 34; g.stroke(path);
      g.strokeStyle = bm.shore; g.lineWidth = 16; g.stroke(path);
      g.fillStyle = bm.deep; g.fill(path, 'evenodd');
      g.save();
      g.clip(path, 'evenodd');
      g.strokeStyle = bm.shallow; g.globalAlpha = 0.45; g.lineWidth = 120; g.stroke(path);
      g.globalAlpha = 0.5; g.lineWidth = 56; g.stroke(path);
      g.globalAlpha = 1;
      const rp = g.createPattern(SP.ripple, 'repeat')!;
      rp.setTransform(new DOMMatrix([1, 0, 0, 1, Math.sin(this.time * 0.4) * 30, (this.cy + this.time * 55) % 256]));
      g.fillStyle = rp; g.fillRect(0, yTop, W, yBot - yTop);
      const rp2 = g.createPattern(SP.ripple2, 'repeat')!;
      rp2.setTransform(new DOMMatrix([1.7, 0, 0, 1.7, 40 + Math.cos(this.time * 0.3) * 40, (this.cy * 1.0 + this.time * 90) % 435]));
      g.globalAlpha = 0.6; g.fillStyle = rp2; g.fillRect(0, yTop, W, yBot - yTop);
      g.globalAlpha = 0.55 + 0.15 * Math.sin(this.time * 2.4); g.strokeStyle = bm.foam; g.lineWidth = 7; g.stroke(path);
      g.globalAlpha = 0.14; g.lineWidth = 22; g.stroke(path);
      g.restore();
      // vegetacao / casas
      {
        const sec = rv.sections[b];
        for (const d of sec ? sec.decor : []) {
          const y = sy(d.wy);
          if (y < yTop - 80 || y > yBot + 80) continue;
          const c = d.house ? art.houses[d.v % art.houses.length] : art.trees[d.v % art.trees.length];
          const s = d.s;
          g.drawImage(c, d.x - (c.width * s) / 2, y - (c.height * s) / 2, c.width * s, c.height * s);
        }
      }
      g.restore();
    }
  }

  private drawRoads(g: CanvasRenderingContext2D) {
    const rv = this.river, sy = this.sy;
    const k0 = rv.sectionOfRow(Math.floor(this.cy / ROW)) - 1, k1 = rv.sectionOfRow(Math.floor((this.cy + H) / ROW)) + 1;
    for (let k = Math.max(0, k0); k <= k1; k++) {
      const wy = rv.bridgeRow(k) * ROW, y = sy(wy);
      if (y < -80 || y > H + 80) continue;
      const bm = BIOMES[biomeOf(k)];
      const s = rv.sample(wy);
      for (const [a, b2] of [[0, s.l - 8], [s.r + 8, W]] as [number, number][]) {
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(a, y - 30, b2 - a, 70);
        g.fillStyle = bm.road; g.fillRect(a, y - 34, b2 - a, 68);
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(a, y - 30, b2 - a, 3); g.fillRect(a, y + 27, b2 - a, 3);
        g.strokeStyle = '#e8c24a'; g.lineWidth = 3; g.setLineDash([40, 30]);
        g.beginPath(); g.moveTo(a, y); g.lineTo(b2, y); g.stroke(); g.setLineDash([]);
      }
      if (this.bridgeDown(k) || !this.ents.some((e) => e.kind === 'bridge' && e.section === k)) {
        // destrocos
        g.fillStyle = '#5a5650';
        for (const [x0, dir] of [[s.l, 1], [s.r, -1]] as [number, number][]) {
          g.beginPath(); g.moveTo(x0 - dir * 30, y - 34); g.lineTo(x0 + dir * 40, y - 34); g.lineTo(x0 + dir * 22, y - 10); g.lineTo(x0 + dir * 46, y + 8); g.lineTo(x0 + dir * 26, y + 34); g.lineTo(x0 - dir * 30, y + 34); g.closePath(); g.fill();
          g.fillStyle = '#b8322a'; g.fillRect(Math.min(x0 - dir * 30, x0 + dir * 30), y - 38, 60, 6); g.fillRect(Math.min(x0 - dir * 30, x0 + dir * 30), y + 32, 60, 6);
          g.fillStyle = '#5a5650';
        }
        g.fillStyle = 'rgba(30,26,22,0.7)';
        for (let i = 0; i < 6; i++) { const x = lerp(s.l + 60, s.r - 60, (i * 0.37 + k * 0.13) % 1); g.fillRect(x, y - 20 + ((i * 17) % 40), 26, 10); }
      }
    }
  }

  private drawEnt(g: CanvasRenderingContext2D, e: Ent) {
    const y = this.sy(e.wy);
    const white = e.flash > 0;
    switch (e.kind) {
      case 'ship': this.spr(g, white ? SP.white.ship : SP.ship, e.x, y + Math.sin(e.t * 2) * 1.5, e.dir < 0); break;
      case 'boat': this.spr(g, white ? SP.white.boat : SP.boat, e.x, y, e.dir < 0); break;
      case 'fuel': {
        this.spr(g, SP.fuel, e.x, y);
        if (this.refueling && Math.abs(e.x - this.plane.x) < 80 && Math.abs(e.wy - this.planeWy) < 120) {
          g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 + 0.25 * Math.sin(this.time * 20);
          g.drawImage(SP.glowGreen, e.x - 90, y - 90, 180, 180); g.restore();
        }
        break;
      }
      case 'heli': {
        const bob = Math.sin(e.t * 3) * 3;
        this.spr(g, white ? SP.white.heli : SP.heli, e.x, y + bob, e.dir < 0);
        drawRotor(g, e.x + (e.dir < 0 ? -6 : 6), y + bob, e.t);
        break;
      }
      case 'jet': {
        if (!e.active) break;
        g.save(); g.globalCompositeOperation = 'lighter';
        g.drawImage(SP.glowFire, e.x - e.dir * 80 - 28, y - 28, 56, 56); g.restore();
        this.spr(g, white ? SP.white.jet : SP.jet, e.x, y, e.dir < 0);
        break;
      }
      case 'turret': {
        this.spr(g, SP.turret, e.x, y);
        g.save(); g.translate(e.x, y); g.rotate(e.ang);
        g.fillStyle = e.flash > 0 ? '#ffffff' : '#2e3338'; g.fillRect(0, -6, 44, 12);
        g.fillStyle = '#1a1d20'; g.fillRect(40, -7, 8, 14);
        g.restore();
        g.fillStyle = e.flash > 0 ? '#ffffff' : '#4a5058'; g.beginPath(); g.arc(e.x, y, 15, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.arc(e.x - 4, y - 4, 6, 0, TAU); g.fill();
        break;
      }
      case 'car': this.spr(g, SP.cars[e.v % SP.cars.length], e.x, y, e.dir < 0); break;
      case 'bridge': this.drawBridge(g, e, y); break;
      case 'bullet': {
        g.save(); g.globalCompositeOperation = 'lighter';
        g.drawImage(SP.glowRed, e.x - 22, y - 22, 44, 44); g.restore();
        g.fillStyle = '#fff4e0'; g.beginPath(); g.arc(e.x, y, 5, 0, TAU); g.fill();
        break;
      }
      case 'power': {
        const info = POWER_INFO[e.sub];
        const s = 1 + Math.sin(e.t * 5) * 0.08;
        g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8;
        g.drawImage(info.glow, e.x - 60 * s, y - 60 * s, 120 * s, 120 * s); g.restore();
        g.fillStyle = 'rgba(10,20,30,0.8)'; g.beginPath(); g.arc(e.x, y, 24, 0, TAU); g.fill();
        g.strokeStyle = info.col; g.lineWidth = 4; g.stroke();
        g.fillStyle = info.col; g.font = `28px ${FONT_DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(e.sub === 'twin' ? 'II' : e.sub === 'shield' ? 'E' : 'C', e.x, y + 1);
        g.textBaseline = 'alphabetic';
        break;
      }
    }
  }

  private drawBridge(g: CanvasRenderingContext2D, e: Ent, y: number) {
    const s = this.river.sample(e.wy);
    const x0 = s.l - 30, w = s.r - s.l + 60;
    const armored = e.sub === 'armored';
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let x = s.l + 60; x < s.r - 30; x += 130) g.fillRect(x + 14, y + 34, 26, 22);
    g.fillStyle = e.flash > 0 ? '#ffffff' : '#77736c'; g.fillRect(x0, y - 38, w, 76);
    g.fillStyle = BIOMES[biomeOf(e.section)].road; g.fillRect(x0, y - 28, w, 56);
    g.strokeStyle = '#e8c24a'; g.lineWidth = 3; g.setLineDash([40, 30]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + w, y); g.stroke(); g.setLineDash([]);
    const rail = armored ? '#6a7480' : '#b8322a';
    g.fillStyle = rail; g.fillRect(x0, y - 40, w, 9); g.fillRect(x0, y + 31, w, 9);
    g.strokeStyle = armored ? '#3a424c' : '#6e1c16'; g.lineWidth = 2;
    g.beginPath();
    for (let x = x0; x < x0 + w - 10; x += 24) { g.moveTo(x, y - 40); g.lineTo(x + 12, y - 31); g.lineTo(x + 24, y - 40); g.moveTo(x, y + 40); g.lineTo(x + 12, y + 31); g.lineTo(x + 24, y + 40); }
    g.stroke();
    if (armored) {
      g.fillStyle = '#4a525c';
      for (let x = x0 + 40; x < x0 + w - 40; x += 90) { g.fillRect(x, y - 30, 30, 60); }
      g.fillStyle = '#ffd24a'; g.font = `22px ${FONT_DISPLAY}`; g.textAlign = 'center';
      g.fillText('▮'.repeat(e.hp), W / 2, y - 48);
    }
  }

  private drawShots(g: CanvasRenderingContext2D) {
    g.save();
    for (const s of this.shots) {
      const y = this.sy(s.wy);
      g.globalCompositeOperation = 'lighter';
      g.drawImage(SP.glowGold, s.x - 18, y - 4, 36, 60);
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff6d0'; g.beginPath(); g.roundRect(s.x - 3.5, y - 18, 7, 32, 3.5); g.fill();
      g.fillStyle = '#ff9a2a'; g.fillRect(s.x - 2, y + 12, 4, 8);
    }
    g.restore();
  }

  private drawPlayer(g: CanvasRenderingContext2D) {
    const p = this.plane;
    const blink = p.inv > 0 && Math.floor(this.time * 16) % 2 === 0;
    const thrust = this.speed / SPEED_FAST;
    const yaw = p.bank * SHIP_YAW;
    // esteira em V atras do navio e onda de proa
    if (this.speed > 5) {
      g.save(); g.translate(p.x, PLANE_Y); g.rotate(yaw);
      const len = 90 + thrust * 170, spread = 0.32 + thrust * 0.1;
      g.lineCap = 'round';
      for (const [w, a] of [[16, 0.18], [7, 0.45]] as [number, number][]) {
        g.strokeStyle = `rgba(235,248,255,${a})`; g.lineWidth = w;
        g.beginPath();
        g.moveTo(-18, 50); g.quadraticCurveTo(-22 - len * spread * 0.4, 50 + len * 0.5, -len * spread, 50 + len);
        g.moveTo(18, 50); g.quadraticCurveTo(22 + len * spread * 0.4, 50 + len * 0.5, len * spread, 50 + len);
        g.stroke();
      }
      const gw = g.createLinearGradient(0, 60, 0, 60 + len);
      gw.addColorStop(0, 'rgba(240,250,255,0.55)'); gw.addColorStop(1, 'rgba(240,250,255,0)');
      g.fillStyle = gw; g.beginPath(); g.moveTo(-16, 60); g.lineTo(16, 60); g.lineTo(24, 60 + len); g.lineTo(-24, 60 + len); g.fill();
      g.strokeStyle = `rgba(255,255,255,${0.35 + thrust * 0.35})`; g.lineWidth = 5;
      g.beginPath(); g.moveTo(-27, -40); g.quadraticCurveTo(-10, -82, 0, -84); g.quadraticCurveTo(10, -82, 27, -40); g.stroke();
      g.restore();
    }
    if (!blink) drawShip(g, p.x, PLANE_Y, p.bank, 'normal', 1, this.time);
    if (p.shield) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 + 0.15 * Math.sin(this.time * 6);
      g.drawImage(SP.glowBlue, p.x - 80, PLANE_Y - 110, 160, 220);
      g.strokeStyle = '#9ae0ff'; g.lineWidth = 3; g.globalAlpha = 0.7;
      g.beginPath(); g.ellipse(p.x, PLANE_Y - 6, 58, 96, yaw, 0, TAU); g.stroke();
      g.restore();
    }
    if (this.state === 'ready' && !this.demo) {
      const a = 0.6 + 0.4 * Math.sin(this.time * 6);
      g.save(); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3; g.setLineDash([10, 8]);
      g.beginPath(); g.ellipse(p.x, PLANE_Y - 6, 68, 104, 0, 0, TAU); g.stroke(); g.restore();
    }
  }

  private drawClouds(g: CanvasRenderingContext2D) {
    const par = 1.35;
    for (const c of this.clouds) {
      let y = H - (c.wy - this.cy * par);
      if (y > H + 420) { c.wy = this.cy * par + H + 300 + rnd(0, 1400); c.x = rnd(-100, W + 100); c.v = Math.floor(rnd(0, 3)); c.s = rnd(0.8, 1.5); y = H - (c.wy - this.cy * par); }
      const img = SP.clouds[c.v], sh = SP.cloudShadows[c.v];
      const w = img.width * c.s, h = img.height * c.s;
      g.globalAlpha = 0.16; g.drawImage(sh, c.x - w / 2 + 160, y - h / 2 + 240, w, h);
      g.globalAlpha = 0.42; g.drawImage(img, c.x - w / 2, y - h / 2, w, h);
      g.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------- HUD
  hi = 0;
  drawHUD(g: CanvasRenderingContext2D) {
    const y0 = H - HUD_H;
    const gr = g.createLinearGradient(0, y0 - 30, 0, H);
    gr.addColorStop(0, 'rgba(6,10,18,0)'); gr.addColorStop(0.25, 'rgba(6,10,18,0.82)'); gr.addColorStop(1, 'rgba(6,10,18,0.94)');
    g.fillStyle = gr; g.fillRect(0, y0 - 30, W, HUD_H + 30);
    g.fillStyle = 'rgba(120,200,255,0.35)'; g.fillRect(0, y0, W, 2);
    g.textBaseline = 'alphabetic';
    // pontos
    g.textAlign = 'left';
    g.fillStyle = '#8fa8c0'; g.font = `600 18px ${FONT}`; g.fillText('PONTOS', 60, y0 + 34);
    g.fillStyle = '#ffffff'; g.font = `48px ${FONT_DISPLAY}`; g.fillText(String(this.score).padStart(6, '0'), 60, y0 + 86);
    g.fillStyle = '#8fa8c0'; g.font = `600 18px ${FONT}`; g.fillText('RECORDE', 330, y0 + 34);
    g.fillStyle = '#ffd24a'; g.font = `30px ${FONT_DISPLAY}`; g.fillText(String(Math.max(this.hi, this.score)).padStart(6, '0'), 330, y0 + 78);
    // combustivel
    const fw = 600, fx = W / 2 - fw / 2, fy = y0 + 48, fh = 34;
    const low = this.fuel < 0.25;
    const blink = low && Math.floor(this.time * 4) % 2 === 0;
    g.textAlign = 'center';
    g.fillStyle = low ? (blink ? '#ff5a4a' : '#ffb0a0') : '#8fa8c0'; g.font = `600 18px ${FONT}`;
    g.fillText(low ? 'COMBUSTÍVEL BAIXO!' : this.refueling ? 'REABASTECENDO…' : 'COMBUSTÍVEL', W / 2, y0 + 34);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(fx - 4, fy - 4, fw + 8, fh + 8, 10); g.fill();
    const hue = clamp(this.fuel, 0, 1) * 120;
    const fg = g.createLinearGradient(0, fy, 0, fy + fh);
    fg.addColorStop(0, `hsl(${hue},90%,62%)`); fg.addColorStop(1, `hsl(${hue},85%,38%)`);
    g.fillStyle = fg; g.beginPath(); g.roundRect(fx, fy, Math.max(0, fw * this.fuel), fh, 7); g.fill();
    if (this.refueling) { g.fillStyle = `rgba(255,255,255,${0.2 + 0.2 * Math.sin(this.time * 18)})`; g.beginPath(); g.roundRect(fx, fy, fw * this.fuel, fh, 7); g.fill(); }
    g.strokeStyle = blink ? '#ff5a4a' : 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.beginPath(); g.roundRect(fx, fy, fw, fh, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 1; i < 4; i++) g.fillRect(fx + (fw * i) / 4 - 1, fy + (i === 2 ? 0 : 8), 2, i === 2 ? fh : fh - 16);
    g.font = `22px ${FONT_DISPLAY}`; g.fillStyle = '#ffffff';
    g.fillText('E', fx - 26, fy + 26); g.fillText('F', fx + fw + 26, fy + 26);
    // direita
    g.textAlign = 'right';
    g.fillStyle = '#8fa8c0'; g.font = `600 18px ${FONT}`; g.fillText('PONTES', W - 420, y0 + 34);
    g.fillStyle = '#ffffff'; g.font = `40px ${FONT_DISPLAY}`; g.fillText(String(this.bridges), W - 420, y0 + 84);
    g.fillStyle = '#8fa8c0'; g.font = `600 18px ${FONT}`; g.fillText('NAVIOS', W - 60, y0 + 34);
    const reserve = Math.max(0, this.lives - (this.state === 'over' ? 0 : 1));
    for (let i = 0; i < Math.min(reserve, 5); i++) drawShip(g, W - 80 - i * 50, y0 + 72, 0, 'normal', 0.42);
    if (reserve > 5) { g.fillStyle = '#fff'; g.font = `24px ${FONT_DISPLAY}`; g.fillText(`+${reserve - 5}`, W - 330, y0 + 80); }
    // power-ups ativos (acima do painel)
    g.textAlign = 'left';
    let px = 60;
    const chip = (text: string, col: string) => {
      g.font = `700 20px ${FONT}`;
      const w = g.measureText(text).width + 28;
      g.fillStyle = 'rgba(6,10,18,0.75)'; g.beginPath(); g.roundRect(px, y0 - 50, w, 34, 17); g.fill();
      g.strokeStyle = col; g.lineWidth = 2; g.stroke();
      g.fillStyle = col; g.fillText(text, px + 14, y0 - 26);
      px += w + 12;
    };
    if (this.plane.twin > 0) chip(`TIRO DUPLO ${Math.ceil(this.plane.twin)}s`, '#ffd24a');
    if (this.plane.shield) chip('ESCUDO', '#6ad0ff');
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.font = `600 16px ${FONT}`; if (this.mode !== 'arcade') g.fillText(this.rules.label, 560, y0 + 34);

    // banner de setor
    if (this.banner) {
      const t = this.banner.t;
      const a = t < 0.3 ? t / 0.3 : t > 2.8 ? Math.max(0, 1 - (t - 2.8) / 0.6) : 1;
      const off = (1 - Math.min(1, t / 0.3)) * -40;
      g.save(); g.globalAlpha = a; g.textAlign = 'center';
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 150 + off, W, 140);
      g.fillStyle = '#ffd24a'; g.font = `600 26px ${FONT}`; g.fillText(this.banner.title, W / 2, 200 + off);
      g.fillStyle = '#ffffff'; g.font = `64px ${FONT_DISPLAY}`; g.fillText(this.banner.sub, W / 2, 268 + off);
      g.restore();
    }
    if (this.state === 'ready') {
      g.save(); g.textAlign = 'center';
      g.globalAlpha = 0.75 + 0.25 * Math.sin(this.time * 5);
      g.font = `40px ${FONT_DISPLAY}`; g.lineWidth = 8; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineJoin = 'round';
      g.strokeText('PRONTO!', W / 2, PLANE_Y - 140); g.fillStyle = '#ffffff'; g.fillText('PRONTO!', W / 2, PLANE_Y - 140);
      g.font = `600 22px ${FONT}`; g.lineWidth = 6;
      const msg = 'Mova ou atire para decolar';
      g.strokeText(msg, W / 2, PLANE_Y - 104); g.fillStyle = '#d8e8ff'; g.fillText(msg, W / 2, PLANE_Y - 104);
      g.restore();
    }
  }
}
