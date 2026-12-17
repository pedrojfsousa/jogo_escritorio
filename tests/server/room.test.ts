import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerState } from '../../server/state';
import { joinPlayer, disconnectPlayer, claimHost, connectedCount } from '../../server/room';
import { MAP } from '../../shared/map';

let s: ServerState;
const join = (name: string, socketId = name, code = 'vale', avatar = 0) =>
  joinPlayer(s, { code, name, avatar, socketId }, 'vale');

beforeEach(() => { s = createInitialState(); });

describe('joinPlayer', () => {
  it('recusa código errado', () => {
    expect(join('Ana', 's1', 'xyz')).toEqual({ ok: false, error: 'codigo' });
  });
  it('aceita código com espaços e maiúsculas', () => {
    expect(join('Ana', 's1', ' VALE ').ok).toBe(true);
  });
  it('recusa nome vazio, só espaços ou com 17 caracteres', () => {
    expect(join('')).toEqual({ ok: false, error: 'nome-invalido' });
    expect(join('   ')).toEqual({ ok: false, error: 'nome-invalido' });
    expect(join('a'.repeat(17))).toEqual({ ok: false, error: 'nome-invalido' });
  });
  it('salva o nome com trim', () => {
    const r = join('  Ana  ');
    expect(r.ok && s.players.get(r.playerId)!.name).toBe('Ana');
  });
  it('recusa o 6º jogador conectado', () => {
    ['A', 'B', 'C', 'D', 'E'].forEach((n) => expect(join(n).ok).toBe(true));
    expect(join('F')).toEqual({ ok: false, error: 'cheio' });
  });
  it('recusa nome igual a de um conectado, sem diferenciar maiúsculas', () => {
    join('Ana', 's1');
    expect(join('ANA', 's2')).toEqual({ ok: false, error: 'nome-em-uso' });
  });
  it('nome de jogador desconectado reconecta mantendo posição e inventário', () => {
    const r = join('Ana', 's1');
    if (!r.ok) throw new Error();
    const p = s.players.get(r.playerId)!;
    p.x = 123; p.y = 456; p.inventory.push({ kind: 'dashboard', name: 'X' });
    disconnectPlayer(s, 's1');
    const r2 = join('ana', 's2');
    expect(r2).toEqual({ ok: true, playerId: r.playerId });
    expect(p.connected).toBe(true);
    expect(p.socketId).toBe('s2');
    expect([p.x, p.y]).toEqual([123, 456]);
    expect(p.inventory).toHaveLength(1);
    expect(s.players.size).toBe(1);
  });
  it('reconexão com sala cheia de outros conectados ainda funciona', () => {
    const r = join('A');
    ['B', 'C', 'D', 'E'].forEach((n) => join(n));
    disconnectPlayer(s, 'A');
    expect(join('A', 'A2')).toEqual(r);
  });
  it('aceita entrada atrasada com phase=day, inventário vazio, no spawn', () => {
    s.phase = 'day';
    const r = join('Bia');
    if (!r.ok) throw new Error();
    const p = s.players.get(r.playerId)!;
    expect(p.inventory).toEqual([]);
    expect([p.x, p.y]).toEqual([MAP.spawn.x, MAP.spawn.y]);
  });
  it('avatar fora de 0..AVATAR_COUNT-1 vira 0', () => {
    const r = joinPlayer(s, { code: 'vale', name: 'Ana', avatar: 99, socketId: 's' }, 'vale');
    expect(r.ok && s.players.get(r.playerId)!.avatar).toBe(0);
  });
});

describe('disconnect e host', () => {
  it('disconnectPlayer marca connected=false e holdingMeeting=false', () => {
    const r = join('Ana', 's1');
    if (!r.ok) throw new Error();
    const p = s.players.get(r.playerId)!;
    p.holdingMeeting = true;
    disconnectPlayer(s, 's1');
    expect(p.connected).toBe(false);
    expect(p.holdingMeeting).toBe(false);
    expect(p.socketId).toBeNull();
    expect(connectedCount(s)).toBe(0);
  });
  it('host passa para o próximo conectado na ordem de entrada', () => {
    const a = join('A'), b = join('B'), c = join('C');
    if (!a.ok || !b.ok || !c.ok) throw new Error();
    s.phase = 'day';
    claimHost(s, b.playerId);
    expect(s.players.get(b.playerId)!.isHost).toBe(true);
    disconnectPlayer(s, 'B');
    expect(s.players.get(a.playerId)!.isHost).toBe(true);
    expect(s.players.get(b.playerId)!.isHost).toBe(false);
  });
  it('sem ninguém conectado ninguém fica host', () => {
    const a = join('A');
    if (!a.ok) throw new Error();
    claimHost(s, a.playerId);
    disconnectPlayer(s, 'A');
    expect([...s.players.values()].some((p) => p.isHost)).toBe(false);
  });
  it('claimHost tira o host anterior', () => {
    const a = join('A'), b = join('B');
    if (!a.ok || !b.ok) throw new Error();
    claimHost(s, a.playerId);
    claimHost(s, b.playerId);
    expect([...s.players.values()].filter((p) => p.isHost)).toHaveLength(1);
  });
  it('quem volta e não há host vira host', () => {
    const a = join('A');
    if (!a.ok) throw new Error();
    s.phase = 'day';
    claimHost(s, a.playerId);
    disconnectPlayer(s, 'A');
    join('A', 'A2');
    expect(s.players.get(a.playerId)!.isHost).toBe(true);
  });
});

describe('um socket, um jogador', () => {
  it('novo join no mesmo socket com outro nome libera o jogador anterior', () => {
    joinPlayer(s, { code: 'vale', name: 'A', avatar: 0, socketId: 'x' }, 'vale');
    joinPlayer(s, { code: 'vale', name: 'B', avatar: 0, socketId: 'x' }, 'vale');
    expect(connectedCount(s)).toBe(1);
  });
  it('payload com tipos errados é recusado sem lançar', () => {
    expect(joinPlayer(s, { code: 1 as unknown as string, name: 'A', avatar: 0, socketId: 'x' }, 'vale')).toEqual({ ok: false, error: 'codigo' });
    expect(joinPlayer(s, { code: 'vale', name: {} as unknown as string, avatar: 0, socketId: 'x' }, 'vale')).toEqual({ ok: false, error: 'nome-invalido' });
  });
});
