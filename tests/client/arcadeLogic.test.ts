import { describe, expect, it } from 'vitest';
import { arcadeShouldEnd, createArcade, stepArcade, type ArcadeRun } from '../../client/ui/arcadeLogic';
import { arcadeMaxScore } from '../../shared/arcade';
import { ARCADE_FIRST_GAP_MS, ARCADE_INBOX_MAX, ARCADE_MS, ARCADE_RE_EVERY, ARCADE_RE_VALUE } from '../../shared/constants';

const HALF = () => 0.5;
/** Joga perfeito: a lixeira vai até o e-mail mais baixo. */
const perfect = (run: ArcadeRun) => {
  const low = [...run.mails].sort((a, b) => b.y - a.y)[0];
  return low ? low.x : 0.5;
};
function play(run: ArcadeRun, ms: number, bin: (r: ArcadeRun) => number, each?: (r: ArcadeRun) => void) {
  for (let t = 0; t < ms && !run.over; t += 16) { stepArcade(run, 16, bin(run)); each?.(run); }
}

describe('fliperama: caixa de entrada', () => {
  it('nada cai antes do primeiro intervalo; depois cai um e-mail', () => {
    const r = createArcade(HALF);
    stepArcade(r, ARCADE_FIRST_GAP_MS - 1, 0.5);
    expect(r.mails).toHaveLength(0);
    stepArcade(r, 1, 0.5);
    expect(r.mails).toHaveLength(1);
  });
  it('e-mail na lixeira soma 1 e some; no chão enche a caixa', () => {
    const r = createArcade(HALF);
    play(r, ARCADE_FIRST_GAP_MS + 5000, () => 0.5);
    expect(r.score).toBeGreaterThanOrEqual(1);
    expect(r.inbox).toBe(0);
    const m = createArcade(HALF);
    play(m, ARCADE_FIRST_GAP_MS + 5000, () => 0.05);
    expect(m.score).toBe(0);
    expect(m.inbox).toBeGreaterThanOrEqual(1);
  });
  it('depois de 10 apagados chega um Re: Re: Fwd: que vale 3', () => {
    const r = createArcade(Math.random);
    let sawRe = false, before = 0;
    play(r, 40000, perfect, (x) => { if (x.mails.some((m) => m.re)) sawRe = true; });
    expect(sawRe).toBe(true);
    expect(r.normals).toBeGreaterThanOrEqual(ARCADE_RE_EVERY);
    before = r.normals;
    expect(r.score).toBe(before + ARCADE_RE_VALUE * r.res);
  });
  it('caixa cheia termina a partida', () => {
    const r = createArcade(Math.random);
    play(r, ARCADE_MS, () => -1);
    expect(r.over).toBe(true);
    expect(r.inbox).toBeGreaterThanOrEqual(ARCADE_INBOX_MAX);
    expect(r.elapsedMs).toBeLessThan(ARCADE_MS);
  });
  it('tempo esgotado termina; a pontuação nunca passa do teto do servidor', () => {
    const r = createArcade(Math.random);
    play(r, ARCADE_MS + 1000, perfect, (x) => expect(x.score).toBeLessThanOrEqual(arcadeMaxScore(x.elapsedMs)));
    expect(r.over).toBe(true);
    expect(r.elapsedMs).toBeGreaterThanOrEqual(ARCADE_MS);
  });
});

describe('fim pelo relógio do servidor', () => {
  it('termina quando o relógio do servidor chega ao fim, mesmo com a simulação atrasada (aba parada, máquina lenta)', () => {
    const run = createArcade(() => 0.5);
    stepArcade(run, 20000, 0.5);
    expect(arcadeShouldEnd(run, 30000)).toBe(false);
    expect(arcadeShouldEnd(run, ARCADE_MS)).toBe(true);
    // a pontuação mandada nunca passa do teto do tempo do servidor
    expect(run.score).toBeLessThanOrEqual(arcadeMaxScore(ARCADE_MS));
  });
  it('termina quando a simulação acaba (caixa cheia ou tempo)', () => {
    const run = createArcade(() => 0.5);
    run.over = true;
    expect(arcadeShouldEnd(run, 0)).toBe(true);
  });
});
