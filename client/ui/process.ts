import { PROCESS_STEPS } from '../../shared/constants';
import type { ProcessPublic, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, uiRoot } from './dom';
import { uiState } from './state';

let panel: HTMLDivElement | null = null;
let last: Snapshot | null = null;
let selHand: number | null = null;
let selSlot: number | null = null;

export const processOpen = () => panel !== null;

export function initProcess(): void {
  onSnapshot((s) => {
    last = s;
    if (!panel) return;
    const id = myId();
    const sm = s.summon;
    const summoned = !!id && sm?.phase === 'calling' && sm.calledIds.includes(id) && !sm.arrivedIds.includes(id);
    if (s.phase !== 'day' || !s.process || summoned) { closeProcess(); return; }
    fill();
  });
  window.addEventListener('keydown', (e) => { if (panel && e.key === 'Escape') closeProcess(); });
}

const nameOf = (id: string) => last?.players.find((p) => p.id === id)?.name ?? '?';

function slotHtml(pr: ProcessPublic, i: number): string {
  const s = pr.slots[i];
  const sel = selSlot === i ? ' sel' : '';
  if (!s) return `<div class="pslot empty${sel}" data-slot="${i}"><span class="pnum">${i + 1}</span><span class="ptext">—</span></div>`;
  const back = pr.mapped ? '' : `<button class="pback" data-back="${i}" title="Devolver">↩</button>`;
  return `<div class="pslot${sel}" data-slot="${i}"><span class="pnum">${i + 1}</span>
    <span class="ptext">${esc(s.postit.text)}</span><span class="pby">${esc(nameOf(s.placedBy))}</span>${back}</div>`;
}

function fill(): void {
  if (!panel || !last?.process) return;
  const pr = last.process;
  const hand = last.players.find((p) => p.id === myId())?.hand ?? [];
  if (selHand !== null && !hand.some((h) => h.id === selHand)) selHand = null;
  const full = pr.slots.every((x) => x);
  const wait = Math.ceil(pr.cooldownMs / 1000);
  const arrows = Array.from({ length: PROCESS_STEPS }, (_, i) => slotHtml(pr, i)).join('<span class="parrow">→</span>');
  const handHtml = hand.length
    ? hand.map((h) => `<button class="postit${selHand === h.id ? ' sel' : ''}" data-hand="${h.id}">${esc(h.text)}</button>`).join('')
    : '<span class="m-desc">Sem post-its. Entreviste os personagens do Pântano.</span>';
  panel.innerHTML = `
    <h2>🗂️ Processo do dia: ${esc(pr.name)}</h2>
    <div class="pflow">${arrows}</div>
    ${pr.mapped
      ? '<p class="pdone">✅ Mapeado! Agora ninguém vai seguir, mas está lindo.</p>'
      : `<div class="phand-label">Seus post-its ${selHand !== null ? '(clique num espaço vazio ou na lixeira)' : '(clique para escolher)'}</div>
         <div class="phand">${handHtml}</div>
         <div class="pactions">
           <button class="btn secondary" data-act="trash" ${selHand === null ? 'disabled' : ''}>🗑️ Lixeira de etapa falsa</button>
           <button class="btn" data-act="validate" ${!full || wait > 0 ? 'disabled' : ''}>${wait > 0 ? `Validar (${wait}s)` : 'Validar fluxo'}</button>
         </div>
         <p class="hint">Clique em dois espaços para trocar. Esc ou E para fechar.</p>`}
    <button class="btn secondary" data-act="close">Fechar</button>`;
  panel.querySelectorAll<HTMLElement>('[data-hand]').forEach((b) => {
    b.onclick = () => { const id = Number(b.dataset.hand); selHand = selHand === id ? null : id; selSlot = null; fill(); };
  });
  panel.querySelectorAll<HTMLElement>('[data-slot]').forEach((d) => { d.onclick = () => clickSlot(Number(d.dataset.slot)); });
  panel.querySelectorAll<HTMLElement>('[data-back]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); socket.emit('boardAction', { type: 'return', slot: Number(b.dataset.back) }); selSlot = null; };
  });
  panel.querySelector<HTMLButtonElement>('[data-act="trash"]')?.addEventListener('click', () => {
    if (selHand !== null) socket.emit('boardAction', { type: 'discard', postitId: selHand });
    selHand = null;
  });
  panel.querySelector<HTMLButtonElement>('[data-act="validate"]')?.addEventListener('click', () => socket.emit('boardAction', { type: 'validate' }));
  panel.querySelector<HTMLButtonElement>('[data-act="close"]')!.onclick = closeProcess;
}

function clickSlot(i: number): void {
  const pr = last?.process;
  if (!pr || pr.mapped) return;
  if (selHand !== null && !pr.slots[i]) {
    socket.emit('boardAction', { type: 'place', postitId: selHand, slot: i });
    selHand = null;
  } else if (selSlot !== null && selSlot !== i) {
    socket.emit('boardAction', { type: 'swap', a: selSlot, b: i });
    selSlot = null;
  } else if (pr.slots[i] || selSlot !== null) {
    selSlot = selSlot === i ? null : i;
    selHand = null;
  }
  fill();
}

export function openProcess(): void {
  if (panel || !last?.process) return;
  panel = el('div', 'panel process center');
  uiRoot().appendChild(panel);
  uiState.modal = true;
  selHand = null;
  selSlot = null;
  fill();
}

export function closeProcess(): void {
  panel?.remove();
  panel = null;
  uiState.modal = false;
}
