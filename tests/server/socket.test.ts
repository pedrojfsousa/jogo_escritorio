import { describe, it, expect, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import { createApp } from '../../server/index';
import type { Snapshot } from '../../shared/types';

let cleanup: (() => void)[] = [];
afterEach(() => { cleanup.forEach((f) => f()); cleanup = []; });

async function setup() {
  const { httpServer, io } = createApp({ roomCode: 'vale' });
  await new Promise<void>((r) => httpServer.listen(0, r));
  const url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
  cleanup.push(() => io.close());
  return url;
}
function client(url: string): Socket {
  const c = connect(url, { transports: ['websocket'], forceNew: true });
  cleanup.push(() => c.close());
  return c;
}

describe('socket', () => {
  it('join certo ok, errado → codigo; dois clientes veem 2 jogadores', async () => {
    const url = await setup();
    const a = client(url), b = client(url);
    expect(await a.emitWithAck('join', { code: 'nope', name: 'A', avatar: 0 })).toEqual({ ok: false, error: 'codigo' });
    expect((await a.emitWithAck('join', { code: 'vale', name: 'A', avatar: 0 })).ok).toBe(true);
    expect((await b.emitWithAck('join', { code: 'vale', name: 'B', avatar: 1 })).ok).toBe(true);
    const snap = (c: Socket) => new Promise<Snapshot>((r) => {
      const h = (s: Snapshot) => { if (s.players.length === 2) { c.off('snapshot', h); r(s); } };
      c.on('snapshot', h);
    });
    const [sa, sb] = await Promise.all([snap(a), snap(b)]);
    expect(sa.players.map((p) => p.name).sort()).toEqual(['A', 'B']);
    expect(sb.players).toHaveLength(2);
  });
  it('chat é repassado a todos', async () => {
    const url = await setup();
    const a = client(url), b = client(url);
    await a.emitWithAck('join', { code: 'vale', name: 'A', avatar: 0 });
    await b.emitWithAck('join', { code: 'vale', name: 'B', avatar: 0 });
    const got = new Promise<{ name: string; text: string }>((r) => b.on('chat', r));
    a.emit('chat', 'oi time');
    expect(await got).toMatchObject({ name: 'A', text: 'oi time' });
  });
});
