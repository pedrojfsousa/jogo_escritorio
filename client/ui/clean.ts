import { CLEAN_RESULT_MS } from '../../shared/constants';
import type { CleanCase, CleanResult } from '../../shared/types';
import { socket } from '../net';
import { el, esc, uiRoot } from './dom';
import { toast } from './hud';
import { uiState } from './state';

let panel: HTMLDivElement;
let timer: ReturnType<typeof setInterval> | undefined;
let closeTimer: ReturnType<typeof setTimeout> | undefined;
let answered = false;

export const cleanOpen = () => !!panel && !panel.hidden;

export function initClean(): void {
  if (panel) return;
  panel = el('div', 'panel center clean');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  socket.on('cleanCase', open);
  socket.on('cleanResult', result);
  // Queda de rede: o servidor já cancelou a limpeza; o aviso foi para o socket antigo.
  socket.on('disconnect', () => { if (cleanOpen()) close(); });
  window.addEventListener('keydown', (e) => {
    if (!cleanOpen() || answered || !/^[1-3]$/.test(e.key)) return;
    answer(Number(e.key) - 1);
    e.preventDefault();
  });
}

function answer(i: number): void {
  if (answered) return;
  answered = true;
  panel.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  socket.emit('cleanAnswer', i);
}

function open(c: CleanCase): void {
  clearTimeout(closeTimer);
  clearInterval(timer);
  answered = false;
  uiState.modal = true;
  const head = c.header.map((h) => `<th>${esc(h)}</th>`).join('');
  const rows = c.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v) || '&nbsp;'}</td>`).join('')}</tr>`).join('');
  const opts = c.options.map((o, i) => `<button class="btn secondary" data-i="${i}">[${i + 1}] ${esc(o)}</button>`).join('');
  panel.innerHTML = `
    <div class="clean-head">🧹 <b>${esc(c.file)}</b></div>
    <table class="clean-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
    <div class="clean-q">Qual é o problema?</div>
    <div class="clean-opts">${opts}</div>
    <div class="bar clean-time"><span style="width:100%"></span></div>
    <div class="clean-msg"></div>`;
  panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onclick = () => answer(Number(b.dataset.i)); });
  panel.hidden = false;
  const fill = panel.querySelector<HTMLSpanElement>('.clean-time > span')!;
  const t0 = performance.now();
  timer = setInterval(() => {
    const left = Math.max(0, 1 - (performance.now() - t0) / c.timeMs);
    fill.style.width = `${left * 100}%`;
    fill.style.background = left < 0.3 ? 'var(--bad)' : 'var(--sky)';
  }, 50);
}

function close(): void {
  clearInterval(timer);
  panel.hidden = true;
  uiState.modal = false;
}

function result(r: CleanResult): void {
  clearInterval(timer);
  if (r.cancelled) { close(); toast('Limpeza interrompida: tokens devolvidos'); return; }
  answered = true;
  const msg = panel.querySelector<HTMLDivElement>('.clean-msg');
  if (msg) {
    msg.className = `clean-msg ${r.ok ? 'ok' : 'bad'}`;
    msg.textContent = r.ok ? `✅ Era: ${r.correct}. Dados limpos 💎` : `❌ Era: ${r.correct}. Ficou duvidoso ⚠️`;
  }
  closeTimer = setTimeout(close, CLEAN_RESULT_MS);
}
