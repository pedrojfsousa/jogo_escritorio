import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer, disconnectPlayer } from '../../server/room';
import { canAct, refillAll, spendTokens, tickTokens, walkCost } from '../../server/tokens';

let s: ServerState;
function player(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error();
  return s.players.get(r.playerId)!;
}
beforeEach(() => { s = createInitialState(); s.phase = 'day'; s.moral = 50; });

describe('gasto', () => {
  it('spendTokens desconta e zera idle', () => {
    const a = player('A');
    a.idleMs = 5000;
    expect(spendTokens(a, 5)).toBe(true);
    expect(a.tokens).toBe(95);
    expect(a.idleMs).toBe(0);
  });
  it('zerar trava e conta lockout; depois não gasta mais', () => {
    const a = player('A');
    a.tokens = 3;
    expect(spendTokens(a, 5)).toBe(true);
    expect(a).toMatchObject({ tokens: 0, locked: true });
    expect(a.stats.lockouts).toBe(1);
    expect(spendTokens(a, 1)).toBe(false);
    expect(canAct(a)).toBe(false);
  });
  it('walkCost: 1 token a cada 40 px', () => {
    const a = player('A');
    expect(walkCost(a, 0, 0, 80, 0)).toBe(true);
    expect(a.tokens).toBeCloseTo(98);
  });
  it('walkCost ignora teleporte e parado', () => {
    const a = player('A');
    a.idleMs = 3000;
    walkCost(a, 0, 0, 200, 0);
    walkCost(a, 5, 5, 5, 5);
    expect(a.tokens).toBe(100);
    expect(a.idleMs).toBe(3000);
  });
  it('walkCost grátis com freeWalk, mas conta como movimento', () => {
    const a = player('A');
    a.freeWalk = true; a.idleMs = 3000;
    walkCost(a, 0, 0, 120, 0);
    expect(a.tokens).toBe(100);
    expect(a.idleMs).toBe(0);
  });
  it('walkCost travado devolve false', () => {
    const a = player('A');
    a.tokens = 0; a.locked = true;
    expect(walkCost(a, 0, 0, 40, 0)).toBe(false);
  });
});

describe('recarga', () => {
  it('só depois de 1 s parado; 3/s com Moral 50', () => {
    const a = player('A');
    a.tokens = 50;
    tickTokens(s, 500);
    expect(a.tokens).toBe(50);
    tickTokens(s, 1500);
    expect(a.tokens).toBeCloseTo(53, 2);
  });
  it('fator da Moral: 4,5/s com 100, 1,5/s com 0', () => {
    const a = player('A');
    a.tokens = 50; a.idleMs = 1000;
    s.moral = 100;
    tickTokens(s, 1000);
    expect(a.tokens).toBeCloseTo(54.5, 2);
    s.moral = 0;
    tickTokens(s, 1000);
    expect(a.tokens).toBeCloseTo(56, 2);
  });
  it('não passa do máximo', () => {
    const a = player('A');
    a.tokens = 99; a.idleMs = 5000;
    tickTokens(s, 10_000);
    expect(a.tokens).toBe(100);
  });
  it('travado recarrega sem esperar e só destrava cheio', () => {
    const a = player('A');
    a.tokens = 0; a.locked = true;
    tickTokens(s, 10_000);
    expect(a.tokens).toBeCloseTo(30, 2);
    expect(a.locked).toBe(true);
    tickTokens(s, 24_000);
    expect(a).toMatchObject({ tokens: 100, locked: false });
  });
  it('desconectado não recarrega', () => {
    const a = player('A');
    a.tokens = 10; a.idleMs = 5000;
    disconnectPlayer(s, 'A');
    tickTokens(s, 10_000);
    expect(a.tokens).toBe(10);
  });
  it('refillAll enche e destrava', () => {
    const a = player('A');
    a.tokens = 0; a.locked = true; a.tokensMax = 140;
    refillAll(s);
    expect(a).toMatchObject({ tokens: 140, locked: false, idleMs: 0 });
  });
});
