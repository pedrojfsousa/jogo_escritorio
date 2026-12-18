import { BAG_DATA_MAX, TOKEN_RECHARGE_PER_S } from '../../shared/constants';
import type { Snapshot } from '../../shared/types';
import { taskLabel, weekday } from '../daily/text';
import { myId, onSnapshot, socket } from '../net';
import { ICON_LEGEND } from '../tutorial/logic';
import { el, esc, hhmm, patchHtml, rightCol, uiRoot } from './dom';
import { openHostMenu } from './hostMenu';

const tip = (icon: string) => esc(ICON_LEGEND.find((i) => i.icon === icon)?.desc ?? '');

let status: HTMLDivElement;
let hostBtn: HTMLButtonElement;
let bar: HTMLDivElement;
let myTasks: HTMLDivElement;
let toasts: HTMLDivElement;
let prompt: HTMLDivElement;
let lockBox: HTMLDivElement;

export function initHud(): void {
  if (status) return;
  status = el('div', 'panel hud-status');
  bar = el('div', 'panel invbar');
  myTasks = el('div', 'panel mytasks');
  toasts = el('div', 'toasts');
  prompt = el('div', 'prompt');
  prompt.hidden = true;
  lockBox = el('div', 'lock-box');
  lockBox.hidden = true;
  hostBtn = el('button', 'btn secondary host-btn', '👑 Menu do host (P)');
  hostBtn.hidden = true;
  hostBtn.title = 'Pausar, pular o dia ou reiniciar a sessão do zero';
  hostBtn.onclick = () => { hostBtn.blur(); openHostMenu(); };
  rightCol().prepend(status);
  status.after(hostBtn);
  uiRoot().append(myTasks, bar, toasts, prompt, lockBox);
  onSnapshot(render);
  onSnapshot(renderLock);
  socket.on('toast', (m) => toast(m.text));
}

const slot = (icon: string, value: string, title: string, cls = '') =>
  `<div class="slot ${cls}" title="${title}"><span class="slot-icon">${icon}</span><span class="slot-val">${value}</span></div>`;

const FILE_ICON: Record<string, string> = { raw: '📄', clean: '💎', dubious: '⚠️' };

function render(s: Snapshot): void {
  const me = s.players.find((p) => p.id === myId());
  const playing = s.phase !== 'lobby';
  status.hidden = !playing;
  hostBtn.hidden = !playing || !me?.isHost;
  bar.hidden = !playing || !me;
  const tasks = me?.tasks ?? [];
  myTasks.hidden = s.phase !== 'day' || tasks.length === 0; // na Daily as tarefas já estão no painel
  if (!playing) return;
  const when = s.phase === 'ceremony'
    ? '🏆 Fim da sprint'
    : `📅 Dia ${s.day} · ${weekday(s.day)} &nbsp; 🕘 ${hhmm(s.minuteOfDay)}${s.phase === 'daily' ? ' ☕ Daily' : ''}`;
  const moralColor = s.moral >= 60 ? 'var(--good)' : s.moral >= 30 ? 'var(--accent)' : 'var(--bad)';
  const pr = s.process && s.phase === 'day' ? s.process : null;
  const statusHtml = `
    <div class="hud-when">${when}</div>
    <div class="hud-row" title="${tip('💪')}">💪 Moral <span class="bar"><span style="width:${s.moral}%;background:${moralColor}"></span></span> ${s.moral}</div>
    <div class="hud-row" title="${tip('📦')}">📦 Entregas: <b>${s.entregas}</b></div>
    ${pr ? `<div class="hud-row" title="${tip('🗂️')}">🗂️ ${esc(pr.name)}: ${pr.mapped ? '✅ mapeado' : `${pr.slots.filter((x) => x).length}/${pr.slots.length} no quadro`}</div>` : ''}
    ${s.paused ? '<div class="paused">⏸ Pausado pelo host</div>' : ''}`;
  patchHtml(status, statusHtml);
  if (me) {
    const inv = me.inventory;
    const bag = Array.from({ length: BAG_DATA_MAX }, (_, i) => me.bag[i]);
    const frac = me.tokensMax > 0 ? me.tokens / me.tokensMax : 0;
    const tokColor = me.locked || frac < 0.2 ? 'var(--bad)' : 'var(--sky)';
    const html = [
      slot('📊', String(inv.length), `${tip('📊')}${inv.length ? `\n\n${esc(inv.map((i) => i.name).join('\n'))}` : ''}`),
      '<div class="slot-gap"></div>',
      ...bag.map((f) => (f
        ? slot(FILE_ICON[f.kind] ?? '📄', '', `${tip('🎒')}\n\n${esc(f.name)}`, 'bag')
        : slot('', '', `${tip('🎒')} (espaço vazio)`, 'bag empty'))),
      '<div class="slot-gap"></div>',
      slot('📝', String(me.hand.length), tip('📝')),
      slot('🔎', String(me.hints.length), tip('🔎')),
      slot('⭐', String(me.points), tip('⭐'), 'wide'),
      `<div class="slot-tokens" title="${tip('🪙')}">🪙 <span class="bar"><span style="width:${Math.round(frac * 100)}%;background:${tokColor}"></span></span> ${me.tokens}/${me.tokensMax}</div>`,
    ].join('');
    patchHtml(bar, html);
  }
  if (!myTasks.hidden) {
    const html = `<div class="mytasks-title" title="Só você vê as suas tarefas.">🤫 Suas tarefas de hoje</div>${tasks
      .map((x) => `<div class="mytask ${x.done ? 'done' : ''}">${x.done ? '✅' : '⬜'} ${esc(taskLabel(x))}</div>`).join('')}`;
    patchHtml(myTasks, html);
  }
}

function renderLock(s: Snapshot): void {
  const me = s.players.find((p) => p.id === myId());
  const locked = !!me?.locked && s.phase === 'day';
  lockBox.hidden = !locked;
  if (!locked || !me) return;
  const perS = TOKEN_RECHARGE_PER_S * (0.5 + s.moral / 100);
  const secs = Math.max(1, Math.ceil((me.tokensMax - me.tokens) / perS));
  lockBox.textContent = `⛔ Limite de uso atingido. Seu plano renova em ${secs}s…`;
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

export const currentPrompt = () => (prompt.hidden ? '' : prompt.textContent ?? '');
