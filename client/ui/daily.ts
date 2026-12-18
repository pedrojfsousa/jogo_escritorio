import type { Snapshot } from '../../shared/types';
import { onSnapshot } from '../net';
import { el, esc, uiRoot } from './dom';

let panel: HTMLDivElement;

export function initDaily(): void {
  panel = el('div', 'fullscreen daily');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  onSnapshot(render);
}

function render(s: Snapshot): void {
  const d = s.daily;
  panel.hidden = !(s.phase === 'daily' && d);
  if (panel.hidden || !d) return;
  const secs = Math.ceil(s.dailyRemainingMs / 1000);
  const key = `${d.day}|${d.headline}`;
  if (panel.dataset.key !== key) {
    panel.dataset.key = key;
    panel.innerHTML = `<div class="panel center daily-card">
      <h2>🗞️ Daily do dia ${d.day}</h2>
      <div class="daily-stats">
        <div><b>${d.done}</b><span>missões entregues</span></div>
        <div><b>${d.failed}</b><span>prazos perdidos</span></div>
        <div><b>${d.harvests}</b><span>dashboards colhidos</span></div>
      </div>
      <p class="headline">“${esc(d.headline)}”</p>
      <p class="countdown"></p></div>`;
  }
  panel.querySelector('.countdown')!.textContent = d.day >= 5
    ? `Cerimônia de encerramento em ${secs}s…`
    : `Próximo dia em ${secs}s…`;
}
