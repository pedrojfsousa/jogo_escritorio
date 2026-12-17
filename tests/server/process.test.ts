import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerPostit, type ServerState } from '../../server/state';
import { disconnectPlayer, joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import {
  boardAction, dealProcess, handOf, interview, npcLeft, passPostits, processPublic, tickProcess,
} from '../../server/process';
import type { NpcTemplate, ProcessTemplate } from '../../server/content';
import { POSTIT_HOLD_OFFLINE_MS, VALIDATE_COOLDOWN_MS } from '../../shared/constants';
import { MAP } from '../../shared/map';

const P: ProcessTemplate[] = ['p1', 'p2', 'p3'].map((id) => ({
  id, name: `Proc ${id}`, steps: [1, 2, 3, 4, 5].map((n) => `${id}-s${n}`), fakes: [`${id}-f1`, `${id}-f2`],
}));
const N: NpcTemplate[] = [0, 1, 2, 3].map((i) => ({ name: `NPC${i}`, lines: [`fala${i}`], asides: [] }));

/** rng determinístico (mulberry32). */
function seeded(seed = 7) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let s: ServerState;
let rng: () => number;

function join(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
}
const atNpc = (p: ServerPlayer, i: number) => Object.assign(p, { x: MAP.npcs[i].x, y: MAP.npcs[i].y + 10 });
const atBoard = (p: ServerPlayer) => Object.assign(p, { x: MAP.processBoard.x, y: MAP.processBoard.y + 20 });
const postits = () => s.process!.postits;
/** Dá ao jogador todos os post-its (verdadeiros e falsos) direto na mão. */
function giveAll(p: ServerPlayer): ServerPostit[] {
  for (const pt of postits()) pt.at = { kind: 'hand', playerId: p.id };
  return postits();
}
const real = (order: number) => postits().find((p) => p.order === order)!;
const fake = () => postits().find((p) => p.order === -1)!;

beforeEach(() => { s = createInitialState(); startSession(s); rng = seeded(); dealProcess(s, P, rng); });

describe('processo do dia', () => {
  it('dealProcess cria 7 post-its, 5 verdadeiros e 2 falsos, distribuídos 2,2,2,1', () => {
    expect(postits()).toHaveLength(7);
    expect(postits().filter((p) => p.order >= 0).map((p) => p.order).sort()).toEqual([0, 1, 2, 3, 4]);
    expect(postits().filter((p) => p.order === -1)).toHaveLength(2);
    expect([0, 1, 2, 3].map((i) => npcLeft(s, i)).sort()).toEqual([1, 2, 2, 2]);
    expect(s.process!.mapped).toBe(false);
  });
  it('ids dos post-its não seguem a ordem das etapas', () => {
    const ids = [0, 1, 2, 3, 4].map((o) => real(o).id);
    expect(ids).not.toEqual([1, 2, 3, 4, 5]);
    expect(new Set(postits().map((p) => p.id)).size).toBe(7);
  });
  it('dias seguidos não repetem processo até esgotar; depois recomeça', () => {
    dealProcess(s, P, rng);
    dealProcess(s, P, rng);
    expect(new Set(s.usedProcesses).size).toBe(3);
    dealProcess(s, P, rng);
    expect(P.map((p) => p.id)).toContain(s.process!.templateId);
    expect(s.usedProcesses).toHaveLength(1);
  });
});

describe('entrevistar', () => {
  it('entrevistar perto dá 1 post-it e conta interviews', () => {
    const a = atNpc(join('A'), 0);
    const before = npcLeft(s, 0);
    const r = interview(s, a.id, 0, rng, N);
    expect(r).toMatchObject({ ok: true, gave: true });
    expect(r.message).toContain('NPC0');
    expect(handOf(s, a.id)).toHaveLength(1);
    expect(npcLeft(s, 0)).toBe(before - 1);
    expect(a.stats.interviews).toBe(1);
  });
  it('longe não faz nada', () => {
    const a = atNpc(join('A'), 1);
    expect(interview(s, a.id, 0, rng, N).ok).toBe(false);
    expect(handOf(s, a.id)).toHaveLength(0);
  });
  it('id inválido não faz nada', () => {
    const a = atNpc(join('A'), 0);
    expect(interview(s, a.id, 9, rng, N).ok).toBe(false);
  });
  it('personagem vazio só fala (gave false)', () => {
    const a = atNpc(join('A'), 0);
    while (npcLeft(s, 0) > 0) interview(s, a.id, 0, rng, N);
    const r = interview(s, a.id, 0, rng, N);
    expect(r).toMatchObject({ ok: true, gave: false });
    expect(r.message).toContain('fala0');
  });
});

describe('passar post-its', () => {
  it('passar move a mão inteira para o colega mais próximo', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    const c = Object.assign(join('C'), { x: a.x + 40, y: a.y });
    b.x = a.x + 10;
    giveAll(a);
    const r = passPostits(s, a.id);
    expect(r).toMatchObject({ ok: true, toId: b.id, count: 7 });
    expect(handOf(s, b.id)).toHaveLength(7);
    expect(handOf(s, a.id)).toHaveLength(0);
    expect(handOf(s, c.id)).toHaveLength(0);
  });
  it('sem ninguém perto recusa', () => {
    const a = atBoard(join('A'));
    Object.assign(join('B'), { x: 40, y: 40 });
    giveAll(a);
    expect(passPostits(s, a.id).ok).toBe(false);
    expect(handOf(s, a.id)).toHaveLength(7);
  });
  it('colega desconectado não recebe', () => {
    const a = atBoard(join('A'));
    atBoard(join('B'));
    disconnectPlayer(s, 'B');
    giveAll(a);
    expect(passPostits(s, a.id).ok).toBe(false);
  });
  it('mão vazia recusa', () => {
    const a = atBoard(join('A'));
    atBoard(join('B'));
    expect(passPostits(s, a.id).ok).toBe(false);
  });
});

describe('quadro', () => {
  it('colocar post-it da mão de outra pessoa é recusado', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(b);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng).ok).toBe(false);
    expect(real(0).at).toEqual({ kind: 'hand', playerId: b.id });
  });
  it('colocar em espaço ocupado é recusado', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng).ok).toBe(true);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(1).id, slot: 0 }, rng).ok).toBe(false);
  });
  it('longe do quadro é recusado', () => {
    const a = atNpc(join('A'), 0);
    giveAll(a);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng).ok).toBe(false);
  });
  it('payload com índice fora da faixa é recusado', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 5 }, rng).ok).toBe(false);
    expect(boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: -1 }, rng).ok).toBe(false);
    expect(boardAction(s, a.id, { type: 'swap', a: 0, b: 1.5 }, rng).ok).toBe(false);
    expect(boardAction(s, a.id, { type: 'nada' } as never, rng).ok).toBe(false);
    expect(boardAction(s, a.id, null as never, rng).ok).toBe(false);
  });
  it('swap troca espaços mantendo quem colocou', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(a);
    boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 1 }, rng);
    expect(boardAction(s, b.id, { type: 'swap', a: 1, b: 3 }, rng).ok).toBe(true);
    expect(real(0).at).toEqual({ kind: 'slot', slot: 3, placedBy: a.id });
  });
  it('return devolve para quem colocou; se desconectado, para quem clicou', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(a);
    boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng);
    boardAction(s, a.id, { type: 'place', postitId: real(1).id, slot: 1 }, rng);
    expect(boardAction(s, b.id, { type: 'return', slot: 0 }, rng).ok).toBe(true);
    expect(real(0).at).toEqual({ kind: 'hand', playerId: a.id });
    disconnectPlayer(s, 'A');
    boardAction(s, b.id, { type: 'return', slot: 1 }, rng);
    expect(real(1).at).toEqual({ kind: 'hand', playerId: b.id });
  });
  it('descartar falso vai para a lixeira e conta fakesDiscarded', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    const f = fake();
    expect(boardAction(s, a.id, { type: 'discard', postitId: f.id }, rng)).toEqual({ ok: true, discard: 'fake' });
    expect(f.at).toEqual({ kind: 'trash' });
    expect(a.stats.fakesDiscarded).toBe(1);
  });
  it('descartar verdadeiro volta para um personagem e conta realsDiscarded', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    expect(boardAction(s, a.id, { type: 'discard', postitId: real(2).id }, rng)).toEqual({ ok: true, discard: 'real' });
    expect(real(2).at.kind).toBe('npc');
    expect(a.stats.realsDiscarded).toBe(1);
  });
  it('descartar post-it de outra pessoa é recusado', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(b);
    expect(boardAction(s, a.id, { type: 'discard', postitId: fake().id }, rng).ok).toBe(false);
  });
});

describe('validar', () => {
  function fill(p: ServerPlayer, order: number[]) {
    order.forEach((o, slot) => boardAction(s, p.id, { type: 'place', postitId: (o === -1 ? fake() : real(o)).id, slot }, rng));
  }
  it('validar com espaço vazio é recusado', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    fill(a, [0, 1, 2, 3]);
    expect(boardAction(s, a.id, { type: 'validate' }, rng).ok).toBe(false);
  });
  it('validação conta acertos e falso no quadro é erro', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    fill(a, [0, 1, 3, 2, -1]);
    expect(boardAction(s, a.id, { type: 'validate' }, rng)).toMatchObject({ ok: true, validation: { correct: 2, mapped: false } });
    expect(s.process!.mapped).toBe(false);
  });
  it('espera de 5 s vale para o time', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(a);
    fill(a, [1, 0, 2, 3, 4]);
    boardAction(s, a.id, { type: 'validate' }, rng);
    expect(s.process!.cooldownMs).toBe(VALIDATE_COOLDOWN_MS);
    expect(boardAction(s, b.id, { type: 'validate' }, rng).ok).toBe(false);
    tickProcess(s, VALIDATE_COOLDOWN_MS, rng);
    expect(boardAction(s, b.id, { type: 'validate' }, rng).ok).toBe(true);
  });
  it('5 certas mapeia e credita por quem colocou', () => {
    const a = atBoard(join('A'));
    const b = atBoard(join('B'));
    giveAll(a);
    fill(a, [0, 1, 2]);
    passPostits(s, a.id);
    fill(b, [0, 1, 2, 3, 4]); // 0..2 já ocupados: só 3 e 4 entram
    const r = boardAction(s, b.id, { type: 'validate' }, rng);
    expect(r).toMatchObject({ ok: true, validation: { correct: 5, mapped: true } });
    if (!r.ok) throw new Error();
    expect(r.validation!.credits).toEqual({ [a.id]: 3, [b.id]: 2 });
    expect(s.process!.mapped).toBe(true);
  });
  it('mapeado recusa novas ações', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    fill(a, [0, 1, 2, 3, 4]);
    boardAction(s, a.id, { type: 'validate' }, rng);
    expect(boardAction(s, a.id, { type: 'swap', a: 0, b: 1 }, rng).ok).toBe(false);
    expect(boardAction(s, a.id, { type: 'discard', postitId: fake().id }, rng).ok).toBe(false);
    atNpc(a, 0);
    expect(interview(s, a.id, 0, rng, N)).toMatchObject({ gave: false });
  });
});

describe('quem cai', () => {
  it('mão de quem caiu fica 30 s e depois volta aos personagens', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng);
    disconnectPlayer(s, 'A');
    tickProcess(s, POSTIT_HOLD_OFFLINE_MS - 1, rng);
    expect(handOf(s, a.id)).toHaveLength(6);
    tickProcess(s, 1, rng);
    expect(handOf(s, a.id)).toHaveLength(0);
    expect(postits().filter((p) => p.at.kind === 'npc')).toHaveLength(6);
    expect(real(0).at).toEqual({ kind: 'slot', slot: 0, placedBy: a.id });
  });
  it('reconectar antes zera a contagem', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    disconnectPlayer(s, 'A');
    tickProcess(s, POSTIT_HOLD_OFFLINE_MS - 1000, rng);
    joinPlayer(s, { code: 'v', name: 'A', avatar: 0, socketId: 'A2' }, 'v');
    tickProcess(s, 1, rng);
    expect(a.offlineMs).toBe(0);
    disconnectPlayer(s, 'A2');
    tickProcess(s, POSTIT_HOLD_OFFLINE_MS - 1000, rng);
    expect(handOf(s, a.id)).toHaveLength(7);
  });
});

describe('o que sai do servidor', () => {
  it('processPublic e handOf não contêm order nem at', () => {
    const a = atBoard(join('A'));
    giveAll(a);
    boardAction(s, a.id, { type: 'place', postitId: real(0).id, slot: 0 }, rng);
    const json = JSON.stringify([processPublic(s, N), handOf(s, a.id)]);
    expect(json).not.toContain('"order"');
    expect(json).not.toContain('"at"');
    const pub = processPublic(s, N)!;
    expect(pub.slots[0]).toEqual({ postit: { id: real(0).id, text: real(0).text }, placedBy: a.id });
    expect(pub.npcs.map((n) => n.name)).toEqual(['NPC0', 'NPC1', 'NPC2', 'NPC3']);
  });
  it('ordem da mão não revela a ordem das etapas (segue o id sorteado)', () => {
    const a = atBoard(join('A'));
    for (const seed of [1, 2, 3, 4, 5]) {
      dealProcess(s, P, seeded(seed));
      giveAll(a);
      const hand = handOf(s, a.id);
      expect(hand.map((h) => h.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      const ordered = [...postits()].sort((x, y) => (x.order === -1 ? 9 : x.order) - (y.order === -1 ? 9 : y.order)).map((p) => p.text);
      expect(hand.map((h) => h.text)).not.toEqual(ordered);
    }
  });
  it('sem processo, processPublic é null', () => {
    s.process = null;
    expect(processPublic(s, N)).toBeNull();
  });
});
