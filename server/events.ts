import { EVENT_FREEZE_MS, EVENT_WINDOW_MIN, TILE } from '../shared/constants';
import { MAP } from '../shared/map';
import { minuteOfDay } from './clock';
import type { EventTemplate } from './content';
import type { ServerPlayer, ServerState } from './state';

export function planDayEvent(s: ServerState, rng: () => number): void {
  const [a, b] = EVENT_WINDOW_MIN;
  s.eventPlan = { atMin: a + Math.floor(rng() * (b - a)) };
}

/** Lugares distintos dentro da sala de reunião (fileira central). */
function seat(i: number): { x: number; y: number } {
  const r = MAP.meetingRoom;
  const cols = Math.floor(r.w / TILE) - 1;
  return { x: r.x + TILE * (1 + (i % cols)), y: r.y + TILE * (2 + Math.floor(i / cols)) };
}

export function placeInMeeting(s: ServerState, p: ServerPlayer): void {
  const others = [...s.players.values()].filter((o) => o !== p && o.frozen).length;
  Object.assign(p, seat(others), { frozen: true, holdingMeeting: false, moving: false, dir: 'up' });
}

export function tickEvents(
  s: ServerState, dtMs: number, templates: EventTemplate[], rng: () => number,
  emitBanner: (title: string, text: string) => void,
): void {
  if (s.event) {
    s.event.remainingMs -= dtMs;
    if (s.event.remainingMs <= 0) {
      s.event = null;
      for (const p of s.players.values()) p.frozen = false;
    }
    return;
  }
  if (!s.eventPlan || minuteOfDay(s) < s.eventPlan.atMin) return;
  s.eventPlan = null;
  const t = templates[Math.floor(rng() * templates.length)];
  // Começa numa fala sorteada: o evento só tem tempo para algumas, assim todas aparecem ao longo da semana.
  const k = Math.floor(rng() * t.texts.length);
  const texts = [...t.texts.slice(k), ...t.texts.slice(0, k)];
  s.event = { kind: 'email-meeting', title: t.title, texts, remainingMs: EVENT_FREEZE_MS };
  [...s.players.values()].filter((p) => p.connected).forEach((p, i) => {
    Object.assign(p, seat(i), { frozen: true, holdingMeeting: false, moving: false, dir: 'up' });
  });
  emitBanner(t.title, texts[0] ?? '');
}
