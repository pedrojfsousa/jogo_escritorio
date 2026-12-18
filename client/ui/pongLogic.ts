// Lógica pura da tela do ping-pong (testável sem DOM).
import { PONG_PADDLE_HALF, PONG_PADDLE_SPEED } from '../../shared/constants';

/** Move a raquete (dir −1 sobe, +1 desce) e limita para ela não sair da quadra. */
export function paddleStep(y: number, dir: -1 | 0 | 1, dtMs: number): number {
  const ny = y + dir * PONG_PADDLE_SPEED * (dtMs / 1000);
  return Math.max(PONG_PADDLE_HALF, Math.min(1 - PONG_PADDLE_HALF, ny));
}

/** A bola cruzou a chegada neste frame? */
export const shouldHit = (prevElapsed: number, elapsed: number, durMs: number): boolean => prevElapsed < durMs && elapsed >= durMs;

const DIGITS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
/** Segmentos acesos do dígito (a topo, b direita-cima, c direita-baixo, d base, e esquerda-baixo, f esquerda-cima, g meio). */
export const digitSegments = (d: number): string => DIGITS[Math.max(0, Math.min(9, Math.floor(d)))];
