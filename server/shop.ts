// Orçamento da Diretoria: cartas compradas com ⭐ (regras puras, sem rede nem relógio).
import { CARD_BONUS_PTS, CARD_MORAL_CAFE, CARD_PRICE, CARD_WEIGHTS } from '../shared/constants';
import type { CardId, CardInfo } from '../shared/types';
import { addMoral } from './missions';
import type { ServerPlayer, ServerState } from './state';

export type BuyResult = 'ok' | 'again' | 'closed' | 'noStars';

/** A loja só funciona no expediente, sem pausa e sem convocação ativa. */
export function shopOpen(s: ServerState): boolean {
  return s.phase === 'day' && !s.paused && !s.summon;
}

/** Sorteio ponderado por CARD_WEIGHTS; `rng` devolve [0, 1). */
export function drawCard(rng: () => number): CardId {
  const ids = Object.keys(CARD_WEIGHTS) as CardId[];
  const total = ids.reduce((n, id) => n + CARD_WEIGHTS[id], 0);
  let roll = rng() * total;
  for (const id of ids) {
    roll -= CARD_WEIGHTS[id];
    if (roll < 0) return id;
  }
  return ids[ids.length - 1];
}

/** Cobra 20 ⭐ e sorteia a carta (fica pendente no servidor até a escolha). */
export function buyCard(s: ServerState, playerId: string, rng: () => number): BuyResult {
  const p = s.players.get(playerId);
  if (!p || !p.connected || !shopOpen(s)) return 'closed';
  if (p.pendingCard) return 'again';
  if (p.points < CARD_PRICE) return 'noStars';
  p.points -= CARD_PRICE;
  p.stats.spent += CARD_PRICE;
  p.pendingCard = drawCard(rng);
  return 'ok';
}

/** Revela e aplica a carta pendente; null se a loja está fechada ou não há carta. */
export function pickCard(
  s: ServerState, playerId: string, cards: CardInfo[],
  addPts: (playerId: string, delta: number) => void,
  toast: (playerId: string | null, text: string) => void,
): CardInfo | null {
  const p = s.players.get(playerId);
  if (!p || !p.pendingCard || !shopOpen(s)) return null;
  const info = cards.find((c) => c.id === p.pendingCard);
  if (!info) return null;
  p.pendingCard = null;
  applyCard(s, p, info.id, addPts, toast);
  return info;
}

function applyCard(
  s: ServerState, p: ServerPlayer, id: CardId,
  addPts: (playerId: string, delta: number) => void,
  toast: (playerId: string | null, text: string) => void,
): void {
  switch (id) {
    case 'cafe':
      addMoral(s, CARD_MORAL_CAFE);
      toast(null, `☕ ${p.name} pagou o café: +${CARD_MORAL_CAFE} de Moral para o time!`);
      break;
    case 'recarga':
      p.tokens = p.tokensMax;
      break;
    case 'email': {
      const i = s.summonPlan.findIndex((x) => x.kind === 'lecture');
      if (i >= 0) {
        s.summonPlan.splice(i, 1);
        toast(null, `📧 ${p.name} transformou a próxima palestra em e-mail!`);
      } else {
        addPts(p.id, CARD_PRICE);
        p.stats.spent = Math.max(0, p.stats.spent - CARD_PRICE);
        toast(p.id, `📧 Nenhuma palestra à vista: estorno de ${CARD_PRICE} ⭐.`);
      }
      break;
    }
    case 'escopo':
      s.scopeFrozen++;
      toast(null, `🧊 ${p.name} congelou o escopo: a próxima demanda fecha sem mudancinha!`);
      break;
    case 'bonus':
      addPts(p.id, CARD_BONUS_PTS);
      break;
    case 'brinde':
      break;
  }
}

/** Quem mais gastou (maior `spent` > 0; empate fica com o primeiro). */
export function topSpender(players: Iterable<{ id: string; stats: { spent: number } }>): string | null {
  let best: string | null = null;
  let max = 0;
  for (const p of players) {
    if (p.stats.spent > max) { max = p.stats.spent; best = p.id; }
  }
  return best;
}
