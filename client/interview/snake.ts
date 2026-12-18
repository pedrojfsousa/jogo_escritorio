import { INTERVIEW_GOAL, INTERVIEW_GRID_H, INTERVIEW_GRID_W } from '../../shared/constants';

/** Cobrinha da entrevista: lógica pura (sem DOM), um passo por vez. */
export type Dir4 = 'up' | 'down' | 'left' | 'right';
export interface Cell { x: number; y: number }
export interface Balloon extends Cell { kind: 'useful' | 'fluff'; phrase?: string }
export interface SnakeState {
  body: Cell[];
  /** Direção do último passo. */
  dir: Dir4;
  /** Direção do próximo passo. */
  nextDir: Dir4;
  balloons: Balloon[];
  score: number;
  won: boolean;
  /** Frase da enrolação comida neste passo (null se nenhuma). */
  lastPhrase: string | null;
  phrases: string[];
}

const DELTA: Record<Dir4, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir4, Dir4> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const wrap = (v: number, n: number) => ((v % n) + n) % n;

function freeCell(st: SnakeState, rng: () => number): Cell {
  const free: Cell[] = [];
  for (let y = 0; y < INTERVIEW_GRID_H; y++) {
    for (let x = 0; x < INTERVIEW_GRID_W; x++) {
      const c = { x, y };
      if (!st.body.some((b) => same(b, c)) && !st.balloons.some((b) => same(b, c))) free.push(c);
    }
  }
  return free[Math.min(free.length - 1, Math.floor(rng() * free.length))] ?? { x: 0, y: 0 };
}

function spawn(st: SnakeState, kind: Balloon['kind'], rng: () => number): void {
  const c = freeCell(st, rng);
  const phrase = kind === 'fluff' ? st.phrases[Math.floor(rng() * st.phrases.length) % Math.max(1, st.phrases.length)] : undefined;
  st.balloons.push(kind === 'fluff' ? { ...c, kind, phrase } : { ...c, kind });
}

export function createSnake(phrases: string[], rng: () => number): SnakeState {
  const cx = Math.floor(INTERVIEW_GRID_W / 2);
  const cy = Math.floor(INTERVIEW_GRID_H / 2);
  const st: SnakeState = {
    body: [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }],
    dir: 'right', nextDir: 'right', balloons: [], score: 0, won: false, lastPhrase: null, phrases,
  };
  spawn(st, 'useful', rng);
  spawn(st, 'fluff', rng);
  spawn(st, 'fluff', rng);
  return st;
}

/** Muda a direção do próximo passo; voltar sobre si mesma é ignorado. */
export function turn(st: SnakeState, d: Dir4): void {
  if (d !== OPPOSITE[st.dir]) st.nextDir = d;
}

export function step(st: SnakeState, rng: () => number): void {
  if (st.won) return;
  st.dir = st.nextDir;
  st.lastPhrase = null;
  const d = DELTA[st.dir];
  const head = { x: wrap(st.body[0].x + d.x, INTERVIEW_GRID_W), y: wrap(st.body[0].y + d.y, INTERVIEW_GRID_H) };
  const hitIdx = st.balloons.findIndex((b) => same(b, head));
  const hit = hitIdx >= 0 ? st.balloons[hitIdx] : null;
  const grows = hit?.kind === 'useful';
  // O rabo anda junto quando não cresce, então encostar nele não conta como batida.
  const rest = grows ? st.body : st.body.slice(0, -1);
  if (rest.some((c) => same(c, head))) st.score = Math.max(0, st.score - 1);
  st.body = [head, ...rest];
  if (hit) {
    st.balloons.splice(hitIdx, 1);
    if (hit.kind === 'useful') st.score++;
    else { st.score = Math.max(0, st.score - 1); st.lastPhrase = hit.phrase ?? null; }
    spawn(st, hit.kind, rng);
  }
  if (st.score >= INTERVIEW_GOAL) st.won = true;
}
