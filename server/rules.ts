import {
  DAY_MINUTES_DEFAULT, DAY_MINUTES_MAX, DAY_MINUTES_MIN, INDIVIDUAL_TASKS_DEFAULT, INDIVIDUAL_TASKS_MAX,
  SPRINT_DAYS_DEFAULT, SPRINT_DAYS_MAX, SURPRISES_DEFAULT, SURPRISES_MAX,
} from '../shared/constants';
import type { GroupArea, SprintRules } from '../shared/types';

/** Ordem canônica das áreas (também a ordem das missões no quadro). */
export const GROUP_AREAS: GroupArea[] = ['plantacao', 'mina', 'lab', 'pantano', 'reuniao'];

export const DEFAULT_RULES: SprintRules = {
  groupAreas: [...GROUP_AREAS], individualTasks: INDIVIDUAL_TASKS_DEFAULT, days: SPRINT_DAYS_DEFAULT, dayMinutes: DAY_MINUTES_DEFAULT, surprises: SURPRISES_DEFAULT,
};

const int = (v: unknown, lo: number, hi: number, def: number) =>
  (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : def);

/** Regras vindas do cliente: cada valor inválido vira o padrão. */
export function sanitizeRules(input: unknown): SprintRules {
  const o = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const picked = Array.isArray(o.groupAreas) ? GROUP_AREAS.filter((a) => (o.groupAreas as unknown[]).includes(a)) : [];
  return {
    groupAreas: picked.length > 0 ? picked : [...GROUP_AREAS],
    individualTasks: int(o.individualTasks, 0, INDIVIDUAL_TASKS_MAX, INDIVIDUAL_TASKS_DEFAULT),
    days: int(o.days, 1, SPRINT_DAYS_MAX, SPRINT_DAYS_DEFAULT),
    dayMinutes: int(o.dayMinutes, DAY_MINUTES_MIN, DAY_MINUTES_MAX, DAY_MINUTES_DEFAULT),
    surprises: int(o.surprises, 0, SURPRISES_MAX, SURPRISES_DEFAULT),
  };
}
