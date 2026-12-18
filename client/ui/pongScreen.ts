// Ping-pong da copa (v2): tela cheia retrô, só para os dois jogadores da partida.
// A bola sai da trajetória que o servidor fixou; a minha raquete é local e o contato é detectado aqui.
import { PONG_BALL_HALF, PONG_PADDLE_HALF } from '../../shared/constants';
import { ballAt } from '../../shared/pong';
import type { Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { uiRoot } from './dom';
import { BallTimeline, paddleStep } from './pongLogic';
import { NEON, drawBits, drawCenterLine, drawFooter, drawHeader, playerColor, retroGeom } from './retroKit';
import { inRelax } from './relax';
import { inputBlocked } from './state';

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let snap: Snapshot | null = null;
let active = false;
let myY = 0.5;
let otherY = 0.5;
let dirUp = false, dirDown = false;
let lastFrame = 0;
let lastSentY = -1, lastSentAt = 0;
let timeline = new BallTimeline();

const UP = new Set(['ArrowUp', 'w', 'W']);
const DOWN = new Set(['ArrowDown', 's', 'S']);

export function initPongScreen(): void {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'pong-screen';
  canvas.hidden = true;
  uiRoot().appendChild(canvas);
  ctx = canvas.getContext('2d')!;
  onSnapshot((s) => { snap = s; timeline.onSnapshot(s.relax.pong.match?.flight ?? null, performance.now(), !!s.paused); });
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

/** Área da quadra em pixels (abaixo da faixa do topo, acima do rodapé). */
function geom() {
  const g = retroGeom(canvas.width, canvas.height);
  const padX = Math.round(g.W * 0.035), padW = Math.max(6, Math.round(g.W * 0.011));
  return { ...g, padX, padW, left: padX + padW, right: g.W - padX - padW };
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
    if (on) { myY = 0.5; otherY = 0.5; timeline = new BallTimeline(); timeline.onSnapshot(m!.flight, performance.now(), !!snap!.paused); }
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

  // Sou quem recebe e a bola está na minha raquete? O servidor confere; eu já desenho a volta.
  if (!inputBlocked() && timeline.hit(side, myY, now)) socket.emit('pongHit', myY);
  const view = timeline.view(now, side);
  const names = Object.fromEntries(snap!.players.map((p) => [p.id, p.name]));
  draw(m.score, [names[m.players[0]] ?? '?', names[m.players[1]] ?? '?'], side, view, m.worth, m.rally);
}

function draw(score: [number, number], names: [string, string], side: 0 | 1, view: ReturnType<BallTimeline['view']>, worth: boolean, rally: number): void {
  const g = geom();
  const c = ctx;
  drawHeader(c, g, { left: score[0], right: score[1], leftColor: playerColor(0), rightColor: playerColor(1), tabLabel: 'REBATIDAS', tabValue: rally });
  drawCenterLine(c, g);
  const ns = Math.max(11, Math.round(g.h * 0.03));
  drawBits(c, names[0] + (side === 0 ? ' (você)' : ''), g.W * 0.14, g.top + ns * 0.4, ns, playerColor(0), 'left');
  drawBits(c, names[1] + (side === 1 ? ' (você)' : ''), g.W * 0.86, g.top + ns * 0.4, ns, playerColor(1), 'right');
  // raquetes
  const ph = PONG_PADDLE_HALF * 2 * g.h;
  const ys: [number, number] = side === 0 ? [myY, otherY] : [otherY, myY];
  c.fillStyle = playerColor(0);
  c.fillRect(g.padX, g.top + ys[0] * g.h - ph / 2, g.padW, ph);
  c.fillStyle = playerColor(1);
  c.fillRect(g.W - g.padX - g.padW, g.top + ys[1] * g.h - ph / 2, g.padW, ph);
  // bola com rastro
  if (view) {
    const s = Math.max(6, PONG_BALL_HALF * 2 * g.h);
    const span = g.right - g.left - s;
    // mesmo mapeamento de altura da raquete: o centro da bola fica onde a conta diz
    const px = (b: { x: number; y: number }) => ({ x: g.left + b.x * span, y: Math.max(g.top, Math.min(g.top + g.h - s, g.top + b.y * g.h - s / 2)) });
    c.fillStyle = NEON.ball;
    for (let i = 3; i >= 1; i--) {
      const q = px(ballAt(view.flight, view.elapsed - i * 22));
      c.globalAlpha = 0.14 * (4 - i);
      c.fillRect(q.x, q.y, s, s);
    }
    c.globalAlpha = 1;
    const q = px(ballAt(view.flight, view.elapsed));
    c.fillRect(q.x, q.y, s, s);
  }
  drawFooter(c, g, `${worth ? '💪 vale Moral' : '😌 só diversão'}  ·  ↑/↓, W/S ou mouse  ·  Esc sai`);
}
