import { TELEPORT_PX, TOKEN_IDLE_MS, TOKEN_PX_PER_TOKEN, TOKEN_RECHARGE_PER_S } from '../shared/constants';
import type { ServerPlayer, ServerState } from './state';

export const canAct = (p: ServerPlayer) => !p.locked && p.tokens > 0;

/** Gasta tokens (até o saldo). Zerar trava o jogador. false = não pôde gastar. */
export function spendTokens(p: ServerPlayer, amount: number): boolean {
  if (!canAct(p)) return false;
  p.tokens = Math.max(0, p.tokens - amount);
  p.idleMs = 0;
  if (p.tokens <= 0) {
    p.tokens = 0;
    p.locked = true;
    p.stats.lockouts++;
  }
  return true;
}

/** Custo de andar de (fromX,fromY) a (toX,toY). false = movimento recusado (travado). */
export function walkCost(p: ServerPlayer, fromX: number, fromY: number, toX: number, toY: number): boolean {
  const d = Math.hypot(toX - fromX, toY - fromY);
  if (d === 0 || d > TELEPORT_PX) return true;
  if (p.freeWalk) { p.idleMs = 0; return true; }
  return spendTokens(p, d / TOKEN_PX_PER_TOKEN);
}

/** Recarga: travado recarrega direto até encher; senão, só depois de TOKEN_IDLE_MS parado. */
export function tickTokens(s: ServerState, dtMs: number): void {
  const perMs = (TOKEN_RECHARGE_PER_S * (0.5 + s.moral / 100)) / 1000;
  for (const p of s.players.values()) {
    if (!p.connected) continue;
    if (p.locked) {
      p.tokens = Math.min(p.tokensMax, p.tokens + perMs * dtMs);
      if (p.tokens >= p.tokensMax) { p.locked = false; p.idleMs = 0; }
      continue;
    }
    const before = p.idleMs;
    p.idleMs += dtMs;
    const eligible = Math.min(dtMs, p.idleMs - Math.max(before, TOKEN_IDLE_MS));
    if (eligible > 0) p.tokens = Math.min(p.tokensMax, p.tokens + perMs * eligible);
  }
}

/** "O plano renova de manhã": todos cheios e destravados. */
export function refillAll(s: ServerState): void {
  for (const p of s.players.values()) {
    p.tokens = p.tokensMax;
    p.locked = false;
    p.idleMs = 0;
  }
}
