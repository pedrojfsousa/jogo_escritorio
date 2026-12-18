import type { CardInfo } from '../../shared/types';
import { esc } from './dom';

export interface ShopViewOpts { stage: 'idle' | 'deal' | 'reveal'; balance: number; price: number; card?: CardInfo; slot?: number }

/** Dica de saldo: vazia quando dá para comprar. */
export const shopNeed = (balance: number, price: number): string => (balance >= price ? '' : `Faltam ${price - balance} ⭐`);

/** HTML do painel do Orçamento da Diretoria (função pura, testável sem DOM). */
export function shopHtml(o: ShopViewOpts): string {
  const head = `<div class="shop-head">🃏 <b>Orçamento da Diretoria</b><button class="btn secondary shop-x" data-a="close" aria-label="Fechar">✕</button></div>
    <div class="shop-bal">Saldo: ⭐ <b class="shop-balance">${o.balance}</b></div>`;
  const need = `<div class="hint shop-need">${shopNeed(o.balance, o.price)}</div>`;
  const dis = o.balance < o.price ? ' disabled' : '';
  if (o.stage === 'idle') {
    return `${head}
      <div class="hint">A Diretoria libera uma verba surpresa. Gastar ⭐ derruba o seu ranking, mas quem mais gasta ganha o 💸.</div>
      <div class="cards">${'<div class="card back">?</div>'.repeat(3)}</div>
      <button class="btn" data-a="buy"${dis}>Comprar carta (${o.price} ⭐)</button>${need}`;
  }
  if (o.stage === 'deal') {
    const cards = [0, 1, 2].map((i) => `<button class="card back" data-a="pick" data-i="${i}"><span class="card-n">${i + 1}</span>?</button>`).join('');
    return `${head}<div class="hint">Escolha uma (1, 2 ou 3)</div><div class="cards">${cards}</div>`;
  }
  const c = o.card!;
  const cards = [0, 1, 2].map((i) => (i === o.slot
    ? `<div class="card front"><span class="card-emoji">${esc(c.emoji)}</span><b>${esc(c.title)}</b><span class="card-text">${esc(c.text)}</span></div>`
    : '<div class="card back">?</div>')).join('');
  return `${head}<div class="cards">${cards}</div>
    <button class="btn" data-a="again"${dis}>Comprar outra (${o.price} ⭐)</button>${need}`;
}
