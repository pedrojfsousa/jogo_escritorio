import type { Snapshot } from '../../shared/types';
import { onSnapshot, socket } from '../net';
import { el, esc, uiRoot } from './dom';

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
      <li><b>WASD / setas</b>: andar · <b>E</b>: interagir (segure nos canteiros)</li>
      <li>🌱 Plante, regue e colha dashboards na Plantação. Ajude a regar o dos outros!</li>
      <li>📌 Veja as missões no Quadro. Reunião: todo mundo na sala segurando <b>E</b>.</li>
      <li>⭐ Colher, regar o dos outros e ir às reuniões dá pontos. Colher rápido dá bônus!</li>
      <li>🪙 Andar e agir gastam <b>Tokens</b>. Parado, eles recarregam. Zerou? Espere o plano renovar.</li>
      <li>📣 O Diretor pode convocar a qualquer hora: corra para a sala e aperte <b>E</b> na palestra.</li>
      <li>⛏️ Minere na Mina, limpe na Estação e regue com dados limpos: o dashboard cresce 2× mais rápido!</li>
      <li>🗂️ No Pântano, entreviste os personagens e montem juntos o fluxo no Quadro. Cuidado com as etapas fantasmas! (T passa seus post-its para um colega)</li>
      <li><b>Enter</b>: chat · <b>1-5</b>: emojis · o host usa <b>P</b> para pausar.</li>
    </ul>
    <h3>No escritório (${online.length}/5)</h3>
    <ul class="online">${names}</ul>
    ${confirming
      ? `<p><b>Todo mundo chegou?</b></p><button class="btn" data-a="go">Sim, começar!</button>
         <button class="btn secondary" data-a="no">Ainda não</button>`
      : '<button class="btn" data-a="start">☕ Começar o expediente</button>'}`;
  panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.a === 'start') confirming = true;
      else if (b.dataset.a === 'no') confirming = false;
      else { socket.emit('start'); confirming = false; }
      panel.dataset.key = '';
      render(s);
    };
  });
}
