import {
  ASIDE_CHANCE, BOARD_RADIUS, INTERACT_RADIUS, NPC_COUNT, POSTIT_HOLD_OFFLINE_MS, PROCESS_STEPS, VALIDATE_COOLDOWN_MS,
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
    templateId: t.id, name: t.name, mapped: false, cooldownMs: 0,
    // Guardados por id (sorteado), nunca na ordem do modelo: a ordem de qualquer lista não pode revelar a resposta.
    postits: texts.map((x, i): ServerPostit => ({ id: ids[i], text: x.text, order: x.order, at: { kind: 'npc', npc: npcs[i] } }))
      .sort((a, b) => a.id - b.id),
  };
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
      if (inSlot(s, a.slot)) return no('Esse espaço já está ocupado');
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
