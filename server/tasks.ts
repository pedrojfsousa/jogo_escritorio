import { MORAL_TASK_FAILED, TASK_AMOUNTS } from '../shared/constants';
import type { IndividualTask, TaskType } from '../shared/types';
import { addMoral } from './missions';
import type { ServerState } from './state';

const TYPES: TaskType[] = ['harvest', 'clean', 'vibe', 'lake'];

/** Sorteia as tarefas de uma pessoa, se ela ainda não tem as de hoje. */
export function dealTasks(s: ServerState, playerId: string, rng: () => number): void {
  if (s.tasks.has(playerId)) return;
  const pool = [...TYPES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  s.tasks.set(playerId, pool.slice(0, s.rules.individualTasks).map((type): IndividualTask => {
    const [lo, hi] = TASK_AMOUNTS[type];
    return { type, target: lo + Math.floor(rng() * (hi - lo + 1)), progress: 0, done: false };
  }));
}

/** Começo do dia: tarefas novas para todos os conectados. */
export function dealAllTasks(s: ServerState, rng: () => number): void {
  s.tasks = new Map();
  s.lake = new Map(); // o Head esquece o que já disse: dia novo, frases novas
  for (const p of s.players.values()) if (p.connected) dealTasks(s, p.id, rng);
}

/** Uma ação da pessoa conta na tarefa do tipo; devolve a tarefa quando ela acaba de ser concluída. */
export function progressTask(s: ServerState, playerId: string, type: TaskType): IndividualTask | null {
  const t = s.tasks.get(playerId)?.find((x) => x.type === type && !x.done);
  if (!t) return null;
  t.progress++;
  if (t.progress < t.target) return null;
  t.done = true;
  return t;
}

/** Fim do dia: −2 de Moral por tarefa não feita de quem está conectado; devolve o resumo e esvazia as tarefas. */
export function settleTasks(s: ServerState): Record<string, { done: number; total: number }> {
  const out: Record<string, { done: number; total: number }> = {};
  for (const [id, list] of s.tasks) {
    if (list.length === 0) continue;
    const done = list.filter((t) => t.done).length;
    out[id] = { done, total: list.length };
    if (s.players.get(id)?.connected) addMoral(s, MORAL_TASK_FAILED * (list.length - done));
  }
  s.tasks = new Map();
  return out;
}
