import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, uiRoot } from './dom';

let panel: HTMLDivElement;
let revealTimer: ReturnType<typeof setInterval> | undefined;
let shownKey = '';

export function initCeremony(avatarSrc: (i: number) => string): void {
  panel = el('div', 'fullscreen ceremony');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  onSnapshot((s) => render(s, avatarSrc));
}

function render(s: Snapshot, avatarSrc: (i: number) => string): void {
  const c = s.ceremony;
  const show = s.phase === 'ceremony' && !!c;
  panel.hidden = !show;
  if (!show || !c) { shownKey = ''; clearInterval(revealTimer); return; }
  const me = s.players.find((p) => p.id === myId());
  const key = c.awards.map((a) => a.playerId + a.title).join('|') + c.podium.map((e) => e.playerId + e.points).join('|');
  if (shownKey !== key) {
    shownKey = key;
    const cards = c.awards.map((a) => {
      const p = s.players.find((pl) => pl.id === a.playerId);
      return `<div class="award hidden">
        <img src="${avatarSrc(p?.avatar ?? 0)}" alt="">
        <div class="award-name">${esc(a.playerName)}</div>
        <div class="award-title">🏆 ${esc(a.title)}</div>
        <div class="award-desc">${esc(a.description)}</div></div>`;
    }).join('');
    const medals = ['🥇', '🥈', '🥉'];
    const order = [1, 0, 2].filter((i) => c.podium[i]); // 2º, 1º, 3º
    const podium = order.map((i) => {
      const e = c.podium[i];
      return `<div class="podium-step p${i + 1}">
        <img src="${avatarSrc(e.avatar)}" alt="">
        <div class="award-name">${medals[i]} ${esc(e.playerName)}</div>
        <div class="podium-block">⭐ ${e.points}</div></div>`;
    }).join('');
    panel.innerHTML = `<div class="panel center ceremony-card">
      <h1>🎉 Fim da sprint!</h1>
      <p class="score">📦 Entregas: <b>${c.entregas}</b> · 💪 Moral final: <b>${c.moral}</b></p>
      <div class="podium">${podium}</div>
      <div class="awards">${cards}</div>
      <div class="host-slot"></div></div>`;
    const hidden = [...panel.querySelectorAll('.award.hidden')];
    let i = 0;
    clearInterval(revealTimer);
    const reveal = () => { hidden[i++]?.classList.remove('hidden'); if (i >= hidden.length) clearInterval(revealTimer); };
    reveal();
    revealTimer = setInterval(reveal, 2000);
  }
  const slot = panel.querySelector<HTMLDivElement>('.host-slot')!;
  const wantBtn = !!me?.isHost;
  if (wantBtn && !slot.firstChild) {
    const b = el('button', 'btn', '🔄 Nova sessão');
    b.onclick = () => socket.emit('host', 'reset');
    slot.appendChild(b);
  } else if (!wantBtn) slot.innerHTML = '';
}
