import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot } from '../net';
import { el, esc, rightCol } from './dom';

let panel: HTMLDivElement;

export function initRanking(): void {
  if (panel) return;
  panel = el('div', 'panel ranking');
  panel.hidden = true;
  // logo abaixo do quadro de status (dia, Moral, entregas)
  const st = rightCol().querySelector('.hud-status');
  if (st) st.after(panel); else rightCol().prepend(panel);
  onSnapshot(render);
}

function render(s: Snapshot): void {
  panel.hidden = s.phase === 'lobby' || s.phase === 'ceremony';
  if (panel.hidden) return;
  const rows = s.players
    .filter((p) => p.connected)
    .sort((a, b) => b.points - a.points)
    .map((p, i) => `<li class="${p.id === myId() ? 'me' : ''}"><span>${i + 1}. ${esc(p.name)}</span><span>⭐ ${p.points}</span></li>`)
    .join('');
  const html = `<div class="ranking-title">🏁 Ranking</div><ol>${rows}</ol>`;
  if (panel.innerHTML !== html) panel.innerHTML = html;
}
