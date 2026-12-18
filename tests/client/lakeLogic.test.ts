import { describe, expect, it } from 'vitest';
import { headAlpha, lakePrompt } from '../../client/ui/lakeLogic';
import { LAKE_APPEAR_TILES, TILE } from '../../shared/constants';

describe('Head de Dados aparece de perto', () => {
  it('invisível de longe, inteiro de pertinho, gradual no meio', () => {
    expect(headAlpha(LAKE_APPEAR_TILES * TILE + 1)).toBe(0);
    expect(headAlpha(LAKE_APPEAR_TILES * TILE)).toBe(0);
    expect(headAlpha(2 * TILE)).toBe(1);
    expect(headAlpha(0)).toBe(1);
    const mid = headAlpha(3 * TILE);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(headAlpha(2.5 * TILE)).toBeGreaterThan(headAlpha(3.5 * TILE));
  });
});

describe('prompt do Head', () => {
  it('primeira vez pergunta; depois pergunta de novo', () => {
    expect(lakePrompt(0)).toBe('E: Perguntar sobre o data lake');
    expect(lakePrompt(1)).toBe('E: Perguntar de novo');
    expect(lakePrompt(7)).toBe('E: Perguntar de novo');
  });
});
