import type { HostAction, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, patchHtml, uiRoot } from './dom';
import { hostMenuHtml } from './hostMenuView';
import { uiState } from './state';

let panel: HTMLDivElement | null = null;
let last: Snapshot | null = null;
/** "Reiniciar sessão" pede confirmação; ela fica até a pessoa responder. */
let confirmReset = false;

const isHost = () => !!last?.players.find((p) => p.id === myId())?.isHost;
export const hostMenuOpen = () => panel !== null;

export function initHostMenu(): void {
  onSnapshot((s) => {
    last = s;
    if (panel && (!isHost() || s.phase === 'lobby')) closeHostMenu();
    else if (panel) fill();
  });
  window.addEventListener('keydown', (e) => {
    if (uiState.typing) return;
    if (e.key.toLowerCase() === 'p' && !e.repeat) {
      if (panel) closeHostMenu();
      else if (!uiState.modal) openHostMenu();
    } else if (e.key === 'Escape' && panel) closeHostMenu();
  });
}

function act(a: HostAction) { socket.emit('host', a); }

function fill(): void {
  if (!panel) return;
  const html = hostMenuHtml({ paused: !!last?.paused, ceremony: last?.phase === 'ceremony', confirmReset, surprises: last?.surprises ?? true });
  if (!patchHtml(panel, html)) return;
  panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.onclick = () => {
      const a = b.dataset.a!;
      if (a === 'close') { closeHostMenu(); return; }
      if (a === 'reset') { confirmReset = true; fill(); return; }
      if (a === 'reset-no') { confirmReset = false; fill(); return; }
      if (a === 'reset-yes') { act('reset'); closeHostMenu(); return; }
      act(a as HostAction);
      if (a === 'skip-day') closeHostMenu();
    };
  });
}

/** Abre o menu (tecla P ou botão 👑 no canto). Só para o host, fora do lobby. */
export function openHostMenu(): void {
  if (panel || uiState.modal || !isHost() || !last || last.phase === 'lobby') return;
  confirmReset = false;
  panel = el('div', 'panel host-menu center');
  uiRoot().appendChild(panel);
  uiState.modal = true;
  fill();
}

export function closeHostMenu(): void {
  if (!panel) return;
  panel.remove();
  panel = null;
  confirmReset = false;
  uiState.modal = false;
}
