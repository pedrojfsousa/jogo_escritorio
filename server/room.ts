import { randomUUID } from 'node:crypto';
import { AVATAR_COUNT, MAX_PLAYERS, NAME_MAX } from '../shared/constants';
import { MAP } from '../shared/map';
import type { JoinResult } from '../shared/protocol';
import { placeInMeeting } from './events';
import { emptyStats, freshPlayerScore, type ServerState } from './state';

export interface JoinInput { code: string; name: string; avatar: number; socketId: string; token?: string }
/** replaced: socket antigo que este join assumiu (o servidor deve derrubá-lo). */
export type JoinOutcome = JoinResult & { replaced?: string };

const norm = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

export function connectedCount(s: ServerState): number {
  let n = 0;
  for (const p of s.players.values()) if (p.connected) n++;
  return n;
}

export function joinPlayer(s: ServerState, input: JoinInput, roomCode: string): JoinOutcome {
  if (typeof input.code !== 'string' || norm(input.code) !== norm(roomCode)) return { ok: false, error: 'codigo' };
  if (typeof input.name !== 'string') return { ok: false, error: 'nome-invalido' };
  const name = input.name.trim();
  if (name.length < 1 || name.length > NAME_MAX) return { ok: false, error: 'nome-invalido' };
  const token = typeof input.token === 'string' && input.token ? input.token.slice(0, 64) : null;

  const same = [...s.players.values()].find((p) => norm(p.name) === norm(name));
  // Um socket controla um jogador só: se ele já tinha outro, libera o anterior.
  const bound = [...s.players.values()].find((p) => p.socketId === input.socketId);
  if (bound && bound !== same) disconnectPlayer(s, input.socketId);

  if (same?.connected) {
    if (same.socketId === input.socketId) return { ok: true, playerId: same.id };
    if (!token || same.token !== token) return { ok: false, error: 'nome-em-uso' };
    // Mesma aba voltando antes do servidor notar a queda: assume o boneco.
    const replaced = same.socketId ?? undefined;
    same.socketId = input.socketId;
    return { ok: true, playerId: same.id, replaced };
  }

  if (same) {
    same.connected = true;
    same.socketId = input.socketId;
    if (token) same.token = token;
    if (s.event) placeInMeeting(s, same);
    else same.frozen = false;
    ensureHost(s);
    return { ok: true, playerId: same.id };
  }

  if (connectedCount(s) >= MAX_PLAYERS) return { ok: false, error: 'cheio' };
  const avatar = Number.isInteger(input.avatar) && input.avatar >= 0 && input.avatar < AVATAR_COUNT ? input.avatar : 0;
  const id = randomUUID();
  s.players.set(id, {
    id, name, avatar, x: MAP.spawn.x, y: MAP.spawn.y, dir: 'down', moving: false, connected: true,
    isHost: false, frozen: false, inventory: [], socketId: input.socketId, token, stats: emptyStats(),
    emotesToday: 0, holdingMeeting: false, ...freshPlayerScore(),
  });
  if (s.event) placeInMeeting(s, s.players.get(id)!);
  ensureHost(s);
  return { ok: true, playerId: id };
}

export function disconnectPlayer(s: ServerState, socketId: string): void {
  const p = [...s.players.values()].find((p) => p.socketId === socketId);
  if (!p) return;
  p.connected = false;
  p.socketId = null;
  p.holdingMeeting = false;
  p.moving = false;
  if (p.isHost) {
    p.isHost = false;
    ensureHost(s);
  }
}

export function claimHost(s: ServerState, playerId: string): void {
  for (const p of s.players.values()) p.isHost = p.id === playerId;
}

/** Fora do lobby sempre há um host entre os conectados (o primeiro na ordem de entrada). */
function ensureHost(s: ServerState): void {
  if (s.phase === 'lobby') return;
  const players = [...s.players.values()];
  if (players.some((p) => p.isHost && p.connected)) return;
  for (const p of players) p.isHost = false;
  const next = players.find((p) => p.connected);
  if (next) next.isHost = true;
}
