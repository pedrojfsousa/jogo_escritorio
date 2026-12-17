import type { Snapshot } from '../../shared/types';
import { onSnapshot, socket } from '../net';
import { el, esc, uiRoot } from './dom';
import { openHelp } from './help';

let panel: HTMLDivElement;
let confirming = false;

export function initLobby(): void {
  panel = el('div', 'panel lobby');
  uiRoot().appendChild(panel);
  onSnapshot(render);
}

function render(s: Snapshot): void {
  panel.hidden = s.phase !== 'lobby';
  if (panel.hidden) { confirming = false; return; }
  const online = s.players.filter((p) => p.connected);
  const names = online.map((p) => `<li>${esc(p.name)}</li>`).join('');
  const key = `${confirming}|${names}`;
  if (panel.dataset.key === key) return;
  panel.dataset.key = key;
  panel.innerHTML = `
    <h2>📋 Como jogar</h2>
    <ul class="howto">
      <li><b>WASD / setas</b>: andar · <b>E</b>: interagir com o que estiver perto</li>
      <li><b>H</b>: abre a ajuda a qualquer hora (com a legenda dos ícones)</li>
      <li>Cada coisa nova se explica na hora em que você chegar nela. 😉</li>
    </ul>
    <button class="btn secondary" data-a="help">❓ Ver tutorial</button>
    <h3>No escritório (${online.length}/5)</h3>
    <ul class="online">${names}</ul>
    ${confirming
      ? `<p><b>Todo mundo chegou?</b></p><button class="btn" data-a="go">Sim, começar!</button>
         <button class="btn secondary" data-a="no">Ainda não</button>`
      : '<button class="btn" data-a="start">☕ Começar o expediente</button>'}`;
  panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.a === 'help') { openHelp(); return; }
      if (b.dataset.a === 'start') confirming = true;
      else if (b.dataset.a === 'no') confirming = false;
      else { socket.emit('start'); confirming = false; }
      panel.dataset.key = '';
      render(s);
    };
  });
}
