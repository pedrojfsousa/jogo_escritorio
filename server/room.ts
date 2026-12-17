import { randomUUID } from 'node:crypto';
import { AVATAR_COUNT, MAX_PLAYERS, NAME_MAX } from '../shared/constants';
import { MAP } from '../shared/map';
import type { JoinResult } from '../shared/protocol';
import { placeInMeeting } from './events';
import { emptyStats, type ServerState } from './state';

export interface JoinInput { code: string; name: string; avatar: number; socketId: string }

const norm = (v: string) => v.trim().toLowerCase();

export function connectedCount(s: ServerState): number {
  let n = 0;
  for (const p of s.players.values()) if (p.connected) n++;
  return n;
}

export function joinPlayer(s: ServerState, input: JoinInput, roomCode: string): JoinResult {
  if (norm(input.code ?? '') !== norm(roomCode)) return { ok: false, error: 'codigo' };
  const name = (input.name ?? '').trim();
  if (name.length < 1 || name.length > NAME_MAX) return { ok: false, error: 'nome-invalido' };

  const same = [...s.players.values()].find((p) => norm(p.name) === norm(name));
  if (same?.connected) return { ok: false, error: 'nome-em-uso' };

  if (same) {
    same.connected = true;
    same.socketId = input.socketId;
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
    isHost: false, frozen: false, inventory: [], socketId: input.socketId, stats: emptyStats(),
    emotesToday: 0, holdingMeeting: false,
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
