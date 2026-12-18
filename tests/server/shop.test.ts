import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { addPoints } from '../../server/scoring';
import { loadContent } from '../../server/content';
import { buyCard, drawCard, pickCard, shopOpen, topSpender } from '../../server/shop';
import { CARD_BONUS_PTS, CARD_MORAL_CAFE, CARD_PRICE, MORAL_MAX } from '../../shared/constants';
import type { CardId } from '../../shared/types';

const cards = loadContent().cards;
let s: ServerState;
let A: ServerPlayer, B: ServerPlayer;
const toast = vi.fn<(id: string | null, t: string) => void>();
const addPts = (id: string, d: number) => addPoints(s, id, d);
const join = (name: string): ServerPlayer => {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
};
const pick = (p: ServerPlayer, card: CardId) => { p.pendingCard = card; return pickCard(s, p.id, cards, addPts, toast); };

beforeEach(() => {
  toast.mockClear();
  s = createInitialState();
  startSession(s);
  s.phase = 'day';
  A = join('A'); B = join('B');
  A.points = 50;
});

describe('comprar', () => {
  it('sem saldo suficiente não cobra; com 20 ⭐ exatos compra', () => {
    A.points = CARD_PRICE - 1;
    expect(buyCard(s, A.id, () => 0)).toBe('noStars');
    expect(A).toMatchObject({ points: CARD_PRICE - 1, pendingCard: null });
    expect(A.stats.spent).toBe(0);
    A.points = CARD_PRICE;
    expect(buyCard(s, A.id, () => 0)).toBe('ok');
    expect(A.points).toBe(0);
    expect(A.stats.spent).toBe(CARD_PRICE);
    expect(A.pendingCard).toBe('cafe');
  });
  it('comprar de novo com carta pendente não cobra', () => {
    expect(buyCard(s, A.id, () => 0)).toBe('ok');
    const points = A.points;
    expect(buyCard(s, A.id, () => 0.9)).toBe('again');
    expect(A.points).toBe(points);
    expect(A.stats.spent).toBe(CARD_PRICE);
    expect(A.pendingCard).toBe('cafe');
  });
  it('loja fechada: lobby, daily, pausa e convocação ativa', () => {
    for (const mutate of [() => { s.phase = 'lobby'; }, () => { s.phase = 'daily'; }, () => { s.paused = true; }, () => { s.summon = { kind: 'lecture' } as never; }]) {
      s.phase = 'day'; s.paused = false; s.summon = null;
      mutate();
      expect(shopOpen(s)).toBe(false);
      expect(buyCard(s, A.id, () => 0)).toBe('closed');
      expect(A).toMatchObject({ points: 50, pendingCard: null });
    }
    s.phase = 'day'; s.paused = false; s.summon = null;
    expect(shopOpen(s)).toBe(true);
  });
  it('jogador desconhecido ou desconectado não compra', () => {
    expect(buyCard(s, 'ninguem', () => 0)).toBe('closed');
    A.connected = false;
    expect(buyCard(s, A.id, () => 0)).toBe('closed');
  });
});

describe('drawCard', () => {
  it('respeita os pesos 25/25/20/15/10/5', () => {
    const at = (r: number) => drawCard(() => r);
    expect([0, 0.249].map(at)).toEqual(['cafe', 'cafe']);
    expect(at(0.251)).toBe('recarga');
    expect(at(0.5)).toBe('email');
    expect(at(0.7)).toBe('escopo');
    expect(at(0.9)).toBe('brinde');
    expect(at(0.999)).toBe('bonus');
  });
});

describe('efeitos das cartas', () => {
  it('café: +5 de Moral para o time, respeitando o teto', () => {
    s.moral = 50;
    expect(pick(A, 'cafe')!.id).toBe('cafe');
    expect(s.moral).toBe(50 + CARD_MORAL_CAFE);
    s.moral = MORAL_MAX - 2;
    pick(A, 'cafe');
    expect(s.moral).toBe(MORAL_MAX);
    expect(A.pendingCard).toBeNull();
  });
  it('recarga: enche só os tokens de quem comprou', () => {
    A.tokens = 10; B.tokens = 10;
    pick(A, 'recarga');
    expect(A.tokens).toBe(A.tokensMax);
    expect(B.tokens).toBe(10);
  });
  it('escopo congelado: soma 1 no contador do time', () => {
    pick(A, 'escopo');
    pick(B, 'escopo');
    expect(s.scopeFrozen).toBe(2);
  });
  it('brinde: nada muda', () => {
    const before = { points: A.points, moral: s.moral, tokens: A.tokens, frozen: s.scopeFrozen };
    expect(pick(A, 'brinde')!.id).toBe('brinde');
    expect({ points: A.points, moral: s.moral, tokens: A.tokens, frozen: s.scopeFrozen }).toEqual(before);
  });
  it('bônus: devolve 30 ⭐ e o gasto continua', () => {
    A.stats.spent = CARD_PRICE;
    pick(A, 'bonus');
    expect(A.points).toBe(50 + CARD_BONUS_PTS);
    expect(A.stats.spent).toBe(CARD_PRICE);
  });
  it('e-mail: remove a próxima palestra planejada e mantém o alinhamento', () => {
    s.summonPlan = [{ minute: 600, kind: 'alignment' }, { minute: 700, kind: 'lecture' }, { minute: 900, kind: 'lecture' }];
    pick(A, 'email');
    expect(s.summonPlan).toEqual([{ minute: 600, kind: 'alignment' }, { minute: 900, kind: 'lecture' }]);
  });
  it('e-mail sem palestra pendente estorna 20 ⭐ e desconta do gasto', () => {
    s.summonPlan = [{ minute: 600, kind: 'alignment' }];
    A.points = 30; A.stats.spent = CARD_PRICE;
    pick(A, 'email');
    expect(A.points).toBe(30 + CARD_PRICE);
    expect(A.stats.spent).toBe(0);
    expect(s.summonPlan).toHaveLength(1);
    expect(toast).toHaveBeenCalledWith(A.id, expect.stringMatching(/estorno/i));
  });
  it('sem carta pendente ou com a loja fechada devolve null e não aplica nada', () => {
    s.moral = 50;
    expect(pickCard(s, A.id, cards, addPts, toast)).toBeNull();
    A.pendingCard = 'cafe';
    s.paused = true;
    expect(pickCard(s, A.id, cards, addPts, toast)).toBeNull();
    expect(A.pendingCard).toBe('cafe');
    expect(s.moral).toBe(50);
    s.paused = false; s.summon = { kind: 'change' } as never;
    expect(pickCard(s, A.id, cards, addPts, toast)).toBeNull();
    expect(A.pendingCard).toBe('cafe');
  });
});

describe('topSpender', () => {
  const ps = (...g: number[]) => g.map((spent, i) => ({ id: `P${i}`, stats: { spent } }));
  it('ninguém gastou: ninguém', () => { expect(topSpender(ps(0, 0))).toBeNull(); expect(topSpender([])).toBeNull(); });
  it('maior gasto leva', () => { expect(topSpender(ps(20, 60, 40))).toBe('P1'); });
  it('empate fica com o primeiro do array', () => { expect(topSpender(ps(20, 40, 40))).toBe('P1'); });
  it('ignora gasto 0 mesmo se for o único', () => { expect(topSpender(ps(0, 20))).toBe('P1'); });
});
