import type { Snapshot } from '../../shared/types';
import { onSnapshot, socket } from '../net';
import { el, uiRoot } from './dom';

let banner: HTMLDivElement;
let eventBox: HTMLDivElement;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function initBanner(): void {
  banner = el('div', 'panel banner');
  banner.hidden = true;
  eventBox = el('div', 'event-box');
  eventBox.hidden = true;
  uiRoot().append(banner, eventBox);
  socket.on('banner', (m) => show(m.title, m.text));
  onSnapshot(renderEvent);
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

function renderEvent(s: Snapshot): void {
  if (s.phase !== 'day') banner.hidden = true;
  eventBox.hidden = !s.summon;
  if (s.summon) {
    const secs = Math.ceil(s.summon.remainingMs / 1000);
    eventBox.textContent = s.summon.phase === 'calling' ? `📣 Convocação: ${secs}s para chegar à sala` : `🔒 Palestra termina em ${secs}s`;
  }
}
