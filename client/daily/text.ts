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
  if (r.surprises > 0) lines.push(`🎲 Até ${plural(r.surprises, 'surpresa', 'surpresas')} por dia no escritório: o personagem de alguém sai voando, desmaia ou instala atualização. Só diversão (e um bônus ou outro). O host liga e desliga no Menu do host.`);
  lines.push(
    `📣 Palestra do Diretor: chegar a tempo dá ⭐. Todo mundo a tempo: +${MORAL_LECTURE_ON_TIME} de Moral; cada atrasado: −${Math.abs(MORAL_LECTURE_LATE)}.`,
    '🏆 Depois da última daily: pódio e prêmios pelo ranking de ⭐.',
  );
  return lines;
}

export function taskLabel(t: IndividualTask): string {
  const what = t.type === 'harvest'
    ? `📊 Entregar ${plural(t.target, 'dashboard', 'dashboards')}`
    : t.type === 'clean' ? `💎 Acertar ${t.target} na Mina`
    : t.type === 'lake' ? '🧑‍💼 Arrancar uma previsão do Head de Dados' : `💻 Entregar ${t.target} app no Laboratório`;
  return `${what} (${Math.min(t.progress, t.target)}/${t.target})`;
}

/** "Como funciona" na Daily: sempre no dia 1, e na primeira Daily de quem entrou depois. */
export function showHowItWorks(o: { firstDay: boolean; seen: boolean }): boolean {
  return o.firstDay || !o.seen;
}

/** Para quem ainda não clicou em "Bora". */
export const LATE_ME = [
  'Você está atrasado, a demanda não vai se entregar sozinha...',
  'Acordou tarde para a daily?',
  'A câmera pode ficar desligada, mas o botão precisa ser clicado.',
  'Clica logo: o café esfriou e o backlog não.',
  'Todo mundo já está pronto, menos você. Estrela do dia!',
];
/** Ninguém clicou ainda. */
export const LATE_ALL = [
  'Sala cheia, botões vazios.',
  'Todo mundo esperando todo mundo: a sinergia que a diretoria pediu.',
  'Silêncio constrangedor de segunda-feira... alguém clica em Bora?',
  'Ninguém clicou? A daily é um retrato fiel do time.',
];
/** Para quem já clicou e espera os outros; {n} vira os nomes de quem falta. */
const LATE_OTHERS = [
  '{n}, não tô te ouvindo! Pode entrar e sair da sala?',
  '{n}: o microfone está mutado?',
  '{n} disse que "já está entrando" há cinco minutos.',
  'Alguém liga para {n}? A internet travou de novo.',
  '{n}, pode repetir? Sua internet travou.',
];

const GRACE_MS = 8_000;
const ROTATE_MS = 7_000;

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

/**
 * Piada de quem está atrasando a Daily. Estável dentro de uma janela de 7 s e igual para todos na
 * mesma situação (semente = dia + janela), mas varia de uma janela para outra.
 */
export function pickLateJoke(o: { day: number; elapsedMs: number; iReady: boolean; missing: string[]; total: number }): string | null {
  if (o.elapsedMs < GRACE_MS || o.missing.length === 0) return null;
  const win = Math.floor((o.elapsedMs - GRACE_MS) / ROTATE_MS);
  const seed = (o.day * 31 + win * 17 + o.missing.length * 7) >>> 0;
  const pick = <T,>(a: T[]) => a[seed % a.length];
  if (!o.iReady) return pick(o.missing.length >= o.total ? LATE_ME.concat(LATE_ALL) : LATE_ME);
  return pick(LATE_OTHERS).replace('{n}', joinNames(o.missing));
}
