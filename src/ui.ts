import { W, H, FONT, FONT_DISPLAY, Mode, RULES, BOT, params } from './config';
import { World } from './game';
import { input } from './input';
import { audio } from './audio';
import { settings, saveSettings, getHi, setHi } from './store';

export interface Scene { update(dt: number): void; render(g: CanvasRenderingContext2D): void; enter?(): void }

export class App {
  scene!: Scene;
  demo = new World('arcade', { demo: true, seed: Math.floor(Math.random() * 1e6) });
  private fade = 1;
  private dir = -1;
  private pending: (() => Scene) | null = null;

  go(fn: () => Scene) {
    if (this.pending) return;
    this.pending = fn; this.dir = 1;
  }
  set(s: Scene) { this.scene = s; s.enter?.(); }
  update(dt: number) {
    if (this.dir > 0) {
      this.fade += dt / 0.3;
      if (this.fade >= 1) { this.fade = 1; const f = this.pending!; this.pending = null; this.set(f()); this.dir = -1; }
      return;
    }
    if (this.dir < 0) { this.fade -= dt / 0.35; if (this.fade <= 0) { this.fade = 0; this.dir = 0; } }
    this.scene.update(dt);
  }
  render(g: CanvasRenderingContext2D) {
    this.scene.render(g);
    if (this.fade > 0) { g.fillStyle = `rgba(4,6,12,${this.fade})`; g.fillRect(0, 0, W, H); }
  }
}

// ------------------------------------------------------------------ menu generico
interface Item { label: string | (() => string); desc?: string; act?: () => void; adj?: (d: number) => void }
class Menu {
  idx = 0;
  private rects: { x: number; y: number; w: number; h: number }[] = [];
  constructor(public items: Item[], public x: number, public y: number, public w = 620, public gap = 70, public center = false) {}
  update() {
    const n = this.items.length;
    if (input.pressed('up')) { this.idx = (this.idx - 1 + n) % n; audio.sfx('move'); }
    if (input.pressed('down')) { this.idx = (this.idx + 1) % n; audio.sfx('move'); }
    const it = this.items[this.idx];
    if (it.adj) {
      if (input.pressed('left')) { it.adj(-1); audio.sfx('move'); }
      if (input.pressed('right')) { it.adj(1); audio.sfx('move'); }
    }
    const m = input.mouse;
    let clicked = -1;
    this.rects.forEach((r, i) => {
      const inside = m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
      if (inside && m.moved && this.idx !== i) { this.idx = i; audio.sfx('move'); }
      if (inside && m.click) clicked = i;
    });
    m.moved = false;
    if (clicked >= 0) {
      this.idx = clicked;
      const c = this.items[clicked];
      if (c.adj) c.adj(m.x > this.rects[clicked].x + this.rects[clicked].w / 2 ? 1 : -1);
      else c.act?.();
      audio.sfx('select');
      return;
    }
    if ((input.pressed('confirm') || input.pressed('fire')) && it.act) { audio.sfx('select'); it.act(); }
  }
  draw(g: CanvasRenderingContext2D, t: number) {
    this.rects = [];
    this.items.forEach((it, i) => {
      const y = this.y + i * this.gap;
      const x = this.center ? this.x - this.w / 2 : this.x;
      const sel = i === this.idx;
      this.rects.push({ x, y: y - 44, w: this.w, h: 60 });
      if (sel) {
        const gr = g.createLinearGradient(x, 0, x + this.w, 0);
        gr.addColorStop(0, 'rgba(60,170,255,0.55)'); gr.addColorStop(1, 'rgba(60,170,255,0)');
        g.fillStyle = gr; g.fillRect(x, y - 44, this.w, 60);
        g.fillStyle = '#ffd24a'; g.fillRect(x, y - 44, 6, 60);
      }
      const label = typeof it.label === 'function' ? it.label() : it.label;
      g.textAlign = this.center ? 'center' : 'left';
      g.font = `${sel ? 38 : 34}px ${FONT_DISPLAY}`;
      g.fillStyle = sel ? '#ffffff' : 'rgba(220,232,245,0.72)';
      const tx = this.center ? this.x : x + 30 + (sel ? 8 + Math.sin(t * 6) * 3 : 0);
      g.fillText(label, tx, y);
    });
  }
  get desc() { return this.items[this.idx]?.desc ?? ''; }
}

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y); y += lh; line = w; } else line = test;
  }
  if (line) g.fillText(line, x, y);
}

let logoCanvas: HTMLCanvasElement | null = null;
function drawLogo(g: CanvasRenderingContext2D, x: number, y: number, t: number, size = 150) {
  if (!logoCanvas) { logoCanvas = document.createElement('canvas'); logoCanvas.width = 1200; logoCanvas.height = size + 120; }
  const c = logoCanvas, l = c.getContext('2d')!;
  const ox = 40, oy = size + 50;
  l.clearRect(0, 0, c.width, c.height);
  l.textAlign = 'left';
  l.font = `${size}px ${FONT_DISPLAY}`;
  const text = 'CORRENTEZA';
  l.lineJoin = 'round';
  l.shadowColor = 'rgba(40,160,255,0.6)'; l.shadowBlur = 40;
  l.strokeStyle = '#04121e'; l.lineWidth = 18; l.strokeText(text, ox, oy);
  l.shadowBlur = 0;
  const gr = l.createLinearGradient(0, oy - size, 0, oy);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#9fe2ff'); gr.addColorStop(0.55, '#2a9ee8'); gr.addColorStop(1, '#0d4f8a');
  l.fillStyle = gr; l.fillText(text, ox, oy);
  // brilho deslizante (so sobre as letras)
  const w = l.measureText(text).width;
  const sx = ox + ((t * 0.35) % 1.6) * w * 1.2 - w * 0.2;
  l.globalCompositeOperation = 'source-atop';
  const sh = l.createLinearGradient(sx - 80, 0, sx + 80, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
  l.fillStyle = sh; l.fillRect(ox, oy - size, w, size + 10);
  l.globalCompositeOperation = 'source-over';
  g.drawImage(c, x - ox, y - oy);
}

// ------------------------------------------------------------------ titulo
type Page = 'main' | 'options' | 'controls';
export class TitleScene implements Scene {
  private page: Page = 'main';
  private t = 0;
  private menus: Record<Page, Menu>;
  constructor(private app: App) {
    const MX = 120, MY = 560;
    this.menus = {
      main: new Menu([
        { label: 'INICIAR', desc: 'Tiro rápido, power-ups (tiro duplo, escudo, combustível), pontes blindadas, torres de artilharia e continues.', act: () => this.start('arcade') },
        { label: 'OPÇÕES', desc: 'Volume da música e dos efeitos, música durante a partida, tremor de tela e tela cheia.', act: () => this.open('options') },
        { label: 'CONTROLES', desc: 'Teclado e controle (gamepad).', act: () => this.open('controls') },
      ], MX, MY),
      options: new Menu([
        { label: () => `MÚSICA   ◂ ${settings.music} ▸`, desc: 'Use ← → para ajustar.', adj: (d) => { settings.music = Math.max(0, Math.min(10, settings.music + d)); audio.applyVolumes(); saveSettings(); } },
        { label: () => `EFEITOS   ◂ ${settings.sfx} ▸`, desc: 'Use ← → para ajustar.', adj: (d) => { settings.sfx = Math.max(0, Math.min(10, settings.sfx + d)); audio.applyVolumes(); audio.sfx('shot'); saveSettings(); } },
        { label: () => `MÚSICA NA PARTIDA   ${settings.gameMusic ? 'SIM' : 'NÃO'}`, desc: 'Toca a trilha durante a partida (o cartucho original só tinha o ronco do motor).', act: () => { settings.gameMusic = !settings.gameMusic; saveSettings(); } },
        { label: () => `TREMOR DE TELA   ${settings.shake ? 'SIM' : 'NÃO'}`, desc: 'Sacudidas de câmera nas explosões.', act: () => { settings.shake = !settings.shake; saveSettings(); } },
        { label: 'TELA CHEIA', desc: 'Alterna tela cheia (F11 também funciona).', act: () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.(); } },
        { label: 'VOLTAR', act: () => this.open('main') },
      ], MX, MY - 60, 680, 64),
      controls: new Menu([{ label: 'VOLTAR', act: () => this.open('main') }], MX, 980),
    };
  }
  enter() { audio.playMusic('title'); }
  private open(p: Page) { this.page = p; this.menus[p].idx = 0; }
  private start(mode: Mode) { audio.playMusic(null); this.app.go(() => new PlayScene(this.app, mode)); }
  update(dt: number) {
    this.t += dt;
    this.app.demo.update(dt);
    if (input.pressed('back') && this.page !== 'main') { this.open('main'); audio.sfx('move'); return; }
    this.menus[this.page].update();
  }
  render(g: CanvasRenderingContext2D) {
    this.app.demo.render(g);
    const gr = g.createLinearGradient(0, 0, W * 0.75, 0);
    gr.addColorStop(0, 'rgba(4,10,20,0.88)'); gr.addColorStop(0.55, 'rgba(4,10,20,0.55)'); gr.addColorStop(1, 'rgba(4,10,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    drawLogo(g, 110, 250, this.t);
    g.textAlign = 'left';
    g.fillStyle = '#cfe6ff'; g.font = `600 30px ${FONT}`;
    g.fillText('Inspirado no clássico do Atari 2600 de 1982', 116, 312);
    g.fillStyle = 'rgba(255,210,74,0.9)'; g.font = `600 20px ${FONT}`;
    g.fillText(`RECORDE ${getHi('arcade')}`, 116, 360);
    const m = this.menus[this.page];
    if (this.page === 'options') { g.fillStyle = '#ffd24a'; g.font = `600 22px ${FONT}`; g.fillText('OPÇÕES', 120, 430); }
    if (this.page === 'controls') this.drawControls(g);
    m.draw(g, this.t);
    if (m.desc && this.page !== 'controls') {
      g.fillStyle = 'rgba(200,220,240,0.85)'; g.font = `500 22px ${FONT}`; g.textAlign = 'left';
      wrapText(g, m.desc, 124, this.page === 'options' ? 990 : 900, 760, 32);
    }
    g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,0.35)'; g.font = `500 16px ${FONT}`;
    g.fillText('↑↓ escolher · Enter/Espaço confirmar · Esc voltar', W - 40, H - 30);
  }
  private drawControls(g: CanvasRenderingContext2D) {
    const rows: [string, string, string][] = [
      ['Navegar', '← → / A D', 'Analógico / D-pad'],
      ['Acelerar', '↑ / W', 'Analógico para cima'],
      ['Frear', '↓ / S', 'Analógico para baixo'],
      ['Atirar', 'Espaço / Z / J / Ctrl', 'A / X / RB / RT'],
      ['Pausar', 'Esc / P / Enter', 'Start'],
    ];
    g.textAlign = 'left';
    g.fillStyle = '#ffd24a'; g.font = `600 22px ${FONT}`; g.fillText('CONTROLES', 120, 460);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = `600 18px ${FONT}`;
    g.fillText('AÇÃO', 120, 510); g.fillText('TECLADO', 360, 510); g.fillText('CONTROLE', 700, 510);
    rows.forEach(([a, k, p], i) => {
      const y = 560 + i * 56;
      g.fillStyle = '#ffffff'; g.font = `600 26px ${FONT}`; g.fillText(a, 120, y);
      g.fillStyle = '#9fe2ff'; g.fillText(k, 360, y);
      g.fillStyle = '#cfe6ff'; g.fillText(p, 700, y);
    });
    g.fillStyle = 'rgba(200,220,240,0.8)'; g.font = `500 20px ${FONT}`;
    wrapText(g, 'Voe sobre os postos de combustível para reabastecer (atirar neles dá pontos, mas destrói o posto). Destrua as pontes para avançar: cada ponte vira um ponto de reinício.', 124, 870, 820, 30);
  }
}

// ------------------------------------------------------------------ partida
export class PlayScene implements Scene {
  world: World;
  private paused = false;
  private pauseMenu: Menu;
  private overMenu: Menu | null = null;
  private overT = 0;
  private newRecord = false;
  private t = 0;
  private botT = 0;
  constructor(private app: App, public mode: Mode) {
    const sec = parseInt(params.get('sec') ?? '0', 10) || 0;
    this.world = this.mkWorld(sec);
    this.pauseMenu = new Menu([
      { label: 'CONTINUAR', act: () => { this.paused = false; } },
      { label: 'RECOMEÇAR', act: () => this.app.go(() => new PlayScene(this.app, this.mode)) },
      { label: 'MENU PRINCIPAL', act: () => this.app.go(() => new TitleScene(this.app)) },
    ], W / 2, 520, 560, 74, true);
  }
  private mkWorld(sec: number) {
    const w = new World(this.mode, { auto: BOT, startSection: sec });
    w.hi = getHi(this.mode);
    w.onOver = () => this.gameOver();
    return w;
  }
  enter() { audio.playMusic(settings.gameMusic ? 'game' : null); }
  private gameOver() {
    const w = this.world;
    this.newRecord = w.score > getHi(this.mode);
    if (this.newRecord) setHi(this.mode, w.score);
    audio.playMusic('gameover');
    audio.setEngine(false, 0);
    const items: Item[] = [];
    if (RULES[this.mode].continues) items.push({ label: 'CONTINUAR (zera os pontos)', act: () => { this.overMenu = null; w.hi = getHi(this.mode); w.continueGame(); audio.playMusic(settings.gameMusic ? 'game' : null); } });
    items.push({ label: 'JOGAR DE NOVO', act: () => this.app.go(() => new PlayScene(this.app, this.mode)) });
    items.push({ label: 'MENU PRINCIPAL', act: () => this.app.go(() => new TitleScene(this.app)) });
    this.overMenu = new Menu(items, W / 2, 640, 720, 74, true);
    this.overT = 0;
    if (BOT) console.log(`BOT gameover score=${w.score} pontes=${w.bridges}`);
  }
  update(dt: number) {
    this.t += dt;
    const w = this.world;
    if (BOT) {
      this.botT += dt;
      if (this.botT >= 10) { this.botT = 0; console.log(`BOT t=${this.t.toFixed(0)} score=${w.score} pontes=${w.bridges} vidas=${w.lives} comb=${w.fuel.toFixed(2)} estado=${w.state} cp=${w.checkpoint} ents=${w.ents.length}`); }
      if (this.overMenu) { this.overMenu = null; w.continueGame(); }
    }
    if (this.overMenu) {
      this.overT += dt;
      w.update(dt);
      if (this.overT > 1.0) this.overMenu.update();
      return;
    }
    if (this.paused) {
      if (input.pressed('pause') || input.pressed('back')) { this.paused = false; return; }
      this.pauseMenu.update();
      return;
    }
    if (input.pressed('pause') && w.state !== 'over') { this.paused = true; this.pauseMenu.idx = 0; audio.setEngine(false, 0); audio.sfx('select'); return; }
    w.update(dt);
  }
  render(g: CanvasRenderingContext2D) {
    this.world.render(g);
    if (this.paused) {
      g.fillStyle = 'rgba(4,8,16,0.7)'; g.fillRect(0, 0, W, H);
      g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = `96px ${FONT_DISPLAY}`; g.fillText('PAUSA', W / 2, 400);
      this.pauseMenu.draw(g, this.t);
    }
    if (this.overMenu) {
      const a = Math.min(1, this.overT / 0.6);
      g.fillStyle = `rgba(4,8,16,${0.75 * a})`; g.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = a; g.textAlign = 'center';
      g.fillStyle = '#ff6a4a'; g.font = `110px ${FONT_DISPLAY}`; g.fillText('NAVIO AFUNDADO', W / 2, 330);
      g.fillStyle = '#ffffff'; g.font = `600 34px ${FONT}`; g.fillText(`PONTOS  ${this.world.score}      PONTES  ${this.world.bridges}`, W / 2, 420);
      g.fillStyle = '#ffd24a'; g.font = `600 28px ${FONT}`;
      g.fillText(this.newRecord ? '★ NOVO RECORDE! ★' : `RECORDE  ${getHi(this.mode)}`, W / 2, 480);
      if (this.overT > 1.0) this.overMenu.draw(g, this.t);
      g.restore();
    }
  }
}
