import { describe, it, expect } from 'vitest';
import { MISHAP_ANIMS } from '../../shared/constants';
import { mishapPose, NEUTRAL, type Pose } from '../../client/ui/mishapLogic';

const TAU = Math.PI * 2;
const turn = (r: number) => { const m = ((r % TAU) + TAU) % TAU; return Math.min(m, TAU - m); };
const isNeutral = (p: Pose) =>
  Math.abs(p.dx) < 1e-6 && Math.abs(p.dy) < 1e-6 && turn(p.rot) < 1e-6 && p.sx === 1 && p.sy === 1 && p.alpha === 1 && p.gray === false;
const sample = (anim: (typeof MISHAP_ANIMS)[number], n = 200) => Array.from({ length: n + 1 }, (_, i) => mishapPose(anim, i / n));

describe('mishapPose', () => {
  it('toda animação começa e termina na pose neutra', () => {
    for (const a of MISHAP_ANIMS) {
      expect(isNeutral(mishapPose(a, 0))).toBe(true);
      expect(isNeutral(mishapPose(a, 1))).toBe(true);
    }
    expect(NEUTRAL).toEqual({ dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, alpha: 1, gray: false });
  });
  it('t fora de 0..1 é preso e NaN vira neutro', () => {
    for (const a of MISHAP_ANIMS) {
      expect(mishapPose(a, -3)).toEqual(mishapPose(a, 0));
      expect(mishapPose(a, 7)).toEqual(mishapPose(a, 1));
      expect(isNeutral(mishapPose(a, NaN))).toBe(true);
    }
  });
  it('nenhuma animação produz NaN ou infinito, e escala/alpha ficam em faixa visível', () => {
    for (const a of MISHAP_ANIMS) for (const p of sample(a)) {
      for (const v of [p.dx, p.dy, p.rot, p.sx, p.sy, p.alpha]) expect(Number.isFinite(v)).toBe(true);
      expect(p.sx).toBeGreaterThan(0); expect(p.sy).toBeGreaterThan(0);
      expect(p.alpha).toBeGreaterThanOrEqual(0); expect(p.alpha).toBeLessThanOrEqual(1);
    }
  });
  it('fly: sobe sem parar até o meio, some lá em cima e volta', () => {
    const ps = sample('fly');
    for (let i = 1; i <= 100; i++) expect(ps[i].dy).toBeLessThanOrEqual(ps[i - 1].dy);
    expect(ps[100].dy).toBeLessThan(-100);
    expect(ps[100].alpha).toBe(0);
    expect(ps[10].alpha).toBe(1);
  });
  it('faint: deita perto de 90° no meio e levanta', () => {
    const mid = mishapPose('faint', 0.5);
    expect(Math.abs(mid.rot)).toBeGreaterThan(Math.PI / 2 - 0.1);
    expect(Math.abs(mid.rot)).toBeLessThan(Math.PI / 2 + 0.1);
  });
  it('shrink: fica pequeno no meio', () => {
    const mid = mishapPose('shrink', 0.5);
    expect(mid.sx).toBeLessThan(0.6); expect(mid.sy).toBeLessThan(0.6);
  });
  it('grey: cinza no meio', () => expect(mishapPose('grey', 0.5).gray).toBe(true));
  it('vibrate: treme para os dois lados', () => {
    const xs = sample('vibrate').map((p) => p.dx);
    expect(Math.max(...xs)).toBeGreaterThan(1); expect(Math.min(...xs)).toBeLessThan(-1);
  });
  it('spin: dá pelo menos uma volta inteira', () => {
    const ps = sample('spin');
    expect(Math.max(...ps.map((p) => Math.abs(p.rot)))).toBeGreaterThan(TAU);
  });
});
