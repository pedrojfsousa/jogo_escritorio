import { myId, onSnapshot } from '../net';
import { el, esc, patchHtml, uiRoot } from './dom';
import { DEFAULT_PREFS, parsePrefs, shortcutList, type Prefs } from './prefsLogic';

const STORAGE = 'vale-prefs';
let prefs: Prefs = { ...DEFAULT_PREFS };
let box: HTMLDivElement;
let list: HTMLDivElement;
let isHost = false;
const listeners: ((p: Prefs) => void)[] = [];

export const getPrefs = (): Prefs => prefs;
export function onPrefs(cb: (p: Prefs) => void): void { listeners.push(cb); }

function save(): void {
  try { localStorage.setItem(STORAGE, JSON.stringify(prefs)); } catch { /* sem storage: vale só nesta aba */ }
}

/** Botões "⌨️ Atalhos" e "💡 Dicas" no canto inferior esquerdo, com a lista de teclas. */
export function initPrefs(): void {
  if (box) return;
  try { prefs = parsePrefs(localStorage.getItem(STORAGE)); } catch { prefs = { ...DEFAULT_PREFS }; }
  box = el('div', 'kbd');
  list = el('div', 'panel kbd-list');
  const toggles = el('div', 'kbd-toggles');
  toggles.innerHTML = `<button class="btn secondary kbd-btn" data-t="shortcuts"></button><button class="btn secondary kbd-btn" data-t="tips"></button>`;
  toggles.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.t as keyof Prefs;
      prefs = { ...prefs, [k]: !prefs[k] };
      save();
      draw();
      listeners.forEach((cb) => cb(prefs));
      b.blur(); // o foco no botão não pode engolir as teclas do jogo
    };
  });
  box.append(list, toggles);
  uiRoot().appendChild(box);
  onSnapshot((s) => {
    const host = !!s.players.find((p) => p.id === myId())?.isHost && s.phase !== 'lobby';
    if (host !== isHost) { isHost = host; draw(); }
  });
  draw();
}

function draw(): void {
  list.hidden = !prefs.shortcuts;
  patchHtml(list, shortcutList(isHost).map(([k, d]) => `<span class="kbd-item"><kbd>${esc(k)}</kbd> ${esc(d)}</span>`).join(''));
  const [bs, bt] = box.querySelectorAll<HTMLButtonElement>('.kbd-btn');
  bs.textContent = `⌨️ Atalhos: ${prefs.shortcuts ? 'mostrando' : 'ocultos'}`;
  bs.title = prefs.shortcuts ? 'Ocultar a lista de teclas' : 'Mostrar a lista de teclas';
  bt.textContent = `💡 Dicas: ${prefs.tips ? 'ligadas' : 'desligadas'}`;
  bt.title = prefs.tips
    ? 'Desligar os cartões de dica que aparecem sozinhos (continuam na ajuda, tecla H)'
    : 'Ligar os cartões de dica que aparecem quando você chega em algo novo';
}
