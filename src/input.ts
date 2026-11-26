import { W, H } from './config';

export type Action = 'left' | 'right' | 'up' | 'down' | 'fire' | 'pause' | 'confirm' | 'back';

const KEYS: Record<string, Action[]> = {
  ArrowLeft: ['left'], KeyA: ['left'], ArrowRight: ['right'], KeyD: ['right'],
  ArrowUp: ['up'], KeyW: ['up'], ArrowDown: ['down'], KeyS: ['down'],
  Space: ['fire', 'confirm'], KeyZ: ['fire'], KeyJ: ['fire'], KeyX: ['fire'], ControlLeft: ['fire'], ControlRight: ['fire'],
  Enter: ['confirm', 'pause'], NumpadEnter: ['confirm', 'pause'],
  Escape: ['pause', 'back'], KeyP: ['pause'], Backspace: ['back'],
};

class Input {
  private keys = new Set<string>();
  private cur = new Set<Action>();
  private prev = new Set<Action>();
  private padPrev = new Set<number>();
  private keyLatch = false;
  private clickLatch = false;
  ax = 0;
  ay = 0;
  /** houve alguma tecla/botao novo neste passo */
  any = false;
  mouse = { x: -1, y: -1, moved: false, click: false };
  onGesture: (() => void) | null = null;

  constructor() {
    addEventListener('keydown', (e) => {
      if (KEYS[e.code]) e.preventDefault();
      if (!e.repeat) this.keyLatch = true;
      this.keys.add(e.code);
      this.onGesture?.();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  bindCanvas(c: HTMLCanvasElement) {
    const conv = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * W;
      this.mouse.y = ((e.clientY - r.top) / r.height) * H;
    };
    c.addEventListener('pointermove', (e) => { conv(e); this.mouse.moved = true; });
    c.addEventListener('pointerdown', (e) => { conv(e); this.clickLatch = true; this.onGesture?.(); });
  }

  poll() {
    this.prev = this.cur;
    this.cur = new Set();
    for (const k of this.keys) for (const a of KEYS[k] ?? []) this.cur.add(a);
    let gx = 0, gy = 0, padNew = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const now = new Set<number>();
    for (const p of pads) {
      if (!p) continue;
      const b = (i: number) => !!p.buttons[i]?.pressed;
      p.buttons.forEach((bt, i) => { if (bt.pressed) { now.add(i); if (!this.padPrev.has(i)) padNew = true; } });
      if (b(0)) { this.cur.add('fire'); this.cur.add('confirm'); }
      if (b(2) || b(5) || b(7)) this.cur.add('fire');
      if (b(1) || b(8)) this.cur.add('back');
      if (b(9)) this.cur.add('pause');
      if (b(12)) this.cur.add('up');
      if (b(13)) this.cur.add('down');
      if (b(14)) this.cur.add('left');
      if (b(15)) this.cur.add('right');
      const x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
      if (Math.abs(x) > 0.22) gx = x;
      if (Math.abs(y) > 0.22) gy = y;
    }
    this.padPrev = now;
    if (padNew) this.onGesture?.();
    if (gx < -0.5) this.cur.add('left');
    if (gx > 0.5) this.cur.add('right');
    if (gy < -0.5) this.cur.add('up');
    if (gy > 0.5) this.cur.add('down');
    const kx = (this.cur.has('right') ? 1 : 0) - (this.cur.has('left') ? 1 : 0);
    const ky = (this.cur.has('down') ? 1 : 0) - (this.cur.has('up') ? 1 : 0);
    this.ax = gx !== 0 ? gx : kx;
    this.ay = gy !== 0 ? gy : ky;
    this.mouse.click = this.clickLatch;
    this.clickLatch = false;
    let edge = false;
    for (const a of this.cur) if (!this.prev.has(a)) edge = true;
    this.any = this.keyLatch || this.mouse.click || edge || padNew;
    this.keyLatch = false;
  }

  held(a: Action) { return this.cur.has(a); }
  pressed(a: Action) { return this.cur.has(a) && !this.prev.has(a); }
}

export const input = new Input();
