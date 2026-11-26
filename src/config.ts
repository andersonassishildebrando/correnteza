export const W = 1920;
export const H = 1080;
export const STEP = 1 / 60;
/** altura (px de mundo) de cada linha do rio */
export const ROW = 16;
/** posicao vertical do aviao na tela */
export const PLANE_Y = 790;
export const HUD_H = 112;
export const SPEED_NORMAL = 330;
export const SPEED_FAST = 590;
export const SPEED_SLOW = 170;
export const MAX_VX = 640;
export const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Segoe UI Black", Impact, sans-serif';

export type Mode = 'arcade' | 'classic';
export interface Rules {
  label: string; lives: number; drain: number; maxShots: number; cooldown: number;
  guided: boolean; powerups: boolean; density: number; continues: boolean; inv: number;
}
export const RULES: Record<Mode, Rules> = {
  arcade: { label: 'ARCADE', lives: 4, drain: 1 / 36, maxShots: 4, cooldown: 0.12, guided: false, powerups: true, density: 1, continues: true, inv: 1.6 },
  classic: { label: 'CLÁSSICO HD', lives: 3, drain: 1 / 27, maxShots: 1, cooldown: 0, guided: true, powerups: false, density: 1.2, continues: false, inv: 0 },
};

export const params = new URLSearchParams(location.search);
/** ?bot = piloto automatico + avanco rapido (teste) */
export const BOT = params.has('bot');
