import {
  MEETING_HOLD_MS, MORAL_MAX, MORAL_MIN, MORAL_MISSION_DONE, MORAL_MISSION_FAILED, MUDANCINHA_CHANCE, MUDANCINHA_CHANCE_MAPPED, MUDANCINHA_EXTRA,
} from '../shared/constants';
import { MAP, isInside } from '../shared/map';
import type { Mission } from '../shared/types';
import { minuteOfDay } from './clock';
import type { MissionTemplate } from './content';
import { connectedCount } from './room';
import type { ServerState } from './state';

export type MissionEmit = (e: { kind: 'done' | 'failed' | 'mudancinha'; mission: Mission }) => void;

export function addMoral(s: ServerState, delta: number): void {
  s.moral = Math.max(MORAL_MIN, Math.min(MORAL_MAX, s.moral + delta));
}

const pick = <T>(arr: T[], rng: () => number): T | undefined => arr[Math.floor(rng() * arr.length)];

function toMission(s: ServerState, t: MissionTemplate): Mission {
  const target = t.type === 'meeting' ? 1 : Math.max(2, (t.perPlayer ?? 1) * connectedCount(s));
  return {
    id: `${s.day}-${t.id}`, templateId: t.id, type: t.type, title: t.title, description: t.description,
    target, progress: 0, deadlineMin: t.deadlineMin, status: 'active', mudancinha: false,
  };
}

export function dealMissions(s: ServerState, templates: MissionTemplate[], rng: () => number): void {
  const available = templates.filter((t) => (t.fromDay ?? 1) <= s.day);
  const harvests = available.filter((t) => t.type === 'harvest');
  const meetings = available.filter((t) => t.type === 'meeting');
  const chosen: MissionTemplate[] = [];
  const h1 = pick(harvests, rng);
  if (h1) chosen.push(h1);
  const m = pick(meetings, rng);
  if (m) chosen.push(m);
  const mine = available.filter((t) => (s.day === 1 ? t.type === 'clean' : t.type === 'clean' || t.type === 'clean-harvest'));
  const c = pick(mine, rng);
  if (c) chosen.push(c);
  s.missions = chosen.map((t) => toMission(s, t));
  s.meetingHeldMs = 0;
}

export function onClean(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'clean' && m.status === 'active') m.progress++;
}

export function onCleanHarvest(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'clean-harvest' && m.status === 'active') m.progress++;
}

export function onHarvest(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'harvest' && m.status === 'active') m.progress++;
}

export function setMeetingHold(s: ServerState, playerId: string, holding: boolean): void {
  const p = s.players.get(playerId);
  if (p && p.connected) p.holdingMeeting = holding && !p.frozen;
}

function presentIds(s: ServerState): string[] {
  return [...s.players.values()]
    .filter((p) => p.connected && p.holdingMeeting && isInside(MAP.meetingRoom, p.x, p.y))
    .map((p) => p.id);
}

export function meetingStatus(s: ServerState): { present: number; required: number; heldMs: number } {
  return { present: presentIds(s).length, required: Math.min(3, connectedCount(s)), heldMs: s.meetingHeldMs };
}

export function tickMissions(
  s: ServerState, dtMs: number, rng: () => number, emit: MissionEmit, onMeetingDone?: (presentIds: string[]) => void,
): void {
  let present: string[] = [];
  const meeting = s.missions.find((m) => m.type === 'meeting' && m.status === 'active');
  if (meeting) {
    const ids = presentIds(s);
    const required = Math.min(3, connectedCount(s));
    s.meetingHeldMs = required > 0 && ids.length >= required ? s.meetingHeldMs + dtMs : 0;
    if (s.meetingHeldMs >= MEETING_HOLD_MS) {
      meeting.progress = 1;
      s.meetingHeldMs = 0;
      ids.forEach((id) => s.players.get(id)!.stats.meetings++);
      present = ids;
    }
  } else {
    s.meetingHeldMs = 0;
  }

  for (const m of s.missions) {
    if (m.status !== 'active' || m.progress < m.target) continue;
    if (!m.mudancinha && rng() < (s.process?.mapped ? MUDANCINHA_CHANCE_MAPPED : MUDANCINHA_CHANCE)) {
      m.mudancinha = true;
      if (m.type !== 'meeting') m.target += MUDANCINHA_EXTRA;
      else m.progress = 0;
      emit({ kind: 'mudancinha', mission: m });
      continue;
    }
    m.status = 'done';
    if (m.type === 'meeting' && present.length) onMeetingDone?.(present);
    s.entregas++;
    addMoral(s, MORAL_MISSION_DONE);
    emit({ kind: 'done', mission: m });
  }

  const now = minuteOfDay(s);
  for (const m of s.missions) {
    if (m.status === 'active' && now >= m.deadlineMin) {
      m.status = 'failed';
      addMoral(s, MORAL_MISSION_FAILED);
      emit({ kind: 'failed', mission: m });
    }
  }
}
