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
  it('o host liga e desliga as surpresas pelo socket e o snapshot mostra', async () => {
    const url = await setup();
    const a = client(url);
    expect((await a.emitWithAck('join', { code: 'vale', name: 'A', avatar: 0 })).ok).toBe(true);
    a.emit('start');
    const snapWith = (want: boolean) => new Promise<Snapshot>((r) => {
      const h = (s: Snapshot) => { if (s.phase !== 'lobby' && s.surprises === want) { a.off('snapshot', h); r(s); } };
      a.on('snapshot', h);
    });
    expect((await snapWith(true)).surprises).toBe(true);
    const off = snapWith(false);
    a.emit('host', 'toggle-surprises');
    expect((await off).surprises).toBe(false);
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

describe('payloads malformados não derrubam o servidor', () => {
  it('lixo em todos os eventos: servidor continua respondendo', async () => {
    const url = await setup();
    const a = client(url);
    await a.emitWithAck('join', { code: 'vale', name: 'A', avatar: 0 });
    a.emit('start');
    const junk: unknown[] = [null, 1, 'x', {}, [], { kind: 'plot', id: 'length' }, { kind: 'plot', id: 'constructor' },
      { x: 'a', y: null }, { code: 1, name: 2 }, { code: 'vale', name: { a: 1 } }];
    const events = ['move', 'interact', 'chat', 'emote', 'host', 'start', 'lectureTap', 'cleanAnswer', 'passPostits', 'boardAction', 'interviewResult', 'alignTap', 'negotiateTap', 'labBox', 'labRaceEnd', 'labAction', 'labLeave', 'lakeAsk', 'dailyReady', 'shopOpen', 'shopBuy', 'shopPick', 'relaxJoin', 'relaxStart', 'relaxTap', 'relaxLeave', 'pongHit', 'pongPaddle', 'arcadeEnd', 'potatoPass'];
    for (const j of junk) for (const ev of events) (a as unknown as { emit: (e: string, p: unknown) => void }).emit(ev, j);
    for (const j of junk) {
      const r = await (a as unknown as { emitWithAck: (e: string, p: unknown) => Promise<unknown> }).emitWithAck('join', j);
      expect(r).toMatchObject({ ok: false });
    }
    await new Promise((r) => setTimeout(r, 300));
    const b = client(url);
    expect((await b.emitWithAck('join', { code: 'vale', name: 'B', avatar: 0 })).ok).toBe(true);
  });
});

describe('reconexão com token', () => {
  it('mesmo nome + mesmo token assume o jogador mesmo com o socket antigo ainda "vivo"', async () => {
    const url = await setup();
    const a = client(url);
    const r1 = await a.emitWithAck('join', { code: 'vale', name: 'Ana', avatar: 0, token: 'tok-1' });
    const kickedP = new Promise<boolean>((res) => { a.on('disconnect', () => res(true)); setTimeout(() => res(false), 1500); });
    const a2 = client(url);
    const r2 = await a2.emitWithAck('join', { code: 'vale', name: 'Ana', avatar: 0, token: 'tok-1' });
    expect(r2).toEqual(r1);
    const kicked = await kickedP;
    expect(kicked).toBe(true);
    const intruder = client(url);
    expect(await intruder.emitWithAck('join', { code: 'vale', name: 'ana', avatar: 0, token: 'outro' }))
      .toEqual({ ok: false, error: 'nome-em-uso' });
  });
});

describe('limpeza pelo socket', () => {
  it('cleanCase chega só ao socket de quem limpa', async () => {
    const { httpServer, io, game } = createApp({ roomCode: 'vale' });
    await new Promise<void>((r) => httpServer.listen(0, r));
    cleanup.push(() => io.close());
    const url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
    const a = client(url), b = client(url);
    const ra = await a.emitWithAck('join', { code: 'vale', name: 'A', avatar: 0 });
    await b.emitWithAck('join', { code: 'vale', name: 'B', avatar: 0 });
    a.emit('start');
    a.emit('dailyReady'); b.emit('dailyReady');
    await new Promise((r) => setTimeout(r, 100));
    const pa = game.state.players.get((ra as { playerId: string }).playerId)!;
    const { MAP } = await import('../../shared/map');
    Object.assign(pa, { x: MAP.station.x, y: MAP.station.y + 10, bag: [{ kind: 'raw', name: 'f.csv', defectId: 'encoding' }] });
    let gotB = false;
    b.on('cleanCase', () => { gotB = true; });
    const gotA = new Promise((r) => a.once('cleanCase', r));
    a.emit('interact', { kind: 'station' });
    expect(await gotA).toMatchObject({ file: 'f.csv' });
    await new Promise((r) => setTimeout(r, 150));
    expect(gotB).toBe(false);
  });
});
