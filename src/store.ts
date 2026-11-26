import type { Mode } from './config';

export interface Settings { music: number; sfx: number; gameMusic: boolean; shake: boolean }
const KEY = 'correnteza.settings';
const DEF: Settings = { music: 7, sfx: 8, gameMusic: true, shake: true };

function load(): Settings {
  try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...DEF }; }
}
export const settings: Settings = load();
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* sem armazenamento */ } }

export function getHi(mode: Mode): number {
  try { return parseInt(localStorage.getItem('correnteza.hi.' + mode) ?? '0', 10) || 0; } catch { return 0; }
}
export function setHi(mode: Mode, v: number) { try { localStorage.setItem('correnteza.hi.' + mode, String(v)); } catch { /* */ } }
