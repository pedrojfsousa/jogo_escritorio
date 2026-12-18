import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, emptyRelax, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { armMishaps, clearMishaps, emptyMishap, isEligible, tickMishap, type MishapHooks } from '../../server/mishap';
import type { MishapTemplate } from '../../server/content';
import { MISHAP_MIN_GAP_MS, MISHAP_RETRY_MS } from '../../shared/constants';

const T = (id: string, extra: Partial<MishapTemplate> = {}): MishapTemplate => ({
  id, anim: 'spin', emoji: '🍌', ms: 3000, weight: 1, texts: [`${id}: {nome} escorregou`], ...extra,
});
let s: ServerState;
let a: ServerPlayer; let b: ServerPlayer;
type Fn = ReturnType<typeof vi.fn<(...a: any[]) => void>>;
let hooks: { mishap: Fn; toast: Fn; points: Fn } & MishapHooks;
const join = (name: string) => {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
};
const fire = (templates: MishapTemplate[], rng: () => number = () => 0) => { s.mishap.nextMs = 0; tickMishap(s, 16, templates, rng, hooks); };

beforeEach(() => {
  s = createInitialState();
  startSession(s);
  s.phase = 'day';
  a = join('Ana'); b = join('Beto');
  hooks = { mishap: vi.fn(), toast: vi.fn(), points: vi.fn() } as typeof hooks;
});

describe('isEligible', () => {
  it('pessoa livre no expediente é elegível', () => expect(isEligible(s, a)).toBe(true));
  it('fora do expediente, ninguém', () => {
    for (const ph of ['lobby', 'daily', 'ceremony'] as const) { s.phase = ph; expect(isEligible(s, a)).toBe(false); }
  });
  it('pausado ou autopausado, ninguém', () => {
    s.paused = true; expect(isEligible(s, a)).toBe(false);
    s.paused = false; s.autoPaused = true; expect(isEligible(s, a)).toBe(false);
  });
  it('desconectado, parado, em limpeza, entrevista, terminal, fila/jogo da sala ou convocação: não', () => {
    a.connected = false; expect(isEligible(s, a)).toBe(false); a.connected = true;
    a.frozen = true; expect(isEligible(s, a)).toBe(false); a.frozen = false;
    s.cleaning = { playerId: a.id, bagIndex: 0, correct: 0, remainingMs: 1000 }; expect(isEligible(s, a)).toBe(false); s.cleaning = null;
    s.interviews.set(a.id, { npcId: 0, elapsedMs: 0 }); expect(isEligible(s, a)).toBe(false); s.interviews.clear();
    s.lab.terminals[0] = a.id; expect(isEligible(s, a)).toBe(false); s.lab.terminals[0] = null;
    s.relax = emptyRelax(); s.relax.pong.queue.push(a.id); expect(isEligible(s, a)).toBe(false); s.relax = emptyRelax();
    s.relax.arcade.player = a.id; expect(isEligible(s, a)).toBe(false); s.relax = emptyRelax();
    expect(isEligible(s, a)).toBe(true);
    s.summon = { calledIds: [a.id], arrivedIds: [], phase: 'calling' } as never; expect(isEligible(s, a)).toBe(false);
  });
  it('quem já está numa surpresa não é elegível de novo', () => {
    s.mishap.active.push({ id: a.id, leftMs: 1000 });
    expect(isEligible(s, a)).toBe(false);
  });
});

describe('tickMishap', () => {
  it('não faz nada fora do expediente, pausado ou desligado, e nem gasta o relógio', () => {
    for (const set of [() => { s.phase = 'daily'; }, () => { s.phase = 'day'; s.paused = true; }, () => { s.paused = false; s.mishap.enabled = false; }]) {
      set();
      s.mishap.nextMs = 0;
      tickMishap(s, 1000, [T('x')], () => 0, hooks);
      expect(hooks.mishap).not.toHaveBeenCalled();
      expect(s.mishap.nextMs).toBe(0);
    }
  });
  it('com o relógio no zero e gente livre: dispara uma vez, congela, avisa com o nome', () => {
    fire([T('x')]);
    expect(hooks.mishap).toHaveBeenCalledTimes(1);
    const m = hooks.mishap.mock.calls[0][0];
    expect(m).toMatchObject({ anim: 'spin', emoji: '🍌', ms: 3000 });
    const victim = s.players.get(m.playerId)!;
    expect(victim.frozen).toBe(true);
    expect(hooks.toast).toHaveBeenCalledWith(null, `x: ${victim.name} escorregou`);
    const avg = 600000 / 9; // dia de 10 min, 8 surpresas
    expect(s.mishap.nextMs).toBeGreaterThanOrEqual(avg * 0.7 - 1);
    expect(s.mishap.nextMs).toBeLessThanOrEqual(avg * 1.3 + 1);
    expect(s.mishap.firedToday).toBe(1);
  });
  it('o relógio só anda no expediente despausado e ligado', () => {
    s.mishap.nextMs = 10000;
    tickMishap(s, 4000, [T('x')], () => 0, hooks);
    expect(s.mishap.nextMs).toBe(6000);
    expect(hooks.mishap).not.toHaveBeenCalled();
  });
  it('solta a pessoa depois de ms', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    tickMishap(s, 2900, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(true);
    tickMishap(s, 200, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(false);
    expect(s.mishap.active).toEqual([]);
  });
  it('sem ninguém elegível tenta de novo em 5 s', () => {
    a.frozen = true; b.frozen = true;
    fire([T('x')]);
    expect(hooks.mishap).not.toHaveBeenCalled();
    expect(s.mishap.nextMs).toBe(MISHAP_RETRY_MS);
  });
  it('não repete a pessoa nem a surpresa seguidas quando há alternativa', () => {
    const ts = [T('x'), T('y')];
    let lastP = '', lastK = '';
    for (let i = 0; i < 40; i++) {
      hooks.mishap.mockClear(); hooks.toast.mockClear();
      s.mishap.active = []; s.mishap.firedToday = 0;
      for (const p of s.players.values()) p.frozen = false;
      fire(ts, Math.random);
      const m = hooks.mishap.mock.calls[0][0];
      const kind = hooks.toast.mock.calls[0][1].slice(0, 1);
      if (i > 0) { expect(m.playerId).not.toBe(lastP); expect(kind).not.toBe(lastK); }
      lastP = m.playerId; lastK = kind;
    }
  });
  it('weight muda a frequência', () => {
    const ts = [T('raro', { weight: 1 }), T('comum', { weight: 5 })];
    let comum = 0;
    for (let i = 0; i < 500; i++) {
      s.mishap = emptyMishap(); for (const p of s.players.values()) p.frozen = false;
      hooks.toast.mockClear();
      fire(ts, Math.random);
      if (hooks.toast.mock.calls[0][1].startsWith('comum')) comum++;
    }
    expect(comum).toBeGreaterThan(300);
    expect(comum).toBeLessThan(480);
  });
  it('efeito de tokens soma até o máximo; negativo nunca deixa abaixo de 1 nem trava', () => {
    a.tokens = 3; a.tokensMax = 100; a.locked = false;
    s.mishap.lastPlayer = b.id;
    fire([T('x', { effect: { tokens: -15 } })]);
    expect(a.tokens).toBe(1);
    expect(a.locked).toBe(false);
    expect(hooks.toast).toHaveBeenCalledWith(a.id, expect.stringContaining('🪙'));
    clearMishaps(s, true);
    a.tokens = 90; s.mishap.lastPlayer = b.id; s.mishap.lastKind = null;
    fire([T('x', { effect: { tokens: 25 } })]);
    expect(a.tokens).toBe(100);
  });
  it('quem já tem menos de 1 token não ganha token por efeito negativo', () => {
    a.tokens = 0.4; s.mishap.lastPlayer = b.id;
    fire([T('x', { effect: { tokens: -8 } })]);
    expect(a.tokens).toBeLessThanOrEqual(0.4);
  });
  it('efeito de pontos chama hooks.points; moral não muda', () => {
    const moral = s.moral;
    s.mishap.lastPlayer = b.id;
    fire([T('x', { effect: { points: 5 } })]);
    expect(hooks.points).toHaveBeenCalledWith(a.id, 5);
    expect(s.moral).toBe(moral);
  });
  it('sem efeito não há aviso privado', () => {
    fire([T('x')]);
    expect(hooks.toast.mock.calls.filter((c) => c[0] !== null)).toEqual([]);
  });
});

describe('soltar com segurança', () => {
  it('convocação ainda chamando e a pessoa não chegou: solta no fim, para ela poder andar até a sala', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    s.summon = { calledIds: [id], arrivedIds: [], phase: 'calling' } as never;
    tickMishap(s, 4000, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(false);
    expect(s.mishap.active).toEqual([]);
  });
  it('convocação em andamento e a pessoa já sentada: continua parada ao terminar', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    s.summon = { calledIds: [id], arrivedIds: [id], phase: 'calling' } as never;
    tickMishap(s, 4000, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(true);
    s.mishap.active.push({ id, leftMs: 1 });
    s.summon = { calledIds: [id], arrivedIds: [], phase: 'lecture' } as never;
    tickMishap(s, 100, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(true);
  });
  it('quem entrou numa fila da sala durante a surpresa é solto no fim (sair da fila não deixa preso)', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    s.relax.pong.queue.push(id);
    tickMishap(s, 4000, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(false);
  });
  it('clearMishaps solta quem estava preso (release) ou só esvazia (sem release)', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    clearMishaps(s, false);
    expect(s.mishap.active).toEqual([]);
    expect(s.players.get(id)!.frozen).toBe(true);
    s.mishap.active.push({ id, leftMs: 1000 });
    clearMishaps(s, true);
    expect(s.players.get(id)!.frozen).toBe(false);
  });
  it('quem desconecta no meio é solto no fim', () => {
    fire([T('x')]);
    const id = hooks.mishap.mock.calls[0][0].playerId;
    s.players.get(id)!.connected = false;
    tickMishap(s, 4000, [T('x')], () => 0, hooks);
    expect(s.players.get(id)!.frozen).toBe(false);
  });
});

describe('armMishaps e o teto do dia', () => {
  const avgOf = (n: number, min = 10) => (min * 60000) / (n + 1);
  it('o primeiro disparo do dia fica entre 0,5 e 1,0 da média e zera o contador', () => {
    s.mishap.firedToday = 5;
    for (let i = 0; i < 50; i++) {
      armMishaps(s, Math.random);
      expect(s.mishap.nextMs).toBeGreaterThanOrEqual(avgOf(8) * 0.5 - 1);
      expect(s.mishap.nextMs).toBeLessThanOrEqual(avgOf(8) + 1);
      expect(s.mishap.firedToday).toBe(0);
    }
  });
  it('a média acompanha a regra: mais surpresas, intervalos menores; dia mais longo, maiores', () => {
    s.rules.surprises = 2; armMishaps(s, () => 1);
    const few = s.mishap.nextMs;
    s.rules.surprises = 12; armMishaps(s, () => 1);
    expect(s.mishap.nextMs).toBeLessThan(few);
    s.rules.dayMinutes = 20; armMishaps(s, () => 1);
    expect(s.mishap.nextMs).toBeGreaterThan(avgOf(12) + 1);
  });
  it('rearmar não liga nem desliga o botão', () => {
    s.mishap.enabled = false; armMishaps(s, Math.random);
    expect(s.mishap.enabled).toBe(false);
  });
  it('para ao chegar no número escolhido', () => {
    s.rules.surprises = 3;
    for (let i = 0; i < 10; i++) { for (const p of s.players.values()) p.frozen = false; s.mishap.active = []; s.mishap.lastPlayer = null; fire([T('x')], Math.random); }
    expect(hooks.mishap).toHaveBeenCalledTimes(3);
    expect(s.mishap.firedToday).toBe(3);
  });
  it('0 desliga: nunca dispara', () => {
    s.rules.surprises = 0;
    for (let i = 0; i < 5; i++) fire([T('x')]);
    expect(hooks.mishap).not.toHaveBeenCalled();
  });
  it('sem ninguém elegível a surpresa é adiada e não conta', () => {
    a.frozen = true; b.frozen = true;
    fire([T('x')]);
    expect(s.mishap.firedToday).toBe(0);
    expect(s.mishap.nextMs).toBe(MISHAP_RETRY_MS);
  });
  it('com muitas surpresas num dia curto o intervalo nunca fica abaixo do piso', () => {
    s.rules.surprises = 12; s.rules.dayMinutes = 3;
    for (let i = 0; i < 30; i++) { armMishaps(s, () => 0); expect(s.mishap.nextMs).toBeGreaterThanOrEqual(MISHAP_MIN_GAP_MS); }
    for (let i = 0; i < 30; i++) { for (const p of s.players.values()) p.frozen = false; s.mishap.active = []; s.mishap.firedToday = 0; fire([T('x')], () => 0); expect(s.mishap.nextMs).toBeGreaterThanOrEqual(MISHAP_MIN_GAP_MS); }
  });
});
