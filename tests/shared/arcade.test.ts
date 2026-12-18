import { describe, expect, it } from 'vitest';
import { arcadeGapMs, arcadeMaxScore, arcadeSpawnCount } from '../../shared/arcade';
import { ARCADE_FIRST_GAP_MS, ARCADE_MIN_GAP_MS, ARCADE_MS, ARCADE_RE_VALUE } from '../../shared/constants';

describe('cadência do fliperama', () => {
  it('arcadeGapMs começa no primeiro intervalo e nunca passa do piso', () => {
    expect(arcadeGapMs(0)).toBe(ARCADE_FIRST_GAP_MS);
    expect(arcadeGapMs(1)).toBeLessThan(ARCADE_FIRST_GAP_MS);
    expect(arcadeGapMs(1000)).toBe(ARCADE_MIN_GAP_MS);
  });
  it('arcadeSpawnCount conta os e-mails que já caíram', () => {
    expect(arcadeSpawnCount(0)).toBe(0);
    expect(arcadeSpawnCount(ARCADE_FIRST_GAP_MS - 1)).toBe(0);
    expect(arcadeSpawnCount(ARCADE_FIRST_GAP_MS)).toBe(1);
    expect(arcadeSpawnCount(ARCADE_FIRST_GAP_MS + arcadeGapMs(1))).toBe(2);
    expect(arcadeSpawnCount(ARCADE_MS)).toBeGreaterThan(60);
    expect(arcadeSpawnCount(ARCADE_MS)).toBeLessThan(200);
  });
  it('arcadeMaxScore soma o bônus do Re: Re: Fwd: a cada 10', () => {
    const t = (n: number) => { let ms = 0; for (let i = 0; i < n; i++) ms += arcadeGapMs(i); return ms; };
    expect(arcadeMaxScore(t(9))).toBe(9);
    expect(arcadeMaxScore(t(10))).toBe(10 + ARCADE_RE_VALUE);
    expect(arcadeMaxScore(t(25))).toBe(25 + 2 * ARCADE_RE_VALUE);
  });
});
