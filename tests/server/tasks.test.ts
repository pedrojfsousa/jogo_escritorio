import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { disconnectPlayer, joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { DEFAULT_RULES } from '../../server/rules';
import { dealAllTasks, dealTasks, progressTask, settleTasks } from '../../server/tasks';
import { MORAL_TASK_FAILED, TASK_AMOUNTS } from '../../shared/constants';

let s: ServerState;
const seeded = (seed = 7) => { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
function join(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
}
const tasksOf = (p: ServerPlayer) => s.tasks.get(p.id) ?? [];

beforeEach(() => { s = createInitialState(); startSession(s); });

describe('tarefas individuais', () => {
  it('dealAllTasks dá N tarefas de tipos diferentes para cada conectado', () => {
    const [a, b] = [join('A'), join('B')];
    const c = join('C');
    disconnectPlayer(s, 'C');
    s.rules = { ...DEFAULT_RULES, individualTasks: 3 };
    dealAllTasks(s, seeded());
    for (const p of [a, b]) {
      expect(tasksOf(p)).toHaveLength(3);
      expect(new Set(tasksOf(p).map((t) => t.type)).size).toBe(3);
    }
    expect(s.tasks.has(c.id)).toBe(false);
  });
  it('individualTasks 0 não dá tarefa', () => {
    const a = join('A');
    s.rules = { ...DEFAULT_RULES, individualTasks: 0 };
    dealAllTasks(s, seeded());
    expect(tasksOf(a)).toEqual([]);
  });
  it('quantidades dentro da faixa (vibe sempre 1), sorteios variam', () => {
    const a = join('A');
    s.rules = { ...DEFAULT_RULES, individualTasks: 3 };
    const seen = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      dealAllTasks(s, seeded(seed * 104729));
      for (const t of tasksOf(a)) {
        const [lo, hi] = TASK_AMOUNTS[t.type];
        expect(t.target).toBeGreaterThanOrEqual(lo);
        expect(t.target).toBeLessThanOrEqual(hi);
        expect(t).toMatchObject({ progress: 0, done: false });
        seen.add(`${t.type}${t.target}`);
      }
    }
    expect(seen).toContain('vibe1');
    expect(seen.has('harvest1') && seen.has('harvest3')).toBe(true);
  });
  it('dealTasks não troca as tarefas de quem já tem', () => {
    const a = join('A');
    dealAllTasks(s, seeded());
    const before = JSON.stringify(tasksOf(a));
    dealTasks(s, a.id, seeded(99));
    expect(JSON.stringify(tasksOf(a))).toBe(before);
    const b = join('B');
    dealTasks(s, b.id, seeded());
    expect(tasksOf(b)).toHaveLength(DEFAULT_RULES.individualTasks);
  });
  it('progressTask conclui na meta e devolve a tarefa só uma vez', () => {
    const a = join('A');
    s.tasks.set(a.id, [{ type: 'harvest', target: 2, progress: 0, done: false }]);
    expect(progressTask(s, a.id, 'harvest')).toBeNull();
    expect(progressTask(s, a.id, 'harvest')).toMatchObject({ type: 'harvest', done: true, progress: 2 });
    expect(progressTask(s, a.id, 'harvest')).toBeNull();
    expect(tasksOf(a)[0].progress).toBe(2);
  });
  it('progressTask de tipo que a pessoa não tem não faz nada', () => {
    const a = join('A');
    s.tasks.set(a.id, [{ type: 'harvest', target: 1, progress: 0, done: false }]);
    expect(progressTask(s, a.id, 'clean')).toBeNull();
    expect(progressTask(s, 'ninguem', 'harvest')).toBeNull();
    expect(tasksOf(a)[0].progress).toBe(0);
  });
  it('settleTasks tira 2 por tarefa não feita só de quem está conectado e devolve done/total', () => {
    const [a, b] = [join('A'), join('B')];
    s.tasks.set(a.id, [
      { type: 'harvest', target: 1, progress: 1, done: true },
      { type: 'clean', target: 2, progress: 1, done: false },
      { type: 'vibe', target: 1, progress: 0, done: false },
    ]);
    s.tasks.set(b.id, [{ type: 'harvest', target: 1, progress: 0, done: false }]);
    disconnectPlayer(s, 'B');
    const moral = s.moral;
    const r = settleTasks(s);
    expect(s.moral).toBe(moral + 2 * MORAL_TASK_FAILED);
    expect(r).toEqual({ [a.id]: { done: 1, total: 3 }, [b.id]: { done: 0, total: 1 } });
    expect(settleTasks(s)).toEqual({});
    expect(s.moral).toBe(moral + 2 * MORAL_TASK_FAILED);
  });
});

describe('tarefa lake (Head de Dados)', () => {
  it('faixa de 3 a 5 perguntas', () => {
    expect(TASK_AMOUNTS.lake).toEqual([3, 5]);
  });
  it('entra no sorteio ao lado das outras (4 tipos), respeitando o limite por pessoa', () => {
    const a = join('A');
    s.rules = { ...DEFAULT_RULES, individualTasks: 3 };
    const seen = new Set<string>();
    for (let k = 0; k < 60; k++) {
      s.tasks = new Map();
      dealTasks(s, a.id, Math.random);
      expect(tasksOf(a)).toHaveLength(3);
      expect(new Set(tasksOf(a).map((t) => t.type)).size).toBe(3);
      tasksOf(a).forEach((t) => seen.add(t.type));
    }
    expect(seen).toEqual(new Set(['harvest', 'clean', 'vibe', 'lake']));
  });
});
