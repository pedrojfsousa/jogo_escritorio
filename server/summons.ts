import {
  LECTURE_CUT_MS, LECTURE_MAX_TAPS_PER_S, LECTURE_MIN_MS, LECTURE_MS, LECTURE_TAPS_PER_CUT, LECTURE_TAPS_PER_POINT,
  PTS_SUMMON_ARRIVE, PTS_SUMMON_FIRST, PTS_SUMMON_LATE, SUMMON_ALL_CHANCE, SUMMON_CALL_MS, SUMMON_MIN_GAP_MIN,
  SUMMON_WINDOW_MIN, TILE, TOKEN_TAP_COST,
} from '../shared/constants';
import { MAP, isInside } from '../shared/map';
import { minuteOfDay } from './clock';
import type { EventTemplate } from './content';
import type { ServerPlayer, ServerState } from './state';
import { spendTokens } from './tokens';

export interface SummonEmit {
  banner(title: string, text: string): void;
  toast(playerId: string | null, text: string): void;
  points(playerId: string, delta: number): void;
}

const between = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

export function planSummons(s: ServerState, rng: () => number): void {
  const [ini, fim] = SUMMON_WINDOW_MIN;
  if (rng() < 0.5) { s.summonPlan = [between(rng, ini, fim)]; return; }
  const a = between(rng, ini, fim - SUMMON_MIN_GAP_MIN);
  s.summonPlan = [a, between(rng, a + SUMMON_MIN_GAP_MIN, fim)];
}

/** Lugares distintos dentro da sala de reunião. */
function seat(i: number): { x: number; y: number } {
  const r = MAP.meetingRoom;
  const cols = Math.floor(r.w / TILE) - 1;
  return { x: r.x + TILE * (1 + (i % cols)), y: r.y + TILE * (1 + Math.floor(i / cols) % 3) };
}

function sit(s: ServerState, p: ServerPlayer): void {
  const others = [...s.players.values()].filter((o) => o !== p && o.frozen).length;
  Object.assign(p, seat(others), { frozen: true, freeWalk: false, holdingMeeting: false, moving: false, dir: 'up' });
}

function startSummon(s: ServerState, templates: EventTemplate[], rng: () => number, emit: SummonEmit): void {
  const candidates = [...s.players.values()].filter((p) => p.connected);
  if (candidates.length === 0) return;
  let called = candidates;
  if (candidates.length > 1 && rng() >= SUMMON_ALL_CHANCE) {
    const k = rng() < 0.5 ? 2 : 3;
    if (k < candidates.length) {
      const pool = [...candidates];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      called = pool.slice(0, k);
    }
  }
  const t = templates[Math.floor(rng() * templates.length)];
  // Começa numa fala sorteada: a palestra só tem tempo para algumas, assim todas aparecem ao longo da semana.
  const k = Math.floor(rng() * t.texts.length);
  const texts = [...t.texts.slice(k), ...t.texts.slice(0, k)];
  const callText = t.callTexts[Math.floor(rng() * t.callTexts.length)] ?? '';
  for (const p of called) Object.assign(p, { freeWalk: true, locked: false, holdingMeeting: false });
  s.summon = {
    phase: 'calling', calledIds: called.map((p) => p.id), arrivedIds: [], remainingMs: SUMMON_CALL_MS,
    title: t.title, teamTaps: 0, tapsPerCut: LECTURE_TAPS_PER_CUT, taps: {}, callText, texts, lectureElapsedMs: 0,
  };
  emit.banner(`📣 O Diretor convocou: ${called.map((p) => p.name).join(', ')}`, callText);
}

export function tickSummons(
  s: ServerState, dtMs: number, templates: EventTemplate[], rng: () => number, emit: SummonEmit,
): void {
  const sm = s.summon;
  if (!sm) {
    if (s.summonPlan.length > 0 && s.summonPlan[0] <= minuteOfDay(s)) {
      s.summonPlan.shift();
      startSummon(s, templates, rng, emit);
    }
    return;
  }
  const called = sm.calledIds.map((id) => s.players.get(id)).filter((p): p is ServerPlayer => !!p);
  if (sm.phase === 'calling') {
    for (const p of called) {
      if (!p.connected || sm.arrivedIds.includes(p.id)) continue;
      // "O Diretor não quer saber se seu plano acabou": quem zerou no caminho continua andando de graça.
      Object.assign(p, { locked: false, freeWalk: true });
      if (!isInside(MAP.meetingRoom, p.x, p.y)) continue;
      const first = sm.arrivedIds.length === 0;
      sm.arrivedIds.push(p.id);
      sit(s, p);
      emit.points(p.id, PTS_SUMMON_ARRIVE + (first ? PTS_SUMMON_FIRST : 0));
      if (first) p.stats.summonsFirst++;
    }
    sm.remainingMs -= dtMs;
    const pending = called.filter((p) => p.connected && !sm.arrivedIds.includes(p.id));
    if (pending.length > 0 && sm.remainingMs > 0) return;
    for (const p of pending) {
      emit.points(p.id, PTS_SUMMON_LATE);
      p.stats.summonsLate++;
      sit(s, p);
      sm.arrivedIds.push(p.id);
      emit.toast(p.id, `⏰ Atrasado(a) para a reunião: ${PTS_SUMMON_LATE} ⭐`);
    }
    Object.assign(sm, { phase: 'lecture', remainingMs: LECTURE_MS, lectureElapsedMs: 0 });
    return;
  }
  sm.lectureElapsedMs += dtMs;
  sm.remainingMs -= dtMs;
  if (sm.remainingMs > 0) return;
  const summary = called
    .filter((p) => (sm.taps[p.id] ?? 0) > 0)
    .map((p) => `${p.name} ${Math.floor(sm.taps[p.id] / LECTURE_TAPS_PER_POINT)}⭐`)
    .join(' · ');
  cancelSummon(s);
  emit.banner('🎤 Palestra encerrada', summary || 'Ninguém prestou atenção. Como sempre.');
}

export function lectureTap(s: ServerState, playerId: string, emit: SummonEmit): void {
  const sm = s.summon;
  const p = s.players.get(playerId);
  if (!sm || sm.phase !== 'lecture' || !p || !p.connected || p.locked || !sm.arrivedIds.includes(p.id)) return;
  p.tapTimes = p.tapTimes.filter((t) => t > s.activeMs - 1000 && t <= s.activeMs);
  if (p.tapTimes.length >= LECTURE_MAX_TAPS_PER_S) return;
  p.tapTimes.push(s.activeMs);
  if (!spendTokens(p, TOKEN_TAP_COST)) return;
  sm.taps[p.id] = (sm.taps[p.id] ?? 0) + 1;
  p.stats.lectureTaps++;
  if (sm.taps[p.id] % LECTURE_TAPS_PER_POINT === 0) emit.points(p.id, 1);
  sm.teamTaps++;
  if (sm.teamTaps % LECTURE_TAPS_PER_CUT === 0) {
    sm.remainingMs = Math.max(0, Math.max(sm.remainingMs - LECTURE_CUT_MS, LECTURE_MIN_MS - sm.lectureElapsedMs));
  }
}

/** Ajusta quem (re)entra no jogo ao estado da convocação. */
export function onRejoin(s: ServerState, p: ServerPlayer): void {
  const sm = s.summon;
  if (!sm || !sm.calledIds.includes(p.id)) {
    Object.assign(p, { frozen: false, freeWalk: false });
    return;
  }
  if (sm.phase === 'lecture' || sm.arrivedIds.includes(p.id)) {
    p.frozen = false; // não contar o próprio lugar ao escolher assento
    sit(s, p);
    if (!sm.arrivedIds.includes(p.id)) sm.arrivedIds.push(p.id);
    return;
  }
  Object.assign(p, { freeWalk: true, frozen: false, locked: false });
}

export function cancelSummon(s: ServerState): void {
  s.summon = null;
  for (const p of s.players.values()) Object.assign(p, { frozen: false, freeWalk: false });
}
