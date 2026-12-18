import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, patchHtml, rightCol, uiRoot } from './dom';
import { negotiateHtml } from './negotiateView';

let banner: HTMLDivElement;
let summonBox: HTMLDivElement;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
let latest: Snapshot | null = null;

export function initBanner(): void {
  banner = el('div', 'panel banner');
  banner.hidden = true;
  summonBox = el('div', 'panel summon-box');
  summonBox.hidden = true;
  uiRoot().append(banner);
  rightCol().append(summonBox);
  socket.on('banner', (m) => show(m.title, m.text));
  // pointerdown delegado: o painel é reescrito a cada snapshot e um onclick num filho perderia o clique.
  summonBox.addEventListener('pointerdown', (e) => {
    if (!(e.target as HTMLElement).closest('[data-a="negotiate"]')) return;
    const sm = latest?.summon;
    const id = myId();
    if (sm?.kind === 'change' && sm.phase === 'negotiate' && id && sm.arrivedIds.includes(id) && !latest?.paused) socket.emit('negotiateTap');
  });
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
  latest = s;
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
    const what = sm.kind === 'alignment' ? '🔔 Alinhamento' : sm.kind === 'change' ? '🔁 Mudancinha' : '📣 Convocação';
    const where = sm.kind === 'change' ? 'à Diretoria' : 'à sala';
    html = `<div class="summon-title">${what}: ${secs}s para chegar ${where}</div><ul class="summon-list">${list}</ul>`;
  } else if (sm.kind === 'change' && sm.negotiation) {
    const me = myId();
    html = negotiateHtml({ secs, negotiation: sm.negotiation, attendee: !!me && sm.arrivedIds.includes(me) });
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
  patchHtml(summonBox, html);
}
