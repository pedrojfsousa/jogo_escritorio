import { CARD_CHOICES, CARD_PRICE, INTERACT_RADIUS } from '../../shared/constants';
import { MAP } from '../../shared/map';
import type { CardInfo, Snapshot } from '../../shared/types';
import { latestSnapshot, myId, onSnapshot, socket } from '../net';
import { toast } from './hud';
import { el, uiRoot } from './dom';
import { shopHtml, shopNeed } from './shopView';
import { uiState } from './state';

type Stage = 'idle' | 'deal' | 'reveal';
let panel: HTMLDivElement;
let stage: Stage = 'idle';
let reveal: { slot: number; card: CardInfo } | null = null;
let balance = 0;
let busy = false;
let busyTimer: ReturnType<typeof setTimeout> | undefined;

export const shopPanelOpen = () => !!panel && !panel.hidden;

export function initShop(): void {
  if (panel) return;
  panel = el('div', 'panel center shop');
  panel.hidden = true;
  uiRoot().appendChild(panel);
  // Um único ouvinte no painel (que nunca é recriado): o conteúdo só é reescrito por evento, nunca por snapshot.
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
    if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (a === 'close') closeShop();
    else if (a === 'buy' || a === 'again') buy();
    else if (a === 'pick') pick(Number(b.dataset.i));
  });
  socket.on('shopDeal', () => { if (shopPanelOpen()) { stage = 'deal'; reveal = null; busy = false; render(); } });
  socket.on('shopReveal', (r) => { if (shopPanelOpen()) { stage = 'reveal'; reveal = r; busy = false; render(); } });
  socket.on('disconnect', () => { if (shopPanelOpen()) closeShop(); });
  window.addEventListener('keydown', (e) => {
    if (!shopPanelOpen()) return;
    if (e.key === 'Escape') { closeShop(); e.preventDefault(); return; }
    if (stage === 'deal' && /^[1-3]$/.test(e.key)) { pick(Number(e.key) - 1); e.preventDefault(); }
  });
  onSnapshot(onSnap);
}

export function openShop(): void {
  if (shopPanelOpen()) return;
  if (latestSnapshot()?.summon) { toast('A Diretoria está em reunião'); return; }
  stage = 'idle'; reveal = null; busy = false;
  uiState.modal = true;
  panel.hidden = false;
  render();
  socket.emit('shopOpen'); // com carta já paga (F5, queda), o servidor devolve as 3 cartas viradas
}

export function closeShop(): void {
  if (!shopPanelOpen()) return;
  panel.hidden = true;
  uiState.modal = false;
}

function lock(): void {
  busy = true;
  clearTimeout(busyTimer);
  busyTimer = setTimeout(() => { busy = false; }, 1200);
}

function buy(): void {
  if (busy || balance < CARD_PRICE) return;
  lock();
  socket.emit('shopBuy');
}

function pick(slot: number): void {
  if (busy || stage !== 'deal' || !(slot >= 0 && slot < CARD_CHOICES)) return;
  lock();
  socket.emit('shopPick', slot);
}

function render(): void {
  panel.innerHTML = shopHtml({ stage, balance, price: CARD_PRICE, card: reveal?.card, slot: reveal?.slot });
}

function onSnap(s: Snapshot): void {
  const p = s.players.find((x) => x.id === myId());
  if (p) balance = p.points;
  if (!shopPanelOpen()) return;
  const far = !p || Math.hypot(p.x - MAP.shop.x, p.y - MAP.shop.y) > INTERACT_RADIUS * 1.5;
  if (s.phase !== 'day' || s.paused || s.summon || far) { closeShop(); return; }
  // Saldo e botões por textContent/disabled: os botões do estágio não são recriados.
  const bal = panel.querySelector('.shop-balance');
  if (bal) bal.textContent = String(balance);
  const need = panel.querySelector('.shop-need');
  if (need) need.textContent = shopNeed(balance, CARD_PRICE);
  panel.querySelectorAll<HTMLButtonElement>('button[data-a="buy"], button[data-a="again"]').forEach((b) => { b.disabled = balance < CARD_PRICE; });
}
