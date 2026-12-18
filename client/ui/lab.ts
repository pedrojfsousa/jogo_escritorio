import { LAB_MAX_SENDS, LAB_SEND_COST, LAB_SLOTS } from '../../shared/constants';
import type { LabBox, LabPublic, Snapshot } from '../../shared/types';
import { labDropAction, type LabDragEnd } from '../lab/drag';
import { CAR_Y, addTime, createRace, steer, stepRace, type RaceState } from '../lab/race';
import { myId, onSnapshot, socket } from '../net';
import { el, esc, patchHtml, uiRoot } from './dom';
import { uiState } from './state';

/** Painel do Laboratório: corrida "Deploy na Sexta" e montagem do prompt. O servidor decide caixas e cores. */
let panel: HTMLDivElement;
let last: Snapshot | null = null;
let race: RaceState | null = null;
let loop: number | undefined;
let lastFrame = 0;
let revealed: string[] = [];
let view: 'race' | 'build' | null = null;
let drag: { from: LabDragEnd; ghost: HTMLElement; source: HTMLElement; pointerId: number } | null = null;
let dirty = false;
/** Arrumação dos espaços no último envio (para pintar as cores só enquanto ela não mudar). */
let sentSlots: (number | null)[] | null = null;
let seenSends = 0;

const LABELS = ['Persona', 'Pedido', 'Detalhe', 'Exigência', 'Reclamação final'];
const COLOR_EMOJI = { green: '🟩', yellow: '🟨', black: '⬛' } as const;
const LEFT = new Set(['ArrowLeft', 'a', 'A']);
const RIGHT = new Set(['ArrowRight', 'd', 'D']);

export const labOpen = () => !!panel && !panel.hidden;
const myLab = (): LabPublic | null => last?.players.find((p) => p.id === myId())?.lab ?? null;

let leftWaiting = false;

export function initLab(): void {
  if (panel) return;
  panel = el('div', 'panel center lab');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  socket.on('labRaceStart', (r) => startRace(r.timeMs));
  socket.on('labBoxResult', onBox);
  socket.on('labRaceEnd', () => { if (view === 'race') endRaceView(); });
  socket.on('disconnect', () => { if (labOpen()) close(); });
  onSnapshot((s) => {
    last = s;
    const lab = myLab();
    if (labOpen()) {
      if (s.phase !== 'day' || !lab || lab.terminal === null) { close(); return; }
      if (view === 'build') { if (drag) dirty = true; else fillBuild(); }
      return;
    }
    // Voltou a um terminal com a montagem guardada: o servidor só muda o snapshot.
    // Depois de "Sair", espera um snapshot sem terminal (um atrasado não pode reabrir o painel).
    if (leftWaiting) { if (!lab || lab.terminal === null) leftWaiting = false; return; }
    if (s.phase === 'day' && lab && lab.terminal !== null && lab.stage !== 'race') openBuild();
  });
  window.addEventListener('keydown', (e) => {
    if (!labOpen() || uiState.typing) return;
    if (e.key === 'Escape') { leave(); e.preventDefault(); return; }
    if (view !== 'race' || !race) return;
    if (e.repeat) return;
    if (LEFT.has(e.key)) steer(race, -1);
    else if (RIGHT.has(e.key)) steer(race, 1);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
}

function show(): void {
  panel.hidden = false;
  uiState.modal = true;
}

function close(): void {
  if (drag) endDrag();
  if (loop !== undefined) cancelAnimationFrame(loop);
  loop = undefined;
  race = null;
  view = null;
  panel.hidden = true;
  panel.innerHTML = '';
  uiState.modal = false;
}

function leave(): void {
  leftWaiting = true;
  socket.emit('labLeave');
  close();
}

// ---------- corrida ----------

function startRace(timeMs: number): void {
  close();
  race = createRace(timeMs);
  revealed = [];
  view = 'race';
  sentSlots = null;
  seenSends = 0;
  panel.innerHTML = `
    <div class="lab-head">🏁 Deploy na Sexta <span class="lab-time"></span></div>
    <div class="lab-sub">← → (ou A D) trocam de faixa. Desvie dos 🐛, pegue as 🎁.</div>
    <div class="lab-race">
      <div class="lcd"><div class="lcd-lanes"></div><div class="lcd-car">🚗</div></div>
      <div class="lab-side"><div class="phand-label">📜 Frases reveladas</div><ol class="lab-revealed"></ol><div class="lab-pop"></div></div>
    </div>
    <button class="btn secondary" data-act="leave">Sair (fecha a corrida)</button>`;
  panel.querySelector<HTMLButtonElement>('[data-act="leave"]')!.onclick = leave;
  show();
  lastFrame = performance.now();
  loop = requestAnimationFrame(frame);
}

function frame(now: number): void {
  if (!race || view !== 'race') return;
  const dt = Math.min(100, now - lastFrame);
  lastFrame = now;
  if (!last?.paused) {
    const r = stepRace(race, dt, Math.random);
    if (r.gotBox) socket.emit('labBox');
    if (r.hitBug) pop('💥 Erro 500! −3 s', 'bad');
  }
  drawRace();
  if (race.over) { socket.emit('labRaceEnd'); endRaceView(); return; }
  loop = requestAnimationFrame(frame);
}

function drawRace(): void {
  if (!race) return;
  const lanes = panel.querySelector<HTMLDivElement>('.lcd-lanes');
  const car = panel.querySelector<HTMLDivElement>('.lcd-car');
  const time = panel.querySelector<HTMLSpanElement>('.lab-time');
  if (!lanes || !car || !time) return;
  lanes.innerHTML = race.things
    .map((t) => `<span class="lcd-thing" style="left:${t.lane * 33.33}%;top:${t.y * 100}%">${t.kind === 'bug' ? '🐛' : '🎁'}</span>`)
    .join('');
  car.style.left = `${race.lane * 33.33}%`;
  car.style.top = `${CAR_Y * 100}%`;
  car.classList.toggle('blink', race.blinkMs > 0);
  time.textContent = `⏱ ${Math.ceil(race.timeLeftMs / 1000)}s`;
  time.classList.toggle('low', race.timeLeftMs < 8000);
}

function pop(text: string, cls = ''): void {
  const p = panel.querySelector<HTMLDivElement>('.lab-pop');
  if (!p) return;
  p.className = `lab-pop on ${cls}`;
  p.textContent = text;
  setTimeout(() => { if (p.textContent === text) p.className = 'lab-pop'; }, 1200);
}

function onBox(b: LabBox): void {
  if (view !== 'race') return;
  if (b.kind === 'phrase') {
    revealed.push(b.text);
    const ol = panel.querySelector<HTMLOListElement>('.lab-revealed');
    if (ol) ol.innerHTML = revealed.map((t, i) => `<li class="${i === revealed.length - 1 ? 'new' : ''}">${esc(t)}</li>`).join('');
    pop('📜 Frase revelada!', 'ok');
  } else if (b.kind === 'tokens') pop(`🪙 +${b.n} tokens`, 'ok');
  else if (b.kind === 'points') pop(`⭐ +${b.n} pontos`, 'ok');
  else if (b.kind === 'time' && race) { addTime(race, b.ms); pop(`⏱ +${b.ms / 1000} s`, 'ok'); }
}

function endRaceView(): void {
  if (loop !== undefined) cancelAnimationFrame(loop);
  loop = undefined;
  race = null;
  view = 'build';
  fillBuild();
}

// ---------- montagem ----------

function openBuild(): void {
  close();
  view = 'build';
  show();
  fillBuild();
}

function cardHtml(id: number, lab: LabPublic, attrs: string): string {
  const c = lab.cards.find((x) => x.id === id);
  const text = c?.text == null ? '🔒 ████ <i>(frase corrompida)</i>' : esc(c.text);
  return `<div class="lab-card${c?.text == null ? ' corrupt' : ''}" ${attrs}>${text}</div>`;
}

function fillBuild(): void {
  dirty = false;
  const lab = myLab();
  if (!lab || view !== 'build') return;
  if (lab.stage === 'race') {
    patchHtml(panel, '<div class="lab-head">⏳ Compilando o que você pegou…</div>');
    return;
  }
  if (lab.sends !== seenSends) { seenSends = lab.sends; sentSlots = [...lab.slots]; }
  const done = lab.stage === 'done';
  const full = lab.slots.every((x) => x !== null);
  const colors = lab.colors;
  const slotHtml = Array.from({ length: LAB_SLOTS }, (_, i) => {
    const id = lab.slots[i];
    const same = colors && sentSlots && sentSlots[i] === id && id !== null;
    const color = same ? ` c-${colors![i]}` : '';
    const inner = id === null
      ? '<span class="ptext">solte aqui</span>'
      : cardHtml(id, lab, done ? '' : `data-drag-slot="${i}"`);
    return `<div class="lab-slot${color}" data-slot="${i}"><span class="lab-label">${i + 1}. ${LABELS[i]}</span>${inner}</div>`;
  }).join('');
  const drawer = lab.cards.filter((c) => !lab.slots.includes(c.id));
  const drawerHtml = drawer.length
    ? drawer.map((c) => cardHtml(c.id, lab, done ? '' : `data-drag-card="${c.id}"`)).join('')
    : '<span class="m-desc">Todas as frases estão no prompt.</span>';
  const last = colors ? `<div class="lab-last">Último envio: ${colors.map((c) => COLOR_EMOJI[c]).join('')}</div>` : '';
  const reply = lab.reply ? `<div class="lab-reply ${lab.won ? 'ok' : done ? 'bad' : ''}">🤖 IA: “${esc(lab.reply)}”</div>` : '';
  const result = done
    ? `<p class="${lab.won ? 'pdone' : 'lab-fail'}">${lab.won ? '🚀 App entregue! Volte amanhã para outro pedido.' : '📞 Chamado aberto. Volte amanhã.'}</p>`
    : `<div class="pactions"><span class="m-desc">Envio ${lab.sends}/${LAB_MAX_SENDS}</span>
        <button class="btn" data-act="send" ${full ? '' : 'disabled'}>Enviar prompt (−${LAB_SEND_COST} 🪙)</button></div>
       <p class="hint">Arraste as frases da gaveta para os espaços; entre espaços para trocar; de volta para a gaveta para tirar. 🟩 certo · 🟨 lugar errado · ⬛ intrusa.</p>`;
  const html = `
    <div class="lab-head">💻 Terminal de Vibecoding</div>
    <div class="lab-sub">Pedido: <b>${esc(lab.title)}</b></div>
    <div class="lab-slots">${slotHtml}</div>
    ${last}${reply}
    ${done ? '' : `<div class="phand-label">🗄️ Gaveta</div><div class="lab-drawer" data-drawer="1">${drawerHtml}</div>`}
    ${result}
    <button class="btn secondary" data-act="close">${done ? 'Fechar' : 'Sair (o prompt fica guardado)'}</button>`;
  if (!patchHtml(panel, html)) return;
  panel.querySelectorAll<HTMLElement>('[data-drag-card]').forEach((d) => {
    d.addEventListener('pointerdown', (e) => startDrag(e, d, { kind: 'drawer', cardId: Number(d.dataset.dragCard) }));
  });
  panel.querySelectorAll<HTMLElement>('[data-drag-slot]').forEach((d) => {
    d.addEventListener('pointerdown', (e) => startDrag(e, d, { kind: 'slot', slot: Number(d.dataset.dragSlot) }));
  });
  panel.querySelector<HTMLButtonElement>('[data-act="send"]')?.addEventListener('click', () => socket.emit('labAction', { type: 'send' }));
  panel.querySelector<HTMLButtonElement>('[data-act="close"]')!.onclick = leave;
}

function startDrag(e: PointerEvent, source: HTMLElement, from: LabDragEnd): void {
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

function targetEl(x: number, y: number): HTMLElement | null {
  if (!drag) return null;
  drag.ghost.style.display = 'none';
  const hit = document.elementFromPoint(x, y) as HTMLElement | null;
  drag.ghost.style.display = '';
  return hit?.closest<HTMLElement>('[data-slot], [data-drawer]') ?? null;
}

function moveGhost(x: number, y: number): void {
  if (!drag) return;
  drag.ghost.style.left = `${x}px`;
  drag.ghost.style.top = `${y}px`;
  panel.querySelectorAll('.pover').forEach((n) => n.classList.remove('pover'));
  targetEl(x, y)?.classList.add('pover');
}

function toEnd(t: HTMLElement | null): LabDragEnd | null {
  if (!t || !panel.contains(t)) return null;
  if (t.dataset.slot !== undefined) return { kind: 'slot', slot: Number(t.dataset.slot) };
  if (t.dataset.drawer !== undefined) return { kind: 'drawerArea' };
  return null;
}

const onMove = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) moveGhost(e.clientX, e.clientY); };

function onUp(e: PointerEvent): void {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const a = labDropAction(drag.from, toEnd(targetEl(e.clientX, e.clientY)));
  endDrag();
  if (a) socket.emit('labAction', a);
}

const onCancel = (e: PointerEvent) => { if (drag && e.pointerId === drag.pointerId) endDrag(); };

function endDrag(): void {
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('pointercancel', onCancel);
  if (drag) { drag.ghost.remove(); drag.source.classList.remove('pdragging'); }
  drag = null;
  if (dirty) fillBuild();
  else panel.querySelectorAll('.pover').forEach((n) => n.classList.remove('pover'));
}
