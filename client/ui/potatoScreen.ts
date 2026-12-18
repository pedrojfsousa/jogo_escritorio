// Batata quente do chamado: tela cheia retrô com a roda; quem está com o chamado passa com E ou ←/→.
// O servidor manda tudo (quem segura, voo, nível das faíscas); a tela só desenha e envia o passe.
import { POTATO_FLY_MS } from '../../shared/constants';
import type { PotatoPublic, Snapshot } from '../../shared/types';
import { myId, onSnapshot, socket } from '../net';
import { uiRoot } from './dom';
import { seatAngle } from './potatoLogic';
import { inRelax } from './relax';
import { NEON, drawBits, drawFooter, drawHeader, playerColor, retroGeom, type RetroGeom } from './retroKit';
import { inputBlocked } from './state';

let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;
let snap: Snapshot | null = null;
let snapAt = 0;
let active = false;

export function initPotatoScreen(): void {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.className = 'pong-screen';
  canvas.hidden = true;
  uiRoot().appendChild(canvas);
  ctx = canvas.getContext('2d')!;
  onSnapshot((s) => { snap = s; snapAt = performance.now(); });
  window.addEventListener('keydown', (e) => {
    if (!active || inputBlocked() || e.repeat) return;
    const m = snap?.relax.potato.match;
    const id = myId();
    if (e.key === 'Escape') { socket.emit('relaxLeave'); return; }
    const dir = e.key === 'e' || e.key === 'E' ? 'next' : e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : null;
    if (!dir) return;
    e.preventDefault();
    if (m && id && m.holder === id && !snap?.paused) socket.emit('potatoPass', dir);
  }, true);
  requestAnimationFrame(frame);
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const id = myId();
  const m = snap?.relax.potato.match;
  const on = !!m && !!id && (snap!.phase === 'lobby' || snap!.phase === 'day') && inRelax(snap, id) === 'potato';
  if (on !== active) {
    active = on;
    canvas.hidden = !on;
    document.body.classList.toggle('potato-on', on);
  }
  if (!active || !m || !id) return;
  if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
    canvas.width = window.innerWidth; canvas.height = window.innerHeight;
  }
  draw(m, id, now);
}

const nameOf = (id: string | null) => (id && snap?.players.find((p) => p.id === id)?.name) || '?';

function seatPos(g: RetroGeom, i: number, n: number, me: number) {
  const cx = g.W / 2, cy = g.top + g.h * 0.5, r = Math.min(g.W * 0.32, g.h * 0.36);
  const a = seatAngle(i, me, n);
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

function draw(m: PotatoPublic, me: string, now: number): void {
  const g = retroGeom(canvas.width, canvas.height);
  const c = ctx;
  const n = m.players.length;
  const tic = Math.floor(now / (m.spark === 2 ? 180 : m.spark === 1 ? 350 : 600)) % 2 === 0;
  drawHeader(c, g, {
    left: m.holder ? nameOf(m.holder).toUpperCase().slice(0, 10) : '...', right: `${n} NA RODA`,
    tabLabel: 'CHAMADO', tabValue: tic ? 'TIC' : 'TAC',
  });
  const unit = Math.max(4, Math.round(Math.min(g.W, g.h) / 70));
  const mi = m.players.indexOf(me);
  const right = mi >= 0 ? m.players[(mi + 1) % n] : null, left = mi >= 0 ? m.players[(mi - 1 + n) % n] : null;
  m.players.forEach((id, i) => {
    const p = seatPos(g, i, n, mi);
    drawPerson(c, p.x, p.y, unit, playerColor(i), id === m.holder);
    const label = nameOf(id) + (id === me ? ' (você)' : '');
    drawBits(c, label, p.x, p.y + unit * 5, Math.max(11, unit * 2.6), playerColor(i), 'center');
    if (m.holder === me && n > 1 && id !== me) {
      const tag = id === right && id === left ? '← →' : id === right ? '→' : id === left ? '←' : '';
      const blocked = n > 2 && id === m.lastFrom;
      if (tag) drawBits(c, blocked ? `${tag} remetente` : tag, p.x, p.y - unit * 9, Math.max(11, unit * 2.4), blocked ? NEON.dim : NEON.white, 'center');
    }
  });
  // o chamado: na mão de quem segura ou voando
  let pos: { x: number; y: number } | null = null;
  if (m.holder) {
    const p = seatPos(g, m.players.indexOf(m.holder), n, mi);
    pos = { x: p.x + unit * 4, y: p.y - unit * 2 };
  } else if (m.flying) {
    const a = seatPos(g, m.players.indexOf(m.flying.from), n, mi), b = seatPos(g, m.players.indexOf(m.flying.to), n, mi);
    const t = Math.min(1, m.flying.progress + (snap?.paused ? 0 : (now - snapAt) / POTATO_FLY_MS));
    pos = { x: a.x + (b.x - a.x) * t + unit * 4, y: a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * unit * 10 - unit * 2 };
  }
  if (pos) drawPhone(c, pos.x, pos.y, unit, m.spark, now);
  const msg = m.holder === me
    ? 'VOCÊ ESTÁ COM O CHAMADO!  E passa  ·  ←/→ escolhe'
    : m.holder ? `${nameOf(m.holder)} está com o chamado` : 'o chamado está no ar…';
  drawBits(c, msg, g.W / 2, g.top + g.h * 0.5 - unit, Math.max(12, unit * 3), m.holder === me && tic ? NEON.ball : NEON.white, 'center');
  drawFooter(c, g, `${m.worth ? '💪 vale Moral' : '😌 só diversão'}  ·  E passa, ←/→ escolhe o lado  ·  Esc sai`);
}

function drawPerson(c: CanvasRenderingContext2D, x: number, y: number, u: number, color: string, holding: boolean): void {
  c.fillStyle = color;
  c.fillRect(x - u * 1.5, y - u * 4, u * 3, u * 3); // cabeça
  c.fillRect(x - u * 2, y - u, u * 4, u * 4); // corpo
  c.fillRect(x - u * 2, y + u * 3, u * 1.5, u); c.fillRect(x + u * 0.5, y + u * 3, u * 1.5, u); // pés
  if (holding) { c.fillStyle = NEON.white; c.fillRect(x - u * 2.5, y - u * 6, u * 5, u * 0.8); }
}

function drawPhone(c: CanvasRenderingContext2D, x: number, y: number, u: number, spark: 0 | 1 | 2, now: number): void {
  const shake = spark === 2 ? Math.sin(now / 30) * u * 0.6 : 0;
  x += shake;
  c.fillStyle = NEON.ball;
  c.fillRect(x - u * 2, y - u, u * 4, u * 2.4);
  c.fillRect(x - u * 2.6, y - u * 1.8, u * 1.4, u); c.fillRect(x + u * 1.2, y - u * 1.8, u * 1.4, u); // fone
  c.fillStyle = NEON.bg;
  c.fillRect(x - u * 0.6, y - u * 0.2, u * 1.2, u * 1.2);
  // pavio com faíscas: mais e mais rápidas perto do fim
  c.fillStyle = '#ffd23d';
  c.fillRect(x + u * 2, y - u * 2.6, u * 0.6, u * 1.2);
  const count = 2 + spark * 3, speed = 140 - spark * 45;
  for (let i = 0; i < count; i++) {
    const a = (now / speed + i * 2.1) % (Math.PI * 2), d = u * (1 + ((now / speed + i) % 2));
    c.fillStyle = i % 2 ? '#ffd23d' : '#ff8a3d';
    c.fillRect(Math.round(x + u * 2.3 + Math.cos(a) * d), Math.round(y - u * 3 + Math.sin(a) * d), u * 0.6, u * 0.6);
  }
}
