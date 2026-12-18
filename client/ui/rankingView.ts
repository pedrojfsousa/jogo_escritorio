import type { PlayerPublic } from '../../shared/types';
import { esc } from './dom';

/** HTML do ranking (função pura): 💸 ao lado do maior cliente da Diretoria. */
export function rankingHtml(players: PlayerPublic[], topSpenderId: string | null, myId: string | null): string {
  const rows = players
    .filter((p) => p.connected)
    .sort((a, b) => b.points - a.points)
    .map((p, i) => `<li class="${p.id === myId ? 'me' : ''}"><span>${i + 1}. ${esc(p.name)}${p.id === topSpenderId ? ' 💸' : ''}</span><span>⭐ ${p.points}</span></li>`)
    .join('');
  return `<div class="ranking-title">🏁 Ranking</div><ol>${rows}</ol>`;
}
