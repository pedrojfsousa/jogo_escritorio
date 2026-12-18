import {
  MORAL_MAX, MORAL_MIN, MORAL_MISSION_DONE, MORAL_MISSION_FAILED, MUDANCINHA_CHANCE, MUDANCINHA_CHANCE_MAPPED,
} from '../shared/constants';
import type { GroupArea, Mission, MissionType } from '../shared/types';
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
export const vibeCap = (s: ServerState) => Math.max(1, connectedCount(s));

/** Alguém conectado ainda não fez o Laboratório hoje (pode entregar mais um app). */
const someoneCanVibe = (s: ServerState) => [...s.players.values()].some((p) => p.connected && s.lab.runs.get(p.id)?.stage !== 'done');

function toMission(s: ServerState, t: MissionTemplate): Mission {
  const target = t.type === 'process' || t.type === 'align'
    ? 1
    : t.type === 'vibe'
    ? Math.min(vibeCap(s), Math.max(1, Math.round((t.perPlayer ?? 1) * connectedCount(s))))
    : Math.max(2, (t.perPlayer ?? 1) * connectedCount(s));
  return {
    id: `${s.day}-${t.id}`, templateId: t.id, type: t.type, title: t.title, description: t.description,
    target, progress: 0, deadlineMin: t.deadlineMin, status: 'active', mudancinha: false,
  };
}

export function dealMissions(s: ServerState, templates: MissionTemplate[], rng: () => number): void {
  const available = templates.filter((t) => (t.fromDay ?? 1) <= s.day);
  const types: Record<GroupArea, MissionType[]> = {
    plantacao: ['harvest'],
    mina: s.day === 1 ? ['clean'] : ['clean', 'clean-harvest'],
    lab: ['vibe'],
    pantano: ['process'],
    reuniao: ['align'],
  };
  const chosen: MissionTemplate[] = [];
  for (const area of s.rules.groupAreas) {
    const t = pick(available.filter((x) => types[area].includes(x.type)), rng);
    if (t) chosen.push(t);
  }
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

/** Há tarefa em grupo deste tipo hoje (o Pântano e a Reunião trocam a Moral própria pela da tarefa). */
export function hasMission(s: ServerState, type: MissionType): boolean {
  return s.missions.some((m) => m.type === type);
}

export function onProcessMapped(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'process' && m.status === 'active') m.progress++;
}

export function onAligned(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'align' && m.status === 'active') m.progress++;
}

/** A reunião terminou sem alinhar: a tarefa da Reunião é perdida na hora. */
export function failAlign(s: ServerState): void {
  for (const m of s.missions) {
    if (m.type === 'align' && m.status === 'active') { m.status = 'failed'; addMoral(s, MORAL_MISSION_FAILED); }
  }
}

export function onHarvest(s: ServerState): void {
  for (const m of s.missions) if (m.type === 'harvest' && m.status === 'active') m.progress++;
}

/** Demanda concluída: entrega +1 e Moral. */
export function finishMission(s: ServerState, m: Mission, emit: MissionEmit): void {
  m.status = 'done';
  s.entregas++;
  addMoral(s, MORAL_MISSION_DONE);
  emit({ kind: 'done', mission: m });
}

export function tickMissions(
  s: ServerState, _dtMs: number, rng: () => number, emit: MissionEmit,
): void {
  for (const m of s.missions) {
    if (m.status !== 'active' || m.negotiating || m.progress < m.target) continue;
    const eligible = !m.mudancinha && m.type !== 'process' && m.type !== 'align' && connectedCount(s) > 0
      && !(m.type === 'vibe' && (m.target >= vibeCap(s) || !someoneCanVibe(s)));
    if (eligible) {
      // Uma convocação por vez: a demanda espera pronta até ela acabar (e a palestra/alinhamento já vencidos passam na frente).
      if (s.summon || (s.summonPlan[0] && s.summonPlan[0].minute <= minuteOfDay(s))) continue;
      // Escopo congelado (carta da loja): a primeira demanda pronta fecha sem rolar mudancinha.
      if (s.scopeFrozen > 0) { s.scopeFrozen--; m.frozen = true; finishMission(s, m, emit); continue; }
      if (rng() < (s.process?.mapped ? MUDANCINHA_CHANCE_MAPPED : MUDANCINHA_CHANCE)) {
        // A meta só muda depois da negociação na Diretoria (ver server/summons.ts).
        m.negotiating = true;
        emit({ kind: 'mudancinha', mission: m });
        continue;
      }
    }
    finishMission(s, m, emit);
  }

  const now = minuteOfDay(s);
  for (const m of s.missions) {
    if (m.status === 'active' && now >= m.deadlineMin) {
      // Pronta que só esperava a vez de uma convocação não pode falhar por isso: fecha.
      if (m.progress >= m.target && !m.negotiating) { finishMission(s, m, emit); continue; }
      m.status = 'failed';
      addMoral(s, MORAL_MISSION_FAILED);
      emit({ kind: 'failed', mission: m });
    }
  }
}
