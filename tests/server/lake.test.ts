import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { lakeAsk, pickFresh } from '../../server/lake';
import type { LakeTexts } from '../../server/content';
import { MAP } from '../../shared/map';
import { INTERACT_RADIUS, LAKE_COOLDOWN_MS } from '../../shared/constants';

const TEXTS: LakeTexts = {
  questions: ['Q0', 'Q1', 'Q2', 'Q3'], answers: ['A0', 'A1', 'A2', 'A3', 'A4'], busy: 'ocupado', closed: 'fechado',
};
let s: ServerState;
let p: ServerPlayer;
const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };
const near = () => Object.assign(p, { x: MAP.lake.head.x, y: MAP.lake.head.y + 8 });

beforeEach(() => {
  s = createInitialState();
  startSession(s);
  s.phase = 'day';
  const r = joinPlayer(s, { code: 'v', name: 'A', avatar: 0, socketId: 'A' }, 'v');
  if (!r.ok) throw new Error(r.error);
  p = s.players.get(r.playerId)!;
  near();
});

describe('pickFresh', () => {
  it('nunca devolve usado nem o último; cobre todos antes de acabar', () => {
    const total = 5;
    const used: number[] = [];
    let last = -1;
    const seen = new Set<number>();
    for (let k = 0; k < total; k++) {
      const i = pickFresh(total, used, last, Math.random);
      expect(used).not.toContain(i);
      expect(i).not.toBe(last);
      used.push(i); last = i; seen.add(i);
    }
    expect(seen.size).toBe(total);
  });
  it('com tudo usado recomeça sem repetir o último; com 1 ou 2 frases não quebra', () => {
    for (let n = 0; n < 50; n++) {
      const i = pickFresh(4, [0, 1, 2, 3], 3, Math.random);
      expect(i).not.toBe(3);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(4);
    }
    expect(pickFresh(1, [0], 0, Math.random)).toBe(0);
    expect(pickFresh(2, [], 1, Math.random)).toBe(0);
  });
});

describe('lakeAsk', () => {
  it('só no expediente: lobby, Daily, cerimônia e pausa recusam com closed', () => {
    for (const phase of ['lobby', 'daily', 'ceremony'] as const) {
      s.phase = phase;
      expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'closed' });
    }
    s.phase = 'day'; s.paused = true;
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'closed' });
    s.paused = false; s.autoPaused = true;
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'closed' });
  });
  it('longe do Head é far, mesmo fora do expediente; no limite do raio ainda atende', () => {
    Object.assign(p, { x: MAP.lake.head.x, y: MAP.lake.head.y + INTERACT_RADIUS + 5 });
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'far' });
    s.phase = 'lobby';
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'far' });
    s.phase = 'day';
    Object.assign(p, { x: MAP.lake.head.x, y: MAP.lake.head.y + INTERACT_RADIUS });
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true }).ok).toBe(true);
  });
  it('sem energia recusa com tired e não consome o intervalo', () => {
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: false })).toEqual({ ok: false, why: 'tired' });
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true }).ok).toBe(true);
  });
  it('intervalo de 3 s por pessoa: busy até passar; depois atende; outra pessoa não é afetada', () => {
    s.dayElapsedMs = 10_000;
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true }).ok).toBe(true);
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'busy' });
    s.dayElapsedMs += LAKE_COOLDOWN_MS - 1;
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true })).toEqual({ ok: false, why: 'busy' });
    s.dayElapsedMs += 1;
    expect(lakeAsk(s, p, TEXTS, Math.random, { canAct: true }).ok).toBe(true);
    const r = joinPlayer(s, { code: 'v', name: 'B', avatar: 0, socketId: 'B' }, 'v');
    if (!r.ok) throw new Error(r.error);
    const b = s.players.get(r.playerId)!;
    Object.assign(b, { x: MAP.lake.head.x, y: MAP.lake.head.y });
    expect(lakeAsk(s, b, TEXTS, Math.random, { canAct: true }).ok).toBe(true);
  });
  it('as respostas e as perguntas nunca repetem em sequência, nem quando as frases acabam', () => {
    let lastA = '', lastQ = '';
    for (let k = 0; k < 40; k++) {
      s.dayElapsedMs += LAKE_COOLDOWN_MS;
      const r = lakeAsk(s, p, TEXTS, seq([0, 0.4, 0.8, 0.99]), { canAct: true });
      if (!r.ok) throw new Error('recusou');
      expect(r.answer).not.toBe(lastA);
      expect(r.question).not.toBe(lastQ);
      expect(TEXTS.answers).toContain(r.answer);
      expect(TEXTS.questions).toContain(r.question);
      lastA = r.answer; lastQ = r.question;
    }
  });
  it('em uma rodada todas as respostas aparecem antes de qualquer uma repetir', () => {
    const got: string[] = [];
    for (let k = 0; k < TEXTS.answers.length; k++) {
      s.dayElapsedMs += LAKE_COOLDOWN_MS;
      const r = lakeAsk(s, p, TEXTS, Math.random, { canAct: true });
      if (!r.ok) throw new Error('recusou');
      got.push(r.answer);
    }
    expect(new Set(got).size).toBe(TEXTS.answers.length);
  });
});
