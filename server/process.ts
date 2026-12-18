import {
  ASIDE_CHANCE, BOARD_RADIUS, HINTS_PER_PLAYER, INTERACT_RADIUS, INTERVIEW_GRACE_MS, INTERVIEW_MIN_MS, INTERVIEW_TIME_MS, NPC_COUNT, POSTIT_HOLD_OFFLINE_MS, PROCESS_STEPS, VALIDATE_COOLDOWN_MS,
} from '../shared/constants';
import { MAP } from '../shared/map';
import type { BoardAction, Postit, ProcessPublic, ProcessSlot } from '../shared/types';
import type { NpcTemplate, ProcessTemplate } from './content';
import type { ServerPlayer, ServerPostit, ServerState } from './state';

/** Distribuição dos 7 post-its entre os 4 personagens. */
const NPC_SHARE = [2, 2, 2, 1];

export type BoardOutcome =
  | { ok: false; message: string }
  | { ok: true; discard?: 'fake' | 'real'; validation?: { correct: number; mapped: boolean; credits: Record<string, number> } };

const pick = <T>(arr: T[], rng: () => number): T => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const isSlot = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < PROCESS_STEPS;
const dist = (p: ServerPlayer, x: number, y: number) => Math.hypot(p.x - x, p.y - y);
const toNpc = (pt: ServerPostit, rng: () => number) => { pt.at = { kind: 'npc', npc: Math.floor(rng() * NPC_COUNT) % NPC_COUNT }; };
const inHand = (pt: ServerPostit, playerId: string) => pt.at.kind === 'hand' && pt.at.playerId === playerId;
const inSlot = (s: ServerState, slot: number) =>
  s.process!.postits.find((pt) => pt.at.kind === 'slot' && pt.at.slot === slot);

export function dealProcess(s: ServerState, templates: ProcessTemplate[], rng: () => number): void {
  let pool = templates.filter((t) => !s.usedProcesses.includes(t.id));
  if (pool.length === 0) { s.usedProcesses = []; pool = templates; }
  const t = pick(pool, rng);
  s.usedProcesses.push(t.id);
  const texts = [...t.steps.map((text, order) => ({ text, order })), ...t.fakes.map((text) => ({ text, order: -1 }))];
  const ids = shuffle(texts.map((_, i) => i + 1), rng);
  const npcs = shuffle(NPC_SHARE.flatMap((n, npc) => Array(n).fill(npc) as number[]), rng);
  s.process = {
    templateId: t.id, name: t.name, mapped: false, cooldownMs: 0, hintPool: hintPool(t), hints: {},
    // Guardados por id (sorteado), nunca na ordem do modelo: a ordem de qualquer lista não pode revelar a resposta.
    postits: texts.map((x, i): ServerPostit => ({ id: ids[i], text: x.text, order: x.order, at: { kind: 'npc', npc: npcs[i] } }))
      .sort((a, b) => a.id - b.id),
  };
}

/** As dicas de um processo: 4 vizinhanças entre etapas + 1 por etapa falsa. */
export function hintPool(t: ProcessTemplate): string[] {
  return [
    ...t.steps.slice(0, -1).map((a, i) => `📌 '${a}' vem antes de '${t.steps[i + 1]}'`),
    ...t.fakes.map((x) => `👻 Ninguém aqui faz '${x}' de verdade`),
  ];
}

export function hintsOf(s: ServerState, playerId: string): string[] {
  return [...(s.process?.hints[playerId] ?? [])];
}

export type InterviewOpen =
  | { kind: 'fail'; message: string }
  | { kind: 'free'; message: string }
  | { kind: 'start'; npcName: string };

const npcLine = (who: NpcTemplate, rng: () => number) => `🗣️ ${who.name}: "${pick(who.lines, rng)}"`;

/** E no personagem: abre a cobrinha, ou só conversa quando não há nada a ganhar. */
export function startInterview(
  s: ServerState, playerId: string, npcId: number, rng: () => number, npcs: NpcTemplate[],
): InterviewOpen {
  const p = s.players.get(playerId);
  const spot = Number.isInteger(npcId) ? MAP.npcs[npcId] : undefined;
  const who = npcs[npcId];
  const pr = s.process;
  if (!p || !pr || !spot || !who || p.frozen) return { kind: 'fail', message: '' };
  if (s.interviews.has(playerId)) return { kind: 'fail', message: '' };
  if (dist(p, spot.x, spot.y) > INTERACT_RADIUS) return { kind: 'fail', message: 'Chegue mais perto' };
  const hintsLeft = (pr.hints[playerId]?.length ?? 0) < HINTS_PER_PLAYER;
  if (pr.mapped || (npcLeft(s, npcId) === 0 && !hintsLeft)) return { kind: 'free', message: npcLine(who, rng) };
  s.interviews.set(playerId, { npcId, elapsedMs: 0 });
  return { kind: 'start', npcName: who.name };
}

export interface InterviewOutcome { won: boolean; gave: boolean; hint: string | null; message: string }
export const INTERVIEW_LOST = 'Entrevista inconclusiva: "a regra é não ter regra"';

export function finishInterview(
  s: ServerState, playerId: string, won: boolean, rng: () => number, npcs: NpcTemplate[],
): InterviewOutcome | null {
  const iv = s.interviews.get(playerId);
  if (!iv) return null;
  s.interviews.delete(playerId);
  const p = s.players.get(playerId);
  const pr = s.process;
  const who = npcs[iv.npcId];
  const inTime = iv.elapsedMs >= INTERVIEW_MIN_MS && iv.elapsedMs <= INTERVIEW_TIME_MS + INTERVIEW_GRACE_MS;
  if (won !== true || !inTime || !p || !pr || !who) return { won: false, gave: false, hint: null, message: INTERVIEW_LOST };
  p.stats.interviews++;
  let msg = npcLine(who, rng);
  const mine = pr.postits.filter((pt) => pt.at.kind === 'npc' && pt.at.npc === iv.npcId);
  const pt = mine.length > 0 && !pr.mapped ? pick(mine, rng) : null;
  if (pt) {
    pt.at = { kind: 'hand', playerId };
    msg += ` → 📝 ${pt.text}`;
    if (who.asides.length > 0 && rng() < ASIDE_CHANCE) msg += ` (${pick(who.asides, rng)})`;
  }
  const have = pr.hints[playerId] ?? [];
  let hint: string | null = null;
  if (have.length < HINTS_PER_PLAYER) {
    const notMine = pr.hintPool.filter((h) => !have.includes(h));
    const known = new Set(Object.values(pr.hints).flat());
    const fresh = notMine.filter((h) => !known.has(h));
    const from = fresh.length > 0 ? fresh : notMine;
    if (from.length > 0) {
      hint = pick(from, rng);
      pr.hints[playerId] = [...have, hint];
    }
  }
  msg += hint ? ' → 🔎 nova dica!' : ' (Isso você já sabe. Sempre foi assim.)';
  return { won: true, gave: !!pt, hint, message: msg };
}

/** Fecha entrevistas abertas (todas, ou só a de um jogador). Devolve os ids fechados. */
export function cancelInterviews(s: ServerState, onlyPlayer?: string): string[] {
  const ids = [...s.interviews.keys()].filter((id) => !onlyPlayer || id === onlyPlayer);
  for (const id of ids) s.interviews.delete(id);
  return ids;
}

/** Avança o relógio das entrevistas; devolve quem estourou o prazo (sessão fechada como derrota). */
export function tickInterviews(s: ServerState, dtMs: number): string[] {
  const out: string[] = [];
  for (const [id, iv] of s.interviews) {
    iv.elapsedMs += dtMs;
    if (iv.elapsedMs > INTERVIEW_TIME_MS + INTERVIEW_GRACE_MS) { s.interviews.delete(id); out.push(id); }
  }
  return out;
}

export function npcLeft(s: ServerState, npcId: number): number {
  return s.process?.postits.filter((pt) => pt.at.kind === 'npc' && pt.at.npc === npcId).length ?? 0;
}

export function interview(
  s: ServerState, playerId: string, npcId: number, rng: () => number, npcs: NpcTemplate[],
): { ok: boolean; gave: boolean; message: string } {
  const p = s.players.get(playerId);
  const spot = Number.isInteger(npcId) ? MAP.npcs[npcId] : undefined;
  const who = npcs[npcId];
  if (!p || !s.process || !spot || !who || p.frozen) return { ok: false, gave: false, message: '' };
  if (dist(p, spot.x, spot.y) > INTERACT_RADIUS) return { ok: false, gave: false, message: 'Chegue mais perto' };
  const line = pick(who.lines, rng);
  const mine = s.process.postits.filter((pt) => pt.at.kind === 'npc' && pt.at.npc === npcId);
  if (s.process.mapped || mine.length === 0) return { ok: true, gave: false, message: `🗣️ ${who.name}: "${line}"` };
  const pt = pick(mine, rng);
  pt.at = { kind: 'hand', playerId };
  p.stats.interviews++;
  const aside = who.asides.length > 0 && rng() < ASIDE_CHANCE ? ` (${pick(who.asides, rng)})` : '';
  return { ok: true, gave: true, message: `🗣️ ${who.name}: "${line}" → 📝 ${pt.text}${aside}` };
}

export function passPostits(s: ServerState, fromId: string): { ok: boolean; toId?: string; count: number; message: string } {
  const from = s.players.get(fromId);
  const hand = s.process?.postits.filter((pt) => inHand(pt, fromId)) ?? [];
  if (!from || hand.length === 0) return { ok: false, count: 0, message: 'Nenhum post-it na mão' };
  let to: ServerPlayer | null = null;
  for (const q of s.players.values()) {
    if (q.id === fromId || !q.connected) continue;
    const d = dist(from, q.x, q.y);
    if (d <= INTERACT_RADIUS && (!to || d < dist(from, to.x, to.y))) to = q;
  }
  if (!to) return { ok: false, count: 0, message: 'Chegue perto de um colega' };
  for (const pt of hand) pt.at = { kind: 'hand', playerId: to.id };
  return { ok: true, toId: to.id, count: hand.length, message: '' };
}

export function boardAction(s: ServerState, playerId: string, a: BoardAction, rng: () => number): BoardOutcome {
  const p = s.players.get(playerId);
  const pr = s.process;
  const no = (message = ''): BoardOutcome => ({ ok: false, message });
  if (!p || !pr || pr.mapped || p.frozen || typeof a !== 'object' || a === null) return no();
  if (dist(p, MAP.processBoard.x, MAP.processBoard.y) > BOARD_RADIUS) return no('Chegue mais perto do Quadro');
  const own = (id: unknown) => pr.postits.find((pt) => pt.id === id && inHand(pt, playerId));

  switch (a.type) {
    case 'place': {
      const pt = own(a.postitId);
      if (!pt || !isSlot(a.slot)) return no();
      const old = inSlot(s, a.slot);
      if (old && old.at.kind === 'slot') {
        const owner = s.players.get(old.at.placedBy);
        old.at = { kind: 'hand', playerId: owner?.connected ? owner.id : playerId };
      }
      pt.at = { kind: 'slot', slot: a.slot, placedBy: playerId };
      return { ok: true };
    }
    case 'swap': {
      if (!isSlot(a.a) || !isSlot(a.b) || a.a === a.b) return no();
      const x = inSlot(s, a.a);
      const y = inSlot(s, a.b);
      if (x && x.at.kind === 'slot') x.at = { ...x.at, slot: a.b };
      if (y && y.at.kind === 'slot') y.at = { ...y.at, slot: a.a };
      return { ok: true };
    }
    case 'return': {
      if (!isSlot(a.slot)) return no();
      const pt = inSlot(s, a.slot);
      if (!pt || pt.at.kind !== 'slot') return no();
      const owner = s.players.get(pt.at.placedBy);
      pt.at = { kind: 'hand', playerId: owner?.connected ? owner.id : playerId };
      return { ok: true };
    }
    case 'discard': {
      const pt = own(a.postitId);
      if (!pt) return no();
      if (pt.order === -1) {
        pt.at = { kind: 'trash' };
        p.stats.fakesDiscarded++;
        return { ok: true, discard: 'fake' };
      }
      toNpc(pt, rng);
      p.stats.realsDiscarded++;
      return { ok: true, discard: 'real' };
    }
    case 'validate': {
      if (pr.cooldownMs > 0) return no('Aguarde para validar de novo');
      const slots = Array.from({ length: PROCESS_STEPS }, (_, i) => inSlot(s, i));
      if (slots.some((pt) => !pt)) return no(`Preencha os ${PROCESS_STEPS} espaços`);
      const correct = slots.filter((pt, i) => pt!.order === i).length;
      pr.cooldownMs = VALIDATE_COOLDOWN_MS;
      const mapped = correct === PROCESS_STEPS;
      const credits: Record<string, number> = {};
      if (mapped) {
        pr.mapped = true;
        for (const pt of slots) if (pt!.at.kind === 'slot') credits[pt!.at.placedBy] = (credits[pt!.at.placedBy] ?? 0) + 1;
      }
      return { ok: true, validation: { correct, mapped, credits } };
    }
    default:
      return no();
  }
}

export function tickProcess(s: ServerState, dtMs: number, rng: () => number): void {
  const pr = s.process;
  if (!pr) return;
  pr.cooldownMs = Math.max(0, pr.cooldownMs - dtMs);
  for (const p of s.players.values()) {
    if (p.connected) { p.offlineMs = 0; continue; }
    const hand = pr.postits.filter((pt) => inHand(pt, p.id));
    if (hand.length === 0) { p.offlineMs = 0; continue; }
    p.offlineMs += dtMs;
    if (p.offlineMs >= POSTIT_HOLD_OFFLINE_MS) {
      for (const pt of hand) toNpc(pt, rng);
      p.offlineMs = 0;
    }
  }
}

const pub = (pt: ServerPostit): Postit => ({ id: pt.id, text: pt.text });

export function handOf(s: ServerState, playerId: string): Postit[] {
  return s.process?.postits.filter((pt) => inHand(pt, playerId)).sort((a, b) => a.id - b.id).map(pub) ?? [];
}

export function processPublic(s: ServerState, npcs: NpcTemplate[]): ProcessPublic | null {
  const pr = s.process;
  if (!pr) return null;
  const slots: ProcessSlot[] = Array.from({ length: PROCESS_STEPS }, (_, i) => {
    const pt = inSlot(s, i);
    return pt && pt.at.kind === 'slot' ? { postit: pub(pt), placedBy: pt.at.placedBy } : null;
  });
  return {
    name: pr.name, slots, mapped: pr.mapped, cooldownMs: pr.cooldownMs,
    npcs: MAP.npcs.map((n) => ({ id: n.id, x: n.x, y: n.y, name: npcs[n.id]?.name ?? '', left: npcLeft(s, n.id) })),
  };
}
