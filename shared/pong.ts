// Geometria do Ping-pong da copa (v2): quadra normalizada, x 0..1 (jogador 0 à esquerda), y 0 (teto) a 1 (chão).
// Servidor e cliente usam as mesmas funções, então a bola é igual nas duas telas.
import { PONG_BALL_HALF, PONG_MAX_DY, PONG_PADDLE_HALF, PONG_REACH_SLACK } from './constants';

export interface PongFlight { from: 0 | 1; startMs: number; durMs: number; y0: number; dy: number }

/** Dobra um y "desenrolado" em 0..1 (a bola quica no teto e no chão). */
export function foldY(u: number): number {
  const m = ((u % 2) + 2) % 2;
  return m <= 1 ? m : 2 - m;
}

/** Posição da bola `elapsedMs` depois da saída; passa um pouco da chegada (até 1,15) quando ninguém rebate. */
export function ballAt(f: Pick<PongFlight, 'from' | 'durMs' | 'y0' | 'dy'>, elapsedMs: number): { x: number; y: number } {
  const t = Math.max(0, Math.min(1.15, elapsedMs / f.durMs));
  return { x: f.from === 0 ? t : 1 - t, y: foldY(f.y0 + f.dy * t) };
}

export const arriveY = (f: Pick<PongFlight, 'y0' | 'dy'>): number => foldY(f.y0 + f.dy);

export const reaches = (paddleY: number, ballY: number): boolean =>
  Math.abs(paddleY - ballY) <= PONG_PADDLE_HALF + PONG_BALL_HALF + PONG_REACH_SLACK;

/** No meio da raquete volta reta; na ponta, inclinada. */
export function bounceDy(paddleY: number, ballY: number): number {
  const off = (ballY - paddleY) / (PONG_PADDLE_HALF + PONG_BALL_HALF);
  return Math.max(-1, Math.min(1, off)) * PONG_MAX_DY;
}
