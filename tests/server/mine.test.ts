import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { answerClean, cancelClean, mineBlock, startClean, tickMine } from '../../server/mine';
import type { DefectTemplate } from '../../server/content';
import { BAG_DATA_MAX, BLOCK_RESPAWN_MS, CLEAN_OPTIONS, CLEAN_TIME_MS } from '../../shared/constants';
import { MAP } from '../../shared/map';

const D: DefectTemplate[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: `L-${id}`, header: ['h'], rows: [[id]] }));
const FILES = ['f1.csv', 'f2.csv'];
const R0 = () => 0;
let s: ServerState;

function join(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
}
const atBlock = (p: ServerPlayer, i = 0) => Object.assign(p, { x: MAP.mineBlocks[i].x, y: MAP.mineBlocks[i].y + 10 });
const atStation = (p: ServerPlayer) => Object.assign(p, { x: MAP.station.x, y: MAP.station.y + 10 });
const raw = (defectId = 'a', name = 'x.csv') => ({ kind: 'raw' as const, name, defectId });

beforeEach(() => { s = createInitialState(); startSession(s); });

describe('minerar', () => {
  it('minerar perto de bloco pronto põe arquivo bruto na mochila e agenda renascimento', () => {
    const a = atBlock(join('A'));
    const r = mineBlock(s, a.id, 0, R0, FILES, D);
    expect(r.ok).toBe(true);
    expect(a.bag).toEqual([{ kind: 'raw', name: 'f1.csv', defectId: 'a' }]);
    expect(s.blocks[0].respawnMs).toBe(BLOCK_RESPAWN_MS);
    expect(a.stats.blocksMined).toBe(1);
  });
  it('bloco minerado não quebra de novo até renascer; renasce após BLOCK_RESPAWN_MS', () => {
    const a = atBlock(join('A'));
    mineBlock(s, a.id, 0, R0, FILES, D);
    expect(mineBlock(s, a.id, 0, R0, FILES, D).ok).toBe(false);
    tickMine(s, BLOCK_RESPAWN_MS - 1, D);
    expect(mineBlock(s, a.id, 0, R0, FILES, D).ok).toBe(false);
    tickMine(s, 1, D);
    expect(mineBlock(s, a.id, 0, R0, FILES, D).ok).toBe(true);
  });
  it('longe do bloco não minera', () => {
    const a = join('A');
    expect(mineBlock(s, a.id, 0, R0, FILES, D)).toMatchObject({ ok: false, message: 'Chegue mais perto' });
    expect(a.bag).toHaveLength(0);
  });
  it('mochila com 3 arquivos não minera e o bloco continua pronto', () => {
    const a = atBlock(join('A'));
    a.bag = Array.from({ length: BAG_DATA_MAX }, () => raw());
    expect(mineBlock(s, a.id, 0, R0, FILES, D).message).toContain('Mochila cheia');
    expect(s.blocks[0].respawnMs).toBe(0);
  });
  it('dashboards no inventário não contam para a mochila', () => {
    const a = atBlock(join('A'));
    a.inventory = Array.from({ length: 5 }, () => ({ kind: 'dashboard' as const, name: 'd' }));
    expect(mineBlock(s, a.id, 0, R0, FILES, D).ok).toBe(true);
  });
});

describe('limpar', () => {
  it('startClean escolhe bruto antes de duvidoso e devolve 3 opções distintas com a certa entre elas', () => {
    const a = atStation(join('A'));
    a.bag = [{ kind: 'dubious', name: 'dub.csv', defectId: 'b' }, raw('c', 'raw.csv')];
    const r = startClean(s, a.id, () => 0.5, D);
    if (!r.ok) throw new Error(r.message);
    expect(r.case.file).toBe('raw.csv');
    expect(r.case.options).toHaveLength(CLEAN_OPTIONS);
    expect(new Set(r.case.options).size).toBe(CLEAN_OPTIONS);
    expect(r.case.options).toContain('L-c');
    expect(r.case.options[s.cleaning!.correct]).toBe('L-c');
    expect(s.cleaning).toMatchObject({ playerId: a.id, bagIndex: 1, remainingMs: CLEAN_TIME_MS });
  });
  it('o CleanCase não contém o defectId nem o índice certo', () => {
    const a = atStation(join('A'));
    a.bag = [raw('c')];
    const r = startClean(s, a.id, R0, D);
    if (!r.ok) throw new Error();
    expect(Object.keys(r.case).sort()).toEqual(['file', 'header', 'options', 'rows', 'timeMs']);
  });
  it('estação ocupada recusa um segundo jogador', () => {
    const a = atStation(join('A')), b = atStation(join('B'));
    a.bag = [raw()]; b.bag = [raw()];
    startClean(s, a.id, R0, D);
    expect(startClean(s, b.id, R0, D)).toMatchObject({ ok: false, message: expect.stringContaining('ocupada') });
  });
  it('sem arquivo para limpar recusa com mensagem', () => {
    const a = atStation(join('A'));
    expect(startClean(s, a.id, R0, D)).toMatchObject({ ok: false, message: expect.stringContaining('Nada para limpar') });
  });
  it('acerto vira clean e conta cleansOk; erro vira dubious', () => {
    const a = atStation(join('A'));
    a.bag = [raw('a'), raw('b')];
    startClean(s, a.id, R0, D);
    expect(answerClean(s, a.id, s.cleaning!.correct, D)).toEqual({ ok: true, correct: 'L-a' });
    expect(a.bag[0].kind).toBe('clean');
    expect(a.stats.cleansOk).toBe(1);
    startClean(s, a.id, R0, D);
    const wrong = (s.cleaning!.correct + 1) % CLEAN_OPTIONS;
    expect(answerClean(s, a.id, wrong, D)).toEqual({ ok: false, correct: 'L-b' });
    expect(a.bag[1].kind).toBe('dubious');
    expect(s.cleaning).toBeNull();
  });
  it('resposta de outro jogador, repetida ou com índice inválido retorna null sem efeito', () => {
    const a = atStation(join('A')), b = join('B');
    a.bag = [raw()];
    startClean(s, a.id, R0, D);
    expect(answerClean(s, b.id, 0, D)).toBeNull();
    expect(answerClean(s, a.id, 3, D)).toBeNull();
    expect(answerClean(s, a.id, 1.5, D)).toBeNull();
    expect(answerClean(s, a.id, -1, D)).toBeNull();
    expect(a.bag[0].kind).toBe('raw');
    expect(answerClean(s, a.id, 0, D)).not.toBeNull();
    expect(answerClean(s, a.id, 0, D)).toBeNull();
  });
  it('tempo acabou: tickMine resolve como erro e libera a estação', () => {
    const a = atStation(join('A'));
    a.bag = [raw('a')];
    startClean(s, a.id, R0, D);
    expect(tickMine(s, CLEAN_TIME_MS - 1, D)).toBeNull();
    expect(tickMine(s, 1, D)).toEqual({ playerId: a.id, result: { ok: false, correct: 'L-a' } });
    expect(a.bag[0].kind).toBe('dubious');
    expect(s.cleaning).toBeNull();
  });
  it('cancelClean devolve o jogador e mantém o arquivo como estava', () => {
    const a = atStation(join('A'));
    a.bag = [raw()];
    startClean(s, a.id, R0, D);
    expect(cancelClean(s)).toBe(a.id);
    expect(a.bag[0].kind).toBe('raw');
    expect(s.cleaning).toBeNull();
    a.bag = [{ kind: 'dubious', name: 'd', defectId: 'a' }];
    startClean(s, a.id, R0, D);
    cancelClean(s);
    expect(a.bag[0].kind).toBe('dubious');
    expect(cancelClean(s)).toBeNull();
  });
  it('limpar de novo um duvidoso pode virar clean', () => {
    const a = atStation(join('A'));
    a.bag = [{ kind: 'dubious', name: 'd', defectId: 'a' }];
    startClean(s, a.id, R0, D);
    answerClean(s, a.id, s.cleaning!.correct, D);
    expect(a.bag[0].kind).toBe('clean');
  });
  it('longe da estação não limpa', () => {
    const a = join('A');
    a.bag = [raw()];
    expect(startClean(s, a.id, R0, D)).toMatchObject({ ok: false, message: 'Chegue mais perto' });
  });
});
