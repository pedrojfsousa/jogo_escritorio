import { BAG_DATA_MAX, BLOCK_RESPAWN_MS, CLEAN_OPTIONS, CLEAN_TIME_MS, INTERACT_RADIUS } from '../shared/constants';
import { MAP } from '../shared/map';
import type { CleanCase, CleanResult } from '../shared/types';
import type { DefectTemplate } from './content';
import type { ServerPlayer, ServerState } from './state';

const near = (p: ServerPlayer, x: number, y: number) => Math.hypot(p.x - x, p.y - y) <= INTERACT_RADIUS;
const pick = <T>(arr: T[], rng: () => number): T => arr[Math.floor(rng() * arr.length)];

export const dataCount = (p: ServerPlayer): number => p.bag.length;

export function mineBlock(
  s: ServerState, playerId: string, blockId: number, rng: () => number, files: string[], defects: DefectTemplate[],
): { ok: boolean; message: string } {
  const p = s.players.get(playerId);
  const b = Number.isInteger(blockId) && blockId >= 0 ? s.blocks[blockId] : undefined;
  if (!p || !b) return { ok: false, message: 'Bloco não encontrado' };
  if (p.frozen) return { ok: false, message: 'Você está numa reunião…' };
  if (!near(p, b.x, b.y)) return { ok: false, message: 'Chegue mais perto' };
  if (b.respawnMs > 0) return { ok: false, message: 'Esse bloco já foi minerado' };
  if (dataCount(p) >= BAG_DATA_MAX) return { ok: false, message: '🎒 Mochila cheia: limpe ou use seus dados' };
  const name = pick(files, rng) ?? 'dados.csv';
  p.bag.push({ kind: 'raw', name, defectId: pick(defects, rng).id });
  b.respawnMs = BLOCK_RESPAWN_MS;
  p.stats.blocksMined++;
  return { ok: true, message: `⛏️ Minerou: ${name}` };
}

export function startClean(
  s: ServerState, playerId: string, rng: () => number, defects: DefectTemplate[],
): { ok: true; case: CleanCase } | { ok: false; message: string } {
  const p = s.players.get(playerId);
  if (!p) return { ok: false, message: 'Jogador não encontrado' };
  if (p.frozen) return { ok: false, message: 'Você está numa reunião…' };
  if (!near(p, MAP.station.x, MAP.station.y)) return { ok: false, message: 'Chegue mais perto' };
  if (s.cleaning) return { ok: false, message: '🧹 Estação ocupada: alguém está limpando' };
  let bagIndex = p.bag.findIndex((f) => f.kind === 'raw');
  if (bagIndex < 0) bagIndex = p.bag.findIndex((f) => f.kind === 'dubious');
  if (bagIndex < 0) return { ok: false, message: 'Nada para limpar: minere dados primeiro' };
  const file = p.bag[bagIndex];
  const defect = defects.find((d) => d.id === file.defectId) ?? defects[0];
  const others = defects.filter((d) => d !== defect);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const options = [defect, ...others.slice(0, CLEAN_OPTIONS - 1)];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  s.cleaning = { playerId, bagIndex, correct: options.indexOf(defect), remainingMs: CLEAN_TIME_MS };
  return {
    ok: true,
    case: {
      file: file.name, header: [...defect.header], rows: defect.rows.map((r) => [...r]),
      options: options.map((d) => d.label), timeMs: CLEAN_TIME_MS,
    },
  };
}

function resolve(s: ServerState, ok: boolean, defects: DefectTemplate[]): CleanResult | null {
  const c = s.cleaning;
  const p = c && s.players.get(c.playerId);
  s.cleaning = null;
  const file = p?.bag[c!.bagIndex];
  if (!p || !file) return null;
  file.kind = ok ? 'clean' : 'dubious';
  if (ok) p.stats.cleansOk++;
  return { ok, correct: defects.find((d) => d.id === file.defectId)?.label ?? '' };
}

export function answerClean(s: ServerState, playerId: string, choice: number, defects: DefectTemplate[]): CleanResult | null {
  const c = s.cleaning;
  if (!c || c.playerId !== playerId || !Number.isInteger(choice) || choice < 0 || choice >= CLEAN_OPTIONS) return null;
  return resolve(s, choice === c.correct, defects);
}

export function tickMine(
  s: ServerState, dtMs: number, defects: DefectTemplate[],
): { playerId: string; result: CleanResult } | null {
  for (const b of s.blocks) if (b.respawnMs > 0) b.respawnMs = Math.max(0, b.respawnMs - dtMs);
  const c = s.cleaning;
  if (!c) return null;
  c.remainingMs -= dtMs;
  if (c.remainingMs > 0) return null;
  const result = resolve(s, false, defects);
  return result ? { playerId: c.playerId, result } : null;
}

export function cancelClean(s: ServerState): string | null {
  const id = s.cleaning?.playerId ?? null;
  s.cleaning = null;
  return id;
}
