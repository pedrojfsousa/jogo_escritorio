import { WEEKDAYS } from '../../shared/constants';
import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, hhmm, uiRoot } from './dom';

let hud: HTMLDivElement;
let toasts: HTMLDivElement;
let prompt: HTMLDivElement;

export function initHud(): void {
  if (hud) return;
  hud = el('div', 'panel hud');
  toasts = el('div', 'toasts');
  prompt = el('div', 'prompt');
  prompt.hidden = true;
  uiRoot().append(hud, toasts, prompt);
  onSnapshot(render);
  socket.on('toast', (m) => toast(m.text));
}

function render(s: Snapshot): void {
  const me = s.players.find((p) => p.id === myId());
  const when = s.phase === 'lobby'
    ? '☕ Lobby: esperando o time'
    : s.phase === 'ceremony'
      ? '🏆 Fim da sprint'
      : `📅 Dia ${s.day} · ${WEEKDAYS[s.day - 1] ?? ''} &nbsp; 🕘 ${s.phase === 'daily' ? '18:00' : hhmm(s.minuteOfDay)}`;
  const inv = me?.inventory ?? [];
  const moralColor = s.moral >= 60 ? 'var(--good)' : s.moral >= 30 ? 'var(--accent)' : 'var(--bad)';
  hud.innerHTML = `
    <div class="hud-when">${when}</div>
    <div class="hud-row">📦 Entregas: <b>${s.entregas}</b></div>
    <div class="hud-row">💪 Moral
      <span class="bar"><span style="width:${s.moral}%;background:${moralColor}"></span></span> ${s.moral}</div>
    <div class="hud-row" title="${esc(inv.map((i) => i.name).join('\n'))}">🎒 ${inv.length} dashboard${inv.length === 1 ? '' : 's'}</div>
    ${s.paused ? '<div class="paused">⏸ Pausado pelo host</div>' : ''}`;
}

export function toast(text: string): void {
  const t = el('div', 'toast panel');
  t.textContent = text;
  toasts.prepend(t);
  while (toasts.children.length > 4) toasts.lastElementChild!.remove();
  setTimeout(() => t.classList.add('out'), 3000);
  setTimeout(() => t.remove(), 3500);
}

export function setPrompt(text: string | null): void {
  prompt.hidden = !text;
  if (text && prompt.textContent !== text) prompt.textContent = text;
}
