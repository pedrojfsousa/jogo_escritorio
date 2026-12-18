import { describe, it, expect } from 'vitest';
import { ICON_LEGEND, TUTORIAL_ORDER, dueTutorials, missionHowTo, type TutorialId } from '../../client/tutorial/logic';
import { MAP } from '../../shared/map';
import type { Mission, PlayerPublic, Snapshot, SummonPublic } from '../../shared/types';

const ME = 'me';
function player(over: Partial<PlayerPublic> = {}): PlayerPublic {
  return {
    id: ME, name: 'Eu', avatar: 0, x: 0, y: 0, dir: 'down', moving: false, connected: true, isHost: false, frozen: false,
    inventory: [], points: 0, tokens: 100, tokensMax: 100, locked: false, bag: [], hand: [], hints: [], lab: null, tasks: [], ...over,
  };
}
function snap(over: Partial<Snapshot> = {}, me: Partial<PlayerPublic> = {}): Snapshot {
  return {
    phase: 'day', paused: false, surprises: true, labTerminals: [null, null, null], day: 1, minuteOfDay: 600, players: [player(me)], plots: MAP.plots.map((p) => ({
      ...p, state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0, boost: null,
    })),
    missions: [], entregas: 0, moral: 50, summon: null, blocks: [], station: { busyBy: null }, process: null,
    daily: null, ceremony: null, dailyRemainingMs: 0, dailyReady: [], topSpenderId: null,
    relax: { worth: false, moralLeft: 10, pong: { queue: [], match: null }, chairs: { queue: [], match: null }, arcade: { player: null, elapsedMs: 0, worth: false, record: null }, potato: { queue: [], match: null } },
    rules: { groupAreas: ['plantacao', 'mina', 'lab', 'pantano', 'reuniao'], individualTasks: 2, days: 5, dayMinutes: 10, surprises: 8 }, ...over,
  };
}
const FAR = { x: 19.5 * 32, y: 16.5 * 32 }; // spawn, longe de tudo
const ALL_BUT = (...keep: TutorialId[]) => new Set(TUTORIAL_ORDER.filter((t) => !keep.includes(t)));
const center = (id: string) => {
  const r = MAP.zones.find((z) => z.id === id)!.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};
const summon = (called: string[], kind: SummonPublic['kind'] = 'lecture'): SummonPublic => ({
  kind, align: null, phase: 'calling', calledIds: called, arrivedIds: [], remainingMs: 1000, title: 't', text: 'x', teamTaps: 0, tapsPerCut: 30, taps: {},
});

describe('dueTutorials', () => {
  it('fora do dia, em pausa ou sem posição nada está devido', () => {
    const none = new Set<TutorialId>();
    expect(dueTutorials(snap({ phase: 'lobby' }), FAR, ME, none)).toEqual([]);
    expect(dueTutorials(snap({ phase: 'daily' }), FAR, ME, none)).toEqual([]);
    expect(dueTutorials(snap({ paused: true }), FAR, ME, none)).toEqual([]);
    expect(dueTutorials(snap(), null, ME, none)).toEqual([]);
    expect(dueTutorials(snap(), FAR, null, none)).toEqual([]);
  });
  it('no dia, inicio está devido; visto, some', () => {
    expect(dueTutorials(snap(), FAR, ME, new Set())).toEqual(['inicio']);
    expect(dueTutorials(snap(), FAR, ME, new Set<TutorialId>(['inicio']))).toEqual([]);
  });
  it('perto de um canteiro dispara plantacao; longe não', () => {
    const p = MAP.plots[0];
    expect(dueTutorials(snap(), { x: p.x, y: p.y + 20 }, ME, ALL_BUT('plantacao'))).toEqual(['plantacao']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('plantacao'))).toEqual([]);
  });
  it('tokens abaixo do máximo dispara tokens', () => {
    expect(dueTutorials(snap({}, { tokens: 95 }), FAR, ME, ALL_BUT('tokens'))).toEqual(['tokens']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('tokens'))).toEqual([]);
  });
  it('convocação que chama o jogador dispara convocacao; que chama outro, não', () => {
    expect(dueTutorials(snap({ summon: summon([ME]) }), FAR, ME, ALL_BUT('convocacao'))).toEqual(['convocacao']);
    expect(dueTutorials(snap({ summon: summon(['outro']) }), FAR, ME, ALL_BUT('convocacao'))).toEqual([]);
  });
  it('chamado para a mudancinha dispara mudanca; chamado para outro, não', () => {
    expect(dueTutorials(snap({ summon: summon([ME], 'change') }), FAR, ME, ALL_BUT('mudanca'))).toEqual(['mudanca']);
    expect(dueTutorials(snap({ summon: summon(['outro'], 'change') }), FAR, ME, ALL_BUT('mudanca'))).toEqual([]);
    expect(dueTutorials(snap({ summon: summon([ME], 'change') }), FAR, ME, ALL_BUT('mudanca', 'convocacao', 'reuniao'))).toEqual(['mudanca']);
  });
  it('chamado para alinhamento dispara reuniao, não convocacao', () => {
    const sn = snap({ summon: summon([ME], 'alignment') });
    expect(dueTutorials(sn, FAR, ME, ALL_BUT('reuniao', 'convocacao'))).toEqual(['reuniao']);
    expect(dueTutorials(snap({ summon: summon(['outro'], 'alignment') }), FAR, ME, ALL_BUT('reuniao'))).toEqual([]);
  });
  it('chamado para palestra dispara convocacao, não reuniao', () => {
    expect(dueTutorials(snap({ summon: summon([ME]) }), FAR, ME, ALL_BUT('reuniao', 'convocacao'))).toEqual(['convocacao']);
  });
  it('dentro da Mina dispara mina; dentro do Pântano dispara pantano', () => {
    expect(dueTutorials(snap(), center('mina'), ME, ALL_BUT('mina'))).toEqual(['mina']);
    expect(dueTutorials(snap(), center('processos'), ME, ALL_BUT('pantano'))).toEqual(['pantano']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('mina', 'pantano'))).toEqual([]);
  });
  it('perto do balcão da Diretoria dispara loja; longe, não', () => {
    const near = { x: MAP.shop.x, y: MAP.shop.y + 40 };
    expect(dueTutorials(snap(), near, ME, ALL_BUT('loja'))).toEqual(['loja']);
    expect(dueTutorials(snap(), { x: MAP.shop.x, y: MAP.shop.y + 120 }, ME, ALL_BUT('loja'))).toEqual([]);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('loja'))).toEqual([]);
    expect(TUTORIAL_ORDER.indexOf('loja')).toBe(TUTORIAL_ORDER.indexOf('mudanca') + 1);
  });
  it('dentro da Sala de Descompressão dispara descompressao', () => {
    expect(dueTutorials(snap(), center('descompressao'), ME, ALL_BUT('descompressao'))).toEqual(['descompressao']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('descompressao'))).toEqual([]);
  });
  it('perto do Head de Dados dispara datalake; longe, não', () => {
    const near = { x: MAP.lake.head.x - 40, y: MAP.lake.head.y };
    expect(dueTutorials(snap(), near, ME, ALL_BUT('datalake'))).toEqual(['datalake']);
    expect(dueTutorials(snap(), { x: MAP.lake.head.x - 150, y: MAP.lake.head.y }, ME, ALL_BUT('datalake'))).toEqual([]);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('datalake'))).toEqual([]);
    expect(TUTORIAL_ORDER.at(-1)).toBe('datalake');
  });
  it('vários devidos saem na ordem de TUTORIAL_ORDER', () => {
    const due = dueTutorials(snap({ summon: summon([ME]) }, { tokens: 50 }), center('mina'), ME, new Set());
    expect(due).toEqual(['inicio', 'tokens', 'convocacao', 'mina']);
  });
});

describe('textos', () => {
  it('entrar no Laboratório mostra o cartão laboratorio', () => {
    expect(dueTutorials(snap(), center('vibecoding'), ME, ALL_BUT('laboratorio'))).toEqual(['laboratorio']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('laboratorio'))).toEqual([]);
  });
  it('missionHowTo cobre os 6 tipos e tipo desconhecido não quebra', () => {
    for (const t of ['harvest', 'clean', 'clean-harvest', 'vibe', 'process', 'align']) {
      const h = missionHowTo(t);
      expect(h.howTo.length).toBeGreaterThan(0);
      expect(h.unit.length).toBeGreaterThan(0);
    }
    expect(missionHowTo('clean').unit).toContain('dados limpos');
    expect(missionHowTo('xyz')).toEqual({ howTo: '', unit: 'feitos' });
  });
  it('ICON_LEGEND tem os 25 ícones sem repetir, incluindo 🔎, 🃏, 💸, 🏓, 🪑, 🕹️, 🔥, 🧑‍💼 e os do Laboratório', () => {
    expect(ICON_LEGEND).toHaveLength(25);
    expect(ICON_LEGEND.map((i) => i.icon)).toContain('🔎');
    for (const ic of ['🃏', '💸', '🏓', '🪑', '🕹️', '🔥', '🧑‍💼']) expect(ICON_LEGEND.map((i) => i.icon)).toContain(ic);
    for (const ic of ['🐛', '🎁', '🟩', '🟨', '⬛']) expect(ICON_LEGEND.map((i) => i.icon)).toContain(ic);
    expect(new Set(ICON_LEGEND.map((i) => i.icon)).size).toBe(25);
    for (const i of ICON_LEGEND) expect(i.desc.length).toBeGreaterThan(0);
  });
});
