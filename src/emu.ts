/**
 * Pagina do emulador (Modo Classico -> Original 1982).
 * Usa EmulatorJS (nucleo Stella, Atari 2600) carregado do CDN oficial.
 * A ROM vem do proprio jogador (arquivo local) e fica so no IndexedDB deste navegador.
 */
const CDN = 'https://cdn.emulatorjs.org/stable/data/';
const DB_NAME = 'correnteza-emu';
const STORE = 'rom';
const SIZES = [2048, 4096, 8192, 12288, 16384, 32768, 65536];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const msg = (t: string) => { $('msg').textContent = t; };

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function saveRom(name: string, data: ArrayBuffer) {
  try { const d = await db(); d.transaction(STORE, 'readwrite').objectStore(STORE).put({ name, data }, 'rom'); } catch { /* armazenamento indisponivel */ }
}
async function loadRom(): Promise<{ name: string; data: ArrayBuffer } | null> {
  try {
    const d = await db();
    return await new Promise((res) => {
      const r = d.transaction(STORE).objectStore(STORE).get('rom');
      r.onsuccess = () => res(r.result ?? null);
      r.onerror = () => res(null);
    });
  } catch { return null; }
}
async function forgetRom() { try { const d = await db(); d.transaction(STORE, 'readwrite').objectStore(STORE).delete('rom'); } catch { /* */ } }

/**
 * Dumps de cartuchos de 4 KB as vezes vem espelhados (o mesmo banco repetido 2x/4x).
 * Nesse caso entregamos so um banco, para o emulador detectar o tipo de cartucho corretamente.
 */
function unmirror(data: ArrayBuffer): ArrayBuffer {
  const n = data.byteLength;
  for (const bank of [2048, 4096]) {
    if (n <= bank || n % bank) continue;
    const u = new Uint8Array(data);
    let same = true;
    for (let i = bank; i < n && same; i++) if (u[i] !== u[i % bank]) same = false;
    if (same) return data.slice(0, bank);
  }
  return data;
}

let started = false;
function start(name: string, raw: ArrayBuffer) {
  if (started) return;
  started = true;
  const data = name.toLowerCase().endsWith('.zip') ? raw : unmirror(raw);
  $('picker').style.display = 'none';
  $('wrap').style.display = 'block';
  const q = new URLSearchParams(location.search);
  const w = window as unknown as Record<string, unknown>;
  w.EJS_player = '#game';
  w.EJS_core = q.get('core') || 'atari2600';
  w.EJS_gameName = name.replace(/\.[^.]+$/, '');
  w.EJS_gameUrl = URL.createObjectURL(new Blob([data]));
  w.EJS_pathtodata = CDN;
  w.EJS_startOnLoaded = true;
  w.EJS_color = '#2a9ee8';
  w.EJS_backgroundColor = '#04080f';
  if (q.has('nogl2')) w.EJS_defaultOptions = { webgl2Enabled: 'disabled' };
  const s = document.createElement('script');
  s.src = CDN + 'loader.js';
  s.onerror = () => {
    msg('Não foi possível carregar o emulador (sem acesso ao CDN do EmulatorJS).');
    $('picker').style.display = 'block'; $('wrap').style.display = 'none'; started = false;
  };
  document.body.appendChild(s);
}

async function useFile(f: File) {
  const data = await f.arrayBuffer();
  const zip = f.name.toLowerCase().endsWith('.zip');
  if (!zip && !SIZES.includes(data.byteLength)) {
    msg(`Este arquivo não parece ser uma ROM de Atari 2600 (tamanho ${data.byteLength} bytes).`);
    return;
  }
  await saveRom(f.name, data);
  start(f.name, data);
}

const input = $<HTMLInputElement>('file');
input.addEventListener('change', () => { const f = input.files?.[0]; if (f) void useFile(f); });
const drop = $('drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault(); drop.classList.remove('over');
  const f = e.dataTransfer?.files?.[0];
  if (f) void useFile(f);
});

void (async () => {
  // teste local: emulador.html?rom=<url> (apenas em desenvolvimento)
  const q = new URLSearchParams(location.search).get('rom');
  if (q && import.meta.env.DEV) {
    const r = await fetch(q);
    if (r.ok) { start(decodeURIComponent(q.split('/').pop() ?? 'rom.a26'), await r.arrayBuffer()); return; }
  }
  const saved = await loadRom();
  if (saved) {
    $('saved').style.display = 'flex';
    $('savedName').textContent = saved.name;
    $('play').addEventListener('click', () => start(saved.name, saved.data));
    $('forget').addEventListener('click', async () => { await forgetRom(); $('saved').style.display = 'none'; msg('ROM removida deste navegador.'); });
  }
})();
