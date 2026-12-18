import { DAILY_MS, DAY_END_MIN, DAY_START_MIN, MORAL_START } from '../shared/constants';
import type { SprintRules } from '../shared/types';
import { DEFAULT_RULES } from './rules';
import { MAP } from '../shared/map';
import { emptyLab, emptyMishap, emptyRelax, emptyStats, freshPlayerScore, initialPlots, type ServerState, initialBlocks } from './state';

export interface ClockHooks {
  /** Fim do expediente (antes da próxima Daily ou da cerimônia). */
  onDayEnd(s: ServerState): void;
  /** Começo da Daily do dia seguinte (dia já avançado). */
  onDailyStart(s: ServerState): void;
  /** Fim da Daily: começa o expediente. */
  onDayStart(s: ServerState): void;
  onCeremony(s: ServerState): void;
}

/** Duração real de um dia, pelas regras da sprint. */
export const dayMs = (s: ServerState) => s.rules.dayMinutes * 60_000;

export function minuteOfDay(s: ServerState): number {
  const frac = Math.min(1, s.dayElapsedMs / dayMs(s));
  return DAY_START_MIN + Math.floor(frac * (DAY_END_MIN - DAY_START_MIN));
}

/** Começa a sprint pela Daily do dia 1. */
export function startSession(s: ServerState, rules: SprintRules = DEFAULT_RULES): void {
  s.rules = { ...rules, groupAreas: [...rules.groupAreas] };
  s.phase = 'daily';
  s.day = 1;
  s.dayElapsedMs = 0;
  s.dailyRemainingMs = DAILY_MS;
  s.dailyReady = [];
}

function endDay(s: ServerState, h: ClockHooks): void {
  s.dayElapsedMs = dayMs(s);
  h.onDayEnd(s);
  if (s.day >= s.rules.days) {
    s.phase = 'ceremony';
    h.onCeremony(s);
    return;
  }
  s.day += 1;
  s.dayElapsedMs = 0;
  s.phase = 'daily';
  s.dailyRemainingMs = DAILY_MS;
  s.dailyReady = [];
  h.onDailyStart(s);
}

/** Fim da Daily (tempo, todos prontos ou host): começa o expediente. */
export function endDailyNow(s: ServerState, h: ClockHooks): void {
  if (s.phase !== 'daily') return;
  s.dailyRemainingMs = 0;
  s.phase = 'day';
  h.onDayStart(s);
}

export function advanceClock(s: ServerState, dtMs: number, h: ClockHooks): void {
  if (s.paused || s.autoPaused) return;
  if (s.phase === 'day') {
    s.dayElapsedMs += dtMs;
    if (s.dayElapsedMs >= dayMs(s)) endDay(s, h);
  } else if (s.phase === 'daily') {
    s.dailyRemainingMs -= dtMs;
    if (s.dailyRemainingMs <= 0) endDailyNow(s, h);
  }
}

export function skipDay(s: ServerState, h: ClockHooks): void {
  if (s.phase === 'day') endDay(s, h);
  else if (s.phase === 'daily') endDailyNow(s, h);
}

export function resetToLobby(s: ServerState): void {
  for (const [id, p] of s.players) {
    if (!p.connected) { s.players.delete(id); continue; }
    Object.assign(p, {
      x: MAP.spawn.x, y: MAP.spawn.y, dir: 'down', moving: false, isHost: false, frozen: false,
      inventory: [], stats: emptyStats(), emotesToday: 0, ...freshPlayerScore(),
    });
  }
  Object.assign(s, {
    phase: 'lobby', paused: false, autoPaused: false, day: 0, dayElapsedMs: 0, dailyRemainingMs: 0,
    plots: initialPlots(), missions: [], entregas: 0, moral: MORAL_START, summon: null, scopeFrozen: 0, relax: emptyRelax(),
    summonPlan: [], daily: null, ceremony: null, harvestsToday: 0, activeMs: 0, blocks: initialBlocks(), cleaning: null,
    process: null, usedProcesses: [], lab: emptyLab(), dailyReady: [], moralAtDayStart: MORAL_START, tasks: new Map(), lake: new Map(), mishap: emptyMishap(),
    rules: { ...DEFAULT_RULES, groupAreas: [...DEFAULT_RULES.groupAreas] },
  });
}
