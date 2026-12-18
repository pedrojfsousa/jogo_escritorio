import { describe, expect, it } from 'vitest';
import { NEON, digitSegments, playerColor, retroGeom } from '../../client/ui/retroKit';

describe('kit retrô', () => {
  it('playerColor cicla a paleta neon', () => {
    expect(playerColor(0)).toBe(NEON.players[0]);
    expect(playerColor(1)).toBe(NEON.players[1]);
    expect(playerColor(NEON.players.length)).toBe(NEON.players[0]);
  });
  it('retroGeom deixa a quadra abaixo da faixa e dentro da tela, com espaço para o rodapé', () => {
    for (const [W, H] of [[1100, 600], [1920, 1080], [800, 400]]) {
      const g = retroGeom(W, H);
      expect(g.top).toBeGreaterThan(g.header);
      expect(g.h).toBeGreaterThan(H * 0.6);
      expect(g.top + g.h).toBeLessThan(H - 10);
    }
  });
  it('digitSegments continua igual', () => {
    expect(digitSegments(0)).toBe('abcdef');
    expect(digitSegments(4)).toBe('bcfg');
  });
});
