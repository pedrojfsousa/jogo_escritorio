// Balão da conversa com o Head de Dados: a pergunta (sua) e a resposta (dele), só para quem perguntou.
import { socket } from '../net';
import { el, esc, uiRoot } from './dom';

const SHOW_MS = 6000;
let box: HTMLDivElement;
let timer = 0;
let asked = 0;

/** Quantas vezes eu já perguntei hoje (muda o prompt para "perguntar de novo"). */
export const lakeAsked = (): number => asked;

export function initLakeBubble(): void {
  if (box) return;
  box = el('div', 'panel lake-bubble');
  box.hidden = true;
  uiRoot().appendChild(box);
  socket.on('lakeSay', (m) => {
    asked++;
    box.innerHTML = `<div class="lake-q">🙋 Você: ${esc(m.question)}</div><div class="lake-a">🧑‍💼 Head de Dados: ${esc(m.answer)}</div>`;
    box.hidden = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { box.hidden = true; }, SHOW_MS);
  });
}
