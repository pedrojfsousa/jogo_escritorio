import { EMOTES } from '../../shared/constants';
import { socket } from '../net';
import { el, uiRoot } from './dom';
import { uiState } from './state';

type Bubble = (playerId: string, text: string, ms: number, big?: boolean) => void;

export function initChat(showBubble: Bubble): void {
  const box = el('div', 'chat');
  const log = el('div', 'chat-log');
  const input = el('input', 'field chat-input') as HTMLInputElement;
  input.maxLength = 140;
  input.placeholder = 'Mensagem para o time… (Enter envia, Esc cancela)';
  input.hidden = true;
  const help = el('div', 'chat-help', `Enter: chat · 1-5: ${EMOTES.join(' ')} · H: ajuda`);
  box.append(log, input, help);
  uiRoot().appendChild(box);

  const close = () => { input.value = ''; input.hidden = true; input.blur(); uiState.typing = false; };

  window.addEventListener('keydown', (e) => {
    if (uiState.typing) {
      if (e.key === 'Enter') {
        const text = input.value.trim();
        if (text) socket.emit('chat', text);
        close();
      } else if (e.key === 'Escape') close();
      e.stopPropagation();
      return;
    }
    if (uiState.modal || document.activeElement?.tagName === 'INPUT') return;
    if (e.key === 'Enter') {
      input.hidden = false;
      uiState.typing = true;
      setTimeout(() => input.focus(), 0);
      e.preventDefault();
    } else if (/^[1-5]$/.test(e.key)) {
      socket.emit('emote', Number(e.key) - 1);
    }
  }, true);

  socket.on('chat', (m) => {
    const line = el('div', 'chat-line');
    const who = el('b');
    who.textContent = `${m.name}: `;
    line.append(who, document.createTextNode(m.text));
    log.appendChild(line);
    while (log.children.length > 8) log.firstElementChild!.remove();
    showBubble(m.playerId, m.text, 5000);
  });
  socket.on('emote', (m) => showBubble(m.playerId, m.emoji, 2000, true));
}
