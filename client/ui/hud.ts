import { BAG_DATA_MAX, TOKEN_RECHARGE_PER_S, WEEKDAYS } from '../../shared/constants';
import type { ProcessPublic, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { ICON_LEGEND } from '../tutorial/logic';
import { el, esc, hhmm, uiRoot } from './dom';

const tip = (icon: string) => esc(ICON_LEGEND.find((i) => i.icon === icon)?.desc ?? '');

let hud: HTMLDivElement;
let toasts: HTMLDivElement;
let prompt: HTMLDivElement;
let lockBox: HTMLDivElement;

export function initHud(): void {
  if (hud) return;
  hud = el('div', 'panel hud');
  toasts = el('div', 'toasts');
  prompt = el('div', 'prompt');
  prompt.hidden = true;
  lockBox = el('div', 'lock-box');
  lockBox.hidden = true;
  uiRoot().append(hud, toasts, prompt, lockBox);
  onSnapshot(render);
  onSnapshot(renderLock);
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
    <div class="hud-row" title="${tip('📦')}">📦 Entregas: <b>${s.entregas}</b></div>
    <div class="hud-row" title="${tip('💪')}">💪 Moral
      <span class="bar"><span style="width:${s.moral}%;background:${moralColor}"></span></span> ${s.moral}</div>
    <div class="hud-row" title="${tip('📊')}${inv.length ? `\n\n${esc(inv.map((i) => i.name).join('\n'))}` : ''}">📊 ${inv.length} dashboard${inv.length === 1 ? '' : 's'}</div>
    ${me ? bagRow(me.bag) : ''}
    ${me && s.process && s.phase === 'day' ? processRows(s.process, me.hand.length, me.hints.length) : ''}
    ${me && s.phase !== 'lobby' ? tokenRows(me.points, me.tokens, me.tokensMax, me.locked) : ''}
    ${s.paused ? '<div class="paused">⏸ Pausado pelo host</div>' : ''}`;
}

function bagRow(bag: { kind: string; name: string }[]): string {
  const n = (k: string) => bag.filter((f) => f.kind === k).length;
  return `<div class="hud-row" title="${tip('🎒')} 📄 bruto · 💎 limpo · ⚠️ duvidoso${bag.length ? `\n\n${esc(bag.map((f) => f.name).join('\n'))}` : ''}">🎒 📄 ${n('raw')} · 💎 ${n('clean')} · ⚠️ ${n('dubious')} (${bag.length}/${BAG_DATA_MAX})</div>`;
}

function processRows(pr: ProcessPublic, hand: number, hints: number): string {
  const placed = pr.slots.filter((x) => x).length;
  return `<div class="hud-row" title="${tip('🗂️')}">🗂️ ${esc(pr.name)}: ${pr.mapped ? '✅ mapeado' : `${placed}/${pr.slots.length} no quadro`}</div>
    <div class="hud-row" title="${tip('📝')}">📝 ${hand} post-it${hand === 1 ? '' : 's'}</div>
    <div class="hud-row" title="${tip('🔎')}">🔎 ${hints} dica${hints === 1 ? '' : 's'}</div>`;
}

function tokenRows(points: number, tokens: number, max: number, locked: boolean): string {
  const frac = max > 0 ? tokens / max : 0;
  const color = locked || frac < 0.2 ? 'var(--bad)' : 'var(--sky)';
  return `<div class="hud-row" title="${tip('⭐')}">⭐ <b>${points}</b> pontos</div>
    <div class="hud-row" title="${tip('🪙')}">🪙 Tokens <span class="bar"><span style="width:${Math.round(frac * 100)}%;background:${color}"></span></span> ${tokens}/${max}</div>`;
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
