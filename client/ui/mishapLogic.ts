import type { MishapAnim } from '../../shared/constants';

/** Pose do "ator" numa surpresa: deslocamento em px, giro em radianos, escala, transparência e tom cinza. */
export interface Pose { dx: number; dy: number; rot: number; sx: number; sy: number; alpha: number; gray: boolean }
export const NEUTRAL: Pose = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1, gray: false };

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const smooth = (a: number, b: number, t: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
/** 0 nas pontas, 1 no miolo: é o que garante começar e terminar na pose neutra. */
const bump = (t: number) => smooth(0, 0.12, t) - smooth(0.88, 1, t);

/** t: 0 a 1 ao longo da surpresa. Sempre começa e termina em NEUTRAL (giros completos contam: múltiplos de 2π). */
export function mishapPose(anim: MishapAnim, t0: number): Pose {
  const t = clamp01(t0);
  const w = bump(t);
  const p: Pose = { ...NEUTRAL };
  switch (anim) {
    case 'fly': {
      const u = Math.sin(Math.PI * t);
      p.dy = -300 * u; p.rot = 4 * Math.PI * u; p.alpha = clamp01((0.95 - u) / 0.25);
      break;
    }
    case 'faint': p.rot = (Math.PI / 2) * w; p.dy = 6 * w; break;
    case 'progress': p.dx = 2 * Math.sin(t * 40) * w; break;
    case 'grey': p.gray = t > 0.04 && t < 0.96; p.alpha = 1 - 0.4 * w * (0.5 + 0.5 * Math.sin(t * 50)); break;
    case 'spin': p.rot = 4 * Math.PI * t; p.dx = 18 * Math.sin(2 * Math.PI * t); p.dy = -10 * Math.sin(Math.PI * t); break;
    case 'vibrate': p.dx = 3 * Math.sin(t * 160) * w; p.dy = 1.5 * Math.cos(t * 130) * w; break;
    case 'shrink': p.sx = p.sy = 1 - 0.7 * w; break;
    case 'mute': p.dy = -3 * Math.abs(Math.sin(t * 30)) * w; p.sx = 1 + 0.06 * Math.sin(t * 60) * w; break;
    case 'look': p.dx = 5 * Math.sin(t * 14) * w; p.rot = 0.15 * Math.sin(t * 14) * w; break;
  }
  return p;
}
