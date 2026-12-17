import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { disconnectPlayer, joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { cancelSummon, lectureTap, planSummons, tickSummons, type SummonEmit } from '../../server/summons';
import { addPoints } from '../../server/scoring';
import { walkCost } from '../../server/tokens';
import type { EventTemplate } from '../../server/content';
import {
  DAY_REAL_MS, LECTURE_CUT_MS, LECTURE_MIN_MS, LECTURE_MS, PTS_SUMMON_ARRIVE, PTS_SUMMON_FIRST, SUMMON_CALL_MS,
  SUMMON_MIN_GAP_MIN, SUMMON_WINDOW_MIN,
} from '../../shared/constants';
import { MAP, isInside } from '../../shared/map';

const T: EventTemplate[] = [{ kind: 'email-meeting', title: 'Reunião', callTexts: ['Vem!'], texts: ['a', 'b', 'c', 'd'] }];
const ALL = () => 0;
const PART = () => 0.9;
const seq = (...v: number[]) => { let i = 0; return () => v[i++] ?? 0; };
const room = MAP.meetingRoom;

let s: ServerState;
let emit: { banner: ReturnType<typeof vi.fn<SummonEmit['banner']>>; toast: ReturnType<typeof vi.fn<SummonEmit['toast']>>; points: ReturnType<typeof vi.fn<SummonEmit['points']>> };

function join(name: string, socketId = name): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
}
const players = (n: number) => Array.from({ length: n }, (_, i) => join(`P${i}`));
const inRoom = (p: ServerPlayer) => Object.assign(p, { x: room.x + room.w / 2, y: room.y + room.h / 2 });
const away = (p: ServerPlayer) => Object.assign(p, { x: MAP.spawn.x, y: MAP.spawn.y + 200 });
const tick = (dt: number, rng: () => number = ALL) => tickSummons(s, dt, T, rng, emit);
function fire(rng: () => number = ALL) {
  s.summonPlan = [600];
  s.dayElapsedMs = DAY_REAL_MS / 2;
  tick(0, rng);
  expect(s.summon?.phase).toBe('calling');
}
function toLecture(ps: ServerPlayer[]) {
  fire();
  ps.forEach(inRoom);
  tick(0);
  expect(s.summon?.phase).toBe('lecture');
}

beforeEach(() => {
  s = createInitialState();
  startSession(s);
  emit = {
    banner: vi.fn<SummonEmit['banner']>(),
    toast: vi.fn<SummonEmit['toast']>(),
    points: vi.fn<SummonEmit['points']>((id, d) => addPoints(s, id, d)),
  };
});

describe('planSummons', () => {
  it('gera 1 ou 2 horários na janela, com 120 min de distância', () => {
    const [ini, fim] = SUMMON_WINDOW_MIN;
    for (const r of [0, 0.3, 0.49, 0.5, 0.7, 0.999]) {
      planSummons(s, () => r);
      expect(s.summonPlan.length).toBe(r < 0.5 ? 1 : 2);
      for (const m of s.summonPlan) {
        expect(Number.isInteger(m)).toBe(true);
        expect(m).toBeGreaterThanOrEqual(ini);
        expect(m).toBeLessThanOrEqual(fim);
      }
      if (s.summonPlan.length === 2) expect(s.summonPlan[1] - s.summonPlan[0]).toBeGreaterThanOrEqual(SUMMON_MIN_GAP_MIN);
    }
  });
});

describe('disparo', () => {
  it('dispara no minuto planejado e chama todos com rng < 0.5', () => {
    const ps = players(3);
    s.summonPlan = [600];
    tick(100);
    expect(s.summon).toBeNull();
    s.dayElapsedMs = DAY_REAL_MS / 2;
    tick(100);
    expect(s.summon).toMatchObject({ phase: 'calling', remainingMs: SUMMON_CALL_MS });
    expect([...s.summon!.calledIds].sort()).toEqual(ps.map((p) => p.id).sort());
    expect(s.summonPlan).toEqual([]);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('O Diretor convocou'), 'Vem!');
  });
  it('chamada parcial com 4 conectados chama 2 ou 3, nunca desconectados', () => {
    const ps = players(5);
    disconnectPlayer(s, 'P4');
    fire(PART);
    expect(s.summon!.calledIds).toHaveLength(3);
    expect(s.summon!.calledIds).not.toContain(ps[4].id);
    s.summon = null;
    fire(seq(0.9, 0.1));
    expect(s.summon!.calledIds).toHaveLength(2);
    expect(s.summon!.calledIds).not.toContain(ps[4].id);
  });
  it('com 1 conectado, chama ele', () => {
    const [a] = players(1);
    fire(PART);
    expect(s.summon!.calledIds).toEqual([a.id]);
  });
  it('convocado travado é destravado, mantém saldo e anda de graça', () => {
    const [a] = players(2);
    Object.assign(a, { tokens: 0, locked: true });
    fire();
    expect(a).toMatchObject({ locked: false, tokens: 0, freeWalk: true });
    expect(walkCost(a, 0, 0, 100, 0)).toBe(true);
    expect(a.tokens).toBe(0);
  });
});

describe('chamado', () => {
  it('quem entra na sala é sentado, congelado e ganha 10; o primeiro ganha +5 e summonsFirst', () => {
    const [a, b] = players(3);
    fire();
    inRoom(a);
    tick(100);
    expect(a).toMatchObject({ frozen: true, freeWalk: false, points: PTS_SUMMON_ARRIVE + PTS_SUMMON_FIRST });
    expect(a.stats.summonsFirst).toBe(1);
    expect(isInside(room, a.x, a.y)).toBe(true);
    inRoom(b);
    tick(100);
    expect(b.points).toBe(PTS_SUMMON_ARRIVE);
    expect(b.stats.summonsFirst).toBe(0);
    expect(s.summon!.phase).toBe('calling');
  });
  it('convocado que zera tokens durante o chamado volta a andar no próximo tick', () => {
    const [a] = players(2);
    fire();
    Object.assign(a, { tokens: 0, locked: true }); // zerou numa colheita
    tick(100);
    expect(a.locked).toBe(false);
    expect(walkCost(a, 0, 0, 100, 0)).toBe(true);
  });
  it('todos chegaram encerra o chamado antes do tempo', () => {
    const ps = players(2);
    fire();
    ps.forEach(inRoom);
    tick(100);
    expect(s.summon).toMatchObject({ phase: 'lecture', remainingMs: LECTURE_MS });
  });
  it('atrasado perde 5, conta summonsLate, é teleportado para a sala e congelado', () => {
    const [a, b] = players(2);
    b.points = 20;
    fire();
    away(b);
    inRoom(a);
    tick(100);
    tick(SUMMON_CALL_MS);
    expect(b.points).toBe(15);
    expect(b.stats.summonsLate).toBe(1);
    expect(b).toMatchObject({ frozen: true, freeWalk: false });
    expect(isInside(room, b.x, b.y)).toBe(true);
    expect(s.summon!.arrivedIds).toContain(b.id);
    expect(s.summon!.phase).toBe('lecture');
  });
  it('desconectado no chamado não é punido e não segura o fim', () => {
    const [a, b] = players(2);
    b.points = 20;
    fire();
    disconnectPlayer(s, 'P1');
    inRoom(a);
    tick(100);
    expect(s.summon!.phase).toBe('lecture');
    expect(b.points).toBe(20);
    expect(b.stats.summonsLate).toBe(0);
  });
  it('reconectar na palestra volta sentado; reconectar no chamado mantém freeWalk', () => {
    const [a, b] = players(2);
    toLecture([a, b]);
    disconnectPlayer(s, 'P1');
    Object.assign(away(b), { frozen: false });
    join('P1', 'P1b');
    expect(b.frozen).toBe(true);
    expect(isInside(room, b.x, b.y)).toBe(true);

    s.summon = null;
    for (const p of [a, b]) p.frozen = false;
    fire();
    disconnectPlayer(s, 'P1b');
    join('P1', 'P1c');
    expect(b).toMatchObject({ freeWalk: true, frozen: false });
  });
  it('quem entra durante a convocação não é convocado nem congelado', () => {
    players(2);
    fire();
    const z = join('Z');
    expect(s.summon!.calledIds).not.toContain(z.id);
    expect(z.frozen).toBe(false);
  });
});

describe('palestra', () => {
  it('cada aperto custa 1 token, conta stats, e a cada 5 dá 1 ⭐', () => {
    const [a] = players(1);
    toLecture([a]);
    const before = a.points;
    for (let i = 0; i < 5; i++) lectureTap(s, a.id, emit);
    expect(a.tokens).toBe(95);
    expect(a.stats.lectureTaps).toBe(5);
    expect(s.summon!.taps[a.id]).toBe(5);
    expect(a.points).toBe(before + 1);
  });
  it('não convocado ou fora de arrivedIds não aperta', () => {
    const [a, b, c] = players(3);
    fire(seq(0.9, 0.1));
    const called = s.summon!.calledIds;
    const out = [a, b, c].find((p) => !called.includes(p.id))!;
    const inn = [a, b, c].find((p) => called.includes(p.id))!;
    inRoom(inn);
    tick(0);
    lectureTap(s, inn.id, emit); // ainda no chamado
    expect(inn.tokens).toBe(100);
    [a, b, c].filter((p) => called.includes(p.id)).forEach(inRoom);
    tick(0);
    expect(s.summon!.phase).toBe('lecture');
    lectureTap(s, out.id, emit);
    expect(out.tokens).toBe(100);
    expect(s.summon!.teamTaps).toBe(0);
  });
  it('travado não pontua', () => {
    const [a] = players(1);
    toLecture([a]);
    Object.assign(a, { tokens: 0, locked: true });
    lectureTap(s, a.id, emit);
    expect(s.summon!.taps[a.id] ?? 0).toBe(0);
  });
  it('13º aperto no mesmo segundo é ignorado sem custo', () => {
    const [a] = players(1);
    toLecture([a]);
    for (let i = 0; i < 13; i++) lectureTap(s, a.id, emit);
    expect(s.summon!.taps[a.id]).toBe(12);
    expect(a.tokens).toBe(88);
    s.activeMs += 1001;
    lectureTap(s, a.id, emit);
    expect(s.summon!.taps[a.id]).toBe(13);
  });
  it('30 apertos do time cortam 2 s', () => {
    const ps = players(3);
    toLecture(ps);
    const rem = s.summon!.remainingMs;
    for (let i = 0; i < 10; i++) ps.forEach((p) => lectureTap(s, p.id, emit));
    expect(s.summon!.teamTaps).toBe(30);
    expect(s.summon!.remainingMs).toBe(rem - LECTURE_CUT_MS);
  });
  it('a palestra dura no mínimo 5 s', () => {
    const [a] = players(1);
    toLecture([a]);
    a.tokens = 10_000;
    for (let i = 0; i < 300; i++) { s.activeMs += 100; lectureTap(s, a.id, emit); }
    expect(s.summon!.remainingMs).toBe(LECTURE_MIN_MS);
    tick(LECTURE_MIN_MS - 1);
    expect(s.summon).not.toBeNull();
    tick(1);
    expect(s.summon).toBeNull();
  });
  it('fim da palestra descongela e emite banner com o resumo', () => {
    const [a, b] = players(2);
    toLecture([a, b]);
    for (let i = 0; i < 10; i++) lectureTap(s, a.id, emit);
    tick(LECTURE_MS);
    expect(s.summon).toBeNull();
    expect(a.frozen).toBe(false);
    expect(b.frozen).toBe(false);
    expect(emit.banner).toHaveBeenLastCalledWith('🎤 Palestra encerrada', 'P0 2⭐');
  });
  it('ninguém apertou: banner de desatenção', () => {
    const ps = players(2);
    toLecture(ps);
    tick(LECTURE_MS);
    expect(emit.banner).toHaveBeenLastCalledWith('🎤 Palestra encerrada', 'Ninguém prestou atenção. Como sempre.');
  });
});

describe('cancelSummon', () => {
  it('no fim do dia descongela todos', () => {
    const ps = players(2);
    fire();
    inRoom(ps[0]);
    tick(0);
    expect(ps[0].frozen).toBe(true);
    cancelSummon(s);
    expect(s.summon).toBeNull();
    for (const p of ps) expect(p).toMatchObject({ frozen: false, freeWalk: false });
  });
});
