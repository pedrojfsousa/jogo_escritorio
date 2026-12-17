import { ICON_LEGEND, TUTORIAL_ORDER } from '../tutorial/logic';
import { el, uiRoot } from './dom';
import { uiState } from './state';
import { closeTutorialCard, showTutorial, tutorialCardOpen } from './tutorial';
import { renderTutorial } from './tutorialScenes';

let panel: HTMLDivElement | null = null;

export const helpOpen = () => panel !== null;

export function initHelp(): void {
  window.addEventListener('keydown', (e) => {
    if (uiState.typing) return;
    if (e.key.toLowerCase() === 'h' && !e.repeat) {
      if (panel) closeHelp();
      else if (!uiState.modal) openHelp();
    } else if (e.key === 'Escape' && panel && !tutorialCardOpen()) closeHelp();
  });
}

export function openHelp(): void {
  if (panel) return;
  const cards = TUTORIAL_ORDER.map((id) => `<button class="btn secondary" data-t="${id}">${renderTutorial(id).title}</button>`).join('');
  const legend = ICON_LEGEND.map((i) => `<tr><td class="hicon">${i.icon}</td><td><b>${i.label}</b></td><td>${i.desc}</td></tr>`).join('');
  panel = el('div', 'panel help center', `
    <h2>❓ Ajuda</h2>
    <p class="hint">Clique num assunto para ver o mini tutorial.</p>
    <div class="hcards">${cards}</div>
    <h3>O que significa cada ícone</h3>
    <table class="hlegend">${legend}</table>
    <p class="hint">Atalhos: WASD/setas andar · E interagir · T passar post-its · Enter chat · 1-5 emojis · H ajuda</p>
    <button class="btn" data-a="close">Fechar (H)</button>`);
  panel.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => {
    b.onclick = () => showTutorial(b.dataset.t as (typeof TUTORIAL_ORDER)[number], { inHelp: true });
  });
  panel.querySelector<HTMLButtonElement>('[data-a="close"]')!.onclick = closeHelp;
  uiRoot().appendChild(panel);
  uiState.modal = true;
}

export function closeHelp(): void {
  if (!panel) return;
  if (tutorialCardOpen()) closeTutorialCard();
  panel.remove();
  panel = null;
  uiState.modal = false;
}
