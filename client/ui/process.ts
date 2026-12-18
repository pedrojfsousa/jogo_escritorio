import { PROCESS_STEPS } from '../../shared/constants';
import type { ProcessPublic, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { dropAction, type DragEnd } from '../process/drag';
import { el, esc, patchHtml, uiRoot } from './dom';
import { uiState } from './state';

let panel: HTMLDivElement | null = null;
let last: Snapshot | null = null;
/** Arraste em andamento: o painel não é redesenhado até soltar. */
let drag: { from: DragEnd; ghost: HTMLElement; source: HTMLElement; pointerId: number } | null = null;
let dirty = false;

export const processOpen = () => panel !== null;

export function initProcess(): void {
  onSnapshot((s) => {
    last = s;
    if (!panel) return;
    const id = myId();
    const sm = s.summon;
    const summoned = !!id && sm?.phase === 'calling' && sm.calledIds.includes(id) && !sm.arrivedIds.includes(id);
    if (s.phase !== 'day' || !s.process || summoned) { closeProcess(); return; }
    if (drag) { dirty = true; return; }
    fill();
  });
  window.addEventListener('keydown', (e) => { if (panel && e.key === 'Escape') closeProcess(); });
}

const nameOf = (id: string) => last?.players.find((p) => p.id === id)?.name ?? '?';

function slotHtml(pr: ProcessPublic, i: number): string {
  const s = pr.slots[i];
  if (!s) return `<div class="pslot empty" data-slot="${i}"><span class="pnum">${i + 1}</span><span class="ptext">solte aqui</span></div>`;
  const back = pr.mapped ? '' : `<button class="pback" data-back="${i}" title="Devolver">↩</button>`;
  const drg = pr.mapped ? '' : ` data-drag-slot="${i}"`;
  return `<div class="pslot" data-slot="${i}"${drg}><span class="pnum">${i + 1}</span>
    <span class="ptext">${esc(s.postit.text)}</span><span class="pby">${esc(nameOf(s.placedBy))}</span>${back}</div>`;
}

function fill(): void {
  dirty = false;
  if (!panel || !last?.process) return;
  const pr = last.process;
  const me = last.players.find((p) => p.id === myId());
  const hand = me?.hand ?? [];
  const hints = me?.hints ?? [];
  const full = pr.slots.every((x) => x);
  const wait = Math.ceil(pr.cooldownMs / 1000);
  const arrows = Array.from({ length: PROCESS_STEPS }, (_, i) => slotHtml(pr, i)).join('<span class="parrow">→</span>');
  const handHtml = hand.length
    ? hand.map((h) => `<div class="postit" data-drag-hand="${h.id}">${esc(h.text)}</div>`).join('')
    : '<span class="m-desc">Sem post-its. Entreviste os personagens do Pântano.</span>';
  const hintsHtml = hints.length
    ? `<ul class="phints">${hints.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
    : '<p class="m-desc">Nenhuma dica ainda: entreviste para descobrir.</p>';
  const html = `
    <h2>🗂️ Processo do dia: ${esc(pr.name)}</h2>
    <div class="pflow">${arrows}</div>
    ${pr.mapped
      ? '<p class="pdone">✅ Mapeado! Agora ninguém vai seguir, mas está lindo.</p>'
      : `<div class="phand-label">Seus post-its</div>
         <div class="phand" data-handarea="1">${handHtml}</div>
         <div class="pactions">
           <div class="ptrash" data-trash="1">🗑️ Lixeira de etapa falsa</div>
           <button class="btn" data-act="validate" ${!full || wait > 0 ? 'disabled' : ''}>${wait > 0 ? `Validar (${wait}s)` : 'Validar fluxo'}</button>
         </div>
         <p class="hint">Arraste da mão para o quadro; entre espaços para trocar; de volta para a mão para devolver; para a lixeira para descartar.</p>`}
    <div class="phints-box"><div class="phand-label">🔎 Minhas dicas <span class="m-desc">(só você vê: conte para o time!)</span></div>${hintsHtml}</div>
    <button class="btn secondary" data-act="close">Fechar</button>`;
  if (!patchHtml(panel, html)) return;
  panel.querySelectorAll<HTMLElement>('[data-drag-hand]').forEach((d) => {
    d.addEventListener('pointerdown', (e) => startDrag(e, d, { kind: 'hand', postitId: Number(d.dataset.dragHand) }));
  });
  panel.querySelectorAll<HTMLElement>('[data-drag-slot]').forEach((d) => {
    d.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('[data-back]')) return;
      startDrag(e, d, { kind: 'slot', slot: Number(d.dataset.dragSlot) });
    });
  });
  panel.querySelectorAll<HTMLElement>('[data-back]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); socket.emit('boardAction', { type: 'return', slot: Number(b.dataset.back) }); };
  });
  panel.querySelector<HTMLButtonElement>('[data-act="validate"]')?.addEventListener('click', () => socket.emit('boardAction', { type: 'validate' }));
  panel.querySelector<HTMLButtonElement>('[data-act="close"]')!.onclick = closeProcess;
}

function startDrag(e: PointerEvent, source: HTMLElement, from: DragEnd): void {
  if (e.button !== 0 || drag) return;
  e.preventDefault();
  const r = source.getBoundingClientRect();
  const ghost = source.cloneNode(true) as HTMLElement;
  ghost.classList.add('pghost');
  ghost.style.width = `${r.width}px`;
  document.body.appendChild(ghost);
  source.classList.add('pdragging');
  drag = { from, ghost, source, pointerId: e.pointerId };
  moveGhost(e.clientX, e.clientY);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
}

function moveGhost(x: number, y: number): void {
  if (!drag) return;
  drag.ghost.style.left = `${x}px`;
  drag.ghost.style.top = `${y}px`;
  panel?.querySelectorAll('.pover').forEach((n) => n.classList.remove('pover'));
  targetEl(x, y)?.classList.add('pover');
}

function targetEl(x: number, y: number): HTMLElement | null {
  if (!drag) return null;
  drag.ghost.style.display = 'none';
  const hit = document.elementFromPoint(x, y) as HTMLElement | null;
  drag.ghost.style.display = '';
  return hit?.closest<HTMLElement>('[data-slot], [data-trash], [data-handarea]') ?? null;
}

function toEnd(t: HTMLElement | null): DragEnd | null {
  if (!t || !panel?.contains(t)) return null;
  if (t.dataset.slot !== undefined) return { kind: 'slot', slot: Number(t.dataset.slot) };
  if (t.dataset.trash !== undefined) return { kind: 'trash' };
  if (t.dataset.handarea !== undefined) return { kind: 'handArea' };
  return null;
}

const onMove = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) moveGhost(e.clientX, e.clientY); };

function onUp(e: PointerEvent): void {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const a = dropAction(drag.from, toEnd(targetEl(e.clientX, e.clientY)));
  endDrag();
  if (a) socket.emit('boardAction', a);
}

const onCancel = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) endDrag(); };

function endDrag(): void {
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', onCancel);
  if (drag) { drag.ghost.remove(); drag.source.classList.remove('pdragging'); }
  drag = null;
  if (dirty) fill();
  else panel?.querySelectorAll('.pover').forEach((n) => n.classList.remove('pover'));
}

export function openProcess(): void {
  if (panel || !last?.process) return;
  panel = el('div', 'panel process center');
  uiRoot().appendChild(panel);
  uiState.modal = true;
  fill();
}

export function closeProcess(): void {
  if (drag) endDrag();
  panel?.remove();
  panel = null;
  uiState.modal = false;
}
