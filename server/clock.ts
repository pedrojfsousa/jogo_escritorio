import { DAILY_MS, DAY_END_MIN, DAY_REAL_MS, DAY_START_MIN, DAYS, MORAL_START } from '../shared/constants';
import { MAP } from '../shared/map';
import { emptyStats, freshPlayerScore, initialPlots, type ServerState, initialBlocks } from './state';

export interface ClockHooks {
  onDayEnd(s: ServerState): void;
  onDailyEnd(s: ServerState): void;
  onCeremony(s: ServerState): void;
}

export function minuteOfDay(s: ServerState): number {
  const frac = Math.min(1, s.dayElapsedMs / DAY_REAL_MS);
  return DAY_START_MIN + Math.floor(frac * (DAY_END_MIN - DAY_START_MIN));
}

export function startSession(s: ServerState): void {
  s.phase = 'day';
  s.day = 1;
  s.dayElapsedMs = 0;
}

function endDay(s: ServerState, h: ClockHooks): void {
  s.dayElapsedMs = DAY_REAL_MS;
  h.onDayEnd(s);
  s.phase = 'daily';
  s.dailyRemainingMs = DAILY_MS;
}

function endDaily(s: ServerState, h: ClockHooks): void {
  s.dailyRemainingMs = 0;
  if (s.day >= DAYS) {
    s.phase = 'ceremony';
    h.onCeremony(s);
    return;
  }
  s.day += 1;
  s.dayElapsedMs = 0;
  s.phase = 'day';
  h.onDailyEnd(s);
}

export function advanceClock(s: ServerState, dtMs: number, h: ClockHooks): void {
  if (s.paused || s.autoPaused) return;
  if (s.phase === 'day') {
    s.dayElapsedMs += dtMs;
    if (s.dayElapsedMs >= DAY_REAL_MS) endDay(s, h);
  } else if (s.phase === 'daily') {
    s.dailyRemainingMs -= dtMs;
    if (s.dailyRemainingMs <= 0) endDaily(s, h);
  }
}

export function skipDay(s: ServerState, h: ClockHooks): void {
  if (s.phase === 'day') endDay(s, h);
  else if (s.phase === 'daily') endDaily(s, h);
}

export function resetToLobby(s: ServerState): void {
  for (const [id, p] of s.players) {
    if (!p.connected) { s.players.delete(id); continue; }
    Object.assign(p, {
      x: MAP.spawn.x, y: MAP.spawn.y, dir: 'down', moving: false, isHost: false, frozen: false,
      inventory: [], stats: emptyStats(), emotesToday: 0, holdingMeeting: false, ...freshPlayerScore(),
    });
  }
  Object.assign(s, {
    phase: 'lobby', paused: false, autoPaused: false, day: 0, dayElapsedMs: 0, dailyRemainingMs: 0,
    plots: initialPlots(), missions: [], entregas: 0, moral: MORAL_START, summon: null, meetingHeldMs: 0,
    summonPlan: [], daily: null, ceremony: null, harvestsToday: 0, activeMs: 0, blocks: initialBlocks(), cleaning: null,
    process: null, usedProcesses: [],
  });
}
