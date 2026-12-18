import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, patchHtml, rightCol } from './dom';
import { relaxHtml } from './relaxView';
import { inputBlocked } from './state';

let panel: HTMLDivElement;

/** O jogador está numa fila ou partida da Sala de Descompressão? */
export function inRelax(s: Snapshot | null, id: string | null): 'pong' | 'chairs' | 'arcade' | 'potato' | 'queue' | null {
  if (!s || !id) return null;
  const r = s.relax;
  if (r.pong.match?.players.includes(id)) return 'pong';
  if (r.chairs.match && r.chairs.match.players.includes(id) && !r.chairs.match.out.includes(id)) return 'chairs';
  if (r.arcade.player === id) return 'arcade';
  if (r.potato.match?.players.includes(id)) return 'potato';
  if (r.pong.queue.includes(id) || r.chairs.queue.includes(id) || r.potato.queue.includes(id)) return 'queue';
  return null;
}

export function initRelax(): void {
  if (panel) return;
  panel = el('div', 'panel summon-box relax-box');
  panel.hidden = true;
  rightCol().appendChild(panel);
  // Ouvinte único no contêiner estável: os botões podem ser redesenhados a cada snapshot sem perder o clique.
  panel.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'leave') socket.emit('relaxLeave');
    else if (b.dataset.a === 'start') socket.emit('relaxStart');
  });
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.hidden || inputBlocked()) return;
    socket.emit('relaxLeave');
  });
  onSnapshot(render);
}

function render(s: Snapshot): void {
  const id = myId();
  const names = Object.fromEntries(s.players.map((p) => [p.id, p.name]));
  // Nas partidas em tela cheia (ping-pong, fliperama, batata quente) a própria tela mostra tudo e cuida do Esc.
  const where = inRelax(s, id);
  const full = where === 'pong' || where === 'arcade' || where === 'potato';
  const html = id && (s.phase === 'lobby' || s.phase === 'day') && !full ? relaxHtml({ relax: s.relax, myId: id, names }) : '';
  panel.hidden = !html;
  if (html) patchHtml(panel, html);
}
