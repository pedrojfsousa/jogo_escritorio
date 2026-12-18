import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { dealMissions } from '../../server/missions';
import {
  beginLabDay, endLabDay, finishRace, labAction, labBox, labPublic, leaveTerminal, openTerminal, tickLab, canSend,
} from '../../server/lab';
import type { Prompts } from '../../server/content';
import {
  LAB_BOX_GAP_MS, LAB_BOX_TIME_MS, LAB_MAX_BOXES, LAB_MAX_SENDS, LAB_RACE_GRACE_MS, LAB_RACE_MS, LAB_TIME_BOX_MAX,
} from '../../shared/constants';
import { MAP } from '../../shared/map';

const PR: Prompts = {
  requests: ['r1', 'r2', 'r3'].map((id) => ({
    id, title: `Pedido ${id}`, phrases: [1, 2, 3, 4, 5].map((n) => `${id}-p${n}`), fakes: [`${id}-f1`, `${id}-f2`],
  })),
  replies: { low: ['low'], mid: ['mid'], high: ['high'], win: ['win'], giveUp: ['giveUp'] },
};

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
/** rng que sorteia sempre o mesmo tipo de caixa (pesos 55/15/15/15). */
const PHRASE = () => 0.1, TOKENS = () => 0.6, POINTS = () => 0.75, TIME = () => 0.9;

function join(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error(r.error);
  return s.players.get(r.playerId)!;
}
const at = (p: ServerPlayer, t: number) => Object.assign(p, { x: MAP.labTerminals[t].x, y: MAP.labTerminals[t].y + 20 });
const run = (p: ServerPlayer) => s.lab.runs.get(p.id)!;
/** Avança a corrida e pega uma caixa. */
function box(p: ServerPlayer, r: () => number = PHRASE) {
  tickLab(s, LAB_BOX_GAP_MS);
  return labBox(s, p.id, r);
}
/** Coloca as cartas visíveis nos espaços na ordem certa (verdadeiras pela ordem). */
function placeCorrect(p: ServerPlayer) {
  const cards = run(p).cards.filter((c) => c.order >= 0).sort((a, b) => a.order - b.order);
  cards.forEach((c, i) => labAction(s, p.id, { type: 'place', cardId: c.id, slot: i }, PR.replies, rng));
}
function openBuild(p: ServerPlayer, t = 0) {
  at(p, t);
  openTerminal(s, p.id, t, PR, rng, true);
  for (let i = 0; i < 7; i++) box(p);
}

beforeEach(() => { s = createInitialState(); startSession(s); rng = seeded(); });

describe('abrir o terminal', () => {
  it('abre corrida no terminal livre e ocupa o terminal', () => {
    const a = at(join('Ana'), 1);
    expect(openTerminal(s, a.id, 1, PR, rng, true)).toEqual({ kind: 'race', timeMs: LAB_RACE_MS });
    expect(s.lab.terminals[1]).toBe(a.id);
    expect(run(a).stage).toBe('race');
  });
  it('segundo jogador no mesmo terminal: Terminal ocupado, pegue outro', () => {
    const a = at(join('Ana'), 0), b = at(join('Bia'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    expect(openTerminal(s, b.id, 0, PR, rng, true)).toEqual({ kind: 'fail', message: 'Terminal ocupado, pegue outro' });
    expect(s.lab.runs.has(b.id)).toBe(false);
  });
  it('longe do terminal não abre', () => {
    const a = join('Ana');
    expect(openTerminal(s, a.id, 0, PR, rng, true).kind).toBe('fail');
    expect(s.lab.terminals[0]).toBeNull();
  });
  it('terminal inválido não abre', () => {
    const a = at(join('Ana'), 0);
    expect(openTerminal(s, a.id, 7, PR, rng, true).kind).toBe('fail');
    expect(openTerminal(s, a.id, 0.5, PR, rng, true).kind).toBe('fail');
  });
  it('sem tokens para a corrida: noTokens e nada é criado', () => {
    const a = at(join('Ana'), 0);
    expect(openTerminal(s, a.id, 0, PR, rng, false)).toEqual({ kind: 'noTokens' });
    expect(s.lab.runs.has(a.id)).toBe(false);
    expect(s.lab.terminals[0]).toBeNull();
  });
  it('depois de done: Você já vibecodou hoje. Volte amanhã.', () => {
    const a = join('Ana');
    openBuild(a);
    placeCorrect(a);
    labAction(s, a.id, { type: 'send' }, PR.replies, rng);
    leaveTerminal(s, a.id);
    expect(openTerminal(s, a.id, 0, PR, rng, true)).toEqual({ kind: 'fail', message: 'Você já vibecodou hoje. Volte amanhã.' });
  });
  it('pedidos não repetem no mesmo dia enquanto houver outros', () => {
    const ps = ['Ana', 'Bia', 'Caio'].map(join);
    ps.forEach((p, i) => { at(p, i); openTerminal(s, p.id, i, PR, rng, true); });
    expect(new Set(ps.map((p) => run(p).requestId)).size).toBe(3);
  });
  it('em outro dia, a pessoa recebe um pedido que ainda não teve', () => {
    const a = join('Ana');
    const had = new Set<string>();
    for (let day = 0; day < 3; day++) {
      at(a, 0);
      openTerminal(s, a.id, 0, PR, rng, true);
      expect(had.has(run(a).requestId)).toBe(false);
      had.add(run(a).requestId);
      leaveTerminal(s, a.id);
      beginLabDay(s);
    }
    expect(had.size).toBe(3);
  });
  it('quem já ocupa um terminal não abre outro', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    at(a, 1);
    expect(openTerminal(s, a.id, 1, PR, rng, true).kind).toBe('fail');
    expect(s.lab.terminals[1]).toBeNull();
  });
});

describe('corrida', () => {
  it('labBox revela frases na ordem de revealQueue', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    const q = [...run(a).revealQueue];
    const texts = [0, 1, 2].map(() => box(a)!.box);
    expect(texts).toEqual(q.slice(0, 3).map((id) => ({ kind: 'phrase', text: run(a).cards.find((c) => c.id === id)!.text })));
  });
  it('caixas mais rápidas que LAB_BOX_GAP_MS são ignoradas', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    expect(box(a)).not.toBeNull();
    expect(labBox(s, a.id, PHRASE)).toBeNull();
  });
  it('caixa depois do prazo é ignorada', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    run(a).race!.elapsedMs = LAB_RACE_MS + LAB_RACE_GRACE_MS + 1;
    expect(labBox(s, a.id, PHRASE)).toBeNull();
  });
  it('no máximo LAB_MAX_BOXES caixas por corrida', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    run(a).race!.boxes = LAB_MAX_BOXES;
    expect(box(a, POINTS)).toBeNull();
  });
  it('caixa de tempo estende o prazo e vira pontos depois de LAB_TIME_BOX_MAX', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    for (let i = 0; i < LAB_TIME_BOX_MAX; i++) expect(box(a, TIME)!.box).toEqual({ kind: 'time', ms: LAB_BOX_TIME_MS });
    expect(run(a).race!.deadlineMs).toBe(LAB_RACE_MS + LAB_TIME_BOX_MAX * LAB_BOX_TIME_MS);
    expect(box(a, TIME)!.box.kind).toBe('points');
  });
  it('caixas de tokens e de pontos', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    expect(box(a, TOKENS)!.box.kind).toBe('tokens');
    expect(box(a, POINTS)!.box.kind).toBe('points');
  });
  it('revelar a última frase termina a corrida', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    const outs = Array.from({ length: 7 }, () => box(a)!);
    expect(outs.slice(0, 6).every((o) => !o.allRevealed)).toBe(true);
    expect(outs[6].allRevealed).toBe(true);
    expect(run(a).stage).toBe('build');
  });
  it('labBox fora da corrida é ignorado', () => {
    const a = join('Ana');
    openBuild(a);
    expect(box(a)).toBeNull();
  });
  it('finishRace: verdadeiras não reveladas viram corrompidas, intrusas não reveladas somem', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    box(a); box(a);
    const revealed = run(a).cards.filter((c) => c.revealed).map((c) => c.id);
    expect(finishRace(s, a.id)).toBe(true);
    const pub = labPublic(s, a.id)!;
    expect(pub.stage).toBe('build');
    const trues = run(a).cards.filter((c) => c.order >= 0).map((c) => c.id);
    const visible = new Set([...revealed, ...trues]);
    expect(pub.cards.map((c) => c.id).sort()).toEqual([...visible].sort());
    for (const c of pub.cards) expect(c.text === null).toBe(!revealed.includes(c.id));
  });
});

describe('montagem', () => {
  it('send com espaço vazio é ignorado', () => {
    const a = join('Ana');
    openBuild(a);
    expect(canSend(s, a.id)).toBe(false);
    expect(labAction(s, a.id, { type: 'send' }, PR.replies, rng)).toBeNull();
    expect(run(a).sends).toBe(0);
  });
  it('cores: verde, amarelo, preto', () => {
    const a = join('Ana');
    openBuild(a);
    const r = run(a);
    const byOrder = (o: number) => r.cards.find((c) => c.order === o)!.id;
    const fake = r.cards.find((c) => c.order === -1)!.id;
    const ids = [byOrder(0), byOrder(2), byOrder(1), fake, byOrder(4)];
    ids.forEach((id, slot) => labAction(s, a.id, { type: 'place', cardId: id, slot }, PR.replies, rng));
    expect(canSend(s, a.id)).toBe(true);
    const out = labAction(s, a.id, { type: 'send' }, PR.replies, rng)!;
    expect(out.sent!.colors).toEqual(['green', 'yellow', 'yellow', 'black', 'green']);
    expect(out.sent!.won).toBe(false);
    expect(r.reply).toBe('mid');
  });
  it('corrompida em lugar certo revela o texto', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    finishRace(s, a.id);
    placeCorrect(a);
    expect(labPublic(s, a.id)!.cards.every((c) => c.text === null)).toBe(true);
    labAction(s, a.id, { type: 'send' }, PR.replies, rng);
    expect(labPublic(s, a.id)!.cards.every((c) => c.text !== null)).toBe(true);
  });
  it('acerto: done, won, stats.apps e progresso da missão vibe', () => {
    dealMissions(s, [{ id: 'v', type: 'vibe', title: 'V', description: '', perPlayer: 1, deadlineMin: 1080, mudancinhaText: 'm' }], rng);
    const a = join('Ana');
    openBuild(a);
    placeCorrect(a);
    const out = labAction(s, a.id, { type: 'send' }, PR.replies, rng)!;
    expect(out.sent).toEqual({ colors: Array(5).fill('green'), won: true, gaveUp: false, sends: 1 });
    expect(run(a).stage).toBe('done');
    expect(run(a).reply).toBe('win');
    expect(a.stats.apps).toBe(1);
    expect(s.missions[0].progress).toBe(1);
  });
  it('6 envios errados: done, giveUp, stats.chamados', () => {
    const a = join('Ana');
    openBuild(a);
    const r = run(a);
    const ids = r.cards.filter((c) => c.order >= 0).sort((x, y) => y.order - x.order).map((c) => c.id);
    ids.forEach((id, slot) => labAction(s, a.id, { type: 'place', cardId: id, slot }, PR.replies, rng));
    let out;
    for (let i = 0; i < LAB_MAX_SENDS; i++) out = labAction(s, a.id, { type: 'send' }, PR.replies, rng);
    expect(out!.sent!.gaveUp).toBe(true);
    expect(r.stage).toBe('done');
    expect(r.won).toBe(false);
    expect(r.reply).toBe('giveUp');
    expect(a.stats.chamados).toBe(1);
    expect(labAction(s, a.id, { type: 'send' }, PR.replies, rng)).toBeNull();
  });
  it('place em espaço cheio devolve a carta anterior à gaveta', () => {
    const a = join('Ana');
    openBuild(a);
    const [c1, c2] = run(a).cards;
    labAction(s, a.id, { type: 'place', cardId: c1.id, slot: 0 }, PR.replies, rng);
    labAction(s, a.id, { type: 'place', cardId: c2.id, slot: 0 }, PR.replies, rng);
    expect(run(a).slots).toEqual([c2.id, null, null, null, null]);
  });
  it('place de carta já num espaço a move; swap e return', () => {
    const a = join('Ana');
    openBuild(a);
    const [c1, c2] = run(a).cards;
    labAction(s, a.id, { type: 'place', cardId: c1.id, slot: 0 }, PR.replies, rng);
    labAction(s, a.id, { type: 'place', cardId: c1.id, slot: 2 }, PR.replies, rng);
    expect(run(a).slots).toEqual([null, null, c1.id, null, null]);
    labAction(s, a.id, { type: 'place', cardId: c2.id, slot: 4 }, PR.replies, rng);
    labAction(s, a.id, { type: 'swap', a: 2, b: 4 }, PR.replies, rng);
    expect(run(a).slots).toEqual([null, null, c2.id, null, c1.id]);
    labAction(s, a.id, { type: 'return', slot: 4 }, PR.replies, rng);
    expect(run(a).slots).toEqual([null, null, c2.id, null, null]);
  });
  it('intrusa não revelada não pode ser colocada', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    finishRace(s, a.id);
    const fake = run(a).cards.find((c) => c.order === -1)!;
    labAction(s, a.id, { type: 'place', cardId: fake.id, slot: 0 }, PR.replies, rng);
    expect(run(a).slots[0]).toBeNull();
  });
  it('labAction de quem não está no terminal é ignorada', () => {
    const a = join('Ana');
    openBuild(a);
    leaveTerminal(s, a.id);
    const c = run(a).cards[0];
    expect(labAction(s, a.id, { type: 'place', cardId: c.id, slot: 0 }, PR.replies, rng)).toBeNull();
    expect(run(a).slots[0]).toBeNull();
  });
  it('labAction com payload inválido é ignorada', () => {
    const a = join('Ana');
    openBuild(a);
    for (const bad of [{ type: 'place', cardId: 99, slot: 0 }, { type: 'place', cardId: 0, slot: 9 }, { type: 'swap', a: 1, b: 1 }, { type: 'x' }, null]) {
      labAction(s, a.id, bad as never, PR.replies, rng);
    }
    expect(run(a).slots).toEqual([null, null, null, null, null]);
  });
});

describe('sair, interrupções e o dia', () => {
  it('leaveTerminal na corrida fecha com o revelado e libera o terminal', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    box(a);
    leaveTerminal(s, a.id);
    expect(s.lab.terminals[0]).toBeNull();
    expect(run(a).stage).toBe('build');
    expect(run(a).cards.filter((c) => c.revealed)).toHaveLength(1);
  });
  it('montagem fica guardada e retoma em outro terminal', () => {
    const a = join('Ana');
    openBuild(a, 0);
    const c = run(a).cards[0];
    labAction(s, a.id, { type: 'place', cardId: c.id, slot: 3 }, PR.replies, rng);
    leaveTerminal(s, a.id);
    at(a, 2);
    expect(openTerminal(s, a.id, 2, PR, rng, false)).toEqual({ kind: 'build' });
    expect(s.lab.terminals[2]).toBe(a.id);
    expect(run(a).slots[3]).toBe(c.id);
  });
  it('tickLab encerra corrida vencida', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    expect(tickLab(s, LAB_RACE_MS)).toEqual([]);
    expect(tickLab(s, LAB_RACE_GRACE_MS + 1)).toEqual([a.id]);
    expect(run(a).stage).toBe('build');
    expect(s.lab.terminals[0]).toBe(a.id);
  });
  it('endLabDay descarta montagem sem stats e devolve os ids', () => {
    const a = join('Ana'), b = join('Bia');
    openBuild(a, 0);
    openBuild(b, 1);
    placeCorrect(b);
    labAction(s, b.id, { type: 'send' }, PR.replies, rng);
    expect(endLabDay(s)).toEqual([a.id]);
    expect(s.lab.terminals).toEqual([null, null, null]);
    expect(a.stats.chamados).toBe(0);
    expect(labPublic(s, a.id)).toBeNull();
  });
  it('beginLabDay zera o dia', () => {
    const a = join('Ana');
    openBuild(a);
    placeCorrect(a);
    labAction(s, a.id, { type: 'send' }, PR.replies, rng);
    beginLabDay(s);
    expect(s.lab.runs.size).toBe(0);
    expect(s.lab.usedToday).toEqual([]);
    at(a, 0);
    expect(openTerminal(s, a.id, 0, PR, rng, true).kind).toBe('race');
  });
  it('labPublic nunca expõe order nem texto de corrompida', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    box(a);
    finishRace(s, a.id);
    const pub = labPublic(s, a.id)!;
    expect(JSON.stringify(pub)).not.toMatch(/order|revealed/);
    const hidden = run(a).cards.filter((c) => !c.revealed && c.order >= 0).map((c) => c.text);
    for (const h of hidden) expect(JSON.stringify(pub)).not.toContain(h);
    expect(pub.terminal).toBe(0);
  });
  it('na corrida o público só mostra as frases reveladas', () => {
    const a = at(join('Ana'), 0);
    openTerminal(s, a.id, 0, PR, rng, true);
    box(a);
    expect(labPublic(s, a.id)!.cards).toHaveLength(1);
  });
});
