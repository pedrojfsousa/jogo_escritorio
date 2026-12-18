// Corrida "Deploy na Sexta" do Laboratório: lógica pura (sem DOM), testada em tests/client/race.test.ts.
import { LAB_BUG_PENALTY_MS } from '../../shared/constants';

export type Lane = 0 | 1 | 2;
/** y de 0 (topo da pista) a 1 (fim). */
export interface Thing { lane: Lane; y: number; kind: 'bug' | 'box' }
export interface RaceState {
  lane: Lane; things: Thing[]; elapsedMs: number; timeLeftMs: number; blinkMs: number;
  /** pista por segundo */
  speed: number;
  /** tempo até a próxima linha */
  spawnMs: number;
  over: boolean;
}

/** Altura do carrinho na pista e distância que conta como batida. */
export const CAR_Y = 0.86;
const HIT = 0.07;
const SPEED_START = 0.45, SPEED_GAIN_PER_S = 0.015, SPEED_MAX = 1.1;
const SPAWN_START_MS = 900, SPAWN_MIN_MS = 520;
const BLINK_MS = 1000;
const BOX_CHANCE = 0.32;

export function createRace(timeMs: number): RaceState {
  return { lane: 1, things: [], elapsedMs: 0, timeLeftMs: timeMs, blinkMs: 0, speed: SPEED_START, spawnMs: 400, over: false };
}

export function steer(st: RaceState, d: -1 | 1): void {
  if (st.over) return;
  st.lane = Math.max(0, Math.min(2, st.lane + d)) as Lane;
}

export function addTime(st: RaceState, ms: number): void {
  st.timeLeftMs += ms;
}

/** Uma linha nova: 1 ou 2 coisas em faixas diferentes, sempre com uma faixa livre. */
export function spawnRow(rng: () => number): Thing[] {
  const lanes: Lane[] = [0, 1, 2];
  const free = Math.floor(rng() * 3);
  const used = lanes.filter((l) => l !== free);
  const n = rng() < 0.45 ? 2 : 1;
  const chosen = n === 2 ? used : [used[Math.floor(rng() * 2)]];
  return chosen.map((lane) => ({ lane, y: -0.05, kind: rng() < BOX_CHANCE ? 'box' : 'bug' }));
}

export function stepRace(st: RaceState, dtMs: number, rng: () => number): { hitBug: boolean; gotBox: boolean } {
  const out = { hitBug: false, gotBox: false };
  if (st.over) return out;
  st.elapsedMs += dtMs;
  st.timeLeftMs -= dtMs;
  st.blinkMs = Math.max(0, st.blinkMs - dtMs);
  st.speed = Math.min(SPEED_MAX, SPEED_START + (st.elapsedMs / 1000) * SPEED_GAIN_PER_S);
  const dy = (st.speed * dtMs) / 1000;
  const keep: Thing[] = [];
  for (const t of st.things) {
    t.y += dy;
    const touching = t.lane === st.lane && Math.abs(t.y - CAR_Y) < HIT;
    if (touching && t.kind === 'box') { out.gotBox = true; continue; }
    if (touching && t.kind === 'bug' && st.blinkMs <= 0) {
      out.hitBug = true;
      st.timeLeftMs -= LAB_BUG_PENALTY_MS;
      st.blinkMs = BLINK_MS;
      continue;
    }
    if (t.y <= 1.1) keep.push(t);
  }
  st.things = keep;
  st.spawnMs -= dtMs;
  if (st.spawnMs <= 0) {
    st.things.push(...spawnRow(rng));
    st.spawnMs = Math.max(SPAWN_MIN_MS, SPAWN_START_MS - st.elapsedMs / 60);
  }
  if (st.timeLeftMs <= 0) { st.timeLeftMs = 0; st.over = true; }
  return out;
}
