import { ALIGN_HOLD_MS, ALIGN_MARGIN } from '../../shared/constants';
import type { Snapshot } from '../../shared/types';
import { AVATARS } from '../art';
import { myId, onSnapshot } from '../net';
import { el, esc, uiRoot } from './dom';

/**
 * Painel da Reunião de Alinhamento. Não trava a tela (sem uiState.modal):
 * o E continua chegando ao WorldScene, que manda alignTap.
 */
let panel: HTMLDivElement;
let shapes: string[] = [];
let lastKey = '';

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'pill'];
const MODELS = ['flower', 'stairs', 'arch'];
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export const alignOpen = () => !!panel && !panel.hidden;

export function initAlign(): void {
  if (panel) return;
  panel = el('div', 'panel center align');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  onSnapshot(render);
}

function render(s: Snapshot): void {
  const sm = s.phase === 'day' ? s.summon : null;
  const al = sm?.kind === 'alignment' && (sm.phase === 'align' || sm.phase === 'aligned') ? sm.align : null;
  if (!sm || !al) {
    panel.hidden = true;
    lastKey = '';
    panel.dataset.layout = '';
    return;
  }
  // Novo evento: sorteia o modelo da figura e a forma de cada peça.
  const key = `${s.day}:${sm.calledIds.join(',')}`;
  if (key !== lastKey) {
    lastKey = key;
    const model = MODELS[Math.floor(Math.random() * MODELS.length)];
    panel.dataset.model = model;
    shapes = al.pieces.map((_, i) => SHAPES[i % SHAPES.length]);
  }
  const me = myId();
  const mine = al.pieces.some((x) => x.playerId === me);
  const done = sm.phase === 'aligned';
  // Recria as colunas só quando muda quem joga; no resto, atualiza no lugar (a transição CSS suaviza).
  const layout = `${al.pieces.map((x) => x.playerId).join(',')}|${done}|${mine}`;
  if (panel.dataset.layout !== layout) {
    panel.dataset.layout = layout;
    const cols = al.pieces.map((x, i) => {
      const p = s.players.find((pl) => pl.id === x.playerId);
      const color = hex(AVATARS[(p?.avatar ?? 0) % AVATARS.length][1]);
      return `<div class="acol${x.playerId === me ? ' me' : ''}" data-id="${esc(x.playerId)}" style="--c:${color};--i:${i}">
        <div class="atrack">
          <div class="aband" style="bottom:${(x.center - ALIGN_MARGIN) * 100}%;height:${ALIGN_MARGIN * 200}%"></div>
          <div class="apiece ${shapes[i] ?? 'circle'}"></div>
        </div>
        <div class="aname">${esc(p?.name ?? '?')}</div>
      </div>`;
    }).join('');
    panel.classList.toggle('done', done);
    panel.innerHTML = `
      <div class="a-head">🤝 Reunião de Alinhamento <span class="a-time"></span></div>
      <div class="a-cols">${cols}</div>
      <div class="a-label">${done ? '✨ Alinhados! A figura se formou.' : 'Alinhamento do time'}</div>
      <div class="bar a-bar"><span></span></div>
      <div class="hint">${done
        ? 'Ficou alinhado que vamos marcar outra reunião.'
        : mine
          ? 'Aperte <b>E</b> para subir a sua peça e segure-a na faixa. Não gasta tokens!'
          : 'Você chegou atrasado(a): assista e torça.'}</div>`;
  }
  for (const x of al.pieces) {
    const col = panel.querySelector<HTMLDivElement>(`.acol[data-id="${CSS.escape(x.playerId)}"]`);
    if (!col) continue;
    col.classList.toggle('in', Math.abs(x.y - x.center) <= ALIGN_MARGIN);
    const pc = col.querySelector<HTMLDivElement>('.apiece');
    if (pc) pc.style.bottom = `calc(${x.y * 100}% - 14px)`;
  }
  const bar = panel.querySelector<HTMLSpanElement>('.a-bar > span');
  if (bar) bar.style.width = `${Math.min(100, (al.heldMs / ALIGN_HOLD_MS) * 100)}%`;
  const time = panel.querySelector<HTMLSpanElement>('.a-time');
  if (time) time.textContent = done ? '' : `⏱️ ${Math.ceil(sm.remainingMs / 1000)}s`;
  panel.hidden = false;
}
