import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, rightCol, uiRoot } from './dom';

let banner: HTMLDivElement;
let summonBox: HTMLDivElement;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function initBanner(): void {
  banner = el('div', 'panel banner');
  banner.hidden = true;
  summonBox = el('div', 'panel summon-box');
  summonBox.hidden = true;
  uiRoot().append(banner);
  rightCol().append(summonBox);
  socket.on('banner', (m) => show(m.title, m.text));
  onSnapshot(renderSummon);
}

export function show(title: string, text: string): void {
  banner.innerHTML = '';
  const h = el('div', 'banner-title');
  h.textContent = title;
  const p = el('div', 'banner-text');
  p.textContent = text;
  banner.append(h, p);
  banner.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { banner.hidden = true; }, 5000);
}

function renderSummon(s: Snapshot): void {
  if (s.phase !== 'day') banner.hidden = true;
  const sm = s.phase === 'day' ? s.summon : null;
  // No alinhamento em andamento, o painel central assume.
  const aligning = sm?.kind === 'alignment' && sm.phase !== 'calling';
  summonBox.hidden = !sm || aligning;
  if (!sm || aligning) return;
  const secs = Math.ceil(sm.remainingMs / 1000);
  let html: string;
  if (sm.phase === 'calling') {
    const list = sm.calledIds.map((id) => {
      const p = s.players.find((pl) => pl.id === id);
      return `<li>${sm.arrivedIds.includes(id) ? '✅' : '🏃'} ${esc(p?.name ?? '?')}</li>`;
    }).join('');
    const what = sm.kind === 'alignment' ? '🔔 Alinhamento' : '📣 Convocação';
    html = `<div class="summon-title">${what}: ${secs}s para chegar à sala</div><ul class="summon-list">${list}</ul>`;
  } else {
    const me = myId();
    const patience = (sm.teamTaps % sm.tapsPerCut) / sm.tapsPerCut;
    const mine = me && sm.arrivedIds.includes(me);
    html = `<div class="summon-title">🎤 Palestra termina em ${secs}s</div>
      <div class="hud-row">Paciência do palestrante
        <span class="bar"><span style="width:${Math.round(patience * 100)}%;background:var(--sky)"></span></span></div>
      ${mine
        ? `<div class="hud-row">Seus apertos: <b>${sm.taps[me] ?? 0}</b></div>
           <div class="hint">Aperte E (cada aperto gasta 1 token)</div>`
        : '<div class="hint">Você não foi convocado(a). Aproveite para colher!</div>'}`;
  }
  if (summonBox.innerHTML !== html) summonBox.innerHTML = html;
}
