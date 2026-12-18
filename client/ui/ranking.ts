import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot } from '../net';
import { el, patchHtml, rightCol } from './dom';
import { rankingHtml } from './rankingView';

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
  const html = rankingHtml(s.players, s.topSpenderId, myId());
  patchHtml(panel, html);
}
