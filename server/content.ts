import fs from 'node:fs';
import path from 'node:path';
import type { Stats } from './state';

export interface MissionTemplate {
  id: string; type: 'harvest' | 'meeting'; title: string; description: string;
  perPlayer?: number; deadlineMin: number; mudancinhaText: string; fromDay?: number;
}
export interface EventTemplate { kind: 'email-meeting'; title: string; texts: string[] }
export interface AwardTemplate { id: string; title: string; description: string; stat: keyof Stats }
export interface FallbackAward { title: string; description: string }

export interface Content {
  missions: MissionTemplate[];
  events: EventTemplate[];
  headlines: string[];
  dashboards: string[];
  awards: AwardTemplate[];
  fallbackAwards: FallbackAward[];
}

function read<T>(dir: string, file: string): T {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) throw new Error(`Arquivo de conteúdo faltando: ${file}`);
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
  } catch (e) {
    throw new Error(`Arquivo de conteúdo inválido: ${file} (${(e as Error).message})`);
  }
}

function nonEmpty<T>(arr: T[] | undefined, file: string): T[] {
  if (!Array.isArray(arr) || arr.length === 0) throw new Error(`Arquivo de conteúdo vazio: ${file}`);
  return arr;
}

export function loadContent(dir = 'content'): Content {
  const awards = read<{ awards: AwardTemplate[]; fallback: FallbackAward[] }>(dir, 'awards.json');
  return {
    missions: nonEmpty(read<MissionTemplate[]>(dir, 'missions.json'), 'missions.json'),
    events: nonEmpty(read<EventTemplate[]>(dir, 'events.json'), 'events.json'),
    headlines: nonEmpty(read<string[]>(dir, 'headlines.json'), 'headlines.json'),
    dashboards: nonEmpty(read<string[]>(dir, 'dashboards.json'), 'dashboards.json'),
    awards: nonEmpty(awards.awards, 'awards.json'),
    fallbackAwards: nonEmpty(awards.fallback, 'awards.json'),
  };
}
