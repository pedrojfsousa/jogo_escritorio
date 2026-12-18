import type { Mission, Snapshot } from '../../shared/types';
import { howItWorks, pickLateJoke, showHowItWorks, taskLabel, weekday } from '../daily/text';
import { DAILY_MS } from '../../shared/constants';
import { myId, onSnapshot, socket } from '../net';
import { missionHowTo } from '../tutorial/logic';
import { el, esc, hhmm, uiRoot } from './dom';

let panel: HTMLDivElement;
const SEEN_KEY = 'vale-howto-seen';
/** Dia em que esta aba mostrou o "Como funciona" (continua aparecendo até o fim dessa Daily). */
let howtoDay = 0;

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
    const seen = sessionStorage.getItem(SEEN_KEY) === '1' && howtoDay !== s.day;
    const howto = showHowItWorks({ firstDay: !d, seen })
      ? `<h3>📋 Como funciona</h3><ul class="howto">${howItWorks(s.rules).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`
      : '';
    if (howto) { sessionStorage.setItem(SEEN_KEY, '1'); howtoDay = s.day; }
    const yesterday = d
      ? `<h3>📰 Ontem (dia ${d.day})</h3>
        <div class="daily-stats">
          <div><b>${d.done}</b><span>tarefas do time feitas</span></div>
          <div><b>${d.failed}</b><span>perdidas</span></div>
          <div><b>${d.harvests}</b><span>dashboards colhidos</span></div>
          <div><b>${d.moralDelta > 0 ? '+' : d.moralDelta < 0 ? '−' : ''}${Math.abs(d.moralDelta)}</b><span>💪 Moral</span></div>
          ${mine ? `<div><b>${mine.done}/${mine.total}</b><span>suas tarefas</span></div>` : ''}
        </div>
        <p class="headline">“${esc(d.headline)}”</p>`
      : '';
    const tasks = me?.tasks ?? [];
    panel.innerHTML = `
      <div class="daily-timer">
        <div class="bar"><span></span></div>
        <div class="daily-timer-text"></div>
        <div class="daily-joke" hidden></div>
      </div>
      <h2>☕ Daily · Dia ${s.day} · ${weekday(s.day)}</h2>
      ${howto}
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
  // Relógio sempre visível no topo (o painel rola) + piada para quem está atrasando.
  const frac = Math.max(0, Math.min(1, s.dailyRemainingMs / DAILY_MS));
  const bar = panel.querySelector<HTMLSpanElement>('.daily-timer .bar > span')!;
  bar.style.width = `${frac * 100}%`;
  panel.querySelector('.daily-timer')!.classList.toggle('urgent', secs <= 10);
  panel.querySelector('.daily-timer-text')!.textContent = `⏱️ Expediente começa em ${secs}s · ${readyCount}/${online.length} prontos`;
  const missing = online.filter((p) => !s.dailyReady.includes(p.id)).map((p) => p.name);
  const joke = pickLateJoke({ day: s.day, elapsedMs: DAILY_MS - s.dailyRemainingMs, iReady: ready, missing, total: online.length });
  const jokeEl = panel.querySelector<HTMLDivElement>('.daily-joke')!;
  jokeEl.hidden = !joke;
  if (joke && jokeEl.textContent !== `💬 ${joke}`) jokeEl.textContent = `💬 ${joke}`;
}
