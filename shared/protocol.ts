import type { Dir, HostAction, JoinError, PlotState, Snapshot } from './types';

export interface JoinPayload { code: string; name: string; avatar: number }
export type JoinResult = { ok: true; playerId: string } | { ok: false; error: JoinError };
export interface MovePayload { x: number; y: number; dir: Dir; moving: boolean }
export interface InteractPayload { kind: 'plot'; id: number; expect?: PlotState }

export interface ClientToServer {
  join(p: JoinPayload, ack: (r: JoinResult) => void): void;
  move(p: MovePayload): void;
  start(): void;
  interact(p: InteractPayload): void;
  meetingHold(holding: boolean): void;
  chat(text: string): void;
  emote(i: number): void;
  host(a: HostAction): void;
}

export interface ServerToClient {
  snapshot(s: Snapshot): void;
  chat(m: { playerId: string; name: string; text: string }): void;
  emote(m: { playerId: string; emoji: string }): void;
  toast(m: { playerId?: string; text: string }): void;
  banner(m: { title: string; text: string }): void;
}
