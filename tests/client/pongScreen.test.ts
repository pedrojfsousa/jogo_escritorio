import { describe, expect, it } from 'vitest';
import { digitSegments, paddleStep, shouldHit } from '../../client/ui/pongLogic';
import { PONG_PADDLE_HALF, PONG_PADDLE_SPEED } from '../../shared/constants';

describe('tela do ping-pong', () => {
  it('paddleStep sobe, desce e para nos limites', () => {
    expect(paddleStep(0.5, -1, 100)).toBeCloseTo(0.5 - PONG_PADDLE_SPEED * 0.1);
    expect(paddleStep(0.5, 1, 100)).toBeCloseTo(0.5 + PONG_PADDLE_SPEED * 0.1);
    expect(paddleStep(0.5, 0, 100)).toBe(0.5);
    expect(paddleStep(0.12, -1, 1000)).toBe(PONG_PADDLE_HALF);
    expect(paddleStep(0.9, 1, 1000)).toBe(1 - PONG_PADDLE_HALF);
  });
  it('shouldHit só no frame que cruza a chegada', () => {
    expect(shouldHit(900, 1010, 1000)).toBe(true);
    expect(shouldHit(800, 900, 1000)).toBe(false);
    expect(shouldHit(1010, 1030, 1000)).toBe(false);
    expect(shouldHit(-Infinity, 1100, 1000)).toBe(true);
  });
  it('digitSegments: dígitos de 7 segmentos', () => {
    expect(digitSegments(0)).toBe('abcdef');
    expect(digitSegments(1)).toBe('bc');
    expect(digitSegments(8)).toBe('abcdefg');
    expect(digitSegments(5)).toBe('acdfg');
  });
});
