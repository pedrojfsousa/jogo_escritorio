import { INTERVIEW_GRID_H, INTERVIEW_GRID_W, INTERVIEW_TICK_MS } from '../../shared/constants';
import type { InterviewEnd, InterviewStart } from '../../shared/types';
import { createSnake, step, turn, type Dir4, type SnakeState } from '../interview/snake';
import { latestSnapshot, socket } from '../net';
import { el, esc, uiRoot } from './dom';
import { toast } from './hud';
import { uiState } from './state';

/** Painel do minijogo de entrevista (cobrinha). O servidor decide o que a vitória rende. */
let panel: HTMLDivElement;
let loop: ReturnType<typeof setInterval> | undefined;
let phraseTimer: ReturnType<typeof setTimeout> | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;
let st: SnakeState | null = null;
let sent = false;
let t0 = 0;
let timeMs = 0;
let goal = 0;

const KEYS: Record<string, Dir4> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};
const PHRASE_MS = 1000;
const RESULT_MS = 1600;

export const interviewOpen = () => !!panel && !panel.hidden;

export function initInterview(): void {
  if (panel) return;
  panel = el('div', 'panel center interview');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  socket.on('interviewStart', open);
  socket.on('interviewEnd', end);
  // Conexão caiu: o servidor já cancelou a entrevista; não deixar o painel preso.
  socket.on('disconnect', () => { if (interviewOpen()) close(); });
  window.addEventListener('keydown', (e) => {
    if (!interviewOpen() || !st || uiState.typing) return;
    const d = KEYS[e.key];
    if (!d) return;
    turn(st, d);
    e.preventDefault();
    e.stopPropagation();
  }, true);
}

function open(i: InterviewStart): void {
  clearTimeout(closeTimer);
  clearInterval(loop);
  st = createSnake(i.phrases, Math.random);
  sent = false;
  timeMs = i.timeMs;
  goal = i.goal;
  t0 = performance.now();
  uiState.modal = true;
  panel.innerHTML = `
    <div class="iv-head">🗣️ Entrevista com <b>${esc(i.npcName)}</b></div>
    <div class="iv-sub">Guie a cobrinha (setas ou WASD) até ${goal} 💡 e fuja da enrolação 💬</div>
    <div class="iv-score"></div>
    <div class="iv-grid" style="grid-template-columns: repeat(${INTERVIEW_GRID_W}, 1fr)"></div>
    <div class="iv-phrase"></div>
    <div class="bar iv-time"><span style="width:100%"></span></div>
    <div class="iv-msg"></div>`;
  panel.hidden = false;
  draw();
  loop = setInterval(tick, INTERVIEW_TICK_MS);
}

function tick(): void {
  if (!st) return;
  // Jogo pausado: a cobrinha e o tempo param (o servidor também congela o relógio).
  if (latestSnapshot()?.paused) { t0 += INTERVIEW_TICK_MS; return; }
  step(st, Math.random);
  if (st.lastPhrase) showPhrase(st.lastPhrase);
  const left = Math.max(0, 1 - (performance.now() - t0) / timeMs);
  draw(left);
  if (st.won || left <= 0) finish(st.won);
}

function showPhrase(text: string): void {
  const box = panel.querySelector<HTMLDivElement>('.iv-phrase');
  if (!box) return;
  box.textContent = `💬 "${text}"`;
  box.classList.add('on');
  clearTimeout(phraseTimer);
  phraseTimer = setTimeout(() => box.classList.remove('on'), PHRASE_MS);
}

function draw(left = 1): void {
  if (!st) return;
  const grid = panel.querySelector<HTMLDivElement>('.iv-grid');
  const score = panel.querySelector<HTMLDivElement>('.iv-score');
  const bar = panel.querySelector<HTMLSpanElement>('.iv-time > span');
  if (!grid || !score || !bar) return;
  const cells: string[] = [];
  const key = (x: number, y: number) => `${x},${y}`;
  const body = new Map(st.body.map((c, i) => [key(c.x, c.y), i]));
  const balloons = new Map(st.balloons.map((b) => [key(b.x, b.y), b]));
  for (let y = 0; y < INTERVIEW_GRID_H; y++) {
    for (let x = 0; x < INTERVIEW_GRID_W; x++) {
      const k = key(x, y);
      const b = balloons.get(k);
      const i = body.get(k);
      if (i === 0) cells.push('<div class="iv-cell head">🐍</div>');
      else if (i !== undefined) cells.push('<div class="iv-cell body"></div>');
      else if (b) cells.push(`<div class="iv-cell ${b.kind}">${b.kind === 'useful' ? '💡' : '💬'}</div>`);
      else cells.push('<div class="iv-cell"></div>');
    }
  }
  grid.innerHTML = cells.join('');
  score.textContent = `💡 ${st.score}/${goal}`;
  bar.style.width = `${left * 100}%`;
  bar.style.background = left < 0.3 ? 'var(--bad)' : 'var(--sky)';
}

function finish(won: boolean): void {
  clearInterval(loop);
  loop = undefined;
  if (sent) return;
  sent = true;
  const msg = panel.querySelector<HTMLDivElement>('.iv-msg');
  if (msg) msg.textContent = won ? '✍️ Anotando…' : '⌛ Acabou o tempo…';
  socket.emit('interviewResult', won);
}

function close(): void {
  clearInterval(loop);
  clearTimeout(phraseTimer);
  loop = undefined;
  st = null;
  panel.hidden = true;
  uiState.modal = false;
}

function end(e: InterviewEnd): void {
  // Resposta atrasada para um painel já fechado: não mexer no uiState de outros painéis.
  if (!interviewOpen()) return;
  clearInterval(loop);
  loop = undefined;
  if (e.cancelled) { close(); toast('Entrevista interrompida: tokens devolvidos'); return; }
  sent = true;
  const msg = panel.querySelector<HTMLDivElement>('.iv-msg');
  if (msg) {
    msg.className = `iv-msg ${e.won ? 'ok' : 'bad'}`;
    msg.textContent = e.message;
  }
  toast(e.message);
  clearTimeout(closeTimer);
  closeTimer = setTimeout(close, RESULT_MS);
}
