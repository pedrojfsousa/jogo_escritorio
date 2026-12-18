import type { Mission, Snapshot } from '../../shared/types';
import { howItWorks, taskLabel, weekday } from '../daily/text';
import { myId, onSnapshot, socket } from '../net';
import { missionHowTo } from '../tutorial/logic';
import { el, esc, hhmm, uiRoot } from './dom';

let panel: HTMLDivElement;

export function initDaily(): void {
  panel = el('div', 'panel daily-card');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  onSnapshot(render);
}

const missionRow = (m: Mission) =>
  `<li><b>${esc(m.title)}</b> <span class="hint">até ${hhmm(m.deadlineMin)}</span><div class="m-how">👉 ${esc(missionHowTo(m.type).howTo)}</div></li>`;

function render(s: Snapshot): void {
  panel.hidden = s.phase !== 'daily';
  if (panel.hidden) return;
  const me = s.players.find((p) => p.id === myId());
  const ready = !!me && s.dailyReady.includes(me.id);
  const online = s.players.filter((p) => p.connected);
  const d = s.daily;
  const mine = me ? d?.tasks[me.id] : undefined;
  const key = JSON.stringify([s.day, ready, me?.tasks, s.missions.map((m) => m.id), d?.headline, s.rules]);
  if (panel.dataset.key !== key) {
    panel.dataset.key = key;
    const yesterday = d
      ? `<h3>📰 Ontem (dia ${d.day})</h3>
        <div class="daily-stats">
          <div><b>${d.done}</b><span>tarefas do time feitas</span></div>
          <div><b>${d.failed}</b><span>perdidas</span></div>
          <div><b>${d.harvests}</b><span>dashboards colhidos</span></div>
          ${mine ? `<div><b>${mine.done}/${mine.total}</b><span>suas tarefas</span></div>` : ''}
        </div>
        <p class="headline">“${esc(d.headline)}”</p>`
      : `<h3>📋 Como funciona</h3><ul class="howto">${howItWorks(s.rules).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
    const tasks = me?.tasks ?? [];
    panel.innerHTML = `
      <h2>☕ Daily · Dia ${s.day} · ${weekday(s.day)}</h2>
      ${yesterday}
      <h3>👥 Tarefas do time hoje</h3>
      <ul class="daily-list">${s.missions.map(missionRow).join('') || '<li class="hint">Nenhuma tarefa do time hoje.</li>'}</ul>
      ${tasks.length ? `<h3>🤫 Suas tarefas (só você vê)</h3><ul class="daily-list">${tasks.map((t) => `<li>${esc(taskLabel(t))}</li>`).join('')}</ul>` : ''}
      <div class="daily-foot">
        <button class="btn" data-a="ready" ${ready ? 'disabled' : ''}>${ready ? '✅ Pronto! Esperando o time…' : '🚀 Bora!'}</button>
        <p class="countdown"></p>
      </div>`;
    panel.querySelector<HTMLButtonElement>('[data-a="ready"]')!.onclick = () => socket.emit('dailyReady');
  }
  const secs = Math.ceil(s.dailyRemainingMs / 1000);
  const readyCount = online.filter((p) => s.dailyReady.includes(p.id)).length;
  panel.querySelector('.countdown')!.textContent = `${readyCount}/${online.length} prontos · o expediente começa em ${secs}s`;
}
