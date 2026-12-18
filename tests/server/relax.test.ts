import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import {
  cancelAllRelax, joinQueue, leaveRelax, relaxPublic, relaxTap, relaxWorth, startChairs, tickRelax,
} from '../../server/relax';
import { MAP, isInside } from '../../shared/map';
import {
  CHAIRS_GRAB_MS, CHAIRS_MUSIC_MIN_MS, MORAL_CHAIRS, PONG_EARLY_MS, PONG_FIRST_MS, PONG_LATE_MS, PONG_MIN_MS, PONG_SERVE_MS,
  RELAX_MORAL_CAP_PER_DAY, RELAX_QUEUE_RADIUS,
} from '../../shared/constants';
import type { Mission } from '../../shared/types';

let s: ServerState;
const emit = { toast: vi.fn<(id: string | null, t: string) => void>(), banner: vi.fn<(a: string, b: string) => void>() };
const ZERO = () => 0;
const join = (name: string): ServerPlayer => {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
};
const at = (p: ServerPlayer, pt: { x: number; y: number }) => Object.assign(p, { x: pt.x, y: pt.y });
const mission = (status: Mission['status']): Mission => ({
  id: `m-${status}`, templateId: 'x', type: 'harvest', title: 't', description: '', target: 1, progress: 1, deadlineMin: 1080, status, mudancinha: false,
});
const tick = (ms: number) => tickRelax(s, ms, ZERO, emit);
const pongOf = () => s.relax.pong.match!;
const chairsOf = () => s.relax.chairs.match!;

beforeEach(() => {
  emit.toast.mockClear(); emit.banner.mockClear();
  s = createInitialState();
  startSession(s);
  s.phase = 'day';
  s.missions = [mission('done')];
  s.moral = 50;
});

/** Dois jogadores na mesa: a partida começa sozinha. */
function pong(worth = true) {
  if (!worth) s.missions = [mission('active')];
  const A = at(join('A'), MAP.relax.pong), B = at(join('B'), MAP.relax.pong);
  expect(joinQueue(s, A.id, 'pong')).toBe('ok');
  expect(joinQueue(s, B.id, 'pong')).toBe('ok');
  return { A, B };
}
/** Avança até o saque (lado 0 saca) e devolve o momento de chegada. */
const serve = () => { tick(PONG_SERVE_MS); return pongOf().flight!.startMs + pongOf().flight!.durMs; };

describe('filas', () => {
  it('joinQueue: longe é far; perto entra; segunda fila é busy; lobby ok; daily é closed; pausado é closed', () => {
    const A = join('A');
    at(A, { x: MAP.relax.pong.x + RELAX_QUEUE_RADIUS + 5, y: MAP.relax.pong.y });
    expect(joinQueue(s, A.id, 'pong')).toBe('far');
    at(A, MAP.relax.pong);
    expect(joinQueue(s, A.id, 'pong')).toBe('ok');
    at(A, MAP.relax.radio);
    expect(joinQueue(s, A.id, 'chairs')).toBe('busy');
    const B = at(join('B'), MAP.relax.radio);
    s.phase = 'lobby';
    expect(joinQueue(s, B.id, 'chairs')).toBe('ok');
    const C = at(join('C'), MAP.relax.radio);
    s.phase = 'daily';
    expect(joinQueue(s, C.id, 'chairs')).toBe('closed');
    s.phase = 'day'; s.paused = true;
    expect(joinQueue(s, C.id, 'chairs')).toBe('closed');
  });
  it('travado não entra na fila das cadeiras, mas entra no ping-pong', () => {
    const A = at(join('A'), MAP.relax.radio);
    A.locked = true;
    expect(joinQueue(s, A.id, 'chairs')).toBe('locked');
    at(A, MAP.relax.pong);
    expect(joinQueue(s, A.id, 'pong')).toBe('ok');
  });
  it('quem se afasta além de RELAX_QUEUE_RADIUS sai da fila no tick', () => {
    const A = at(join('A'), MAP.relax.radio);
    joinQueue(s, A.id, 'chairs');
    tick(100);
    expect(s.relax.chairs.queue).toEqual([A.id]);
    at(A, MAP.spawn);
    tick(100);
    expect(s.relax.chairs.queue).toEqual([]);
  });
  it('ping-pong começa sozinho com 2 e põe cada um num lado, frozen', () => {
    const { A, B } = pong();
    expect(s.relax.pong.queue).toEqual([]);
    expect(pongOf().players).toEqual([A.id, B.id]);
    expect(A).toMatchObject({ x: MAP.relax.pongSides[0].x, y: MAP.relax.pongSides[0].y, frozen: true });
    expect(B).toMatchObject({ x: MAP.relax.pongSides[1].x, y: MAP.relax.pongSides[1].y, frozen: true });
    const C = at(join('C'), MAP.relax.pong);
    expect(joinQueue(s, C.id, 'pong')).toBe('busy');
  });
  it('Reestruturação só começa com 3+ e por quem está na fila; fila cheia é full', () => {
    const ps = ['A', 'B', 'C', 'D', 'E'].map((n) => at(join(n), MAP.relax.radio));
    joinQueue(s, ps[0].id, 'chairs'); joinQueue(s, ps[1].id, 'chairs');
    expect(startChairs(s, ps[0].id, ZERO)).toBe(false);
    joinQueue(s, ps[2].id, 'chairs');
    expect(startChairs(s, ps[3].id, ZERO)).toBe(false);
    joinQueue(s, ps[3].id, 'chairs');
    s.relax.chairs.queue.push('fantasma');
    expect(joinQueue(s, ps[4].id, 'chairs')).toBe('full');
    s.relax.chairs.queue.pop();
    joinQueue(s, ps[4].id, 'chairs');
    expect(startChairs(s, ps[0].id, ZERO)).toBe(true);
    expect(chairsOf()).toMatchObject({ players: ps.slice(0, 5).map((p) => p.id), chairs: 4, phase: 'music', round: 1 });
    expect(ps.slice(0, 5).every((p) => p.freeWalk)).toBe(true);
  });
});

describe('ping-pong', () => {
  it('rebatida dentro da janela acelera a bola', () => {
    const { B } = pong();
    const arrive = serve();
    tick(arrive - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    expect(pongOf()).toMatchObject({ rally: 1, score: [0, 0] });
    expect(pongOf().flight).toMatchObject({ from: 1, durMs: Math.round(PONG_FIRST_MS * 0.92) });
  });
  it('toque cedo demais (antes de A−300) é ponto do outro', () => {
    const { B } = pong();
    const arrive = serve();
    tick(arrive - PONG_EARLY_MS - 1 - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    expect(pongOf().score).toEqual([1, 0]);
    expect(pongOf().flight).toBeNull();
  });
  it('toque em A−300 ainda vale', () => {
    const { B } = pong();
    const arrive = serve();
    tick(arrive - PONG_EARLY_MS - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    expect(pongOf().rally).toBe(1);
  });
  it('toque em A+450 ainda vale; sem toque até A+451 é ponto do outro', () => {
    const { B } = pong();
    let arrive = serve();
    tick(arrive + PONG_LATE_MS - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    expect(pongOf()).toMatchObject({ rally: 1, score: [0, 0] });
    arrive = pongOf().flight!.startMs + pongOf().flight!.durMs;
    tick(arrive + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(pongOf().score).toEqual([0, 1]);
  });
  it('toque de quem sacou é ignorado', () => {
    const { A } = pong();
    const arrive = serve();
    tick(arrive - s.relax.clockMs);
    relaxTap(s, A.id, emit);
    expect(pongOf()).toMatchObject({ rally: 0, score: [0, 0] });
    expect(pongOf().flight!.from).toBe(0);
  });
  it('segundo toque no mesmo voo não conta de novo', () => {
    const { B } = pong();
    const arrive = serve();
    tick(arrive - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    relaxTap(s, B.id, emit);
    expect(pongOf().rally).toBe(1);
    expect(pongOf().flight!.from).toBe(1);
  });
  it('velocidade não passa de PONG_MIN_MS', () => {
    const { A, B } = pong();
    serve();
    for (let i = 0; i < 30; i++) {
      const f = pongOf().flight!;
      tick(f.startMs + f.durMs - s.relax.clockMs);
      relaxTap(s, f.from === 0 ? B.id : A.id, emit);
    }
    expect(pongOf().rally).toBe(30);
    expect(pongOf().flight!.durMs).toBe(PONG_MIN_MS);
  });
  it('quem perdeu o ponto saca o próximo', () => {
    pong();
    const arrive = serve();
    tick(arrive + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(pongOf().score).toEqual([1, 0]);
    tick(PONG_SERVE_MS);
    expect(pongOf().flight).toMatchObject({ from: 1, durMs: PONG_FIRST_MS });
  });
  it('5 pontos encerra, destrava e, com worth, dá +1 de Moral; com rally ≥ 10, +2', () => {
    const { A, B } = pong();
    pongOf().score = [4, 0];
    const arrive = serve();
    tick(arrive + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(s.relax.pong.match).toBeNull();
    expect(A.frozen).toBe(false); expect(B.frozen).toBe(false);
    expect(s.moral).toBe(51);
    expect(emit.toast).toHaveBeenCalledWith(A.id, expect.stringContaining('5'));
    at(A, MAP.relax.pong); at(B, MAP.relax.pong);
    joinQueue(s, A.id, 'pong'); joinQueue(s, B.id, 'pong');
    pongOf().score = [4, 0]; pongOf().bestRally = 10;
    const a2 = serve();
    tick(a2 + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(s.moral).toBe(53);
    expect(A.frozen).toBe(false);
  });
  it('partida começada com demanda pendente não dá Moral mesmo se a demanda fecha no meio', () => {
    pong(false);
    expect(pongOf().worth).toBe(false);
    s.missions = [mission('done')];
    pongOf().score = [4, 0];
    const arrive = serve();
    tick(arrive + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(s.relax.pong.match).toBeNull();
    expect(s.moral).toBe(50);
  });
});

describe('Reestruturação', () => {
  /** n jogadores na fila e partida começada (música de CHAIRS_MUSIC_MIN_MS com rng 0). */
  function chairs(n = 3, worth = true) {
    if (!worth) s.missions = [mission('active')];
    const ps = Array.from({ length: n }, (_, i) => at(join(`P${i}`), MAP.relax.radio));
    ps.forEach((p) => joinQueue(s, p.id, 'chairs'));
    expect(startChairs(s, ps[0].id, ZERO)).toBe(true);
    return ps;
  }
  const toGrab = () => { tick(CHAIRS_MUSIC_MIN_MS + 1); expect(chairsOf().phase).toBe('grab'); };

  it('toque durante a música não senta', () => {
    const [A] = chairs();
    at(A, MAP.relax.chairs[0]);
    tick(CHAIRS_MUSIC_MIN_MS - 100);
    relaxTap(s, A.id, emit);
    expect(chairsOf().seated).toEqual([null, null]);
    expect(A.frozen).toBe(false);
  });
  it('na fase SENTA! o toque senta na cadeira livre mais próxima; cadeira ocupada não aceita outro', () => {
    const [A, B] = chairs();
    toGrab();
    at(A, MAP.relax.chairs[0]); at(B, MAP.relax.chairs[0]);
    relaxTap(s, A.id, emit);
    relaxTap(s, B.id, emit);
    expect(chairsOf().seated).toEqual([A.id, null]);
    expect(A).toMatchObject({ frozen: true, x: MAP.relax.chairs[0].x, y: MAP.relax.chairs[0].y });
    expect(B.frozen).toBe(false);
  });
  it('todas as cadeiras ocupadas fecham a rodada: quem ficou de pé sai e a próxima tem uma cadeira a menos', () => {
    const [A, B, C] = chairs();
    toGrab();
    at(A, MAP.relax.chairs[0]); relaxTap(s, A.id, emit);
    at(B, MAP.relax.chairs[1]); relaxTap(s, B.id, emit);
    expect(chairsOf()).toMatchObject({ out: [C.id], chairs: 1, round: 2, phase: 'music', seated: [null] });
    expect(A.frozen).toBe(false); expect(B.frozen).toBe(false);
    expect(C.freeWalk).toBe(false);
  });
  it('tempo de SENTA! acaba com dois de pé: os dois saem e o sentado sobrevive com +3 de Moral', () => {
    const [A, B, C] = chairs();
    toGrab();
    at(A, MAP.relax.chairs[0]); relaxTap(s, A.id, emit);
    tick(CHAIRS_GRAB_MS + 1);
    expect(s.relax.chairs.match).toBeNull();
    expect(s.moral).toBe(50 + MORAL_CHAIRS);
    expect(emit.toast).toHaveBeenCalledWith(B.id, expect.stringContaining('P0'));
    expect([A, B, C].every((p) => !p.frozen && !p.freeWalk)).toBe(true);
  });
  it('ninguém senta: todos desligados, a partida acaba e conta (Moral se worth)', () => {
    const ps = chairs();
    toGrab();
    tick(CHAIRS_GRAB_MS + 1);
    expect(s.relax.chairs.match).toBeNull();
    expect(s.moral).toBe(50 + MORAL_CHAIRS);
    expect(emit.toast).toHaveBeenCalledWith(ps[0].id, expect.stringMatching(/Diretoria/));
  });
  it('sem worth a Reestruturação não dá Moral', () => {
    const [A] = chairs(3, false);
    toGrab();
    at(A, MAP.relax.chairs[0]); relaxTap(s, A.id, emit);
    tick(CHAIRS_GRAB_MS + 1);
    expect(s.relax.chairs.match).toBeNull();
    expect(s.moral).toBe(50);
  });
  it('participante que sai da sala é eliminado', () => {
    const [, , C] = chairs(4);
    at(C, MAP.spawn);
    tick(100);
    expect(chairsOf().out).toEqual([C.id]);
    expect(chairsOf().chairs).toBe(2);
    expect(C.freeWalk).toBe(false);
  });
  it('música não vaza no relaxPublic (sem phaseEndMs)', () => {
    chairs();
    const pub = relaxPublic(s);
    expect(pub.chairs.match).toBeTruthy();
    expect(JSON.stringify(pub)).not.toContain('phaseEndMs');
    expect(isInside(MAP.relax.room, MAP.relax.chairs[0].x, MAP.relax.chairs[0].y)).toBe(true);
  });
});

describe('saídas e limites', () => {
  it('leaveRelax no ping-pong acaba a partida sem Moral e destrava o outro', () => {
    const { A, B } = pong();
    leaveRelax(s, A.id, emit);
    expect(s.relax.pong.match).toBeNull();
    expect(B.frozen).toBe(false); expect(A.frozen).toBe(false);
    expect(s.moral).toBe(50);
    expect(emit.toast).toHaveBeenCalledWith(B.id, expect.any(String));
  });
  it('leaveRelax de convocado destrava, mas não apaga o freeWalk da convocação', () => {
    const P = (() => {
      const A = at(join('A'), MAP.relax.radio), B = at(join('B'), MAP.relax.radio), C = at(join('C'), MAP.relax.radio);
      [A, B, C].forEach((p) => joinQueue(s, p.id, 'chairs'));
      startChairs(s, A.id, ZERO);
      return { A, B, C };
    })();
    s.summon = { calledIds: [P.A.id] } as never;
    P.A.freeWalk = true;
    leaveRelax(s, P.A.id, emit);
    expect(P.A).toMatchObject({ freeWalk: true, frozen: false });
    expect(chairsOf().out).toContain(P.A.id);
  });
  it('Reestruturação com 3 e um sai: continua com 2; com 2 e um sai: acaba sem Moral', () => {
    const A = at(join('A'), MAP.relax.radio), B = at(join('B'), MAP.relax.radio), C = at(join('C'), MAP.relax.radio);
    [A, B, C].forEach((p) => joinQueue(s, p.id, 'chairs'));
    startChairs(s, A.id, ZERO);
    leaveRelax(s, C.id, emit);
    expect(chairsOf()).toMatchObject({ chairs: 1 });
    leaveRelax(s, B.id, emit);
    expect(s.relax.chairs.match).toBeNull();
    expect(s.moral).toBe(50);
    expect(A).toMatchObject({ frozen: false, freeWalk: false });
  });
  it('limite diário: Moral da sala para em 10', () => {
    s.relax.moralToday = RELAX_MORAL_CAP_PER_DAY - 1;
    pong();
    pongOf().score = [4, 0]; pongOf().bestRally = 10;
    const arrive = serve();
    tick(arrive + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(s.moral).toBe(51);
    expect(s.relax.moralToday).toBe(RELAX_MORAL_CAP_PER_DAY);
    expect(relaxPublic(s).moralLeft).toBe(0);
  });
  it('cancelAllRelax limpa filas e partidas e destrava todos', () => {
    const { A, B } = pong();
    const C = at(join('C'), MAP.relax.radio);
    joinQueue(s, C.id, 'chairs');
    cancelAllRelax(s);
    expect(s.relax.pong).toEqual({ queue: [], match: null });
    expect(s.relax.chairs).toEqual({ queue: [], match: null });
    expect([A, B].every((p) => !p.frozen)).toBe(true);
  });
  it('relaxWorth: falso no lobby, falso com demanda falhada, verdadeiro com todas done', () => {
    expect(relaxWorth(s)).toBe(true);
    s.missions = [mission('done'), mission('failed')];
    expect(relaxWorth(s)).toBe(false);
    s.missions = [mission('done')]; s.phase = 'lobby';
    expect(relaxWorth(s)).toBe(false);
    s.phase = 'day'; s.missions = [];
    expect(relaxWorth(s)).toBe(false);
  });
  it('no lobby o relógio anda; na daily, não', () => {
    s.phase = 'lobby';
    tick(500);
    expect(s.relax.clockMs).toBe(500);
    s.phase = 'daily';
    tick(500);
    expect(s.relax.clockMs).toBe(500);
  });
});
