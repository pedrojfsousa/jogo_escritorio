// Head de Dados (Data lake em obras): escolhe a pergunta e a resposta sem repetir e cuida do intervalo entre perguntas.
// Regras puras: custo em tokens e progresso da tarefa ficam com o Game.
import { INTERACT_RADIUS, LAKE_COOLDOWN_MS } from '../shared/constants';
import { MAP } from '../shared/map';
import type { LakeTexts } from './content';
import type { ServerPlayer, ServerState } from './state';

/** O que o Head já disse para esta pessoa hoje. */
export interface LakeMemory { readyMs: number; usedQ: number[]; usedA: number[]; lastQ: number; lastA: number }
export type LakeAskResult = { ok: true; question: string; answer: string } | { ok: false; why: 'closed' | 'far' | 'busy' | 'tired' };

/** Índice que ainda não saiu nesta rodada e não é o último; com a rodada completa, qualquer um menos o último. */
export function pickFresh(total: number, used: number[], last: number, rng: () => number): number {
  const all = Array.from({ length: total }, (_, i) => i);
  let pool = all.filter((i) => !used.includes(i) && i !== last);
  if (pool.length === 0) pool = all.filter((i) => i !== last);
  if (pool.length === 0) pool = all;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

/** Sorteia e guarda: quando a rodada fecha, recomeça (o `last` impede repetir a mesma na virada). */
function take(total: number, used: number[], last: number, rng: () => number): { i: number; used: number[] } {
  const i = pickFresh(total, used, last, rng);
  const next = [...used, i];
  return { i, used: next.length >= total ? [] : next };
}

/** Pergunta ao Head. Ordem das recusas: longe, fora do expediente, sem energia, intervalo. */
export function lakeAsk(
  s: ServerState, p: ServerPlayer, texts: LakeTexts, rng: () => number, opts: { canAct: boolean },
): LakeAskResult {
  if (Math.hypot(p.x - MAP.lake.head.x, p.y - MAP.lake.head.y) > INTERACT_RADIUS) return { ok: false, why: 'far' };
  if (s.phase !== 'day' || s.paused || s.autoPaused) return { ok: false, why: 'closed' };
  if (!opts.canAct) return { ok: false, why: 'tired' };
  const mem = s.lake.get(p.id) ?? { readyMs: 0, usedQ: [], usedA: [], lastQ: -1, lastA: -1 };
  if (s.dayElapsedMs < mem.readyMs) return { ok: false, why: 'busy' };
  const q = take(texts.questions.length, mem.usedQ, mem.lastQ, rng);
  const a = take(texts.answers.length, mem.usedA, mem.lastA, rng);
  s.lake.set(p.id, { readyMs: s.dayElapsedMs + LAKE_COOLDOWN_MS, usedQ: q.used, usedA: a.used, lastQ: q.i, lastA: a.i });
  return { ok: true, question: texts.questions[q.i], answer: texts.answers[a.i] };
}
