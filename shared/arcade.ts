// Fliperama "Zerar a caixa de entrada": cadência fixa dos e-mails, igual no navegador e no servidor.
// Só a coluna de cada e-mail é sorteada no navegador; o servidor usa isto para saber o máximo possível de pontos.
import { ARCADE_FIRST_GAP_MS, ARCADE_GAP_DECAY, ARCADE_MIN_GAP_MS, ARCADE_RE_EVERY, ARCADE_RE_VALUE } from './constants';

/** Intervalo até o e-mail n+1 cair (o primeiro sai em ARCADE_FIRST_GAP_MS). */
export const arcadeGapMs = (n: number): number => Math.max(ARCADE_MIN_GAP_MS, Math.round(ARCADE_FIRST_GAP_MS * ARCADE_GAP_DECAY ** n));

/** Quantos e-mails da cadência já caíram até `elapsedMs`. */
export function arcadeSpawnCount(elapsedMs: number): number {
  let n = 0, t = 0;
  while (true) {
    t += arcadeGapMs(n);
    if (t > elapsedMs) return n;
    n++;
  }
}

/** Pontuação máxima possível até `elapsedMs`: todos apagados, com o Re: Re: Fwd: a cada ARCADE_RE_EVERY. */
export function arcadeMaxScore(elapsedMs: number): number {
  const n = arcadeSpawnCount(elapsedMs);
  return n + ARCADE_RE_VALUE * Math.floor(n / ARCADE_RE_EVERY);
}
