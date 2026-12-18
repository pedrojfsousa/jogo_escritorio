import type { Mission, Snapshot } from '../../shared/types';
import { onSnapshot } from '../net';
import { missionHowTo } from '../tutorial/logic';
import { el, esc, hhmm, uiRoot } from './dom';
import { uiState } from './state';

let panel: HTMLDivElement | null = null;
let last: Snapshot | null = null;

export function initBoard(): void {
  onSnapshot((s) => { last = s; if (panel && s.phase !== 'day') { closeBoard(); return; } if (panel) fill(); });
  window.addEventListener('keydown', (e) => { if (panel && e.key === 'Escape') closeBoard(); });
}

const STATUS: Record<Mission['status'], string> = { active: '⏳', done: '✅', failed: '❌' };

function row(m: Mission): string {
  const progress = `${Math.min(m.progress, m.target)}/${m.target} ${missionHowTo(m.type).unit}`;
  const how = missionHowTo(m.type).howTo;
  const pct = Math.min(100, (m.progress / m.target) * 100);
  return `<li class="mission ${m.status}">
    <div class="m-title">${STATUS[m.status]} ${esc(m.title)} ${m.negotiating ? '<span class="badge" title="O time está na Diretoria negociando o escopo.">🗣️ em negociação</span>' : m.frozen ? '<span class="badge" title="A carta Escopo congelado protegeu esta demanda: sem mudancinha.">🧊 escopo congelado</span>' : m.mudancinha ? '<span class="badge" title="O pedido mudou e já foi negociado.">🔁 só uma mudancinha</span>' : ''}</div>
    <div class="m-desc">${esc(m.description)}</div>
    ${how && m.status === 'active' ? `<div class="m-how">👉 Como fazer: ${esc(how)}</div>` : ''}
    <div class="m-meta"><span class="bar"><span style="width:${pct}%"></span></span> ${progress} · até ${hhmm(m.deadlineMin)}</div>
  </li>`;
}

function fill(): void {
  if (!panel) return;
  const missions = last?.missions ?? [];
  panel.querySelector('ul')!.innerHTML = missions.length
    ? missions.map(row).join('')
    : '<li class="m-desc">Nenhuma missão ainda. O expediente nem começou.</li>';
}

export function openBoard(): void {
  if (panel) return;
  panel = el('div', 'panel board center', `<h2>📌 Demandas do Jira</h2><ul></ul>
    <p class="hint">Esc ou E para fechar</p><button class="btn secondary">Fechar</button>`);
  panel.querySelector('button')!.onclick = closeBoard;
  uiRoot().appendChild(panel);
  uiState.modal = true;
  fill();
}

export function closeBoard(): void {
  panel?.remove();
  panel = null;
  uiState.modal = false;
}

export const boardOpen = () => panel !== null;
