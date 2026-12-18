import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import {
  arcadeEnd, cancelAllRelax, joinQueue, potatoPass, startQueued, leaveRelax, pongHit, pongPaddle, relaxPublic, relaxTap, relaxWorth, startChairs, tickRelax,
} from '../../server/relax';
import { MAP, isInside } from '../../shared/map';
import { cancelSummon } from '../../server/summons';
import { arriveY, bounceDy } from '../../shared/pong';
import { arcadeMaxScore } from '../../shared/arcade';
import { MORAL_POTATO, POTATO_FLY_MS, POTATO_MIN_MS } from '../../shared/constants';
import { ARCADE_GRACE_MS, ARCADE_MIN_MS, ARCADE_MS, ARCADE_TARGET, MORAL_ARCADE } from '../../shared/constants';
import {
  CHAIRS_GRAB_MS, CHAIRS_MUSIC_MIN_MS, MORAL_CHAIRS, PONG_EARLY_MS, PONG_FIRST_MS, PONG_LATE_MS, PONG_MIN_MS, PONG_SERVE_DY, PONG_SERVE_MS, PONG_SPEEDUP,
  RELAX_MORAL_CAP_PER_DAY, RELAX_QUEUE_RADIUS,
} from '../../shared/constants';
import type { Mission } from '../../shared/types';

let s: ServerState;
// (a seção da fila congelada fica no fim do arquivo)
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
  const arrival = () => { const f = pongOf().flight!; return { t: f.startMs + f.durMs, y: arriveY(f) }; };
  it('saque: depois de PONG_SERVE_MS a bola sai do meio, com inclinação limitada', () => {
    pong();
    serve();
    const f = pongOf().flight!;
    expect(f).toMatchObject({ from: 0, y0: 0.5, durMs: PONG_FIRST_MS });
    expect(Math.abs(f.dy)).toBeLessThanOrEqual(PONG_SERVE_DY);
  });
  it('contato na chegada: a bola volta do ponto de chegada, mais rápida, com a inclinação da raquete', () => {
    const { B } = pong();
    serve();
    const { t: arrive, y } = arrival();
    tick(arrive - s.relax.clockMs);
    expect(pongHit(s, B.id, y - 0.05, emit)).toBe(true);
    expect(pongOf()).toMatchObject({ rally: 1, score: [0, 0] });
    expect(pongOf().flight).toMatchObject({ from: 1, startMs: arrive, y0: y, durMs: Math.round(PONG_FIRST_MS * PONG_SPEEDUP) });
    expect(pongOf().flight!.dy).toBeCloseTo(bounceDy(y - 0.05, y));
  });
  it('aviso atrasado em +PONG_LATE_MS conta e a bola nova parte da chegada (sem salto)', () => {
    const { B } = pong();
    serve();
    const { t: arrive, y } = arrival();
    tick(arrive + PONG_LATE_MS - s.relax.clockMs);
    pongHit(s, B.id, y, emit);
    expect(pongOf().rally).toBe(1);
    expect(pongOf().flight!.startMs).toBe(arrive);
  });
  it('sem aviso até +PONG_LATE_MS+1 é ponto do outro', () => {
    pong();
    serve();
    tick(arrival().t + PONG_LATE_MS + 1 - s.relax.clockMs);
    expect(pongOf().score).toEqual([1, 0]);
    expect(pongOf().flight).toBeNull();
  });
  it('aviso cedo, raquete longe, de quem sacou, repetido ou com lixo: ignorados', () => {
    const { A, B } = pong();
    serve();
    const { t: arrive, y } = arrival();
    tick(arrive - PONG_EARLY_MS - 1 - s.relax.clockMs);
    expect(pongHit(s, B.id, y, emit)).toBe(false);
    expect(pongOf()).toMatchObject({ rally: 0, score: [0, 0] });
    tick(PONG_EARLY_MS + 1);
    pongHit(s, B.id, y > 0.5 ? y - 0.4 : y + 0.4, emit);
    pongHit(s, A.id, y, emit);
    for (const junk of [NaN, 'x', undefined, null, 2, -1, {}]) pongHit(s, B.id, junk, emit);
    expect(pongOf()).toMatchObject({ rally: 0, score: [0, 0] });
    expect(pongOf().flight!.from).toBe(0);
    pongHit(s, B.id, y, emit);
    pongHit(s, B.id, y, emit);
    expect(pongOf().rally).toBe(1);
    expect(pongOf().flight!.from).toBe(1);
  });
  it('relaxTap (E) não rebate no ping-pong', () => {
    const { B } = pong();
    serve();
    tick(arrival().t - s.relax.clockMs);
    relaxTap(s, B.id, emit);
    expect(pongOf().rally).toBe(0);
  });
  it('velocidade não passa de PONG_MIN_MS', () => {
    const { A, B } = pong();
    serve();
    for (let i = 0; i < 30; i++) {
      const f = pongOf().flight!;
      const { t: arrive, y } = arrival();
      tick(arrive - s.relax.clockMs);
      pongHit(s, f.from === 0 ? B.id : A.id, y, emit);
    }
    expect(pongOf().rally).toBe(30);
    expect(pongOf().flight!.durMs).toBe(PONG_MIN_MS);
  });
  it('pongPaddle guarda a raquete de cada lado, limitada a 0..1; lixo e quem não joga não mudam nada', () => {
    const { A, B } = pong();
    expect(pongOf().paddles).toEqual([0.5, 0.5]);
    pongPaddle(s, A.id, 0.2);
    pongPaddle(s, B.id, 7);
    pongPaddle(s, A.id, 'x');
    const C = join('C');
    pongPaddle(s, C.id, 0.9);
    expect(pongOf().paddles).toEqual([0.2, 1]);
  });
  it('relaxPublic expõe a trajetória e as raquetes', () => {
    pong();
    serve();
    tick(100);
    const pub = relaxPublic(s).pong.match!;
    const f = pongOf().flight!;
    expect(pub.flight).toEqual({ from: 0, elapsedMs: 100, durMs: f.durMs, y0: f.y0, dy: f.dy });
    expect(pub.paddles).toEqual([0.5, 0.5]);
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
  it('ninguém senta: todos desligados, a partida acaba sem Moral', () => {
    const ps = chairs();
    toGrab();
    tick(CHAIRS_GRAB_MS + 1);
    expect(s.relax.chairs.match).toBeNull();
    expect(s.moral).toBe(50);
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
  it('fim de uma convocação no meio não tira o andar de graça nem levanta quem está sentado', () => {
    const [A, B, C] = chairs();
    toGrab();
    at(A, MAP.relax.chairs[0]); relaxTap(s, A.id, emit);
    cancelSummon(s);
    tick(1);
    expect(A.frozen).toBe(true);
    expect([A, B, C].every((p) => p.freeWalk)).toBe(true);
  });
  it('alguém sai no SENTA!: quem estava sentado numa cadeira que sumiu continua sentado em outra', () => {
    const [A, B, C, D] = chairs(4);
    toGrab();
    at(B, MAP.relax.chairs[0]); relaxTap(s, B.id, emit);
    at(A, MAP.relax.chairs[2]); relaxTap(s, A.id, emit);
    leaveRelax(s, D.id, emit);
    // 2 cadeiras, A e B sentados: a rodada fecha e C sai
    expect(chairsOf()).toMatchObject({ out: [D.id, C.id], round: 2, chairs: 1 });
    expect(A.freeWalk).toBe(true);
  });
  it('alguém sai no SENTA! e ainda sobra cadeira: o sentado é levado para uma cadeira que ficou', () => {
    const [A, , , D] = chairs(4);
    toGrab();
    at(A, MAP.relax.chairs[2]); relaxTap(s, A.id, emit);
    leaveRelax(s, D.id, emit);
    expect(chairsOf().seated).toEqual([A.id, null]);
    expect(A).toMatchObject({ frozen: true, freeWalk: true, x: MAP.relax.chairs[0].x, y: MAP.relax.chairs[0].y });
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
  it('fim de uma convocação no meio do ping-pong mantém os dois parados na mesa', () => {
    const { A, B } = pong();
    cancelSummon(s);
    tick(1);
    expect(A.frozen && B.frozen).toBe(true);
  });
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

describe('fliperama', () => {
  it('tempo esgotado no servidor (aba parada): solta e avisa que a partida não contou', () => {
    const A = play();
    tick(ARCADE_MS + ARCADE_GRACE_MS + 100);
    expect(s.relax.arcade.player).toBeNull();
    expect(A.frozen).toBe(false);
    expect(emit.toast).toHaveBeenCalledWith(A.id, expect.stringContaining('não contou'));
  });
  it('resultado recusado avisa que a partida não contou', () => {
    const A = play();
    tick(10000);
    expect(arcadeEnd(s, A.id, arcadeMaxScore(10000) + 1, emit)).toBe(false);
    expect(emit.toast).toHaveBeenCalledWith(A.id, expect.stringContaining('não contou'));
  });

  const play = (worth = true) => {
    if (!worth) s.missions = [mission('active')];
    const A = at(join('A'), MAP.relax.arcade);
    expect(joinQueue(s, A.id, 'arcade')).toBe('ok');
    return A;
  };
  it('começa na hora, congela e grava se vale Moral; o segundo recebe busy', () => {
    const A = play();
    expect(s.relax.arcade).toMatchObject({ player: A.id, worth: true });
    expect(A.frozen).toBe(true);
    const B = at(join('B'), MAP.relax.arcade);
    expect(joinQueue(s, B.id, 'arcade')).toBe('busy');
    const C = at(join('C'), { x: MAP.relax.arcade.x + 300, y: MAP.relax.arcade.y });
    expect(joinQueue(s, C.id, 'arcade')).toBe('far');
  });
  it('resultado válido: solta, grava recorde e dá Moral se passou do alvo', () => {
    const A = play();
    tick(40000);
    expect(arcadeMaxScore(40000)).toBeGreaterThanOrEqual(ARCADE_TARGET + 1);
    expect(arcadeEnd(s, A.id, ARCADE_TARGET + 1, emit)).toBe(true);
    expect(s.relax.arcade.player).toBeNull();
    expect(A.frozen).toBe(false);
    expect(s.relax.arcade.record).toEqual({ name: 'A', score: ARCADE_TARGET + 1 });
    expect(s.moral).toBe(50 + MORAL_ARCADE);
    expect(emit.toast).toHaveBeenCalledWith(A.id, expect.stringContaining(String(ARCADE_TARGET + 1)));
  });
  it('abaixo do alvo ou sem worth não dá Moral; recorde só troca com pontuação maior', () => {
    const A = play(false);
    tick(40000);
    expect(arcadeEnd(s, A.id, ARCADE_TARGET + 5, emit)).toBe(true);
    expect(s.moral).toBe(50);
    s.missions = [mission('done')];
    at(A, MAP.relax.arcade); joinQueue(s, A.id, 'arcade');
    tick(40000);
    arcadeEnd(s, A.id, 10, emit);
    expect(s.moral).toBe(50);
    expect(s.relax.arcade.record).toEqual({ name: 'A', score: ARCADE_TARGET + 5 });
  });
  it('recusa cedo demais, acima do teto ou lixo: devolve false e solta sem resultado', () => {
    for (const bad of [
      () => { tick(ARCADE_MIN_MS - 1); return 1; },
      () => { tick(10000); return arcadeMaxScore(s.relax.clockMs - s.relax.arcade.startedMs) + 1; },
      () => { tick(10000); return 'x' as unknown as number; },
      () => { tick(10000); return 2.5; },
      () => { tick(10000); return -1; },
      () => { tick(10000); return NaN; },
    ]) {
      const A = s.players.get([...s.players.keys()][0] ?? '') ?? play();
      if (s.relax.arcade.player !== A.id) { at(A, MAP.relax.arcade); joinQueue(s, A.id, 'arcade'); }
      const score = bad();
      expect(arcadeEnd(s, A.id, score, emit)).toBe(false);
      expect(s.relax.arcade.player).toBeNull();
      expect(A.frozen).toBe(false);
      expect(s.relax.arcade.record).toBeNull();
    }
  });
  it('resultado de quem não está jogando é ignorado; o prazo estourado solta no tick', () => {
    const A = play();
    const B = join('B');
    tick(10000);
    expect(arcadeEnd(s, B.id, 1, emit)).toBe(false);
    expect(s.relax.arcade.player).toBe(A.id);
    tick(ARCADE_MS + ARCADE_GRACE_MS);
    expect(s.relax.arcade.player).toBeNull();
    expect(A.frozen).toBe(false);
    expect(arcadeEnd(s, A.id, 1, emit)).toBe(false);
  });
  it('leaveRelax solta sem resultado; relaxPublic mostra quem joga, o tempo e o recorde', () => {
    const A = play();
    tick(1500);
    expect(relaxPublic(s).arcade).toEqual({ player: A.id, elapsedMs: 1500, worth: true, record: null });
    leaveRelax(s, A.id, emit);
    expect(s.relax.arcade.player).toBeNull();
    expect(A.frozen).toBe(false);
  });
  it('holdFlags mantém quem joga parado; cancelAllRelax solta', () => {
    const A = play();
    A.frozen = false;
    tick(1);
    expect(A.frozen).toBe(true);
    cancelAllRelax(s);
    expect(s.relax.arcade.player).toBeNull();
    expect(A.frozen).toBe(false);
  });
});

describe('batata quente', () => {
  function potato(n = 3, worth = true) {
    if (!worth) s.missions = [mission('active')];
    const ps = Array.from({ length: n }, (_, i) => at(join(`P${i}`), MAP.relax.potato));
    ps.forEach((p) => expect(joinQueue(s, p.id, 'potato', ZERO)).toBe('ok'));
    if (n < 5) expect(startQueued(s, ps[0].id, ZERO)).toBe(true);
    return ps;
  }
  const m = () => s.relax.potato.match!;
  const land = () => tick(POTATO_FLY_MS);

  it('startQueued: só com 3+ e por quem está na fila; com 5 começa sozinha; também começa as cadeiras', () => {
    const A = at(join('A'), MAP.relax.potato), B = at(join('B'), MAP.relax.potato);
    joinQueue(s, A.id, 'potato'); joinQueue(s, B.id, 'potato');
    expect(startQueued(s, A.id, ZERO)).toBe(false);
    const C = at(join('C'), MAP.relax.radio), D = at(join('D'), MAP.relax.radio), E = at(join('E'), MAP.relax.radio);
    [C, D, E].forEach((p) => joinQueue(s, p.id, 'chairs'));
    expect(startQueued(s, C.id, ZERO)).toBe(true);
    expect(s.relax.chairs.match).not.toBeNull();
  });
  it('fila cheia (5) começa sozinha; começo congela todos, sorteia quem segura e grava worth', () => {
    const ps = potato(5);
    expect(m()).toMatchObject({ players: ps.map((p) => p.id), holder: ps[0].id, flying: null, lastFrom: null, worth: true });
    expect(ps.every((p) => p.frozen)).toBe(true);
  });
  it('E passa para a direita; no ar ninguém segura e ninguém passa; pouso entrega', () => {
    const [A, B, C] = potato();
    expect(potatoPass(s, B.id, 'next', emit)).toBe(false);
    expect(potatoPass(s, A.id, 'next', emit)).toBe(true);
    expect(m()).toMatchObject({ holder: null, flying: { from: A.id, to: B.id } });
    expect(potatoPass(s, A.id, 'next', emit)).toBe(false);
    land();
    expect(m()).toMatchObject({ holder: B.id, lastFrom: A.id, flying: null });
    expect(potatoPass(s, B.id, 'next', emit)).toBe(true); land();
    expect(m().holder).toBe(C.id);
    for (const junk of ['x', 3, null, undefined, {}]) expect(potatoPass(s, C.id, junk, emit)).toBe(false);
  });
  it('quem herda o chamado de quem saiu não fica preso ao remetente antigo', () => {
    const [A, B, C] = potato(4);
    potatoPass(s, A.id, 'next', emit); land();
    expect(m()).toMatchObject({ holder: B.id, lastFrom: A.id });
    leaveRelax(s, B.id, emit);
    expect(m().holder).toBe(C.id);
    expect(potatoPass(s, C.id, 'left', emit)).toBe(true);
    land();
    expect(m().holder).toBe(A.id);
  });
  it('E com o remetente à direita vai para o outro lado; seta para o remetente é recusada com aviso', () => {
    const [A, B, C] = potato();
    potatoPass(s, A.id, 'left', emit); land();
    expect(m().holder).toBe(C.id);
    expect(potatoPass(s, C.id, 'right', emit)).toBe(false); // direita de C é A, o remetente
    expect(emit.toast).toHaveBeenCalledWith(C.id, expect.stringContaining('remetente'));
    expect(potatoPass(s, C.id, 'next', emit)).toBe(true); land();
    expect(m().holder).toBe(B.id);
  });
  it('com 2 na roda dá para devolver', () => {
    const [A, B, C] = potato();
    leaveRelax(s, C.id, emit);
    potatoPass(s, A.id, 'next', emit); land();
    expect(potatoPass(s, B.id, 'right', emit)).toBe(true); land();
    expect(m().holder).toBe(A.id);
  });
  it('estouro: quem segura assume a demanda, Moral com worth, todos soltos', () => {
    const [A, B] = potato();
    tick(POTATO_MIN_MS);
    expect(s.relax.potato.match).toBeNull();
    expect(emit.toast).toHaveBeenCalledWith(B.id, expect.stringMatching(/P0.*assumiu/));
    expect(s.moral).toBe(50 + MORAL_POTATO);
    expect(A.frozen || B.frozen).toBe(false);
  });
  it('estouro com o chamado no ar conta para quem ia receber; sem worth não dá Moral', () => {
    const [A] = potato(3, false);
    tick(POTATO_MIN_MS - 100);
    potatoPass(s, A.id, 'next', emit);
    tick(100);
    expect(emit.toast).toHaveBeenCalledWith(A.id, expect.stringMatching(/P1.*assumiu/));
    expect(s.moral).toBe(50);
  });
  it('quem sai com o chamado (ou com ele voando para si) passa para o próximo; sobrou 1, acaba sem Moral', () => {
    const [A, B, C] = potato(4);
    leaveRelax(s, A.id, emit);
    expect(m()).toMatchObject({ holder: B.id, players: [B.id, C.id, expect.any(String)] });
    potatoPass(s, B.id, 'next', emit);
    leaveRelax(s, C.id, emit);
    expect(m().flying).toBeNull();
    expect(m().holder).not.toBe(C.id);
    expect(m().players).toHaveLength(2);
    expect(A.frozen || C.frozen).toBe(false);
    leaveRelax(s, B.id, emit);
    expect(s.relax.potato.match).toBeNull();
    expect(s.moral).toBe(50);
  });
  it('faísca sobe perto do fim e o snapshot não revela o tempo', () => {
    potato();
    const pub = () => relaxPublic(s).potato.match!;
    expect(pub().spark).toBe(0);
    expect(Object.keys(pub())).not.toContain('boomMs');
    tick(POTATO_MIN_MS * 0.6);
    expect(pub().spark).toBe(1);
    tick(POTATO_MIN_MS * 0.25);
    expect(pub().spark).toBe(2);
  });
  it('voo aparece com progresso; holdFlags segura todos; cancelAllRelax solta', () => {
    const ps = potato();
    potatoPass(s, ps[0].id, 'next', emit);
    tick(POTATO_FLY_MS / 2);
    expect(relaxPublic(s).potato.match!.flying!.progress).toBeCloseTo(0.5);
    ps[1].frozen = false; tick(1);
    expect(ps[1].frozen).toBe(true);
    cancelAllRelax(s);
    expect(s.relax.potato.match).toBeNull();
    expect(ps.every((p) => !p.frozen)).toBe(true);
  });
  it('limite diário vale para a batata', () => {
    potato();
    s.relax.moralToday = RELAX_MORAL_CAP_PER_DAY - 1;
    tick(POTATO_MIN_MS);
    expect(s.moral).toBe(51);
  });
});

describe('fila com a pessoa parada (surpresa, convocação)', () => {
  it('quem está congelado não entra na fila nem no fliperama', () => {
    s = createInitialState(); startSession(s); s.phase = 'day';
    const A = join('A');
    Object.assign(A, { x: MAP.relax.pong.x, y: MAP.relax.pong.y, frozen: true });
    expect(joinQueue(s, A.id, 'pong')).toBe('busy');
    expect(s.relax.pong.queue).toEqual([]);
    expect(joinQueue(s, A.id, 'arcade')).toBe('busy');
    expect(s.relax.arcade.player).toBeNull();
  });
});
