import { io, type Socket } from 'socket.io-client';
import type { ClientToServer, JoinPayload, JoinResult, ServerToClient } from '../shared/protocol';
import type { Snapshot } from '../shared/types';

const KEY = 'vale-join';
const TOKEN_KEY = 'vale-token';

/** Identifica esta aba: permite retomar o próprio boneco mesmo antes do servidor notar a queda. */
function tabToken(): string {
  let t = sessionStorage.getItem(TOKEN_KEY);
  if (!t) {
    t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(TOKEN_KEY, t);
  }
  return t;
}
export const socket: Socket<ServerToClient, ClientToServer> = io({ autoConnect: true });

let me: string | null = null;
let latest: Snapshot | null = null;
const listeners = new Set<(s: Snapshot) => void>();

socket.on('snapshot', (s) => {
  latest = s;
  listeners.forEach((cb) => cb(s));
});

export const myId = () => me;
export const latestSnapshot = () => latest;
export function onSnapshot(cb: (s: Snapshot) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function savedJoin(): JoinPayload | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}

/** Entra na sala. Em "nome-em-uso" logo após um F5, o servidor pode ainda não ter visto a desconexão: tenta de novo. */
export async function join(p: JoinPayload, retries = 0): Promise<JoinResult> {
  if (!socket.connected) await new Promise<void>((r) => socket.once('connect', () => r()));
  const r = await socket.emitWithAck('join', { ...p, token: tabToken() });
  if (!r.ok && r.error === 'nome-em-uso' && retries > 0) {
    await new Promise((res) => setTimeout(res, 1000));
    return join(p, retries - 1);
  }
  if (r.ok) {
    me = r.playerId;
    sessionStorage.setItem(KEY, JSON.stringify(p));
  }
  return r;
}

// Reconexão do socket (queda de rede, servidor acordando): refaz o join sozinho.
socket.io.on('reconnect', () => {
  const p = savedJoin();
  if (me && p) {
    void join(p, 5).then((r) => {
      // Não conseguiu retomar o boneco: volta à tela de entrada em vez de ficar "fantasma".
      if (!r.ok) location.reload();
    });
  }
});

// Só em desenvolvimento: facilita testes pelo console do navegador.
if (import.meta.env.DEV) (window as unknown as { __vale: unknown }).__vale = { socket };
