import { describe, expect, it } from 'vitest';
import { arriveY, ballAt, bounceDy, foldY, reaches } from '../../shared/pong';
import { PONG_BALL_HALF, PONG_MAX_DY, PONG_PADDLE_HALF, PONG_REACH_SLACK } from '../../shared/constants';

describe('geometria do ping-pong', () => {
  it('foldY dobra no teto e no chão', () => {
    expect(foldY(0.3)).toBeCloseTo(0.3);
    expect(foldY(1.2)).toBeCloseTo(0.8);
    expect(foldY(-0.25)).toBeCloseTo(0.25);
    expect(foldY(2.1)).toBeCloseTo(0.1);
    expect(foldY(1)).toBeCloseTo(1);
  });
  it('ballAt anda de um lado ao outro', () => {
    expect(ballAt({ from: 0, durMs: 1000, y0: 0.5, dy: 0 }, 500)).toEqual({ x: 0.5, y: 0.5 });
    const b = ballAt({ from: 1, durMs: 1000, y0: 0.5, dy: 0.2 }, 1000);
    expect(b.x).toBeCloseTo(0);
    expect(b.y).toBeCloseTo(0.7);
    expect(ballAt({ from: 0, durMs: 1000, y0: 0.5, dy: 0 }, 5000).x).toBeCloseTo(1.15);
  });
  it('arriveY usa a dobra', () => {
    expect(arriveY({ y0: 0.9, dy: 0.3 })).toBeCloseTo(0.8);
  });
  it('reaches tem folga e limite', () => {
    const r = PONG_PADDLE_HALF + PONG_BALL_HALF + PONG_REACH_SLACK;
    expect(reaches(0.5, 0.5 + r - 1e-9)).toBe(true);
    expect(reaches(0.5, 0.5 + r + 0.01)).toBe(false);
  });
  it('bounceDy: centro reto, ponta inclinada, limitado', () => {
    expect(bounceDy(0.5, 0.5)).toBeCloseTo(0);
    expect(bounceDy(0.5, 0.5 + PONG_PADDLE_HALF + PONG_BALL_HALF)).toBeCloseTo(PONG_MAX_DY);
    expect(bounceDy(0.5, 0.2)).toBeCloseTo(-PONG_MAX_DY);
  });
});
