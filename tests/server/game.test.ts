import { describe, it, expect, beforeEach, vi } from 'vitest';
import { arriveY } from '../../shared/pong';
import { Game } from '../../server/game';
import { loadContent } from '../../server/content';
import { DAILY_MS, DAY_REAL_MS, DAYS, MORAL_START } from '../../shared/constants';
import { MAP, isInside } from '../../shared/map';
import type { CleanCase, CleanResult, InterviewEnd, InterviewStart, LabBox, CardInfo } from '../../shared/types';
import { LAB_ALL_REVEALED_PTS, LAB_BOX_GAP_MS, LAB_RACE_COST, LAB_RACE_MS, LAB_SEND_COST } from '../../shared/constants';
import { ALIGN_TAP_LIFT, INTERVIEW_GOAL, INTERVIEW_GRACE_MS, INTERVIEW_MIN_MS, INTERVIEW_TIME_MS } from '../../shared/constants';
import { MORAL_TASK_DONE, MORAL_TASK_FAILED, PTS_TASK_DONE } from '../../shared/constants';
import { LAKE_ASK_COST, LAKE_COOLDOWN_MS, MISHAP_MIN_GAP_MS } from '../../shared/constants';
import { NEGOTIATE_MS, CARD_PRICE, PONG_FIRST_MS, PONG_LATE_MS, PONG_SERVE_MS } from '../../shared/constants';
import { CLEAN_TIME_MS, MORAL_DUBIOUS_HARVEST, POSTIT_HOLD_OFFLINE_MS, PROCESS_HEADLINE, TOKENS_BASE } from '../../shared/constants';

const content = loadContent();
let g: Game;
let emit: {
  toast: ReturnType<typeof vi.fn<(id: string | null, t: string) => void>>; banner: ReturnType<typeof vi.fn<(a: string, b: string) => void>>;
  cleanCase: ReturnType<typeof vi.fn<(id: string, c: CleanCase) => void>>; cleanResult: ReturnType<typeof vi.fn<(id: string, r: CleanResult) => void>>;
  interviewStart: ReturnType<typeof vi.fn<(id: string, i: InterviewStart) => void>>; interviewEnd: ReturnType<typeof vi.fn<(id: string, e: InterviewEnd) => void>>;
  labRaceStart: ReturnType<typeof vi.fn<(id: string, r: { timeMs: number }) => void>>; labBoxResult: ReturnType<typeof vi.fn<(id: string, b: LabBox) => void>>;
  labRaceEnd: ReturnType<typeof vi.fn<(id: string) => void>>;
  lakeSay: ReturnType<typeof vi.fn<(id: string, m: { question: string; answer: string }) => void>>;
  mishap: ReturnType<typeof vi.fn<(m: { playerId: string; anim: string; emoji: string; ms: number }) => void>>;
  shopDeal: ReturnType<typeof vi.fn<(id: string) => void>>; shopReveal: ReturnType<typeof vi.fn<(id: string, r: { slot: number; card: CardInfo }) => void>>;
};
const join = (name: string) => g.join(name, { code: 'vale', name, avatar: 0 });
/** Começa a sprint e pula a Daily do dia 1: o expediente fica rodando. */
const begin = (id = 'A') => {
  g.start(id); g.host(id, 'skip-day');
  for (const p of g.state.players.values()) Object.assign(p, { x: MAP.spawn.x, y: MAP.spawn.y });
};

function run(ms: number, step = 1000) {
  for (let t = 0; t < ms; t += step) g.tick(step);
}

beforeEach(() => {
  emit = {
    toast: vi.fn(), banner: vi.fn(), cleanCase: vi.fn(), cleanResult: vi.fn(), interviewStart: vi.fn(), interviewEnd: vi.fn(),
    labRaceStart: vi.fn(), labBoxResult: vi.fn(), labRaceEnd: vi.fn(), lakeSay: vi.fn(), mishap: vi.fn(), shopDeal: vi.fn(), shopReveal: vi.fn(),
  };
  g = new Game({ content, roomCode: 'vale', rng: () => 0.99, emit });
});

describe('Game', () => {
  it('sessão completa: 5 dailies e 5 dias, termina em ceremony com 2 prêmios', () => {
    join('A'); join('B');
    g.start('A');
    expect(g.snapshot().phase).toBe('daily');
    expect(g.snapshot().missions.length).toBeGreaterThan(0);
    run(DAYS * (DAY_REAL_MS + DAILY_MS) + 5000);
    const s = g.snapshot();
    expect(s.phase).toBe('ceremony');
    expect(s.ceremony!.awards).toHaveLength(2);
  });
  it('quem aperta start vira host; start fora do lobby é ignorado', () => {
    join('A'); join('B');
    g.start('B');
    g.start('A');
    const ps = g.snapshot().players;
    expect(ps.find((p) => p.name === 'B')!.isHost).toBe(true);
    expect(ps.find((p) => p.name === 'A')!.isHost).toBe(false);
  });
  it('só o host pausa; pausado, tick não anda o relógio', () => {
    join('A'); join('B');
    begin();
    g.host('B', 'pause');
    expect(g.snapshot().paused).toBe(false);
    g.host('A', 'pause');
    const before = g.snapshot().minuteOfDay;
    g.tick(60_000);
    expect(g.snapshot().minuteOfDay).toBe(before);
    g.host('A', 'resume');
    g.tick(60_000);
    expect(g.snapshot().minuteOfDay).toBeGreaterThan(before);
  });
  it('todos desconectam → autoPaused; reconexão retoma', () => {
    join('A');
    begin();
    g.disconnect('A');
    const before = g.snapshot().minuteOfDay;
    g.tick(60_000);
    expect(g.snapshot().minuteOfDay).toBe(before);
    g.join('A2', { code: 'vale', name: 'A', avatar: 0 });
    g.tick(60_000);
    expect(g.snapshot().minuteOfDay).toBeGreaterThan(before);
  });
  it('skip-day pelo host leva ao daily com manchete', () => {
    join('A');
    begin();
    g.host('A', 'skip-day');
    const s = g.snapshot();
    expect(s.phase).toBe('daily');
    expect(content.headlines).toContain(s.daily!.headline);
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
    expect(s.day).toBe(2);
  });
  it('missões ativas no fim do dia viram failed', () => {
    join('A');
    begin();
    const before = g.state.missions;
    g.host('A', 'skip-day');
    expect(before.every((m) => m.status !== 'active')).toBe(true);
    expect(g.snapshot().daily!.failed).toBe(before.length);
  });
  it('reset volta ao lobby mantendo conectados', () => {
    join('A'); join('B');
    begin();
    g.host('A', 'reset');
    const s = g.snapshot();
    expect(s.phase).toBe('lobby');
    expect(s.players).toHaveLength(2);
    expect(s.moral).toBe(MORAL_START);
  });
  it('move de jogador congelado é ignorado; move fora do mapa é limitado', () => {
    join('A');
    begin();
    g.move('A', { x: -500, y: 99999, dir: 'left', moving: true });
    let p = g.snapshot().players[0];
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeLessThan(30 * 32);
    g.state.players.get(p.id)!.frozen = true;
    g.move('A', { x: 300, y: 300, dir: 'left', moving: true });
    p = g.snapshot().players[0];
    expect(p.x).not.toBe(300);
  });
  it('snapshot não expõe socketId nem stats', () => {
    join('A');
    const p = g.snapshot().players[0] as unknown as Record<string, unknown>;
    expect(p.socketId).toBeUndefined();
    expect(p.stats).toBeUndefined();
  });
  it('chat: trim, corta em 140, ignora vazio, conta stats', () => {
    join('A');
    expect(g.chat('A', '   ')).toBeNull();
    const m = g.chat('A', '  ' + 'x'.repeat(200));
    expect(m!.text).toHaveLength(140);
    expect(g.state.players.get(m!.playerId)!.stats.chats).toBe(1);
  });
  it('emote: índice inválido → null; moral sobe até o limite diário', () => {
    join('A');
    begin();
    expect(g.emote('A', 9)).toBeNull();
    for (let i = 0; i < 10; i++) g.emote('A', 0);
    expect(g.snapshot().moral).toBe(MORAL_START + 5);
  });
  it('plantar pelo Game manda toast ao jogador', () => {
    join('A');
    begin();
    const pl = g.snapshot().plots[0];
    g.move('A', { x: pl.x, y: pl.y + 20, dir: 'up', moving: false });
    g.interact('A', { kind: 'plot', id: 0 });
    expect(g.snapshot().plots[0].state).toBe('growing');
    expect(emit.toast).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('plantada'));
  });
  it('socket desconhecido não quebra nada', () => {
    expect(() => { g.move('x', { x: 1, y: 1, dir: 'up', moving: false }); g.interact('x', { kind: 'plot', id: 0 }); g.chat('x', 'oi'); g.host('x', 'pause'); }).not.toThrow();
  });
});

describe('Daily no Game', () => {
  const ids = () => [...g.state.players.values()].map((p) => p.socketId!);
  it('start com regras: snapshot.rules e daily no dia 1 com todos sentados na sala', () => {
    join('A'); join('B');
    g.start('A', { groupAreas: ['pantano'], individualTasks: 1, days: 2, dayMinutes: 3, surprises: 8 });
    const s = g.snapshot();
    expect(s.phase).toBe('daily');
    expect(s.rules).toEqual({ groupAreas: ['pantano'], individualTasks: 1, days: 2, dayMinutes: 3, surprises: 8 });
    expect(s.daily).toBeNull();
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
    expect(s.missions.map((m) => m.type)).toEqual(['process']);
    for (const p of g.state.players.values()) {
      expect(p.frozen).toBe(true);
      expect(isInside(MAP.meetingRoom, p.x, p.y)).toBe(true);
    }
    const [a, b] = [...g.state.players.values()];
    expect(a.x !== b.x || a.y !== b.y).toBe(true);
  });
  it('start com regras inválidas usa os padrões', () => {
    join('A');
    g.start('A', { days: 'x' } as never);
    expect(g.snapshot().rules.days).toBe(5);
  });
  it('move ignorado na daily', () => {
    join('A');
    g.start('A');
    const p = [...g.state.players.values()][0];
    const x0 = p.x;
    g.move('A', { x: x0 + 10, y: p.y, dir: 'right', moving: true });
    expect(p.x).toBe(x0);
  });
  it('todos conectados clicam Bora: expediente começa e todos levantam', () => {
    join('A'); join('B');
    g.start('A');
    g.dailyReady('A');
    expect(g.snapshot().phase).toBe('daily');
    expect(g.snapshot().dailyReady).toHaveLength(1);
    g.dailyReady('A');
    expect(g.snapshot().dailyReady).toHaveLength(1);
    g.dailyReady('B');
    expect(g.snapshot().phase).toBe('day');
    for (const p of g.state.players.values()) expect(p.frozen).toBe(false);
  });
  it('quem caiu não trava a daily', () => {
    join('A'); join('B');
    g.start('A');
    g.dailyReady('A');
    g.disconnect('B');
    g.tick(100);
    expect(g.snapshot().phase).toBe('day');
  });
  it('quem entra na daily senta na sala', () => {
    join('A');
    g.start('A');
    join('B');
    const b = [...g.state.players.values()].find((p) => p.name === 'B')!;
    expect(b.frozen).toBe(true);
    expect(isInside(MAP.meetingRoom, b.x, b.y)).toBe(true);
  });
  it('resumo de ontem traz a variação de Moral do dia', () => {
    join('A');
    g.start('A', { groupAreas: ['plantacao'], individualTasks: 0, days: 3, dayMinutes: 10, surprises: 8 });
    g.host('A', 'skip-day');
    g.state.moral = 70;
    g.host('A', 'skip-day');
    expect(g.snapshot().daily!.moralDelta).toBe(70 - 50 - 10);
  });
  it('quem recarrega na daily volta a sentar sem ocupar a cadeira de outro', () => {
    join('A'); join('B'); join('C');
    g.start('A');
    g.disconnect('A'); g.disconnect('B');
    join('A'); join('B');
    const spots = [...g.state.players.values()].map((p) => `${p.x},${p.y}`);
    expect(new Set(spots).size).toBe(3);
    for (const p of g.state.players.values()) expect(p.frozen).toBe(true);
  });
  it('dailyReady fora da daily é ignorado', () => {
    join('A');
    begin();
    g.dailyReady('A');
    expect(g.snapshot().dailyReady).toEqual([]);
    expect(g.snapshot().phase).toBe('day');
  });
  it('sprint de 1 dia: daily → dia → cerimônia', () => {
    join('A');
    g.start('A', { groupAreas: ['plantacao'], individualTasks: 0, days: 1, dayMinutes: 3, surprises: 8 });
    run(DAILY_MS);
    expect(g.snapshot().phase).toBe('day');
    run(180_000 + 1000);
    expect(g.snapshot().phase).toBe('ceremony');
    expect(ids()).toHaveLength(1);
  });
  it('resumo de ontem aparece na daily do dia 2', () => {
    join('A');
    begin();
    g.host('A', 'skip-day');
    const s = g.snapshot();
    expect(s.phase).toBe('daily');
    expect(s.day).toBe(2);
    expect(s.daily!.day).toBe(1);
    g.host('A', 'skip-day');
    expect(g.snapshot().daily).toBeNull();
  });
});

describe('tarefas individuais no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const harvestOne = (name: string) => {
    const pl = g.state.plots[0];
    pl.state = 'ready';
    g.move(name, { x: pl.x, y: pl.y + 20, dir: 'up', moving: false });
    g.interact(name, { kind: 'plot', id: 0 });
  };
  it('a Daily do dia 1 já tem as tarefas de cada um no snapshot', () => {
    join('A'); join('B');
    g.start('A', { groupAreas: ['plantacao'], individualTasks: 2, days: 5, dayMinutes: 10, surprises: 8 });
    for (const p of g.snapshot().players) expect(p.tasks).toHaveLength(2);
  });
  it('colher conclui tarefa de dashboard: +3 Moral, +5 ⭐, toast e stats', () => {
    join('A');
    begin();
    g.state.tasks.set(me('A').id, [{ type: 'harvest', target: 1, progress: 0, done: false }]);
    const moral = g.state.moral; const pts = me('A').points;
    harvestOne('A');
    expect(g.state.tasks.get(me('A').id)![0].done).toBe(true);
    expect(g.state.moral).toBe(moral + MORAL_TASK_DONE);
    expect(me('A').points - pts).toBeGreaterThanOrEqual(PTS_TASK_DONE + 10);
    expect(me('A').stats.tasksDone).toBe(1);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Tarefa individual concluída'));
  });
  it('quem entra no meio do dia recebe tarefas; quem cai e volta mantém', () => {
    join('A');
    begin();
    join('B');
    const b = me('B');
    expect(g.state.tasks.get(b.id)).toHaveLength(2);
    g.state.tasks.get(b.id)![0].progress = 1;
    const before = JSON.stringify(g.state.tasks.get(b.id));
    g.disconnect('B');
    join('B');
    expect(JSON.stringify(g.state.tasks.get(me('B').id))).toBe(before);
  });
  it('fim do dia: resumo na daily seguinte com done/total; skip-day duas vezes não cobra duas vezes', () => {
    join('A');
    begin();
    g.state.missions = [];
    g.state.tasks.set(me('A').id, [
      { type: 'harvest', target: 1, progress: 1, done: true },
      { type: 'clean', target: 1, progress: 0, done: false },
    ]);
    const moral = g.state.moral;
    g.host('A', 'skip-day');
    expect(g.snapshot().daily!.tasks).toEqual({ [me('A').id]: { done: 1, total: 2 } });
    expect(g.state.moral).toBe(moral + MORAL_TASK_FAILED);
    const after = g.state.moral;
    g.host('A', 'skip-day');
    expect(g.state.moral).toBe(after);
    expect(g.state.tasks.get(me('A').id)).toHaveLength(2);
  });
});

describe('pontos e tokens nas ações', () => {
  const plot0 = () => g.snapshot().plots[0];
  const nearPlot = (name: string) => g.move(name, { x: plot0().x, y: plot0().y + 20, dir: 'up', moving: false });
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  // Teleporta sem cobrar (salto > TELEPORT_PX) para perto do canteiro 0.
  beforeEach(() => { join('A'); join('B'); begin(); nearPlot('A'); nearPlot('B'); });

  it('colher rápido dá 20 ⭐ (10 + bônus cheio)', () => {
    g.interact('A', { kind: 'plot', id: 0 });
    for (let i = 0; i < 3; i++) { g.tick(30_000); if (plot0().state === 'growing') g.interact('A', { kind: 'plot', id: 0 }); }
    expect(plot0().state).toBe('ready');
    g.interact('A', { kind: 'plot', id: 0 });
    expect(me('A').points).toBe(20);
  });
  it('ação gasta 5 tokens', () => {
    g.interact('A', { kind: 'plot', id: 0 });
    expect(me('A').tokens).toBe(95);
  });
  it('regar o canteiro de outro dá 3 ⭐', () => {
    g.interact('A', { kind: 'plot', id: 0 });
    g.interact('B', { kind: 'plot', id: 0 });
    expect(me('B').points).toBe(3);
  });
  it('travado não interage e recebe toast de limite', () => {
    Object.assign(me('A'), { tokens: 0, locked: true });
    g.interact('A', { kind: 'plot', id: 0 });
    expect(plot0().state).toBe('empty');
    expect(emit.toast).toHaveBeenLastCalledWith(me('A').id, expect.stringContaining('Limite de uso'));
  });
  it('andar 400 px em passos de 40 gasta 10 tokens', () => {
    const a = me('A');
    const x0 = a.x, y0 = a.y;
    for (let i = 1; i <= 10; i++) g.move('A', { x: x0 + 40 * i, y: y0, dir: 'right', moving: true });
    expect(a.tokens).toBeCloseTo(90);
  });
  it('salto de 500 px não gasta (teleporte)', () => {
    const a = me('A');
    g.move('A', { x: a.x + 500, y: a.y, dir: 'right', moving: true });
    expect(a.tokens).toBe(100);
  });
  it('move travado é ignorado', () => {
    const a = me('A');
    Object.assign(a, { tokens: 0, locked: true });
    const x0 = a.x;
    g.move('A', { x: x0 + 30, y: a.y, dir: 'right', moving: true });
    expect(a.x).toBe(x0);
  });
  it('andar até zerar trava no meio do caminho', () => {
    const a = me('A');
    a.tokens = 1;
    const x0 = a.x;
    g.move('A', { x: x0 + 40, y: a.y, dir: 'right', moving: true });
    expect(a.locked).toBe(true);
    g.move('A', { x: x0 + 80, y: a.y, dir: 'right', moving: true });
    expect(a.x).toBe(x0 + 40);
  });
  it('novo dia reabastece tokens', () => {
    Object.assign(me('A'), { tokens: 0, locked: true });
    g.host('A', 'skip-day'); g.host('A', 'skip-day');
    expect(me('A')).toMatchObject({ tokens: 100, locked: false });
  });
  it('upgrade manda toast para o jogador', () => {
    me('A').points = 45;
    g.state.plots[0].state = 'ready';
    g.interact('A', { kind: 'plot', id: 0 });
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Upgrade'));
  });
  it('activeMs avança só no dia e despausado', () => {
    g.tick(1000);
    expect(g.state.activeMs).toBe(1000);
    g.host('A', 'pause'); g.tick(1000);
    expect(g.state.activeMs).toBe(1000);
  });
  it('snapshot expõe points/tokens/tokensMax/locked', () => {
    expect(g.snapshot().players[0]).toMatchObject({ points: 0, tokens: 100, tokensMax: 100, locked: false });
  });
});

describe('convocação no Game', () => {
  beforeEach(() => { join('A'); join('B'); begin(); });
  it('pausa: Game.tick com paused não avança chamado nem palestra', () => {
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    expect(g.snapshot().summon?.phase).toBe('calling');
    const rem = g.state.summon!.remainingMs;
    g.host('A', 'pause');
    g.tick(5000);
    expect(g.state.summon!.remainingMs).toBe(rem);
  });
  it('lectureTap pelo socket conta na palestra', () => {
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    for (const p of g.state.players.values()) Object.assign(p, { x: MAP.meetingRoom.x + 40, y: MAP.meetingRoom.y + 40 });
    g.tick(100);
    expect(g.state.summon!.phase).toBe('lecture');
    g.lectureTap('A');
    expect(g.snapshot().summon!.teamTaps).toBe(1);
  });
  it('fim do dia cancela a convocação', () => {
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    g.host('A', 'skip-day');
    expect(g.state.summon).toBeNull();
    g.host('A', 'skip-day');
    for (const p of g.state.players.values()) expect(p.frozen).toBe(false);
  });
});

describe('alinhamento no Game', () => {
  beforeEach(() => { join('A'); join('B'); begin(); });
  const toAlign = () => {
    g.state.summonPlan = [{ minute: 0, kind: 'alignment' }];
    g.tick(100);
    for (const p of g.state.players.values()) Object.assign(p, { x: MAP.meetingRoom.x + 40, y: MAP.meetingRoom.y + 40 });
    g.tick(100);
  };
  const myPiece = (name: string) => {
    const id = [...g.state.players.values()].find((p) => p.name === name)!.id;
    return g.snapshot().summon!.align!.pieces.find((x) => x.playerId === id)!;
  };
  it('alinhamento aparece no snapshot e alignTap sobe a peça', () => {
    toAlign();
    const sm = g.snapshot().summon!;
    expect(sm).toMatchObject({ kind: 'alignment', phase: 'align' });
    expect(sm.align!.pieces).toHaveLength(2);
    const y0 = myPiece('A').y;
    g.alignTap('A');
    expect(myPiece('A').y).toBeCloseTo(y0 + ALIGN_TAP_LIFT);
  });
  it('alignTap pausado é ignorado', () => {
    toAlign();
    g.host('A', 'pause');
    const y0 = myPiece('A').y;
    g.alignTap('A');
    expect(myPiece('A').y).toBe(y0);
  });
  it('fim do dia no meio do alinhamento descongela todos sem prêmio', () => {
    toAlign();
    const pts = [...g.state.players.values()].find((p) => p.name === 'A')!.points;
    g.host('A', 'skip-day');
    expect(g.state.summon).toBeNull();
    g.host('A', 'skip-day');
    for (const p of g.state.players.values()) expect(p.frozen).toBe(false);
    expect([...g.state.players.values()].find((p) => p.name === 'A')!.points).toBe(pts);
  });
});

describe('pódio', () => {
  const toCeremony = () => {
    for (let i = 0; i < 30 && g.state.phase !== 'ceremony'; i++) g.host('A', 'skip-day');
    if (g.state.phase !== 'ceremony') g.tick(DAILY_MS + 1);
    expect(g.state.phase).toBe('ceremony');
  };
  const setPts = (pts: Record<string, number>) => {
    for (const p of g.state.players.values()) if (p.name in pts) p.points = pts[p.name];
  };
  it('pódio tem top 3 ordenado por pontos', () => {
    ['A', 'B', 'C', 'D'].forEach(join);
    begin();
    setPts({ A: 10, B: 40, C: 25, D: 25 });
    toCeremony();
    expect(g.state.ceremony!.podium.map((e) => [e.playerName, e.points])).toEqual([['B', 40], ['C', 25], ['D', 25]]);
    expect(g.state.ceremony!.podium[0]).toHaveProperty('avatar');
  });
  it('com 2 jogadores, o pódio tem 2', () => {
    join('A'); join('B');
    begin();
    toCeremony();
    expect(g.state.ceremony!.podium).toHaveLength(2);
  });
});

describe('mina no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const tp = (name: string, x: number, y: number) => g.move(name, { x, y, dir: 'up', moving: false });
  const toBlock = (name: string, i = 0) => tp(name, MAP.mineBlocks[i].x, MAP.mineBlocks[i].y + 10);
  const toStation = (name: string) => tp(name, MAP.station.x, MAP.station.y + 10);
  const toPlot = (name: string) => tp(name, g.state.plots[0].x, g.state.plots[0].y + 20);
  const file = (kind: 'raw' | 'clean' | 'dubious') => ({ kind, name: 'f.csv', defectId: content.defects[0].id });
  const openClean = (name: string) => { me(name).bag = [file('raw')]; toStation(name); g.interact(name, { kind: 'station' }); };
  beforeEach(() => { join('A'); join('B'); begin(); });

  it('minerar gasta 5 tokens e dá 1 ⭐', () => {
    toBlock('A');
    const t0 = me('A').tokens;
    g.interact('A', { kind: 'block', id: 0 });
    expect(me('A').bag).toHaveLength(1);
    expect(me('A').tokens).toBe(t0 - 5);
    expect(me('A').points).toBe(1);
  });
  it('limpar envia cleanCase só para o jogador', () => {
    openClean('A');
    expect(emit.cleanCase).toHaveBeenCalledTimes(1);
    expect(emit.cleanCase.mock.calls[0][0]).toBe(me('A').id);
    expect(g.snapshot().station.busyBy).toBe(me('A').id);
  });
  it('limpar certo dá 5 ⭐ e avança a missão clean', () => {
    openClean('A');
    const c = g.state.missions.find((m) => m.type === 'clean')!;
    g.cleanAnswer('A', g.state.cleaning!.correct);
    expect(me('A').points).toBe(5);
    expect(c.progress).toBe(1);
    expect(emit.cleanResult).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ ok: true }));
  });
  it('regar com duvidosos dá 5 ⭐ uma vez por canteiro', () => {
    toPlot('A');
    g.interact('A', { kind: 'plot', id: 0 });
    me('A').bag = [file('dubious'), file('dubious')];
    g.interact('A', { kind: 'plot', id: 0 });
    g.interact('A', { kind: 'plot', id: 0 });
    expect(me('A').points).toBe(5);
    expect(me('A').stats.dubiousUsed).toBe(1);
    expect(me('A').bag).toHaveLength(1);
  });
  it('colher canteiro limpo dá +5 extra e avança clean-harvest', () => {
    g.state.day = 2;
    g.state.missions.push({ id: 'x', templateId: 'diretoria', type: 'clean-harvest', title: 'D', description: '', target: 2, progress: 0, deadlineMin: 1080, status: 'active', mudancinha: false });
    toPlot('A');
    g.interact('A', { kind: 'plot', id: 0 });
    me('A').bag = [file('clean')];
    g.interact('A', { kind: 'plot', id: 0 });
    g.state.plots[0].state = 'ready';
    const before = me('A').points;
    g.interact('A', { kind: 'plot', id: 0 });
    expect(me('A').points - before).toBe(10 + 10 + 5); // colheita + bônus de velocidade + dados limpos
    expect(g.state.missions.find((m) => m.id === 'x')!.progress).toBe(1);
  });
  it('colher canteiro duvidoso baixa a Moral em 3', () => {
    toPlot('A');
    g.interact('A', { kind: 'plot', id: 0 });
    me('A').bag = [file('dubious')];
    g.interact('A', { kind: 'plot', id: 0 });
    g.state.plots[0].state = 'ready';
    const moral = g.state.moral;
    g.interact('A', { kind: 'plot', id: 0 });
    expect(g.state.moral).toBe(moral + MORAL_DUBIOUS_HARVEST);
  });
  it('quem está limpando não anda nem interage', () => {
    openClean('A');
    const x = me('A').x;
    g.move('A', { x: x + 20, y: me('A').y, dir: 'right', moving: true });
    expect(me('A').x).toBe(x);
    g.interact('A', { kind: 'station' });
    expect(emit.cleanCase).toHaveBeenCalledTimes(1);
  });
  it('convocação durante a limpeza devolve os tokens, mantém o arquivo e libera a estação', () => {
    openClean('A');
    expect(me('A').tokens).toBe(TOKENS_BASE - 5);
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    expect(g.state.summon).not.toBeNull();
    expect(g.state.cleaning).toBeNull();
    expect(me('A').bag[0].kind).toBe('raw');
    expect(me('A').tokens).toBeGreaterThanOrEqual(TOKENS_BASE - 0.001);
    expect(emit.cleanResult).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ cancelled: true }));
  });
  it('F5 rápido (mesma aba assume o boneco) cancela a limpeza do socket antigo', () => {
    openClean('A');
    const id = me('A').id;
    g.state.players.get(id)!.token = 'tk';
    g.join('A-novo', { code: 'vale', name: 'A', avatar: 0, token: 'tk' });
    expect(g.state.cleaning).toBeNull();
    expect(g.state.players.get(id)!.tokens).toBe(TOKENS_BASE);
  });
  it('desconectar durante a limpeza cancela igual', () => {
    openClean('A');
    g.disconnect('A');
    expect(g.state.cleaning).toBeNull();
    expect(me('A').tokens).toBe(TOKENS_BASE);
  });
  it('fim do dia cancela a limpeza', () => {
    openClean('A');
    g.host('A', 'skip-day');
    expect(g.state.cleaning).toBeNull();
    expect(me('A').bag[0].kind).toBe('raw');
  });
  it('tempo da limpeza não anda com o jogo pausado', () => {
    openClean('A');
    g.host('A', 'pause');
    g.tick(CLEAN_TIME_MS * 2);
    expect(g.state.cleaning).not.toBeNull();
    g.host('A', 'resume');
    g.tick(CLEAN_TIME_MS);
    expect(g.state.cleaning).toBeNull();
    expect(emit.cleanResult).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ ok: false }));
  });
  it('reset do host durante a limpeza avisa o jogador (cancelled)', () => {
    openClean('A');
    g.host('A', 'reset');
    expect(g.state.cleaning).toBeNull();
    expect(emit.cleanResult).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ cancelled: true }));
  });
  it('resposta dada com o jogo pausado é aceita', () => {
    openClean('A');
    g.host('A', 'pause');
    g.cleanAnswer('A', g.state.cleaning!.correct);
    expect(g.state.cleaning).toBeNull();
    expect(me('A').bag[0].kind).toBe('clean');
  });
  it('snapshot não tem defectId em lugar nenhum', () => {
    openClean('A');
    me('B').bag = [file('clean')];
    const json = JSON.stringify(g.snapshot());
    expect(json).not.toContain('defectId');
    for (const d of content.defects) expect(json).not.toContain(`"${d.id}"`);
  });
});

describe('pântano no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const tp = (name: string, x: number, y: number) => g.move(name, { x, y, dir: 'up', moving: false });
  const toNpc = (name: string, i: number) => tp(name, MAP.npcs[i].x, MAP.npcs[i].y + 10);
  const toBoard = (name: string) => tp(name, MAP.processBoard.x, MAP.processBoard.y + 20);
  const pts = () => g.state.process!.postits;
  const real = (o: number) => pts().find((p) => p.order === o)!;
  const fake = () => pts().find((p) => p.order === -1)!;
  const handTo = (name: string) => { for (const p of pts()) p.at = { kind: 'hand', playerId: me(name).id }; };
  beforeEach(() => { join('A'); join('B'); begin(); });

  it('dia começa com processo e o snapshot mostra quadro vazio', () => {
    const p = g.snapshot().process!;
    expect(p.slots).toEqual([null, null, null, null, null]);
    expect(p.npcs).toHaveLength(4);
  });
  const started = () => emit.interviewStart.mock.calls.length > 0;
  it('E no personagem gasta 5 tokens e abre a cobrinha com frases', () => {
    toNpc('A', 0);
    const t0 = me('A').tokens;
    g.interact('A', { kind: 'npc', id: 0 });
    expect(me('A').tokens).toBe(t0 - 5);
    expect(emit.interviewStart).toHaveBeenCalledWith(me('A').id, expect.objectContaining({
      npcName: content.npcs[0].name, timeMs: INTERVIEW_TIME_MS, goal: INTERVIEW_GOAL,
    }));
    expect(emit.interviewStart.mock.calls[0][1].phrases.length).toBeGreaterThanOrEqual(8);
  });
  it('vencer dá 1 ⭐, post-it e dica que aparece no snapshot', () => {
    toNpc('A', 0);
    g.interact('A', { kind: 'npc', id: 0 });
    g.tick(INTERVIEW_MIN_MS);
    g.interviewResult('A', true);
    const pub = g.snapshot().players.find((p) => p.name === 'A')!;
    expect(me('A').points).toBe(1);
    expect(pub.hand).toHaveLength(1);
    expect(pub.hints).toHaveLength(1);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ won: true }));
  });
  it('fluxo mapeado: E só fala, sem tokens e sem cobrinha', () => {
    g.state.process!.mapped = true;
    toNpc('A', 0);
    const t0 = me('A').tokens;
    g.interact('A', { kind: 'npc', id: 0 });
    expect(me('A').tokens).toBe(t0);
    expect(started()).toBe(false);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining(content.npcs[0].name));
  });
  it('sem tokens mostra o limite e não abre', () => {
    toNpc('A', 0);
    Object.assign(me('A'), { tokens: 0, locked: true });
    g.interact('A', { kind: 'npc', id: 0 });
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Limite'));
    expect(started()).toBe(false);
    expect(g.state.interviews.size).toBe(0);
  });
  it('entrevistando não anda nem usa o quadro', () => {
    toNpc('A', 0);
    g.interact('A', { kind: 'npc', id: 0 });
    const x = me('A').x;
    g.move('A', { x: x + 20, y: me('A').y, dir: 'left', moving: true });
    expect(me('A').x).toBe(x);
  });
  it.each([
    ['queda', () => g.disconnect('A')],
    ['reset do host', () => g.host('A', 'reset')],
    ['fim do dia', () => g.host('A', 'skip-day')],
  ])('interrompida por %s: tokens voltam e painel fecha (cancelled)', (_n, act) => {
    toNpc('A', 0);
    const t0 = me('A').tokens;
    g.interact('A', { kind: 'npc', id: 0 });
    act();
    expect(me('A').tokens).toBe(t0);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ cancelled: true }));
    expect(g.state.interviews.size).toBe(0);
  });
  it('convocação cancela a entrevista de quem foi chamado', () => {
    toNpc('A', 0);
    g.interact('A', { kind: 'npc', id: 0 });
    g.state.summon = {
      kind: 'lecture', align: null, onTimeIds: [], phase: 'calling', calledIds: [me('A').id], arrivedIds: [], remainingMs: 10_000, title: 't', teamTaps: 0, tapsPerCut: 30,
      taps: {}, callText: 'c', texts: ['x'], lectureElapsedMs: 0,
    };
    g.tick(100);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ cancelled: true }));
  });
  it('resultado com o jogo pausado pelo host ainda vale', () => {
    toNpc('A', 0);
    g.interact('A', { kind: 'npc', id: 0 });
    g.tick(INTERVIEW_MIN_MS);
    g.host('A', 'pause');
    g.interviewResult('A', true);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ won: true }));
    expect(g.snapshot().players.find((p) => p.name === 'A')!.hints).toHaveLength(1);
  });
  it('resultado sem entrevista aberta (ex.: cancelada por queda) fecha o painel do cliente', () => {
    g.interviewResult('A', true);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ cancelled: true }));
    expect(me('A').points).toBe(0);
    expect(g.snapshot().players.find((p) => p.name === 'A')!.hints).toHaveLength(0);
  });
  it('prazo estourado: derrota avisada ao jogador', () => {
    toNpc('A', 0);
    g.interact('A', { kind: 'npc', id: 0 });
    run(INTERVIEW_TIME_MS + INTERVIEW_GRACE_MS + 1000, 500);
    expect(emit.interviewEnd).toHaveBeenCalledWith(me('A').id, expect.objectContaining({ won: false }));
    expect(g.state.interviews.size).toBe(0);
  });
  it('passar avisa os dois', () => {
    toBoard('A'); toBoard('B');
    handTo('A');
    g.passPostits('A');
    expect(g.snapshot().players.find((p) => p.name === 'B')!.hand).toHaveLength(7);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('B'));
    expect(emit.toast).toHaveBeenCalledWith(me('B').id, expect.stringContaining('A'));
  });
  it('passar durante convocação pendente é bloqueado', () => {
    toBoard('A'); toBoard('B');
    handTo('A');
    g.state.summon = {
      kind: 'lecture', align: null, onTimeIds: [], phase: 'calling', calledIds: [me('A').id], arrivedIds: [], remainingMs: 10_000, title: 't', teamTaps: 0, tapsPerCut: 30,
      taps: {}, callText: 'c', texts: ['x'], lectureElapsedMs: 0,
    };
    g.passPostits('A');
    expect(g.snapshot().players.find((p) => p.name === 'B')!.hand).toHaveLength(0);
  });
  it('descartar falso dá 2 ⭐ e avisa', () => {
    toBoard('A');
    handTo('A');
    g.boardAction('A', { type: 'discard', postitId: fake().id });
    expect(me('A').points).toBe(2);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('fantasma'));
  });
  it('validar errado avisa o time com a contagem', () => {
    toBoard('A');
    handTo('A');
    [1, 0, 2, 3, 4].forEach((o, slot) => g.boardAction('A', { type: 'place', postitId: real(o).id, slot }));
    g.boardAction('A', { type: 'validate' });
    expect(emit.toast).toHaveBeenCalledWith(null, expect.stringContaining('3 de 5'));
  });
  it('mapear sem a missão do Pântano dá 5 ⭐ por post-it a cada um, +10 de Moral e banner', () => {
    g.state.missions = [];
    toBoard('A'); toBoard('B');
    handTo('A');
    [0, 1, 2].forEach((o) => g.boardAction('A', { type: 'place', postitId: real(o).id, slot: o }));
    g.passPostits('A');
    [3, 4].forEach((o) => g.boardAction('B', { type: 'place', postitId: real(o).id, slot: o }));
    const moral = g.state.moral;
    g.boardAction('B', { type: 'validate' });
    expect(me('A').points).toBe(15);
    expect(me('B').points).toBe(10);
    expect(g.state.moral).toBe(moral + 10);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('mapeado'), expect.any(String));
    expect(g.snapshot().process!.mapped).toBe(true);
  });
  it('com a missão do Pântano o processo mapeado conta na missão (+10 uma vez só)', () => {
    g.state.missions = [{ id: 'x', templateId: 'mapear-auditoria', type: 'process', title: 'P', description: '', target: 1, progress: 0, deadlineMin: 1080, status: 'active', mudancinha: false }];
    toBoard('A');
    handTo('A');
    [0, 1, 2, 3, 4].forEach((o) => g.boardAction('A', { type: 'place', postitId: real(o).id, slot: o }));
    const moral = g.state.moral;
    const ent = g.state.entregas;
    g.boardAction('A', { type: 'validate' });
    expect(g.state.moral).toBe(moral);
    g.tick(100);
    expect(g.state.missions[0].status).toBe('done');
    expect(g.state.moral).toBe(moral + 10);
    expect(g.state.entregas).toBe(ent + 1);
  });
  it('quem caiu recebe os pontos do que colocou', () => {
    toBoard('A'); toBoard('B');
    handTo('A');
    [0, 1, 2].forEach((o) => g.boardAction('A', { type: 'place', postitId: real(o).id, slot: o }));
    g.passPostits('A');
    g.disconnect('A');
    [3, 4].forEach((o) => g.boardAction('B', { type: 'place', postitId: real(o).id, slot: o }));
    g.boardAction('B', { type: 'validate' });
    expect(me('A').points).toBe(15);
  });
  it('daily do dia mapeado usa PROCESS_HEADLINE', () => {
    g.state.process!.mapped = true;
    run(DAY_REAL_MS + 1000);
    expect(g.snapshot().daily!.headline).toBe(PROCESS_HEADLINE);
  });
  it('dia novo troca o processo e esvazia mãos e quadro', () => {
    handTo('A');
    const first = g.state.process!.templateId;
    run(DAY_REAL_MS + DAILY_MS + 2000);
    expect(g.snapshot().phase).toBe('day');
    expect(g.state.process!.templateId).not.toBe(first);
    expect(g.snapshot().players.every((p) => p.hand.length === 0)).toBe(true);
  });
  it('reset volta process para null', () => {
    g.host('A', 'reset');
    expect(g.snapshot().process).toBeNull();
    expect(g.state.usedProcesses).toEqual([]);
  });
  it('pausa não conta a guarda da mão offline', () => {
    handTo('B');
    g.disconnect('B');
    g.host('A', 'pause');
    g.tick(POSTIT_HOLD_OFFLINE_MS + 1000);
    g.host('A', 'resume');
    g.tick(1000);
    expect(pts().every((p) => p.at.kind === 'hand')).toBe(true);
  });
  it('snapshot não revela verdade nem ordem', () => {
    toBoard('A');
    handTo('A');
    g.boardAction('A', { type: 'place', postitId: real(0).id, slot: 0 });
    const json = JSON.stringify(g.snapshot());
    expect(json).not.toContain('"order"');
    expect(json).not.toContain('"at"');
  });
});

describe('Laboratório no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const toTerminal = (name: string, i: number) => g.move(name, { x: MAP.labTerminals[i].x, y: MAP.labTerminals[i].y + 20, dir: 'up', moving: false });
  const open = (name: string, i = 0) => { toTerminal(name, i); g.interact(name, { kind: 'terminal', id: i }); };
  /** rng do Game fixo em 0.99: toda caixa é de tempo (até o limite) e depois pontos. Para frases, troca o rng. */
  const revealAll = (name: string) => {
    const run = g.state.lab.runs.get(me(name).id)!;
    for (const c of run.cards) c.revealed = true;
    g.labRaceEnd(name);
  };
  const placeCorrect = (name: string) => {
    const run = g.state.lab.runs.get(me(name).id)!;
    run.cards.filter((c) => c.order >= 0).forEach((c) => g.labAction(name, { type: 'place', cardId: c.id, slot: c.order }));
  };
  beforeEach(() => { join('A'); join('B'); begin(); });

  it('terminal cobra LAB_RACE_COST e emite labRaceStart', () => {
    toTerminal('A', 0);
    const t0 = me('A').tokens;
    g.interact('A', { kind: 'terminal', id: 0 });
    expect(me('A').tokens).toBe(t0 - LAB_RACE_COST);
    expect(emit.labRaceStart).toHaveBeenCalledWith(me('A').id, { timeMs: LAB_RACE_MS });
  });
  it('sem tokens não abre a corrida', () => {
    toTerminal('A', 0);
    Object.assign(me('A'), { tokens: 0, locked: true });
    g.interact('A', { kind: 'terminal', id: 0 });
    expect(emit.labRaceStart).not.toHaveBeenCalled();
    expect(g.state.lab.runs.size).toBe(0);
  });
  it('terminal ocupado avisa a outra pessoa', () => {
    open('A', 0);
    toTerminal('B', 0);
    g.interact('B', { kind: 'terminal', id: 0 });
    expect(emit.toast).toHaveBeenCalledWith(me('B').id, 'Terminal ocupado, pegue outro');
  });
  it('labBox de tokens soma até o máximo e repassa a caixa', () => {
    open('A');
    const a = me('A');
    a.tokens = a.tokensMax - 3;
    g.tick(LAB_BOX_GAP_MS);
    (g as unknown as { rng: () => number }).rng = () => 0.6;
    g.labBox('A');
    expect(a.tokens).toBe(a.tokensMax);
    expect(emit.labBoxResult).toHaveBeenCalledWith(a.id, { kind: 'tokens', n: 15 });
  });
  it('revelar tudo dá bônus e encerra a corrida', () => {
    open('A');
    const run = g.state.lab.runs.get(me('A').id)!;
    for (const c of run.cards.slice(1)) c.revealed = true;
    (g as unknown as { rng: () => number }).rng = () => 0.1;
    g.tick(LAB_BOX_GAP_MS);
    const p0 = me('A').points;
    g.labBox('A');
    expect(me('A').points).toBe(p0 + LAB_ALL_REVEALED_PTS);
    expect(emit.labRaceEnd).toHaveBeenCalledWith(me('A').id);
    expect(run.stage).toBe('build');
  });
  it('send sem tokens não envia', () => {
    open('A');
    revealAll('A');
    placeCorrect('A');
    Object.assign(me('A'), { tokens: 0, locked: true });
    g.labAction('A', { type: 'send' });
    expect(g.state.lab.runs.get(me('A').id)!.sends).toBe(0);
  });
  it('send cobra LAB_SEND_COST; acerto no 2º envio dá 25 pontos', () => {
    open('A');
    revealAll('A');
    const run = g.state.lab.runs.get(me('A').id)!;
    const trues = run.cards.filter((c) => c.order >= 0);
    trues.forEach((c) => g.labAction('A', { type: 'place', cardId: c.id, slot: (c.order + 1) % 5 }));
    const t0 = me('A').tokens;
    g.labAction('A', { type: 'send' });
    expect(me('A').tokens).toBe(t0 - LAB_SEND_COST);
    placeCorrect('A');
    const p0 = me('A').points;
    g.labAction('A', { type: 'send' });
    expect(run.stage).toBe('done');
    expect(me('A').points).toBe(p0 + 25);
  });
  it('convocação fecha a corrida e libera o terminal', () => {
    open('A');
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    expect(g.state.lab.terminals[0]).toBeNull();
    expect(g.state.lab.runs.get(me('A').id)!.stage).toBe('build');
    expect(emit.labRaceEnd).toHaveBeenCalledWith(me('A').id);
  });
  it('convocado a caminho não abre o terminal', () => {
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    open('A');
    expect(emit.labRaceStart).not.toHaveBeenCalled();
  });
  it('F5 rápido no meio da corrida (token assume o boneco) libera o terminal', () => {
    g.join('A2', { code: 'vale', name: 'Z', avatar: 0, token: 'tok' });
    g.move('A2', { x: MAP.labTerminals[1].x, y: MAP.labTerminals[1].y + 20, dir: 'up', moving: false });
    g.interact('A2', { kind: 'terminal', id: 1 });
    expect(g.state.lab.terminals[1]).not.toBeNull();
    const r = g.join('A3', { code: 'vale', name: 'Z', avatar: 0, token: 'tok' });
    expect(r.ok).toBe(true);
    expect(g.state.lab.terminals[1]).toBeNull();
    g.move('A3', { x: MAP.labTerminals[1].x + 30, y: MAP.labTerminals[1].y + 20, dir: 'up', moving: true });
    expect([...g.state.players.values()].find((p) => p.name === 'Z')!.x).toBe(MAP.labTerminals[1].x + 30);
  });
  it('queda libera o terminal', () => {
    open('A');
    g.disconnect('A');
    expect(g.state.lab.terminals[0]).toBeNull();
  });
  it('fim do dia descarta montagem e avisa', () => {
    open('A');
    g.labRaceEnd('A');
    g.host('A', 'skip-day');
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, 'O expediente acabou e o prompt ficou no rascunho.');
    expect(g.state.lab.runs.has(me('A').id)).toBe(false);
  });
  it('novo dia: pode jogar de novo', () => {
    open('A');
    revealAll('A');
    placeCorrect('A');
    g.labAction('A', { type: 'send' });
    g.labLeave('A');
    g.host('A', 'skip-day');
    g.host('A', 'skip-day');
    expect(g.state.phase).toBe('day');
    emit.labRaceStart.mockClear();
    open('A');
    expect(emit.labRaceStart).toHaveBeenCalled();
  });
  it('move bloqueado no terminal', () => {
    open('A');
    const { x, y } = me('A');
    g.move('A', { x: x + 30, y, dir: 'left', moving: true });
    expect(me('A').x).toBe(x);
    g.labLeave('A');
    g.move('A', { x: x + 30, y, dir: 'left', moving: true });
    expect(me('A').x).toBe(x + 30);
  });
  it('snapshot expõe lab do jogador e terminais', () => {
    open('A', 2);
    const snap = g.snapshot();
    expect(snap.labTerminals).toEqual([null, null, me('A').id]);
    expect(snap.players.find((p) => p.name === 'A')!.lab!.stage).toBe('race');
    expect(snap.players.find((p) => p.name === 'B')!.lab).toBeNull();
  });
  it('tick fecha corrida vencida e avisa o cliente', () => {
    open('A');
    run(LAB_RACE_MS + 3000, 500);
    expect(emit.labRaceEnd).toHaveBeenCalledWith(me('A').id);
  });
});

describe('mudancinha na Diretoria no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const toDir = (name: string) => g.move(name, { x: MAP.directorRoom.x + MAP.directorRoom.w / 2, y: MAP.directorRoom.y + MAP.directorRoom.h / 2, dir: 'up', moving: false });
  const demand = () => g.state.missions.find((m) => m.type === 'harvest')!;
  let dice = 0.1; // 0.1 abre a mudancinha; para negociar sem o Diretor ser irredutível, suba para 0.99 depois do trigger
  beforeEach(() => {
    dice = 0.1;
    g = new Game({ content, roomCode: 'vale', rng: () => dice, emit });
    join('A'); join('B'); begin();
    g.state.summonPlan = [];
  });
  const trigger = () => { const m = demand(); m.progress = m.target; g.tick(100); return m; };

  it('demanda na meta com sorte baixa abre a convocação da mudancinha', () => {
    const m = trigger();
    expect(g.state.summon?.kind).toBe('change');
    expect(m).toMatchObject({ negotiating: true, status: 'active' });
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('🔁'), expect.any(String));
  });
  it('o snapshot expõe a negociação', () => {
    const m = trigger();
    expect(g.snapshot().summon?.negotiation).toMatchObject({ missionTitle: m.title, extra: 2, meter: 0 });
  });
  it('negociar pelo Game enche o medidor e a demanda fecha sem crescer', () => {
    const m = trigger();
    dice = 0.99;
    const target = m.target;
    toDir('A'); toDir('B');
    g.tick(100);
    expect(g.state.summon?.phase).toBe('negotiate');
    for (let sec = 0; sec < 5; sec++) {
      g.tick(1000);
      for (let i = 0; i < 12; i++) { g.negotiateTap('A'); g.negotiateTap('B'); }
    }
    g.tick(100);
    g.tick(100);
    expect(g.state.summon).toBeNull();
    expect(m).toMatchObject({ status: 'done', target, mudancinha: true });
    expect(g.state.entregas).toBe(1);
  });
  it('sem negociar, a meta cresce e a demanda continua', () => {
    const m = trigger();
    const target = m.target;
    toDir('A'); toDir('B');
    g.tick(100);
    g.tick(NEGOTIATE_MS);
    expect(m).toMatchObject({ status: 'active', target: target + 2, mudancinha: true });
  });
  it('negociar com o jogo pausado é ignorado', () => {
    trigger();
    toDir('A'); toDir('B');
    g.tick(100);
    g.host('A', 'pause');
    g.negotiateTap('A');
    expect(g.state.summon?.negotiation?.meter).toBe(0);
  });
  it('fim do dia com a negociação em curso e o medidor cheio fecha a demanda', () => {
    const m = trigger();
    dice = 0.99;
    toDir('A'); toDir('B');
    g.tick(100);
    const neg = g.state.summon!.negotiation!;
    neg.meter = neg.full;
    g.host('A', 'skip-day');
    expect(m).toMatchObject({ status: 'done', negotiating: false });
    expect(g.state.entregas).toBeGreaterThanOrEqual(1);
    expect(g.state.summon).toBeNull();
  });
  it('fim do dia com a negociação em curso e sem negociar: a meta cresce e a demanda falha sem ficar "em negociação"', () => {
    const m = trigger();
    toDir('A'); toDir('B');
    g.tick(100);
    g.host('A', 'skip-day');
    expect(m).toMatchObject({ status: 'failed', negotiating: false });
  });
  it('fim do dia: demanda pronta que ninguém fechou ainda fecha em vez de falhar', () => {
    const m = demand();
    m.progress = m.target;
    g.host('A', 'skip-day');
    expect(m.status).toBe('done');
  });
  it('negociar sem convocação ativa não faz nada', () => {
    g.negotiateTap('A');
    expect(g.state.summon).toBeNull();
  });
});

describe('Orçamento da Diretoria (loja de cartas)', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const atShop = (name = 'A', points = 50) => {
    const p = me(name);
    Object.assign(p, { x: MAP.shop.x, y: MAP.shop.y, points });
    return p;
  };
  beforeEach(() => { join('A'); join('B'); begin(); });

  it('comprar perto do balcão cobra 20 ⭐, emite shopDeal e o snapshot ainda não revela a carta', () => {
    const p = atShop();
    g.shopBuy('A');
    expect(p.points).toBe(50 - CARD_PRICE);
    expect(p.pendingCard).not.toBeNull();
    expect(emit.shopDeal).toHaveBeenCalledWith(p.id);
    expect(JSON.stringify(g.snapshot())).not.toContain(p.pendingCard!);
  });
  it('escolher a carta emite shopReveal com a carta sorteada e limpa a pendência', () => {
    const p = atShop();
    g.shopBuy('A');
    const drawn = p.pendingCard!;
    g.shopPick('A', 1);
    expect(p.pendingCard).toBeNull();
    expect(emit.shopReveal).toHaveBeenCalledTimes(1);
    const [id, r] = emit.shopReveal.mock.calls[0];
    expect(id).toBe(p.id);
    expect(r.slot).toBe(1);
    expect(r.card.id).toBe(drawn);
  });
  it('comprar longe do balcão é ignorado', () => {
    const p = atShop();
    Object.assign(p, { x: MAP.spawn.x, y: MAP.spawn.y });
    g.shopBuy('A');
    expect(p).toMatchObject({ points: 50, pendingCard: null });
    expect(emit.shopDeal).not.toHaveBeenCalled();
  });
  it('comprar com pausa ou com convocação ativa é ignorado e avisa', () => {
    const p = atShop();
    g.host('A', 'pause');
    g.shopBuy('A');
    g.host('A', 'resume');
    g.state.summon = { kind: 'change' } as never;
    g.shopBuy('A');
    g.state.summon = null;
    expect(p).toMatchObject({ points: 50, pendingCard: null });
    expect(emit.toast).toHaveBeenCalledWith(p.id, expect.stringMatching(/reunião/i));
  });
  it('comprar em lobby ou na daily é ignorado', () => {
    const p = atShop();
    g.state.phase = 'daily';
    g.shopBuy('A');
    g.state.phase = 'lobby';
    g.shopBuy('A');
    expect(p).toMatchObject({ points: 50, pendingCard: null });
  });
  it('sem saldo avisa quanto falta e não cobra', () => {
    const p = atShop('A', CARD_PRICE - 1);
    g.shopBuy('A');
    expect(p).toMatchObject({ points: CARD_PRICE - 1, pendingCard: null });
    expect(emit.toast).toHaveBeenCalledWith(p.id, expect.stringContaining('20'));
  });
  it('escolher com a loja fechada mantém a carta pendente; ao reabrir o balcão as 3 cartas voltam', () => {
    const p = atShop();
    g.shopBuy('A');
    const card = p.pendingCard;
    emit.shopDeal.mockClear();
    g.host('A', 'pause');
    g.shopPick('A', 0);
    expect(p.pendingCard).toBe(card);
    expect(emit.shopReveal).not.toHaveBeenCalled();
    g.host('A', 'resume');
    g.shopOpen('A');
    expect(emit.shopDeal).toHaveBeenCalledWith(p.id);
  });
  it('abrir o balcão sem carta pendente não emite shopDeal', () => {
    atShop();
    g.shopOpen('A');
    expect(emit.shopDeal).not.toHaveBeenCalled();
  });
  it('comprar duas vezes seguidas só cobra uma', () => {
    const p = atShop();
    g.shopBuy('A');
    g.shopBuy('A');
    expect(p.points).toBe(50 - CARD_PRICE);
    expect(emit.shopDeal).toHaveBeenCalledTimes(2);
  });
  it('slot inválido (a, -1, 3, 1.5, null) é ignorado', () => {
    const p = atShop();
    g.shopBuy('A');
    for (const slot of ['a', -1, 3, 1.5, null, undefined, {}, [0]]) g.shopPick('A', slot);
    expect(p.pendingCard).not.toBeNull();
    expect(emit.shopReveal).not.toHaveBeenCalled();
    g.shopPick('A', 2);
    expect(emit.shopReveal).toHaveBeenCalledTimes(1);
  });
  it('jogador desconhecido não derruba nada', () => {
    g.shopBuy('ninguem'); g.shopPick('ninguem', 0); g.shopOpen('ninguem');
    expect(emit.shopDeal).not.toHaveBeenCalled();
  });
  it('🧊 vale até o fim do dia: skip-day zera scopeFrozen', () => {
    g.state.scopeFrozen = 2;
    g.host('A', 'skip-day');
    expect(g.state.scopeFrozen).toBe(0);
  });
  it('snapshot.topSpenderId acompanha quem mais gastou', () => {
    expect(g.snapshot().topSpenderId).toBeNull();
    me('A').stats.spent = 20;
    expect(g.snapshot().topSpenderId).toBe(me('A').id);
    me('B').stats.spent = 40;
    expect(g.snapshot().topSpenderId).toBe(me('B').id);
  });
  it('reset da sessão limpa pendingCard, spent e scopeFrozen', () => {
    const p = atShop();
    g.shopBuy('A');
    g.state.scopeFrozen = 1;
    g.host('A', 'reset');
    expect(g.state.scopeFrozen).toBe(0);
    const again = me('A');
    expect(again.pendingCard).toBeNull();
    expect(again.stats.spent).toBe(0);
    expect(p.id).toBe(again.id);
  });
});

describe('loja: carta paga no último dia', () => {
  it('carta ainda pendente quando a sessão acaba é estornada antes da cerimônia', () => {
    join('A'); join('B'); begin();
    const p = [...g.state.players.values()].find((x) => x.name === 'A')!;
    Object.assign(p, { x: MAP.shop.x, y: MAP.shop.y, points: 50 });
    g.shopBuy('A');
    expect(p.pendingCard).not.toBeNull();
    for (const q of g.state.players.values()) q.connected = true;
    run(DAYS * (DAY_REAL_MS + DAILY_MS) + 5000);
    expect(g.snapshot().phase).toBe('ceremony');
    expect(p.pendingCard).toBeNull();
    expect(p.stats.spent).toBe(0);
    expect(emit.toast).toHaveBeenCalledWith(p.id, expect.stringMatching(/estornada/));
  });
});

describe('Sala de Descompressão no Game', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const put = (name: string, pt: { x: number; y: number }) => Object.assign(me(name), { x: pt.x, y: pt.y });
  const toPong = () => { put('A', MAP.relax.pong); put('B', MAP.relax.pong); g.relaxJoin('A', 'pong'); g.relaxJoin('B', 'pong'); };

  it('ping-pong pelo Game: dois relaxJoin começam a partida; pongPaddle vai ao snapshot e pongHit rebate', () => {
    join('A'); join('B'); begin();
    toPong();
    expect(g.state.relax.pong.match?.players).toEqual([me('A').id, me('B').id]);
    g.pongPaddle('A', 0.25);
    expect(g.snapshot().relax.pong.match?.paddles).toEqual([0.25, 0.5]);
    g.tick(PONG_SERVE_MS);
    const f = g.state.relax.pong.match!.flight!;
    g.tick(f.startMs + f.durMs - g.state.relax.clockMs);
    g.relaxTap('B');
    expect(g.state.relax.pong.match?.rally).toBe(0);
    expect(g.pongHit('B', arriveY(f))).toBe(true);
    expect(g.state.relax.pong.match?.rally).toBe(1);
  });
  it('relaxJoin com lixo (null, 1, "x", {}) é ignorado', () => {
    join('A'); begin();
    put('A', MAP.relax.pong);
    for (const j of [null, 1, 'x', {}, undefined]) g.relaxJoin('A', j);
    expect(g.state.relax.pong.queue).toEqual([]);
    g.relaxStart('ninguem'); g.relaxTap('ninguem'); g.relaxLeave('ninguem'); g.relaxJoin('ninguem', 'pong');
    g.pongHit('ninguem', 0.5); g.pongPaddle('ninguem', 0.5);
    for (const j of [null, 'x', {}, undefined, NaN]) { g.pongHit('A', j); g.pongPaddle('A', j); }
  });
  it('no lobby dá para jogar ping-pong (o relógio da sala anda) e não dá Moral', () => {
    join('A'); join('B');
    expect(g.state.phase).toBe('lobby');
    toPong();
    const m = g.state.relax.pong.match!;
    expect(m.worth).toBe(false);
    m.score = [4, 0];
    const moral = g.state.moral;
    g.tick(PONG_SERVE_MS);
    g.tick(PONG_FIRST_MS + PONG_LATE_MS + 1);
    expect(g.state.relax.pong.match).toBeNull();
    expect(g.state.moral).toBe(moral);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Fim de jogo'));
  });
  it('start da sessão (Daily) cancela partida do lobby e todos ficam sentados na Daily', () => {
    join('A'); join('B');
    toPong();
    g.start('A');
    expect(g.state.relax.pong.match).toBeNull();
    expect(g.state.phase).toBe('daily');
    expect(isInside(MAP.meetingRoom, me('A').x, me('A').y)).toBe(true);
    expect(me('A').frozen).toBe(true);
    g.tick(100);
    expect(me('A').frozen).toBe(true);
  });
  it('convocação tira o jogador da partida e ele segue com freeWalk da convocação', () => {
    join('A'); join('B'); begin();
    toPong();
    g.state.summonPlan = [{ minute: 0, kind: 'lecture' }];
    g.tick(100);
    expect(g.state.summon).not.toBeNull();
    expect(g.state.relax.pong.match).toBeNull();
    for (const n of ['A', 'B']) {
      if (g.state.summon!.calledIds.includes(me(n).id)) expect(me(n)).toMatchObject({ freeWalk: true, frozen: false });
    }
  });
  it('queda no meio do ping-pong acaba a partida e destrava o outro', () => {
    join('A'); join('B'); begin();
    toPong();
    g.disconnect('A');
    expect(g.state.relax.pong.match).toBeNull();
    expect(me('B').frozen).toBe(false);
  });
  it('entrar na sala com demanda pendente dá aviso; com tudo done dá boas-vindas; andar dentro da sala não repete', () => {
    join('A'); begin();
    const door = MAP.relax.door;
    Object.assign(me('A'), { x: door.x - 20, y: door.y, tokens: 100 });
    emit.toast.mockClear();
    g.move('A', { x: door.x + 30, y: door.y, dir: 'right', moving: true });
    expect(emit.toast).toHaveBeenCalledTimes(1);
    expect(content.relax.warnings).toContain(emit.toast.mock.calls[0][1]);
    g.move('A', { x: door.x + 50, y: door.y, dir: 'right', moving: true });
    expect(emit.toast).toHaveBeenCalledTimes(1);
    g.move('A', { x: door.x - 20, y: door.y, dir: 'left', moving: true });
    for (const m of g.state.missions) m.status = 'done';
    g.move('A', { x: door.x + 30, y: door.y, dir: 'right', moving: true });
    expect(emit.toast).toHaveBeenLastCalledWith(me('A').id, content.relax.welcome);
  });
  it('no lobby, entrar na sala não dá aviso', () => {
    join('A');
    const door = MAP.relax.door;
    Object.assign(me('A'), { x: door.x - 20, y: door.y });
    g.move('A', { x: door.x + 30, y: door.y, dir: 'right', moving: true });
    expect(emit.toast).not.toHaveBeenCalled();
  });
  it('última demanda concluída solta o banner do pós-jogo uma vez', () => {
    join('A'); begin();
    const ms = g.state.missions;
    for (const m of ms.slice(1)) m.status = 'done';
    ms[0].status = 'active'; ms[0].progress = ms[0].target; ms[0].mudancinha = true;
    g.tick(100);
    g.tick(100);
    const calls = emit.banner.mock.calls.filter(([t]) => /Demandas do dia entregues/.test(t));
    expect(calls).toHaveLength(1);
  });
  it('fliperama pelo Game: começa, termina com resultado, recorde no snapshot; segundo vê ocupado', () => {
    join('A'); join('B'); begin();
    put('A', MAP.relax.arcade); put('B', MAP.relax.arcade);
    g.relaxJoin('A', 'arcade');
    g.relaxJoin('B', 'arcade');
    expect(emit.toast).toHaveBeenCalledWith(me('B').id, expect.stringMatching(/Fliperama ocupado.*A/));
    g.tick(10000);
    expect(g.arcadeEnd('A', 3)).toBe(true);
    expect(g.snapshot().relax.arcade).toMatchObject({ player: null, record: { name: 'A', score: 3 } });
    for (const j of [null, 'x', {}, undefined, NaN]) g.arcadeEnd('A', j);
    g.arcadeEnd('ninguem', 1);
  });
  it('recorde do fliperama zera quando o dia começa', () => {
    join('A'); begin();
    g.state.relax.arcade.record = { name: 'A', score: 40 };
    g.host('A', 'skip-day');
    g.dailyReady('A');
    g.tick(100);
    expect(g.state.phase).toBe('day');
    expect(g.state.relax.arcade.record).toBeNull();
  });
  it('batata quente pelo Game: fila, Começar, passar e estourar com fala do conteúdo', () => {
    join('A'); join('B'); join('C'); begin();
    for (const n of ['A', 'B', 'C']) { put(n, MAP.relax.potato); g.relaxJoin(n, 'potato'); }
    g.relaxStart('A');
    const m = g.state.relax.potato.match!;
    expect(m.players).toHaveLength(3);
    const holder = [...g.state.players.values()].find((p) => p.id === m.holder)!;
    expect(g.potatoPass(holder.socketId!, 'next')).toBe(true);
    for (const j of [null, 'x', {}, 3]) g.potatoPass(holder.socketId!, j);
    g.potatoPass('ninguem', 'next');
    g.tick(30000);
    expect(g.state.relax.potato.match).toBeNull();
    const lines = content.relax.potatoLines;
    expect(emit.toast.mock.calls.some(([, x]) => /assumiu a demanda/.test(x) && lines.some((l) => x.includes(l)))).toBe(true);
  });
  it('moralToday zera no dia seguinte', () => {
    join('A'); begin();
    g.state.relax.moralToday = 7;
    g.host('A', 'skip-day');
    g.dailyReady('A');
    g.tick(100);
    expect(g.state.phase).toBe('day');
    expect(g.state.relax.moralToday).toBe(0);
  });
  it('snapshot expõe relax', () => {
    join('A'); join('B'); begin();
    toPong();
    const r = g.snapshot().relax;
    expect(r.pong.match?.players).toEqual([me('A').id, me('B').id]);
    expect(r.moralLeft).toBe(10);
  });
});

describe('Head de Dados (Data lake em obras)', () => {
  const me = (name: string) => [...g.state.players.values()].find((p) => p.name === name)!;
  const atHead = (name: string) => Object.assign(me(name), { x: MAP.lake.head.x, y: MAP.lake.head.y + 8 });
  const ask = (name: string) => { g.lakeAsk(name); };
  const wait = () => g.tick(LAKE_COOLDOWN_MS);

  it('pergunta válida: gasta tokens, manda lakeSay só para quem perguntou e não toasta para os outros', () => {
    join('A'); join('B'); begin(); atHead('A');
    const before = me('A').tokens;
    ask('A');
    expect(me('A').tokens).toBe(before - LAKE_ASK_COST);
    expect(emit.lakeSay).toHaveBeenCalledTimes(1);
    const [id, m] = emit.lakeSay.mock.calls[0];
    expect(id).toBe(me('A').id);
    expect(content.lake.questions).toContain(m.question);
    expect(content.lake.answers).toContain(m.answer);
    expect(m.answer).not.toMatch(/\d{4}/);
  });
  it('intervalo: a segunda pergunta logo em seguida mostra o aviso do Head ocupado e não gasta token nem tarefa', () => {
    join('A'); begin(); atHead('A');
    g.state.tasks.set(me('A').id, [{ type: 'lake', target: 3, progress: 0, done: false }]);
    ask('A');
    const tokens = me('A').tokens;
    ask('A');
    expect(me('A').tokens).toBe(tokens);
    expect(g.state.tasks.get(me('A').id)![0].progress).toBe(1);
    expect(emit.lakeSay).toHaveBeenCalledTimes(1);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, content.lake.busy);
  });
  it('a tarefa lake conclui no alvo: +Moral, +⭐, toast; perguntar depois continua gastando token sem ganhar de novo', () => {
    join('A'); begin(); atHead('A');
    g.state.tasks.set(me('A').id, [{ type: 'lake', target: 2, progress: 0, done: false }]);
    const moral = g.state.moral;
    ask('A'); wait(); atHead('A'); ask('A');
    expect(g.state.tasks.get(me('A').id)![0]).toMatchObject({ progress: 2, done: true });
    expect(g.state.moral).toBe(moral + MORAL_TASK_DONE);
    expect(me('A').stats.tasksDone).toBe(1);
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Arrancar uma previsão do Head de Dados'));
    wait(); atHead('A');
    const tokens = me('A').tokens;
    ask('A');
    expect(me('A').tokens).toBe(tokens - LAKE_ASK_COST);
    expect(g.state.moral).toBe(moral + MORAL_TASK_DONE);
    expect(me('A').stats.tasksDone).toBe(1);
  });
  it('sem tokens: aviso de limite, sem resposta e sem consumir o intervalo', () => {
    join('A'); begin(); atHead('A');
    Object.assign(me('A'), { tokens: 0, locked: true });
    ask('A');
    expect(emit.lakeSay).not.toHaveBeenCalled();
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, expect.stringContaining('Limite de uso'));
  });
  it('lobby: o Head só atende em horário comercial; longe dele nada acontece', () => {
    join('A');
    atHead('A');
    ask('A');
    expect(emit.lakeSay).not.toHaveBeenCalled();
    expect(emit.toast).toHaveBeenCalledWith(me('A').id, content.lake.closed);
    emit.toast.mockClear();
    begin(); Object.assign(me('A'), { x: MAP.spawn.x, y: MAP.spawn.y });
    ask('A');
    expect(emit.lakeSay).not.toHaveBeenCalled();
    expect(emit.toast).not.toHaveBeenCalled();
  });
  it('quem está em entrevista, limpeza, laboratório, jogo da sala ou convocação não pergunta', () => {
    join('A'); begin(); atHead('A');
    const id = me('A').id;
    g.state.interviews.set(id, {} as never);
    ask('A');
    g.state.interviews.delete(id);
    g.state.lab.terminals.push(id);
    ask('A');
    g.state.lab.terminals.length = 0;
    me('A').frozen = true;
    ask('A');
    expect(emit.lakeSay).not.toHaveBeenCalled();
    me('A').frozen = false;
    ask('A');
    expect(emit.lakeSay).toHaveBeenCalledTimes(1);
  });
  it('lakeAsk de quem não existe não derruba', () => {
    expect(() => g.lakeAsk('ninguem')).not.toThrow();
  });
});

describe('Surpresas no escritório', () => {
  const shoot = () => { g.state.mishap.nextMs = 0; g.tick(100); };
  beforeEach(() => { join('A'); join('B'); begin(); });
  it('o dia arma o relógio pela regra (8 em 10 min) e o botão começa ligado', () => {
    expect(g.snapshot().surprises).toBe(true);
    const avg = 600000 / 9;
    expect(g.state.mishap.nextMs).toBeGreaterThanOrEqual(avg * 0.5 - 1);
    expect(g.state.mishap.nextMs).toBeLessThanOrEqual(avg + 1);
    expect(g.state.mishap.nextMs).toBeGreaterThanOrEqual(MISHAP_MIN_GAP_MS);
  });
  it('só o host liga e desliga; some do lobby; lixo não derruba', () => {
    g.host('B', 'toggle-surprises');
    expect(g.snapshot().surprises).toBe(true);
    g.host('A', 'toggle-surprises');
    expect(g.snapshot().surprises).toBe(false);
    g.host('A', 'toggle-surprises');
    expect(g.snapshot().surprises).toBe(true);
    expect(() => g.host('A', { x: 1 } as never)).not.toThrow();
    expect(() => g.host('nao-existe', 'toggle-surprises')).not.toThrow();
  });
  it('dispara no expediente: evento para todos, toast com o nome, a pessoa fica parada e depois solta', () => {
    shoot();
    expect(emit.mishap).toHaveBeenCalledTimes(1);
    const m = emit.mishap.mock.calls[0][0];
    const victim = g.state.players.get(m.playerId)!;
    expect(victim.frozen).toBe(true);
    expect(emit.toast.mock.calls.some((c) => c[0] === null && String(c[1]).includes(victim.name))).toBe(true);
    run(m.ms + 500, 100);
    expect(victim.frozen).toBe(false);
  });
  it('a regra do lobby chega ao jogo: 0 não solta nenhuma e o número escolhido é o teto', () => {
    const g2 = new Game({ content, roomCode: 'vale', rng: () => 0.5, emit });
    g2.join('A', { code: 'vale', name: 'A', avatar: 0 }); g2.join('B', { code: 'vale', name: 'B', avatar: 0 });
    g2.start('A', { groupAreas: ['plantacao'], individualTasks: 0, days: 2, dayMinutes: 10, surprises: 0 });
    g2.host('A', 'skip-day');
    emit.mishap.mockClear();
    for (let i = 0; i < 700; i++) g2.tick(1000);
    expect(emit.mishap).not.toHaveBeenCalled();
  });
  it('desligado no meio: a atual termina e nada novo dispara', () => {
    shoot();
    const m = emit.mishap.mock.calls[0][0];
    g.host('A', 'toggle-surprises');
    g.state.mishap.nextMs = 0;
    run(m.ms + 500, 100);
    expect(emit.mishap).toHaveBeenCalledTimes(1);
    expect(g.state.players.get(m.playerId)!.frozen).toBe(false);
  });
  it('pausado não dispara', () => {
    g.host('A', 'pause');
    g.state.mishap.nextMs = 0;
    g.tick(1000);
    expect(emit.mishap).not.toHaveBeenCalled();
  });
  it('Reiniciar solta todo mundo, esvazia e volta a ligar', () => {
    shoot();
    g.host('A', 'toggle-surprises');
    g.host('A', 'reset');
    expect([...g.state.players.values()].every((p) => !p.frozen)).toBe(true);
    expect(g.state.mishap.active).toEqual([]);
    expect(g.snapshot().surprises).toBe(true);
  });
  it('fim do dia no meio da surpresa não deixa nada preso', () => {
    shoot();
    g.host('A', 'skip-day');
    g.tick(100);
    expect(g.state.mishap.active).toEqual([]);
  });
  it('quem cai no meio da surpresa é solto no fim', () => {
    shoot();
    const m = emit.mishap.mock.calls[0][0];
    const p = g.state.players.get(m.playerId)!;
    g.disconnect(p.socketId!);
    run(m.ms + 500, 100);
    expect(p.frozen).toBe(false);
  });
});
