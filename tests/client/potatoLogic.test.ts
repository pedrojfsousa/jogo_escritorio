import { describe, expect, it } from 'vitest';
import { seatAngle } from '../../client/ui/potatoLogic';

describe('roda da batata quente', () => {
  it('eu fico embaixo, o vizinho da direita (índice + 1) à direita na tela e o da esquerda à esquerda', () => {
    for (const n of [3, 4, 5]) {
      for (let me = 0; me < n; me++) {
        const x = (i: number) => Math.cos(seatAngle(i, me, n));
        expect(Math.sin(seatAngle(me, me, n))).toBeCloseTo(1); // embaixo (y para baixo)
        expect(x((me + 1) % n)).toBeGreaterThan(x(me) + 0.1);
        expect(x((me - 1 + n) % n)).toBeLessThan(x(me) - 0.1);
      }
    }
  });
  it('quem não está na roda vê o primeiro jogador embaixo', () => {
    expect(Math.sin(seatAngle(0, -1, 4))).toBeCloseTo(1);
  });
});
