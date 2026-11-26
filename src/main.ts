import { W, H, STEP, BOT, params } from './config';
import { input } from './input';
import { audio } from './audio';
import { App, TitleScene, PlayScene } from './ui';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = W; canvas.height = H;
const g = canvas.getContext('2d', { alpha: false })!;

function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${Math.floor(W * s)}px`;
  canvas.style.height = `${Math.floor(H * s)}px`;
}
addEventListener('resize', fit);
fit();

input.bindCanvas(canvas);
input.onGesture = () => audio.init();

const app = new App();
const scene = params.get('scene');
if (BOT || scene === 'game') app.set(new PlayScene(app, params.get('mode') === 'classic' ? 'classic' : 'arcade'));
else app.set(new TitleScene(app));
(window as unknown as { __app: App }).__app = app;

const FF = BOT ? 8 : 1;
let acc = 0, last = performance.now();
function frame(t: number) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  acc += dt * FF;
  let n = 0;
  while (acc >= STEP && n < 10 * FF) { input.poll(); app.update(STEP); acc -= STEP; n++; }
  if (n >= 10 * FF) acc = 0;
  app.render(g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
