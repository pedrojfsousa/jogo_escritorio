import {
  MORAL_MAX, MORAL_MIN, MORAL_MISSION_DONE, MORAL_MISSION_FAILED, MUDANCINHA_CHANCE, MUDANCINHA_CHANCE_MAPPED, MUDANCINHA_EXTRA,
} from '../shared/constants';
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

/** Cada pessoa entrega no máximo 1 app por dia: o alvo da vibe fica entre 1 e o número de conectados. */
const vibeCap = (s: ServerState) => Math.max(1, connectedCount(s));

/** Alguém conectado ainda não fez o Laboratório hoje (pode entregar mais um app). */
const someoneCanVibe = (s: ServerState) => [...s.players.values()].some((p) => p.connected && s.lab.runs.get(p.id)?.stage !== 'done');

function toMission(s: ServerState, t: MissionTemplate): Mission {
  const target = t.type === 'vibe'
    ? Math.min(vibeCap(s), Math.max(1, Math.round((t.perPlayer ?? 1) * connectedCount(s))))
    : Math.max(2, (t.perPlayer ?? 1) * connectedCount(s));
  return {
    id: `${s.day}-${t.id}`, templateId: t.id, type: t.type, title: t.title, description: t.description,
    target, progress: 0, deadlineMin: t.deadlineMin, status: 'active', mudancinha: false,
  };
}

export function dealMissions(s: ServerState, templates: MissionTemplate[], rng: () => number): void {
  const available = templates.filter((t) => (t.fromDay ?? 1) <= s.day);
  const harvests = available.filter((t) => t.type === 'harvest');
  const chosen: MissionTemplate[] = [];
  const h1 = pick(harvests, rng);
  if (h1) chosen.push(h1);
  const mine = available.filter((t) => (s.day === 1 ? t.type === 'clean' : t.type === 'clean' || t.type === 'clean-harvest'));
  const c = pick(mine, rng);
  if (c) chosen.push(c);
  const v = pick(available.filter((t) => t.type === 'vibe'), rng);
  if (v) chosen.push(v);
  s.missions = chosen.map((t) => toMission(s, t));
}

export function onClean(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'clean' && m.status === 'active') m.progress++;
}

export function onCleanHarvest(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'clean-harvest' && m.status === 'active') m.progress++;
}

export function onVibe(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'vibe' && m.status === 'active') m.progress++;
}

export function onHarvest(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'harvest' && m.status === 'active') m.progress++;
}

export function tickMissions(
  s: ServerState, _dtMs: number, rng: () => number, emit: MissionEmit,
): void {
  for (const m of s.missions) {
    if (m.status !== 'active' || m.progress < m.target) continue;
    if (!m.mudancinha && !(m.type === 'vibe' && (m.target >= vibeCap(s) || !someoneCanVibe(s))) && rng() < (s.process?.mapped ? MUDANCINHA_CHANCE_MAPPED : MUDANCINHA_CHANCE)) {
      m.mudancinha = true;
      m.target = m.type === 'vibe' ? Math.min(vibeCap(s), m.target + 1) : m.target + MUDANCINHA_EXTRA;
      emit({ kind: 'mudancinha', mission: m });
      continue;
    }
    m.status = 'done';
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
