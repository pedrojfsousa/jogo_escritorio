import {
  GROW_MS, PTS_SPEED_BONUS_MAX, SPEED_BONUS_FULL_FACTOR, SPEED_BONUS_ZERO_FACTOR, TOKENS_BASE, TOKENS_CAP,
  TOKENS_UPGRADE_EVERY, TOKENS_UPGRADE_STEP,
} from '../shared/constants';
import type { ServerPlayer, ServerState } from './state';

/** Soma pontos (nunca abaixo de 0) e aplica o "upgrade de plano": o máximo de tokens só sobe. */
export function addPoints(
  s: ServerState, playerId: string, delta: number, onUpgrade?: (p: ServerPlayer, newMax: number) => void,
): void {
  const p = s.players.get(playerId);
  if (!p || !Number.isFinite(delta)) return;
  p.points = Math.max(0, p.points + delta);
  const max = Math.min(TOKENS_CAP, TOKENS_BASE + TOKENS_UPGRADE_STEP * Math.floor(p.points / TOKENS_UPGRADE_EVERY));
  if (max > p.tokensMax) {
    p.tokens += max - p.tokensMax;
    p.tokensMax = max;
    onUpgrade?.(p, max);
  }
}

/** Bônus por colher rápido: cheio até 1,2×GROW_MS, zero a partir de 3×GROW_MS. */
export function speedBonus(elapsedMs: number): number {
  const full = SPEED_BONUS_FULL_FACTOR * GROW_MS, zero = SPEED_BONUS_ZERO_FACTOR * GROW_MS;
  if (elapsedMs <= full) return PTS_SPEED_BONUS_MAX;
  if (elapsedMs >= zero) return 0;
  return Math.round(PTS_SPEED_BONUS_MAX * (zero - elapsedMs) / (zero - full));
}

/** Ordem por pontos; empate mantém a ordem de entrada (estável). */
export function ranking(players: ServerPlayer[]): ServerPlayer[] {
  return players.map((p, i) => ({ p, i })).sort((a, b) => b.p.points - a.p.points || a.i - b.i).map((x) => x.p);
}
