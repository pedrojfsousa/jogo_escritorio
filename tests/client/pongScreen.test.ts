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

import { BallTimeline } from '../../client/ui/pongLogic';
import { arriveY, bounceDy } from '../../shared/pong';
import { PONG_MIN_MS, PONG_SPEEDUP } from '../../shared/constants';

const F = (o: Partial<{ from: 0 | 1; elapsedMs: number; durMs: number; y0: number; dy: number }> = {}) =>
  ({ from: 0 as 0 | 1, elapsedMs: 0, durMs: 1000, y0: 0.5, dy: 0.2, ...o });

describe('linha do tempo da bola', () => {
  it('snapshots com atraso variável não fazem a bola tremer (ajuste pequeno é suavizado)', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ elapsedMs: 0 }), 1000, false);
    t.onSnapshot(F({ elapsedMs: 100 }), 1120, false); // chegou 20 ms atrasado
    expect(t.view(1120, 0)!.elapsed).toBeCloseTo(118, 0);
    t.onSnapshot(F({ elapsedMs: 200 }), 1300, false); // erro grande: corrige de vez
    expect(t.view(1300, 0)!.elapsed).toBeCloseTo(200, 0);
  });
  it('quem rebate vê a bola voltar na hora, sem esperar o servidor; a confirmação não dá salto', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ from: 0, elapsedMs: 900 }), 1000, false); // chegada em 1100
    expect(t.hit(1, 0.7, 1050)).toBe(false); // ainda não chegou
    const ay = arriveY(F());
    expect(t.hit(1, ay, 1110)).toBe(true);
    expect(t.hit(1, ay, 1120)).toBe(false); // uma vez só
    const v = t.view(1150, 1)!;
    expect(v.flight).toMatchObject({ from: 1, y0: ay, dy: bounceDy(ay, ay), durMs: Math.max(PONG_MIN_MS, Math.round(1000 * PONG_SPEEDUP)) });
    expect(v.elapsed).toBeCloseTo(50, 0); // saiu da raquete em 1100
    t.onSnapshot({ ...v.flight, elapsedMs: 260 }, 1300, false); // servidor confirma
    expect(t.view(1300, 1)!.elapsed).toBeCloseTo(200, 0); // continua da previsão
  });
  it('raquete que chega um pouco atrasada ainda rebate; muito atrasada ou longe, não', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ elapsedMs: 0 }), 0, false);
    const ay = arriveY(F());
    expect(t.hit(1, ay + 0.4, 1010)).toBe(false);
    expect(t.hit(1, ay, 1100)).toBe(true);
    const u = new BallTimeline();
    u.onSnapshot(F({ elapsedMs: 0 }), 0, false);
    expect(u.hit(1, ay, 1300)).toBe(false);
  });
  it('quem não recebe: rebatida que chega atrasada começa da raquete e alcança a hora certa (sem pulo)', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ from: 1, elapsedMs: 300, durMs: 1000 }), 5000, false);
    expect(t.view(5000, 0)!.elapsed).toBeCloseTo(0, 0);
    expect(t.view(5700, 0)!.elapsed).toBeCloseTo(1000, 0); // chega na hora real (5000 − 300 + 1000)
  });
  it('quem lançou vê a bola parar na raquete do outro enquanto espera a resposta', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ from: 0, elapsedMs: 0 }), 0, false);
    expect(t.view(1200, 0)!.elapsed).toBe(1000);
    expect(t.view(1400, 0)!.elapsed).toBeGreaterThan(1000);
  });
  it('sem bola no snapshot apaga a previsão; pausa congela', () => {
    const t = new BallTimeline();
    t.onSnapshot(F({ elapsedMs: 900 }), 0, false);
    t.hit(1, arriveY(F()), 100);
    t.onSnapshot(null, 200, false);
    expect(t.view(250, 1)).toBeNull();
    t.onSnapshot(F({ elapsedMs: 400 }), 300, true);
    expect(t.view(900, 1)!.elapsed).toBe(400);
  });
});
