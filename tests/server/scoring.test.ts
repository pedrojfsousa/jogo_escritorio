import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { addPoints, ranking, speedBonus } from '../../server/scoring';
import { GROW_MS } from '../../shared/constants';

let s: ServerState;
function player(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error();
  return s.players.get(r.playerId)!;
}
beforeEach(() => { s = createInitialState(); });

describe('addPoints', () => {
  it('jogador novo começa com 0 pontos e 100/100 tokens', () => {
    expect(player('A')).toMatchObject({ points: 0, tokens: 100, tokensMax: 100, locked: false, freeWalk: false });
  });
  it('soma e nunca fica negativo', () => {
    const a = player('A');
    addPoints(s, a.id, 3);
    addPoints(s, a.id, -10);
    expect(a.points).toBe(0);
  });
  it('upgrade aos 50: máximo 120, saldo +20, onUpgrade uma vez', () => {
    const a = player('A');
    addPoints(s, a.id, 45);
    a.tokens = 70;
    const up = vi.fn();
    addPoints(s, a.id, 10, up);
    expect(a.tokensMax).toBe(120);
    expect(a.tokens).toBe(90);
    expect(up).toHaveBeenCalledOnce();
    expect(up).toHaveBeenCalledWith(a, 120);
  });
  it('cruzar dois limiares de uma vez dá dois níveis', () => {
    const a = player('A');
    addPoints(s, a.id, 40);
    addPoints(s, a.id, 65);
    expect(a.tokensMax).toBe(140);
  });
  it('perder pontos não rebaixa', () => {
    const a = player('A');
    addPoints(s, a.id, 60);
    addPoints(s, a.id, -30);
    expect(a.tokensMax).toBe(120);
  });
  it('teto de 200', () => {
    const a = player('A');
    addPoints(s, a.id, 1000);
    expect(a.tokensMax).toBe(200);
  });
  it('jogador inexistente não quebra', () => {
    expect(() => addPoints(s, 'nope', 10)).not.toThrow();
  });
});

describe('speedBonus', () => {
  it('10 até 1,2×GROW, 5 no meio, 0 em 3×GROW', () => {
    expect(speedBonus(GROW_MS)).toBe(10);
    expect(speedBonus(1.2 * GROW_MS)).toBe(10);
    expect(speedBonus(2.1 * GROW_MS)).toBe(5);
    expect(speedBonus(3 * GROW_MS)).toBe(0);
    expect(speedBonus(10 * GROW_MS)).toBe(0);
  });
});

describe('ranking', () => {
  it('ordena por pontos; empate mantém a ordem de entrada', () => {
    const a = player('A'), b = player('B'), c = player('C');
    addPoints(s, b.id, 5); addPoints(s, c.id, 5); addPoints(s, a.id, 1);
    expect(ranking([a, b, c]).map((p) => p.name)).toEqual(['B', 'C', 'A']);
  });
});
