// Fliperama "Zerar a caixa de entrada": tela cheia retrô, roda no navegador de quem joga.
// No fim manda os pontos; o servidor confere tempo e teto (shared/arcade.ts).
import { ARCADE_INBOX_MAX, ARCADE_MS } from '../../shared/constants';
import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { BIN_HALF, BIN_Y, MAIL_HALF, arcadeShouldEnd, createArcade, stepArcade, type ArcadeRun } from './arcadeLogic';
import { uiRoot } from './dom';
import { inRelax } from './relax';
import { NEON, drawBits, drawFooter, drawHeader, playerColor, retroGeom, type RetroGeom } from './retroKit';
import { inputBlocked } from './state';

let snapAt = 0;
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let snap: Snapshot | null = null;
let active = false;
let run: ArcadeRun | null = null;
let sent = false;
let binX = 0.5;
let dirL = false, dirR = false;
let lastFrame = 0;
const BIN_SPEED = 1.5; // larguras de tela por segundo

const LEFT = new Set(['ArrowLeft', 'a', 'A']);
const RIGHT = new Set(['ArrowRight', 'd', 'D']);

export function initArcadeScreen(): void {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'pong-screen';
  canvas.hidden = true;
  uiRoot().appendChild(canvas);
  ctx = canvas.getContext('2d')!;
  onSnapshot((s) => { snap = s; snapAt = performance.now(); });
  window.addEventListener('keydown', (e) => {
    if (!active || inputBlocked()) return;
    if (LEFT.has(e.key)) { dirL = true; e.preventDefault(); }
    else if (RIGHT.has(e.key)) { dirR = true; e.preventDefault(); }
    else if (e.key === 'Escape') socket.emit('relaxLeave');
  }, true);
  window.addEventListener('keyup', (e) => {
    if (LEFT.has(e.key)) dirL = false;
    if (RIGHT.has(e.key)) dirR = false;
  }, true);
  window.addEventListener('blur', () => { dirL = dirR = false; });
  canvas.addEventListener('mousemove', (e) => {
    const g = court();
    binX = Math.max(BIN_HALF, Math.min(1 - BIN_HALF, (e.clientX - g.x0) / g.w));
  });
  requestAnimationFrame(frame);
}

/** Área do jogo em pixels. */
function court() {
  const g = retroGeom(canvas.width, canvas.height);
  const x0 = Math.round(g.W * 0.04), w = g.W - 2 * x0;
  return { ...g, x0, w };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const id = myId();
  const on = !!id && !!snap && (snap.phase === 'lobby' || snap.phase === 'day') && inRelax(snap, id) === 'arcade';
  if (on !== active) {
    active = on;
    canvas.hidden = !on;
    document.body.classList.toggle('arcade-on', on);
    dirL = dirR = false;
    run = on ? createArcade(Math.random) : null;
    sent = false;
    binX = 0.5;
  }
  const dt = Math.min(50, now - (lastFrame || now));
  lastFrame = now;
  if (!active || !run || !snap) return;
  if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  }
  if (!snap.paused && !inputBlocked() && !run.over) {
    const dir = dirL === dirR ? 0 : dirL ? -1 : 1;
    binX = Math.max(BIN_HALF, Math.min(1 - BIN_HALF, binX + dir * BIN_SPEED * (dt / 1000)));
    stepArcade(run, dt, binX);
  }
  const serverElapsed = snap.relax.arcade.elapsedMs + (snap.paused ? 0 : now - snapAt);
  if (!sent && arcadeShouldEnd(run, serverElapsed)) { run.over = true; socket.emit('arcadeEnd', run.score); sent = true; }
  draw(run, snap.relax.arcade.worth, snap.relax.arcade.record);
}

function draw(r: ArcadeRun, worth: boolean, record: { name: string; score: number } | null): void {
  const g = court();
  const c = ctx;
  const left = Math.max(0, Math.ceil((ARCADE_MS - r.elapsedMs) / 1000));
  drawHeader(c, g, { left: r.score, right: `${r.inbox}/${ARCADE_INBOX_MAX}`, leftColor: playerColor(0), rightColor: NEON.ball, tabLabel: 'TEMPO', tabValue: left });
  const ls = Math.max(11, Math.round(g.h * 0.028));
  drawBits(c, 'APAGADOS', g.W * 0.14, g.top, ls, playerColor(0), 'left');
  drawBits(c, 'CAIXA DE ENTRADA', g.W * 0.86, g.top, ls, NEON.ball, 'right');
  // barra da caixa enchendo, embaixo do rótulo
  const bw = g.W * 0.18, bx = g.W * 0.86 - bw, by = g.top + ls * 1.5;
  c.fillStyle = NEON.line; c.fillRect(bx, by, bw, 6);
  c.fillStyle = NEON.ball; c.fillRect(bx, by, bw * Math.min(1, r.inbox / ARCADE_INBOX_MAX), 6);
  // chão
  c.fillStyle = NEON.line;
  c.fillRect(g.x0, g.top + g.h, g.w, 2);
  for (const m of r.mails) drawMail(c, g, m.x, m.y, m.re);
  drawBin(c, g, binX);
  if (r.over) drawBits(c, r.inbox >= ARCADE_INBOX_MAX ? 'CAIXA CHEIA' : 'FIM DO EXPEDIENTE', g.W / 2, g.top + g.h * 0.4, Math.round(g.h * 0.06), NEON.white, 'center');
  drawFooter(c, g, `${worth ? '💪 vale Moral' : '😌 só diversão'}  ·  ←/→, A/D ou mouse  ·  Esc sai${record ? `  ·  Recorde: ${record.name} ${record.score}` : ''}`);
}

type Court = RetroGeom & { x0: number; w: number };

function drawMail(c: CanvasRenderingContext2D, g: Court, x: number, y: number, re: boolean): void {
  const s = (re ? 2.4 : 2) * MAIL_HALF * g.w * 0.55;
  const w = Math.round(s * 1.4), h = Math.round(s);
  const px = Math.round(g.x0 + x * g.w - w / 2), py = Math.round(g.top + y * g.h - h / 2);
  c.fillStyle = re ? '#ff8a3d' : NEON.white;
  c.fillRect(px, py, w, h);
  // aba do envelope em "V", em blocos
  c.fillStyle = re ? '#7a2e00' : NEON.ball;
  const steps = 5, bw = Math.max(2, Math.round(w / (steps * 2)));
  for (let i = 0; i < steps; i++) {
    const dy = Math.round((h * 0.5 * i) / steps);
    c.fillRect(px + i * bw, py + dy, bw, bw);
    c.fillRect(px + w - (i + 1) * bw, py + dy, bw, bw);
  }
  if (re) drawBits(c, 'Re:Re:Fwd', px + w / 2, py + h + 2, Math.max(9, Math.round(h * 0.4)), '#ff8a3d', 'center');
}

function drawBin(c: CanvasRenderingContext2D, g: Court, x: number): void {
  const w = Math.round(BIN_HALF * 2 * g.w), h = Math.round(g.h * 0.07);
  const px = Math.round(g.x0 + x * g.w - w / 2), py = Math.round(g.top + BIN_Y * g.h);
  c.fillStyle = playerColor(0);
  c.fillRect(px, py, w, h);
  c.fillRect(px - 4, py - 6, w + 8, 5); // tampa
  c.fillStyle = NEON.bg;
  for (let i = 1; i < 4; i++) c.fillRect(px + (w * i) / 4 - 1, py + 4, 2, h - 8);
}
