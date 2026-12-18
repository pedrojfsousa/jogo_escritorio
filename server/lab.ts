import {
  INTERACT_RADIUS, LAB_BOX_GAP_MS, LAB_BOX_POINTS, LAB_BOX_TIME_MS, LAB_BOX_TOKENS, LAB_BOX_WEIGHTS, LAB_MAX_BOXES,
  LAB_MAX_SENDS, LAB_RACE_GRACE_MS, LAB_RACE_MS, LAB_SLOTS, LAB_TIME_BOX_MAX,
} from '../shared/constants';
import { MAP } from '../shared/map';
import type { LabAction, LabBox, LabColor, LabPublic } from '../shared/types';
import type { PromptReplies, Prompts } from './content';
import { onVibe } from './missions';
import { emptyLab, type LabRun, type ServerState } from './state';

export const LAB_BUSY = 'Terminal ocupado, pegue outro';
export const LAB_ALREADY = 'Você já vibecodou hoje. Volte amanhã.';

const pick = <T>(arr: T[], rng: () => number): T => arr[Math.floor(rng() * arr.length)];
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isSlot = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < LAB_SLOTS;
const terminalOf = (s: ServerState, playerId: string) => s.lab.terminals.indexOf(playerId);
/** Cartas que a pessoa enxerga: na corrida só as reveladas; depois, também as verdadeiras (corrompidas). */
const visible = (r: LabRun) => r.cards.filter((c) => c.revealed || (r.stage !== 'race' && c.order >= 0));

export type LabOpen =
  | { kind: 'race'; timeMs: number }
  | { kind: 'build' }
  | { kind: 'noTokens' }
  | { kind: 'fail'; message: string };

/** E num terminal. canPay: a pessoa tem tokens para a corrida (só importa quando o desafio do dia ainda não começou). */
export function openTerminal(
  s: ServerState, playerId: string, terminal: number, prompts: Prompts, rng: () => number, canPay: boolean,
): LabOpen {
  const p = s.players.get(playerId);
  const spot = Number.isInteger(terminal) ? MAP.labTerminals[terminal] : undefined;
  if (!p || !spot || p.frozen) return { kind: 'fail', message: '' };
  if (Math.hypot(p.x - spot.x, p.y - spot.y) > INTERACT_RADIUS) return { kind: 'fail', message: 'Chegue mais perto' };
  const holder = s.lab.terminals[terminal];
  if (holder && holder !== playerId) return { kind: 'fail', message: LAB_BUSY };
  const mine = terminalOf(s, playerId);
  if (mine >= 0 && mine !== terminal) return { kind: 'fail', message: '' };
  const run = s.lab.runs.get(playerId);
  if (run?.stage === 'done') return { kind: 'fail', message: LAB_ALREADY };
  if (run) {
    if (run.stage === 'race') return { kind: 'fail', message: '' };
    s.lab.terminals[terminal] = playerId;
    return { kind: 'build' };
  }
  if (!canPay) return { kind: 'noTokens' };
  // Preferência: inédito para a pessoa e para o dia → inédito para a pessoa → inédito no dia → qualquer um.
  const had = s.lab.history[playerId] ?? [];
  const all = prompts.requests;
  const newToMe = all.filter((r) => !had.includes(r.id));
  const pools = [newToMe.filter((r) => !s.lab.usedToday.includes(r.id)), newToMe, all.filter((r) => !s.lab.usedToday.includes(r.id)), all];
  const req = pick(pools.find((p) => p.length > 0)!, rng);
  s.lab.usedToday.push(req.id);
  s.lab.history[playerId] = [...had, req.id];
  // ids embaralhados: o id de uma carta não denuncia a posição dela.
  const texts = shuffle([...req.phrases.map((text, order) => ({ text, order })), ...req.fakes.map((text) => ({ text, order: -1 }))], rng);
  const cards = texts.map((c, id) => ({ id, text: c.text, order: c.order, revealed: false }));
  s.lab.runs.set(playerId, {
    requestId: req.id, title: req.title, cards, revealQueue: shuffle(cards.map((c) => c.id), rng), stage: 'race',
    race: { elapsedMs: 0, deadlineMs: LAB_RACE_MS, boxes: 0, timeBoxes: 0, lastBoxAt: -Infinity },
    slots: Array(LAB_SLOTS).fill(null), sends: 0, colors: null, reply: null, won: null,
  });
  s.lab.terminals[terminal] = playerId;
  return { kind: 'race', timeMs: LAB_RACE_MS };
}

/** Caixa surpresa pega na corrida: o servidor sorteia o conteúdo. allRevealed: era a última frase (corrida termina). */
export function labBox(s: ServerState, playerId: string, rng: () => number): { box: LabBox; allRevealed: boolean } | null {
  const run = s.lab.runs.get(playerId);
  const r = run?.race;
  if (!run || run.stage !== 'race' || !r) return null;
  if (r.elapsedMs - r.lastBoxAt < LAB_BOX_GAP_MS) return null;
  if (r.elapsedMs > r.deadlineMs + LAB_RACE_GRACE_MS || r.boxes >= LAB_MAX_BOXES) return null;
  r.boxes++;
  r.lastBoxAt = r.elapsedMs;
  const W = LAB_BOX_WEIGHTS;
  const roll = rng() * (W.phrase + W.tokens + W.points + W.time);
  const points: LabBox = { kind: 'points', n: LAB_BOX_POINTS };
  if (roll < W.phrase) {
    const id = run.revealQueue.find((i) => !run.cards[i].revealed);
    if (id === undefined) return { box: points, allRevealed: false };
    run.cards[id].revealed = true;
    const allRevealed = run.cards.every((c) => c.revealed);
    if (allRevealed) finishRace(s, playerId);
    return { box: { kind: 'phrase', text: run.cards[id].text }, allRevealed };
  }
  if (roll < W.phrase + W.tokens) return { box: { kind: 'tokens', n: LAB_BOX_TOKENS }, allRevealed: false };
  if (roll < W.phrase + W.tokens + W.points || r.timeBoxes >= LAB_TIME_BOX_MAX) return { box: points, allRevealed: false };
  r.timeBoxes++;
  r.deadlineMs += LAB_BOX_TIME_MS;
  return { box: { kind: 'time', ms: LAB_BOX_TIME_MS }, allRevealed: false };
}

/** Fim da corrida: vai para a montagem com o que foi revelado. O terminal continua ocupado. */
export function finishRace(s: ServerState, playerId: string): boolean {
  const run = s.lab.runs.get(playerId);
  if (!run || run.stage !== 'race') return false;
  run.stage = 'build';
  run.race = null;
  return true;
}

export function canSend(s: ServerState, playerId: string): boolean {
  const run = s.lab.runs.get(playerId);
  return !!run && run.stage === 'build' && terminalOf(s, playerId) >= 0 && run.slots.every((x) => x !== null);
}

export interface LabSent { colors: LabColor[]; won: boolean; gaveUp: boolean; sends: number }

export function labAction(
  s: ServerState, playerId: string, a: LabAction, replies: PromptReplies, rng: () => number,
): { sent?: LabSent } | null {
  const run = s.lab.runs.get(playerId);
  if (!run || run.stage !== 'build' || terminalOf(s, playerId) < 0 || !isObj(a)) return null;
  const slots = run.slots;
  if (a.type === 'place') {
    const card = visible(run).find((c) => c.id === a.cardId);
    if (!card || !isSlot(a.slot)) return null;
    const from = slots.indexOf(card.id);
    if (from >= 0) slots[from] = null;
    slots[a.slot] = card.id;
    return {};
  }
  if (a.type === 'swap') {
    if (!isSlot(a.a) || !isSlot(a.b) || a.a === a.b) return null;
    [slots[a.a], slots[a.b]] = [slots[a.b], slots[a.a]];
    return {};
  }
  if (a.type === 'return') {
    if (!isSlot(a.slot)) return null;
    slots[a.slot] = null;
    return {};
  }
  if (a.type !== 'send' || !canSend(s, playerId)) return null;
  run.sends++;
  const colors = slots.map((id, slot): LabColor => {
    const c = run.cards[id as number];
    if (c.order === slot) { c.revealed = true; return 'green'; }
    return c.order >= 0 ? 'yellow' : 'black';
  });
  run.colors = colors;
  const greens = colors.filter((c) => c === 'green').length;
  const won = greens === LAB_SLOTS;
  const gaveUp = !won && run.sends >= LAB_MAX_SENDS;
  const p = s.players.get(playerId);
  if (won) {
    run.stage = 'done'; run.won = true; run.reply = pick(replies.win, rng);
    if (p) p.stats.apps++;
    onVibe(s);
  } else if (gaveUp) {
    run.stage = 'done'; run.won = false; run.reply = pick(replies.giveUp, rng);
    if (p) p.stats.chamados++;
  } else {
    run.reply = pick(greens >= 4 ? replies.high : greens >= 2 ? replies.mid : replies.low, rng);
  }
  return { sent: { colors, won, gaveUp, sends: run.sends } };
}

/** Fechar o painel, cair ou ser convocado: corrida termina com o revelado; o terminal fica livre. */
export function leaveTerminal(s: ServerState, playerId: string): void {
  finishRace(s, playerId);
  s.lab.terminals = s.lab.terminals.map((t) => (t === playerId ? null : t));
}

/** Avança as corridas; devolve quem passou do prazo (corrida fechada). */
export function tickLab(s: ServerState, dtMs: number): string[] {
  const out: string[] = [];
  for (const [id, run] of s.lab.runs) {
    if (run.stage !== 'race' || !run.race) continue;
    run.race.elapsedMs += dtMs;
    if (run.race.elapsedMs > run.race.deadlineMs + LAB_RACE_GRACE_MS) { finishRace(s, id); out.push(id); }
  }
  return out;
}

/** Fim do expediente: descarta corridas e montagens pela metade (sem stats). Devolve os ids descartados. */
export function endLabDay(s: ServerState): string[] {
  const out: string[] = [];
  for (const [id, run] of s.lab.runs) if (run.stage !== 'done') { s.lab.runs.delete(id); out.push(id); }
  s.lab.terminals = s.lab.terminals.map(() => null);
  return out;
}

export function beginLabDay(s: ServerState): void {
  s.lab = { ...emptyLab(), history: s.lab.history };
}

export function labPublic(s: ServerState, playerId: string): LabPublic | null {
  const run = s.lab.runs.get(playerId);
  if (!run) return null;
  const t = terminalOf(s, playerId);
  return {
    stage: run.stage, title: run.title, terminal: t >= 0 ? t : null,
    cards: visible(run).map((c) => ({ id: c.id, text: c.revealed ? c.text : null })),
    slots: [...run.slots], sends: run.sends, colors: run.colors ? [...run.colors] : null, reply: run.reply, won: run.won,
  };
}
