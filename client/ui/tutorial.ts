import { latestSnapshot, myId } from '../net';
import { TUTORIAL_ORDER, dueTutorials, type TutorialId } from '../tutorial/logic';
import { TutorialQueue } from '../tutorial/queue';
import { el, uiRoot } from './dom';
import { getPrefs, onPrefs } from './prefs';
import { uiState } from './state';
import { renderTutorial } from './tutorialScenes';

const STORAGE = 'vale-tutorials-seen';
let card: HTMLDivElement | null = null;
let current: { id: TutorialId; inHelp: boolean } | null = null;

function loadSeen(): Set<TutorialId> {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return new Set((Array.isArray(v) ? v : []).filter((x): x is TutorialId => TUTORIAL_ORDER.includes(x)));
  } catch {
    return new Set();
  }
}
const queue = new TutorialQueue(loadSeen(), (seen) => {
  try { localStorage.setItem(STORAGE, JSON.stringify([...seen])); } catch { /* navegador sem storage: só não lembra */ }
});

export const tutorialCardOpen = () => card !== null;

export function initTutorials(): void {
  // Dicas desligadas: fecha o cartão automático aberto (os da ajuda continuam).
  onPrefs((p) => { if (!p.tips && card && current && !current.inHelp) closeTutorialCard(); });
  window.addEventListener('keydown', (e) => {
    if (uiState.typing) return;
    if (card && e.key === 'Escape') { closeTutorialCard(); e.stopImmediatePropagation(); }
  }, { capture: true });
}

const canShowNow = () => {
  const s = latestSnapshot();
  return !!s && s.phase === 'day' && !s.paused && getPrefs().tips;
};

function showNext(): void {
  if (card) return;
  const id = queue.next(canShowNow());
  if (id) render(id, false);
}

/** Põe na fila os cartões devidos agora e mostra o próximo. Não bloqueia o jogo. */
export function checkTutorials(me: { x: number; y: number } | null): void {
  const s = latestSnapshot();
  if (!s) return;
  queue.offer(dueTutorials(s, me, myId(), queue.seenSet()));
  showNext();
}

function render(id: TutorialId, inHelp: boolean): void {
  card?.remove();
  const t = renderTutorial(id);
  card = el('div', 'panel tcard', `
    <div class="ttitle">${t.title}</div>
    ${t.html}
    <ul class="tlines">${t.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
    <button class="btn">Entendi</button>`);
  card.querySelector('button')!.onclick = closeTutorialCard;
  uiRoot().appendChild(card);
  current = { id, inHelp };
}

/** Mostra um cartão pela Ajuda. Um cartão automático aberto volta para a fila em vez de se perder. */
export function showTutorial(id: TutorialId, opts: { inHelp?: boolean } = {}): void {
  if (current && !current.inHelp) queue.requeueFront(current.id);
  render(id, !!opts.inHelp);
}

export function closeTutorialCard(): void {
  card?.remove();
  card = null;
  current = null;
  showNext();
}

/** Fecha só o cartão aberto pela Ajuda (os automáticos continuam). */
export function closeHelpCard(): void {
  if (current?.inHelp) closeTutorialCard();
}
