import { MORAL_LECTURE_LATE, MORAL_LECTURE_ON_TIME, MORAL_MISSION_DONE, MORAL_TASK_DONE, MORAL_TASK_FAILED, PTS_TASK_DONE, WEEKDAYS } from '../../shared/constants';
import type { GroupArea, IndividualTask, SprintRules } from '../../shared/types';

const AREAS: Record<GroupArea, string> = {
  plantacao: '📊 Plantação', mina: '💎 Mina', lab: '💻 Laboratório', pantano: '📝 Pântano', reuniao: '🧩 Reunião',
};
export const areaLabel = (a: GroupArea) => AREAS[a];
export const ALL_AREAS = Object.keys(AREAS) as GroupArea[];

/** Nome do dia da semana; recomeça depois de sexta. */
export const weekday = (day: number) => WEEKDAYS[(((day - 1) % WEEKDAYS.length) + WEEKDAYS.length) % WEEKDAYS.length];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Explicação da partida com as regras escolhidas no lobby (Daily do dia 1 e Ajuda). */
export function howItWorks(r: SprintRules): string[] {
  const lines = [
    `🏃 Sprint de ${plural(r.days, 'daily', 'dailies')}. Cada dia dura ${r.dayMinutes} min de verdade (9h às 18h no jogo).`,
    '☕ Todo dia começa aqui na Daily: o time vê as tarefas do dia e clica "Bora!".',
    `👥 Tarefas do time (todo mundo vê): ${r.groupAreas.map(areaLabel).join(', ')}. Cumprida: +${MORAL_MISSION_DONE} de Moral. Perdida: −${MORAL_MISSION_DONE}.`,
  ];
  if (r.individualTasks > 0) {
    lines.push(`🤫 Cada pessoa recebe ${plural(r.individualTasks, 'tarefa individual secreta', 'tarefas individuais secretas')}: só você vê as suas. Cumprida: +${MORAL_TASK_DONE} de Moral e +${PTS_TASK_DONE} ⭐. Esquecida: −${Math.abs(MORAL_TASK_FAILED)} de Moral.`);
  }
  lines.push(
    `📣 Palestra do Diretor: chegar a tempo dá ⭐. Todo mundo a tempo: +${MORAL_LECTURE_ON_TIME} de Moral; cada atrasado: −${Math.abs(MORAL_LECTURE_LATE)}.`,
    '🏆 Depois da última daily: pódio e prêmios pelo ranking de ⭐.',
  );
  return lines;
}

export function taskLabel(t: IndividualTask): string {
  const what = t.type === 'harvest'
    ? `📊 Entregar ${plural(t.target, 'dashboard', 'dashboards')}`
    : t.type === 'clean' ? `💎 Acertar ${t.target} na Mina` : `💻 Entregar ${t.target} app no Laboratório`;
  return `${what} (${Math.min(t.progress, t.target)}/${t.target})`;
}

/** "Como funciona" na Daily: sempre no dia 1, e na primeira Daily de quem entrou depois. */
export function showHowItWorks(o: { firstDay: boolean; seen: boolean }): boolean {
  return o.firstDay || !o.seen;
}
