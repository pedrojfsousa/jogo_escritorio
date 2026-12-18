// Ping-pong da copa (v2): tela cheia retrô, só para os dois jogadores da partida.
// A bola sai da trajetória que o servidor fixou; a minha raquete é local e o contato é detectado aqui.
import { PONG_BALL_HALF, PONG_PADDLE_HALF } from '../../shared/constants';
import { arriveY, ballAt, reaches } from '../../shared/pong';
import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { uiRoot } from './dom';
import { digitSegments, paddleStep, shouldHit } from './pongLogic';
import { inRelax } from './relax';
import { inputBlocked } from './state';

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let snap: Snapshot | null = null;
let snapAt = 0;
let active = false;
let myY = 0.5;
let otherY = 0.5;
let dirUp = false, dirDown = false;
let lastFrame = 0;
let lastSentY = -1, lastSentAt = 0;
let flightKey = '';
let prevElapsed = -Infinity;
let hitSent = false;

const UP = new Set(['ArrowUp', 'w', 'W']);
const DOWN = new Set(['ArrowDown', 's', 'S']);

export function initPongScreen(): void {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'pong-screen';
  canvas.hidden = true;
  uiRoot().appendChild(canvas);
  ctx = canvas.getContext('2d')!;
  onSnapshot((s) => { snap = s; snapAt = performance.now(); });
  window.addEventListener('keydown', (e) => {
    if (!active || inputBlocked()) return;
    if (UP.has(e.key)) { dirUp = true; e.preventDefault(); e.stopPropagation(); }
    else if (DOWN.has(e.key)) { dirDown = true; e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Escape') socket.emit('relaxLeave');
  }, true);
  window.addEventListener('keyup', (e) => {
    if (UP.has(e.key)) dirUp = false;
    if (DOWN.has(e.key)) dirDown = false;
  }, true);
  window.addEventListener('blur', () => { dirUp = dirDown = false; });
  canvas.addEventListener('mousemove', (e) => {
    const g = geom();
    myY = Math.max(PONG_PADDLE_HALF, Math.min(1 - PONG_PADDLE_HALF, (e.clientY - g.top) / g.h));
  });
  requestAnimationFrame(frame);
}

/** Área da quadra em pixels (entre as faixas de cima e de baixo). */
function geom() {
  const W = canvas.width, H = canvas.height;
  const bar = Math.max(6, Math.round(H * 0.018));
  const top = bar * 2, h = H - bar * 4;
  const padX = Math.round(W * 0.035), padW = Math.max(6, Math.round(W * 0.011));
  return { W, H, bar, top, h, padX, padW, left: padX + padW, right: W - padX - padW };
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const id = myId();
  const m = snap?.relax.pong.match;
  const on = !!m && !!id && (snap!.phase === 'lobby' || snap!.phase === 'day') && inRelax(snap, id) === 'pong';
  if (on !== active) {
    active = on;
    canvas.hidden = !on;
    document.body.classList.toggle('pong-on', on);
    dirUp = dirDown = false;
    if (on) { myY = 0.5; otherY = 0.5; flightKey = ''; }
  }
  const dt = Math.min(50, now - (lastFrame || now));
  lastFrame = now;
  if (!active || !m || !id) return;
  if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  }
  const side = m.players.indexOf(id) as 0 | 1;
  const paused = !!snap!.paused;
  if (!paused && !inputBlocked()) myY = paddleStep(myY, dirUp === dirDown ? 0 : dirUp ? -1 : 1, dt);
  if ((Math.abs(myY - lastSentY) > 0.002) && now - lastSentAt >= 66) {
    socket.emit('pongPaddle', myY); lastSentY = myY; lastSentAt = now;
  }
  otherY += (m.paddles[1 - side] - otherY) * Math.min(1, dt / 80);

  const f = m.flight;
  let ball: { x: number; y: number } | null = null;
  if (f) {
    const key = `${f.from}|${f.y0}|${f.dy}|${f.durMs}`;
    if (key !== flightKey) { flightKey = key; prevElapsed = -Infinity; hitSent = false; }
    const elapsed = f.elapsedMs + (paused ? 0 : now - snapAt);
    ball = ballAt(f, elapsed);
    // Sou quem recebe: a bola encostou na minha raquete neste frame?
    if (f.from !== side && !hitSent && shouldHit(prevElapsed, elapsed, f.durMs) && reaches(myY, arriveY(f))) {
      socket.emit('pongHit', myY);
      hitSent = true;
    }
    prevElapsed = elapsed;
  }
  const names = Object.fromEntries(snap!.players.map((p) => [p.id, p.name]));
  draw(m.score, [names[m.players[0]] ?? '?', names[m.players[1]] ?? '?'], side, ball, m.worth, now);
}

function draw(score: [number, number], names: [string, string], side: 0 | 1, ball: { x: number; y: number } | null, worth: boolean, now: number): void {
  const g = geom();
  const c = ctx;
  c.fillStyle = '#000';
  c.fillRect(0, 0, g.W, g.H);
  c.fillStyle = '#fff';
  c.fillRect(0, g.bar * 0.5, g.W, g.bar);
  c.fillRect(0, g.H - g.bar * 1.5, g.W, g.bar);
  // linha tracejada
  const dash = Math.max(6, Math.round(g.h / 40));
  for (let y = g.top; y < g.top + g.h; y += dash * 2) c.fillRect(Math.round(g.W / 2 - dash / 2), y, dash, dash);
  // placar
  const dh = Math.round(g.h * 0.14), dw = Math.round(dh * 0.55), th = Math.max(4, Math.round(dh * 0.13));
  drawDigits(score[0], g.W / 2 - g.W * 0.08, g.top + g.h * 0.04, dw, dh, th, 'right');
  drawDigits(score[1], g.W / 2 + g.W * 0.08, g.top + g.h * 0.04, dw, dh, th, 'left');
  c.font = `${Math.max(12, Math.round(dh * 0.22))}px monospace`;
  c.fillStyle = '#9a9a9a';
  c.textAlign = 'right';
  c.fillText(names[0] + (side === 0 ? ' (você)' : ''), g.W / 2 - g.W * 0.08, g.top + g.h * 0.04 + dh + th * 3);
  c.textAlign = 'left';
  c.fillText(names[1] + (side === 1 ? ' (você)' : ''), g.W / 2 + g.W * 0.08, g.top + g.h * 0.04 + dh + th * 3);
  // raquetes
  c.fillStyle = '#fff';
  const ph = PONG_PADDLE_HALF * 2 * g.h;
  const ys: [number, number] = side === 0 ? [myY, otherY] : [otherY, myY];
  c.fillRect(g.padX, g.top + ys[0] * g.h - ph / 2, g.padW, ph);
  c.fillRect(g.W - g.padX - g.padW, g.top + ys[1] * g.h - ph / 2, g.padW, ph);
  // bola com rastro
  if (ball) {
    const s = Math.max(6, PONG_BALL_HALF * 2 * g.h);
    const span = g.right - g.left - s;
    const px = (b: { x: number; y: number }) => ({ x: g.left + b.x * span, y: g.top + b.y * (g.h - s) });
    const f = snap?.relax.pong.match?.flight;
    if (f) {
      for (let i = 3; i >= 1; i--) {
        const p = px(ballAt(f, f.elapsedMs + (snap?.paused ? 0 : now - snapAt) - i * 22));
        c.globalAlpha = 0.12 * (4 - i);
        c.fillRect(p.x, p.y, s, s);
      }
      c.globalAlpha = 1;
    }
    const p = px(ball);
    c.fillRect(p.x, p.y, s, s);
  }
  // rodapé
  c.font = `${Math.max(12, Math.round(g.h * 0.028))}px monospace`;
  c.textAlign = 'center';
  const label = `${worth ? '💪 vale Moral' : '😌 só diversão'}  ·  ↑/↓, W/S ou mouse  ·  Esc sai`;
  const lw = c.measureText(label).width + 24, fy = g.H - g.bar * 2.6;
  c.fillStyle = '#000';
  c.fillRect(g.W / 2 - lw / 2, fy - g.h * 0.04, lw, g.h * 0.055);
  c.fillStyle = '#777';
  c.fillText(label, g.W / 2, fy);
}

/** Número em blocos de 7 segmentos; `align` diz de que lado de x ele fica. */
function drawDigits(n: number, x: number, y: number, w: number, h: number, t: number, align: 'left' | 'right'): void {
  const ds = String(n).split('').map(Number);
  const gap = t * 2;
  const total = ds.length * w + (ds.length - 1) * gap;
  let cx = align === 'right' ? x - total : x;
  for (const d of ds) {
    const on = digitSegments(d);
    const seg: Record<string, [number, number, number, number]> = {
      a: [0, 0, w, t], b: [w - t, 0, t, h / 2], c: [w - t, h / 2, t, h / 2], d: [0, h - t, w, t],
      e: [0, h / 2, t, h / 2], f: [0, 0, t, h / 2], g: [0, h / 2 - t / 2, w, t],
    };
    for (const k of on) { const [sx, sy, sw, sh] = seg[k]; ctx.fillRect(cx + sx, y + sy, sw, sh); }
    cx += w + gap;
  }
}
