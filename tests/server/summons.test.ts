import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { disconnectPlayer, joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { alignTap, cancelSummon, lectureTap, negotiateTap, onRejoin, planSummons, startChange, tickSummons, type SummonEmit } from '../../server/summons';
import { addPoints } from '../../server/scoring';
import { walkCost } from '../../server/tokens';
import type { EventTemplate } from '../../server/content';
import {
  DAY_REAL_MS, LECTURE_CUT_MS, LECTURE_MIN_MS, LECTURE_MS, PTS_SUMMON_ARRIVE, PTS_SUMMON_FIRST, SUMMON_CALL_MS,
  SUMMON_MIN_GAP_MIN, SUMMON_WINDOW_MIN, ALIGN_CENTER_MAX, ALIGN_CENTER_MIN, ALIGN_FALL_PER_S, ALIGN_GAP_MIN, ALIGN_HOLD_MS,
  ALIGN_SHOW_MS, ALIGN_START_Y, ALIGN_TAP_LIFT, ALIGN_TIME_MS, LECTURE_MAX_TAPS_PER_S, MORAL_ALIGN, MORAL_ALIGN_FAIL, PTS_ALIGN,
  MORAL_LECTURE_LATE, MORAL_LECTURE_ON_TIME, MORAL_MISSION_FAILED, NEGOTIATE_MS, NEGOTIATE_TAPS_FULL, NEGOTIATE_TAPS_HALF, PTS_CHANGE_ARRIVE,
} from '../../shared/constants';
import { MAP, isInside } from '../../shared/map';
import type { Mission } from '../../shared/types';

const T: EventTemplate[] = [{ kind: 'email-meeting', title: 'Reunião', callTexts: ['Vem!'], texts: ['a', 'b', 'c', 'd'] }];
const A = { callTexts: ['Entra nesse link!'], doneTexts: ['Ficou alinhado.'] };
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
const tick = (dt: number, rng: () => number = ALL) => tickSummons(s, dt, T, A, rng, emit);
function fire(rng: () => number = ALL) {
  s.summonPlan = [{ minute: 600, kind: 'lecture' }];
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
  it('gera 1 ou 2 palestras na janela, com 120 min de distância', () => {
    const [ini, fim] = SUMMON_WINDOW_MIN;
    for (const r of [0, 0.3, 0.49, 0.5, 0.7, 0.999]) {
      planSummons(s, () => r);
      const lec = s.summonPlan.filter((e) => e.kind === 'lecture').map((e) => e.minute);
      expect(lec.length).toBe(r < 0.5 ? 1 : 2);
      for (const m of s.summonPlan.map((e) => e.minute)) {
        expect(Number.isInteger(m)).toBe(true);
        expect(m).toBeGreaterThanOrEqual(ini);
        expect(m).toBeLessThanOrEqual(fim);
      }
      if (lec.length === 2) expect(lec[1] - lec[0]).toBeGreaterThanOrEqual(SUMMON_MIN_GAP_MIN);
    }
  });
});

describe('planSummons com alinhamento', () => {
  it('1 ou 2 palestras + 1 alinhamento, em ordem, alinhamento a ≥ 60 min de cada palestra', () => {
    for (const r of [0, 0.3, 0.49, 0.5, 0.7, 0.999]) {
      planSummons(s, () => r);
      const lec = s.summonPlan.filter((e) => e.kind === 'lecture');
      const al = s.summonPlan.filter((e) => e.kind === 'alignment');
      expect(lec.length).toBe(r < 0.5 ? 1 : 2);
      expect(al).toHaveLength(1);
      for (const l of lec) expect(Math.abs(al[0].minute - l.minute)).toBeGreaterThanOrEqual(ALIGN_GAP_MIN);
      const mins = s.summonPlan.map((e) => e.minute);
      expect(mins).toEqual([...mins].sort((x, y) => x - y));
    }
  });
});

describe('alinhamento', () => {
  const fireAlign = () => {
    s.summonPlan = [{ minute: 600, kind: 'alignment' }];
    s.dayElapsedMs = DAY_REAL_MS / 2;
    tick(0, PART); // alinhamento chama todos, mesmo com rng de chamada parcial
  };
  const toAlign = (ps: ServerPlayer[]) => { fireAlign(); ps.forEach(inRoom); tick(0); tick(SUMMON_CALL_MS); };
  const piece = (p: ServerPlayer) => s.summon!.align!.pieces.find((x) => x.playerId === p.id)!;
  const centerAll = () => s.summon!.align!.pieces.forEach((x) => { x.y = x.center; });

  it('chama todos os conectados com kind alignment e banner de alinhamento', () => {
    players(4);
    fireAlign();
    expect(s.summon).toMatchObject({ kind: 'alignment', phase: 'calling' });
    expect(s.summon!.calledIds).toHaveLength(4);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('Alinhamento'), 'Entra nesse link!');
  });
  it('palestra continua com kind lecture', () => {
    players(2);
    fire();
    expect(s.summon!.kind).toBe('lecture');
  });
  it('fim da chamada vira fase align com peça só para quem chegou a tempo', () => {
    const [a, b] = players(2);
    fireAlign();
    inRoom(a); tick(0);
    tick(SUMMON_CALL_MS);
    expect(s.summon!.phase).toBe('align');
    expect(s.summon!.remainingMs).toBe(ALIGN_TIME_MS);
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
    expect(piece(a).y).toBe(ALIGN_START_Y);
    expect(piece(a).center).toBeGreaterThanOrEqual(ALIGN_CENTER_MIN);
    expect(piece(a).center).toBeLessThanOrEqual(ALIGN_CENTER_MAX);
    expect(b.frozen).toBe(true);
    expect(b.stats.summonsLate).toBe(1);
  });
  it('todos chegando encerra a chamada antes do tempo', () => {
    const [a, b] = players(2);
    fireAlign();
    inRoom(a); inRoom(b); tick(0);
    expect(s.summon!.phase).toBe('align');
    expect(s.summon!.align!.pieces).toHaveLength(2);
  });
  it('peça cai com o tempo e sobe com toque, sem gastar tokens, limitada a 0..1', () => {
    const [a] = players(1);
    toAlign([a]);
    const t0 = a.tokens;
    tick(1000);
    expect(piece(a).y).toBeCloseTo(Math.max(0, ALIGN_START_Y - ALIGN_FALL_PER_S));
    alignTap(s, a.id);
    expect(piece(a).y).toBeCloseTo(ALIGN_TAP_LIFT);
    expect(a.tokens).toBe(t0);
    piece(a).y = 0.99;
    s.activeMs += 2000;
    alignTap(s, a.id);
    expect(piece(a).y).toBe(1);
  });
  it('toque de quem não tem peça, fora da fase ou acima de 12/s é ignorado', () => {
    const [a, b] = players(2);
    fireAlign(); inRoom(a); tick(0);
    alignTap(s, a.id); // ainda na chamada
    tick(SUMMON_CALL_MS);
    alignTap(s, b.id); // atrasado, sem peça
    expect(s.summon!.align!.pieces).toHaveLength(1);
    piece(a).y = 0;
    for (let i = 0; i < 20; i++) alignTap(s, a.id);
    expect(piece(a).y).toBeCloseTo(LECTURE_MAX_TAPS_PER_S * ALIGN_TAP_LIFT);
  });
  it('barra enche só com todas na faixa e para (sem esvaziar) quando uma sai', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    centerAll(); tick(100);
    expect(s.summon!.align!.heldMs).toBe(100);
    piece(b).y = 0; tick(100);
    expect(s.summon!.align!.heldMs).toBe(100);
  });
  it('alinhar: fase aligned por 3 s, +10 ⭐ por peça, Moral, entrega, stats e banner; depois libera', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    const moral = s.moral; const ent = s.entregas; const pa = a.points;
    for (let t = 0; t < ALIGN_HOLD_MS; t += 100) { centerAll(); tick(100); }
    expect(s.summon!.phase).toBe('aligned');
    expect(a.points - pa).toBe(PTS_ALIGN);
    expect(s.moral).toBe(Math.min(100, moral + MORAL_ALIGN));
    expect(s.entregas).toBe(ent + 1);
    expect(a.stats.alignments).toBe(1);
    expect(b.stats.alignments).toBe(1);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('Alinhados'), 'Ficou alinhado.');
    tick(ALIGN_SHOW_MS);
    expect(s.summon).toBeNull();
    expect(a.frozen).toBe(false);
  });
  it('tempo acabado: Moral cai, banner de fracasso, libera na hora', () => {
    const [a] = players(1);
    toAlign([a]);
    const moral = s.moral;
    tick(ALIGN_TIME_MS);
    expect(s.summon).toBeNull();
    expect(s.moral).toBe(moral + MORAL_ALIGN_FAIL);
    expect(a.frozen).toBe(false);
    expect(emit.banner).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('sem alinhamento'));
  });
  it('quem cai no meio sai da conta e o resto ainda alinha', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    disconnectPlayer(s, 'P1');
    for (let t = 0; t < ALIGN_HOLD_MS + 100; t += 100) { centerAll(); tick(100); }
    expect(s.summon!.phase).toBe('aligned');
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
    expect(b.stats.alignments).toBe(0);
  });
  it('ninguém chegou a tempo: termina na hora sem alinhamento e sem Moral extra', () => {
    players(2);
    fireAlign();
    const moral = s.moral;
    tick(SUMMON_CALL_MS);
    expect(s.summon).toBeNull();
    expect(s.moral).toBe(moral);
  });
  it('reconectar no alinhamento senta sem peça', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    disconnectPlayer(s, 'P1');
    tick(100);
    Object.assign(away(b), { frozen: false });
    join('P1', 'P1b');
    expect(b.frozen).toBe(true);
    expect(isInside(room, b.x, b.y)).toBe(true);
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
  });
});

describe('disparo', () => {
  it('dispara no minuto planejado e chama todos com rng < 0.5', () => {
    const ps = players(3);
    s.summonPlan = [{ minute: 600, kind: 'lecture' }];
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

describe('Moral da palestra e alinhamento como tarefa', () => {
  const fireAlign = () => {
    s.summonPlan = [{ minute: 600, kind: 'alignment' }];
    s.dayElapsedMs = DAY_REAL_MS / 2;
    tick(0, PART);
  };
  const toAlign = (ps: ServerPlayer[]) => { fireAlign(); ps.forEach(inRoom); tick(0); tick(SUMMON_CALL_MS); };
  const centerAll = () => s.summon!.align!.pieces.forEach((x) => { x.y = x.center; });
  const mission = (type: 'align' | 'process') => ({
    id: `1-${type}`, templateId: type, type, title: type, description: '', target: 1, progress: 0,
    deadlineMin: 1080, status: 'active' as const, mudancinha: false,
  });
  it('palestra: todos a tempo +3 Moral', () => {
    const ps = players(2);
    const moral = s.moral;
    fire();
    ps.forEach(inRoom);
    tick(100);
    expect(s.summon!.phase).toBe('lecture');
    expect(s.moral).toBe(moral + MORAL_LECTURE_ON_TIME);
  });
  it('palestra: −2 Moral por atrasado', () => {
    const [a, b, c] = players(3);
    const moral = s.moral;
    fire();
    inRoom(a); away(b); away(c);
    tick(100);
    tick(SUMMON_CALL_MS);
    expect(s.summon!.phase).toBe('lecture');
    expect(s.moral).toBe(moral + 2 * MORAL_LECTURE_LATE);
  });
  it('alinhamento com missão: avança a missão, sem +8 nem entrega própria', () => {
    const [a, b] = players(2);
    s.missions = [mission('align')];
    toAlign([a, b]);
    const moral = s.moral; const ent = s.entregas;
    for (let t = 0; t < ALIGN_HOLD_MS; t += 100) { centerAll(); tick(100); }
    expect(s.summon!.phase).toBe('aligned');
    expect(s.missions[0].progress).toBe(1);
    expect(s.moral).toBe(moral);
    expect(s.entregas).toBe(ent);
  });
  it('alinhamento sem sucesso perde a missão de reunião (−10, sem o −5)', () => {
    const [a] = players(1);
    s.missions = [mission('align')];
    toAlign([a]);
    const moral = s.moral;
    tick(ALIGN_TIME_MS);
    expect(s.missions[0].status).toBe('failed');
    expect(s.moral).toBe(moral + MORAL_MISSION_FAILED);
  });
  it('ninguém chegou a tempo com missão: missão perdida', () => {
    players(2);
    s.missions = [mission('align')];
    fireAlign();
    tick(SUMMON_CALL_MS);
    expect(s.summon).toBeNull();
    expect(s.missions[0].status).toBe('failed');
  });
});

describe('mudancinha: convocação de negociação na Diretoria', () => {
  const CEDE = () => 0.99; // o Diretor cede (sorteio de irredutível: perde)
  const IRREDUTIVEL = () => 0.1;
  const tick = (dt: number, rng: () => number = CEDE) => tickSummons(s, dt, T, A, rng, emit);
  const dir = MAP.directorRoom;
  const inDir = (p: ServerPlayer) => Object.assign(p, { x: dir.x + dir.w / 2, y: dir.y + dir.h / 2 });
  const demand = (type: 'harvest' | 'vibe' = 'harvest', target = 2) => ({
    id: '1-x', templateId: 'x', type, title: 'Dashboard pra ontem', description: '', target, progress: target,
    deadlineMin: 1080, status: 'active' as Mission['status'], mudancinha: false, negotiating: true,
  });
  const open = (n = 2, m = demand()) => {
    const ps = players(n);
    s.missions = [m];
    startChange(s, m, 'O cliente quer em pizza 3D.', emit);
    return { ps, m };
  };
  /** n toques de um jogador, respeitando o limite por segundo (avança 1 s a cada 12). */
  const taps = (p: ServerPlayer, n: number) => {
    for (let i = 0; i < n; i++) { if (i % LECTURE_MAX_TAPS_PER_S === 0) s.activeMs += 1000; negotiateTap(s, p.id); }
  };
  const toNegotiate = (ps: ServerPlayer[]) => { ps.forEach(inDir); tick(0); expect(s.summon?.phase).toBe('negotiate'); };

  it('chama todos os conectados para a Sala da Diretoria', () => {
    const { ps } = open(3);
    expect(s.summon).toMatchObject({ kind: 'change', phase: 'calling' });
    expect(s.summon!.calledIds.sort()).toEqual(ps.map((p) => p.id).sort());
    expect(s.summon!.negotiation).toMatchObject({ extra: 2, meter: 0, missionTitle: 'Dashboard pra ontem' });
    expect(emit.banner).toHaveBeenCalledTimes(1);
  });
  it('chegar à Diretoria dá 5 ⭐ e senta na sala certa', () => {
    const { ps } = open(2);
    inDir(ps[0]);
    tick(0);
    expect(emit.points).toHaveBeenCalledWith(ps[0].id, PTS_CHANGE_ARRIVE);
    expect(isInside(MAP.directorRoom, ps[0].x, ps[0].y)).toBe(true);
    expect(ps[0].frozen).toBe(true);
  });
  it('quem não chegou fica de fora sem penalidade e volta a andar livre', () => {
    const { ps } = open(2);
    inDir(ps[0]); away(ps[1]);
    tick(SUMMON_CALL_MS);
    expect(s.summon!.phase).toBe('negotiate');
    expect(s.summon!.calledIds).toEqual([ps[0].id]);
    expect(ps[1]).toMatchObject({ frozen: false, freeWalk: false });
    expect(emit.points.mock.calls.every(([, d]) => d > 0)).toBe(true);
  });
  it('medidor cheio cancela a mudança', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    expect(s.summon!.negotiation).toMatchObject({ full: 2 * NEGOTIATE_TAPS_FULL, half: 2 * NEGOTIATE_TAPS_HALF });
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_FULL));
    tick(0);
    expect(m).toMatchObject({ target: 2, mudancinha: true, negotiating: false, status: 'active' });
    expect(s.summon).toBeNull();
  });
  it('pela metade reduz o extra para a metade', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_HALF));
    tick(NEGOTIATE_MS);
    expect(m).toMatchObject({ target: 3, mudancinha: true, negotiating: false });
    expect(s.summon).toBeNull();
  });
  it('cada toque gasta 1 token; quem zera trava e não negocia mais', () => {
    const { ps } = open(2);
    toNegotiate(ps);
    ps[0].tokens = 3; ps[1].tokens = 50;
    taps(ps[0], 10);
    expect(s.summon!.negotiation!.meter).toBe(3);
    expect(ps[0]).toMatchObject({ tokens: 0, locked: true });
    taps(ps[1], 5);
    expect(s.summon!.negotiation!.meter).toBe(8);
    expect(ps[1].tokens).toBe(45);
  });
  it('quem chegou com poucos tokens não consegue encher o medidor sozinho', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps[0].tokens = 20; ps[1].tokens = 20;
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_FULL));
    tick(NEGOTIATE_MS);
    expect(m.target).toBe(4);
  });
  it('Diretor irredutível: medidor cheio não cancela, o extra vem inteiro', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_FULL));
    tick(0, IRREDUTIVEL);
    expect(m).toMatchObject({ target: 4, mudancinha: true, negotiating: false });
    expect(emit.banner).toHaveBeenLastCalledWith(expect.stringMatching(/irredut|não cedeu/i), expect.stringContaining('+2'));
    expect(s.summon).toBeNull();
  });
  it('Diretor irredutível também vale quando o medidor só chegou à metade', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_HALF));
    tick(NEGOTIATE_MS, IRREDUTIVEL);
    expect(m.target).toBe(4);
  });
  it('sorteio no limite: 0.25 já cede (a chance é 25%)', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps.forEach((p) => taps(p, NEGOTIATE_TAPS_FULL));
    tick(0, () => 0.25);
    expect(m.target).toBe(2);
  });
  it('sem negociar a metade, o sorteio nem é consultado', () => {
    const { ps } = open(2);
    toNegotiate(ps);
    const rng = vi.fn(() => 0);
    tick(NEGOTIATE_MS, rng);
    expect(rng).not.toHaveBeenCalled();
  });
  it('sem negociar o extra vem cheio', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    tick(NEGOTIATE_MS);
    expect(m).toMatchObject({ target: 4, mudancinha: true, negotiating: false });
  });
  it('ninguém chegou: extra cheio e a convocação encerra', () => {
    const { ps, m } = open(2);
    ps.forEach(away);
    tick(SUMMON_CALL_MS);
    expect(m.target).toBe(4);
    expect(s.summon).toBeNull();
    expect(emit.banner).toHaveBeenLastCalledWith(expect.any(String), expect.stringMatching(/Ninguém/));
  });
  it('demanda do Laboratório: extra cheio é +1 e reduzido é 0', () => {
    const a = open(2, demand('vibe', 1));
    toNegotiate(a.ps);
    tick(NEGOTIATE_MS);
    expect(a.m.target).toBe(2);
    s = createInitialState(); startSession(s);
    const b = open(2, demand('vibe', 1));
    toNegotiate(b.ps);
    b.ps.forEach((p) => taps(p, NEGOTIATE_TAPS_HALF));
    tick(NEGOTIATE_MS);
    expect(b.m.target).toBe(1);
  });
  it('o prazo vencer durante a negociação mantém a demanda falhada', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    m.status = 'failed';
    tick(NEGOTIATE_MS);
    expect(m).toMatchObject({ status: 'failed', target: 2 });
    expect(s.summon).toBeNull();
  });
  it('a demanda falhar durante a chamada cancela a negociação e libera o time', () => {
    const { ps, m } = open(2);
    m.status = 'failed';
    tick(0);
    expect(s.summon).toBeNull();
    expect(m.negotiating).toBe(false);
    expect(emit.banner).toHaveBeenLastCalledWith(expect.any(String), expect.stringMatching(/prazo|encerrada/i));
    expect(ps.every((p) => !p.freeWalk && !p.frozen)).toBe(true);
  });
  it('demanda do Laboratório não passa do teto se alguém cair durante a negociação', () => {
    const { ps, m } = open(2, demand('vibe', 1));
    toNegotiate(ps);
    disconnectPlayer(s, ps[1].name);
    tick(NEGOTIATE_MS);
    expect(m.target).toBe(1);
  });
  it('todos caem durante a janela: resolve e libera a convocação', () => {
    const { ps, m } = open(2);
    toNegotiate(ps);
    ps.forEach((p) => disconnectPlayer(s, p.name));
    tick(0);
    expect(s.summon).toBeNull();
    expect(m).toMatchObject({ target: 4, negotiating: false });
  });
  it('rajada de toques respeita o limite por segundo', () => {
    const { ps } = open(2);
    toNegotiate(ps);
    for (let i = 0; i < 40; i++) negotiateTap(s, ps[0].id);
    expect(s.summon!.negotiation!.meter).toBe(LECTURE_MAX_TAPS_PER_S);
  });
  it('quem não chegou não negocia', () => {
    const { ps } = open(2);
    inDir(ps[0]); away(ps[1]);
    tick(SUMMON_CALL_MS);
    negotiateTap(s, ps[1].id);
    expect(s.summon!.negotiation!.meter).toBe(0);
  });
  it('uma palestra planejada que vence durante a negociação começa depois', () => {
    const { ps } = open(2);
    s.summonPlan = [{ minute: 600, kind: 'lecture' }];
    s.dayElapsedMs = DAY_REAL_MS / 2;
    toNegotiate(ps);
    expect(s.summon!.kind).toBe('change');
    tick(NEGOTIATE_MS);
    expect(s.summon).toBeNull();
    tick(0);
    expect(s.summon!.kind).toBe('lecture');
  });
  it('F5 de quem negociava volta sentado na Sala da Diretoria', () => {
    const { ps } = open(2);
    toNegotiate(ps);
    Object.assign(ps[0], { frozen: false, x: MAP.spawn.x, y: MAP.spawn.y });
    onRejoin(s, ps[0]);
    expect(isInside(MAP.directorRoom, ps[0].x, ps[0].y)).toBe(true);
    expect(ps[0].frozen).toBe(true);
  });
});
