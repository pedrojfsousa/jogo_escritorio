import { latestSnapshot, myId } from '../net';
import { TUTORIAL_ORDER, dueTutorials, type TutorialId } from '../tutorial/logic';
import { el, uiRoot } from './dom';
import { renderTutorial } from './tutorialScenes';

const STORAGE = 'vale-tutorials-seen';
let card: HTMLDivElement | null = null;
const queue: TutorialId[] = [];

function loadSeen(): Set<TutorialId> {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return new Set((Array.isArray(v) ? v : []).filter((x): x is TutorialId => TUTORIAL_ORDER.includes(x)));
  } catch {
    return new Set();
  }
}
const seen = loadSeen();
function markSeen(id: TutorialId): void {
  seen.add(id);
  try { localStorage.setItem(STORAGE, JSON.stringify([...seen])); } catch { /* navegador sem storage: só não lembra */ }
}

export const tutorialCardOpen = () => card !== null;

export function initTutorials(): void {
  window.addEventListener('keydown', (e) => {
    if (card && e.key === 'Escape') { closeTutorialCard(); e.stopImmediatePropagation(); }
  }, { capture: true });
}

/** Põe na fila os cartões devidos agora e mostra o próximo. Não bloqueia o jogo. */
export function checkTutorials(me: { x: number; y: number } | null): void {
  const s = latestSnapshot();
  if (!s) return;
  for (const id of dueTutorials(s, me, myId(), seen)) {
    markSeen(id);
    queue.push(id);
  }
  if (!card && queue.length) showTutorial(queue.shift()!);
}

export function showTutorial(id: TutorialId, opts: { inHelp?: boolean } = {}): void {
  card?.remove();
  const t = renderTutorial(id);
  card = el('div', `panel tcard${opts.inHelp ? ' in-help' : ''}`, `
    <div class="ttitle">${t.title}</div>
    ${t.html}
    <ul class="tlines">${t.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
    <button class="btn">Entendi</button>`);
  card.querySelector('button')!.onclick = closeTutorialCard;
  uiRoot().appendChild(card);
}

export function closeTutorialCard(): void {
  card?.remove();
  card = null;
  if (queue.length) showTutorial(queue.shift()!);
}
