import type { HostAction, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, uiRoot } from './dom';
import { uiState } from './state';

let panel: HTMLDivElement | null = null;
let last: Snapshot | null = null;

const isHost = () => !!last?.players.find((p) => p.id === myId())?.isHost;

export function initHostMenu(): void {
  onSnapshot((s) => {
    last = s;
    if (panel && (!isHost() || s.phase === 'lobby')) close();
    else if (panel) fill();
  });
  window.addEventListener('keydown', (e) => {
    if (uiState.typing) return;
    if (e.key.toLowerCase() === 'p') {
      if (panel) close();
      else if (isHost() && last?.phase !== 'lobby' && !uiState.modal) open();
    } else if (e.key === 'Escape' && panel) close();
  });
}

function act(a: HostAction) { socket.emit('host', a); }

function fill(confirmReset = false): void {
  if (!panel) return;
  const paused = !!last?.paused;
  const ceremony = last?.phase === 'ceremony';
  panel.innerHTML = `<h2>👑 Menu do host</h2>
    ${confirmReset
      ? `<p><b>Reiniciar a sessão?</b> Todo o progresso some e todos voltam ao lobby.</p>
         <button class="btn danger" data-a="reset-yes">Sim, reiniciar</button>
         <button class="btn secondary" data-a="reset-no">Cancelar</button>`
      : `<div class="host-actions">
          ${ceremony ? '' : `<button class="btn" data-a="${paused ? 'resume' : 'pause'}">${paused ? '▶ Retomar' : '⏸ Pausar'}</button>
          <button class="btn secondary" data-a="skip-day">⏭ Pular para o próximo dia</button>`}
          <button class="btn danger" data-a="reset">🔄 Reiniciar sessão</button>
        </div>
        <p class="hint">P ou Esc para fechar</p>`}`;
  panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.onclick = () => {
      const a = b.dataset.a!;
      if (a === 'reset') return fill(true);
      if (a === 'reset-no') return fill();
      if (a === 'reset-yes') { act('reset'); return close(); }
      act(a as HostAction);
      if (a === 'skip-day') close();
    };
  });
}

function open(): void {
  panel = el('div', 'panel host-menu center');
  uiRoot().appendChild(panel);
  uiState.modal = true;
  fill();
}

function close(): void {
  panel?.remove();
  panel = null;
  uiState.modal = false;
}
