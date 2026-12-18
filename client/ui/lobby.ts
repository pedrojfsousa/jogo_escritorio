import {
  DAY_MINUTES_DEFAULT, DAY_MINUTES_MAX, DAY_MINUTES_MIN, INDIVIDUAL_TASKS_DEFAULT, INDIVIDUAL_TASKS_MAX, SPRINT_DAYS_DEFAULT, SPRINT_DAYS_MAX,
} from '../../shared/constants';
import type { GroupArea, Snapshot, SprintRules } from '../../shared/types';
import { ALL_AREAS, areaLabel } from '../daily/text';
import { onSnapshot, socket } from '../net';
import { el, esc, patchHtml, uiRoot } from './dom';
import { openHelp } from './help';

let panel: HTMLDivElement;
let confirming = false;
let rulesOpen = false;
/** Regras que esta pessoa está preenchendo (vão junto com "Começar"). */
const draft: SprintRules = {
  groupAreas: [...ALL_AREAS], individualTasks: INDIVIDUAL_TASKS_DEFAULT, days: SPRINT_DAYS_DEFAULT, dayMinutes: DAY_MINUTES_DEFAULT,
};
const NUMS: { key: 'individualTasks' | 'days' | 'dayMinutes'; label: string; min: number; max: number }[] = [
  { key: 'individualTasks', label: '🤫 Tarefas individuais por pessoa por dia', min: 0, max: INDIVIDUAL_TASKS_MAX },
  { key: 'days', label: '🏃 Dailies na sprint (dias)', min: 1, max: SPRINT_DAYS_MAX },
  { key: 'dayMinutes', label: '⏱️ Duração de um dia (minutos)', min: DAY_MINUTES_MIN, max: DAY_MINUTES_MAX },
];

function rulesForm(): string {
  const areas = ALL_AREAS.map((a) => `<label class="rule-area"><input type="checkbox" data-area="${a}" ${draft.groupAreas.includes(a) ? 'checked' : ''}> ${areaLabel(a)}</label>`).join('');
  const nums = NUMS.map((n) => `<label class="rule-num">${n.label} <input type="number" data-num="${n.key}" min="${n.min}" max="${n.max}" value="${draft[n.key]}"></label>`).join('');
  return `<details class="rules" ${rulesOpen ? 'open' : ''}><summary>⚙️ Regras da sprint</summary>
    <p class="hint">Quem clicar em "Começar" leva estas regras. Combinem quem é o admin do dia.</p>
    <div class="rule-title">👥 Tarefas do time (uma por área marcada)</div>
    <div class="rule-areas">${areas}</div>${nums}</details>`;
}

function bindForm(): void {
  const d = panel.querySelector('details');
  if (d) d.ontoggle = () => { rulesOpen = d.open; };
  panel.querySelectorAll<HTMLInputElement>('[data-area]').forEach((i) => {
    i.onchange = () => {
      const on = ALL_AREAS.filter((a) => panel.querySelector<HTMLInputElement>(`[data-area="${a}"]`)!.checked);
      if (on.length === 0) { i.checked = true; return; } // pelo menos uma área
      draft.groupAreas = on as GroupArea[];
    };
  });
  panel.querySelectorAll<HTMLInputElement>('[data-num]').forEach((i) => {
    i.onchange = () => {
      const n = NUMS.find((x) => x.key === i.dataset.num)!;
      const v = Math.round(Number(i.value));
      // campo apagado ou inválido: fica o valor anterior (não vira o mínimo sem avisar)
      draft[n.key] = i.value.trim() !== '' && Number.isFinite(v) ? Math.max(n.min, Math.min(n.max, v)) : draft[n.key];
      i.value = String(draft[n.key]);
    };
  });
}

export function initLobby(): void {
  panel = el('div', 'panel lobby');
  uiRoot().appendChild(panel);
  onSnapshot(render);
}

function render(s: Snapshot): void {
  panel.hidden = s.phase !== 'lobby';
  if (panel.hidden) { confirming = false; panel.dataset.key = ''; return; }
  const online = s.players.filter((p) => p.connected);
  // A estrutura (com o formulário) só é redesenhada quando muda o passo; a lista de quem está na sala muda sozinha,
  // sem apagar o que o admin estiver digitando nas regras.
  const key = String(confirming);
  if (panel.dataset.key !== key) {
    panel.dataset.key = key;
    panel.innerHTML = `
    <h2>📋 Como jogar</h2>
    <ul class="howto">
      <li><b>WASD / setas</b>: andar · <b>E</b>: interagir com o que estiver perto</li>
      <li><b>H</b>: abre a ajuda a qualquer hora (com a legenda dos ícones)</li>
      <li>Cada coisa nova se explica na hora em que você chegar nela. 😉</li>
    </ul>
    <button class="btn secondary" data-a="help">❓ Ver tutorial</button>
    ${rulesForm()}
    <h3 class="online-title"></h3>
    <ul class="online"></ul>
    ${confirming
      ? `<p><b>Todo mundo chegou?</b></p><button class="btn" data-a="go">Sim, começar!</button>
         <button class="btn secondary" data-a="no">Ainda não</button>`
      : '<button class="btn" data-a="start">☕ Começar o expediente</button>'}`;
    bindForm();
    panel.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.a === 'help') { openHelp(); return; }
        if (b.dataset.a === 'start') confirming = true;
        else if (b.dataset.a === 'no') confirming = false;
        else { socket.emit('start', { ...draft, groupAreas: [...draft.groupAreas] }); confirming = false; }
        render(s);
      };
    });
  }
  patchHtml(panel.querySelector('.online-title')!, `No escritório (${online.length}/5)`);
  patchHtml(panel.querySelector('.online')!, online.map((p) => `<li>${esc(p.name)}</li>`).join(''));
}
