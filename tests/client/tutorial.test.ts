import { describe, it, expect } from 'vitest';
import { ICON_LEGEND, TUTORIAL_ORDER, dueTutorials, missionHowTo, type TutorialId } from '../../client/tutorial/logic';
import { MAP } from '../../shared/map';
import type { Mission, PlayerPublic, Snapshot, SummonPublic } from '../../shared/types';

const ME = 'me';
function player(over: Partial<PlayerPublic> = {}): PlayerPublic {
  return {
    id: ME, name: 'Eu', avatar: 0, x: 0, y: 0, dir: 'down', moving: false, connected: true, isHost: false, frozen: false,
    inventory: [], points: 0, tokens: 100, tokensMax: 100, locked: false, bag: [], hand: [], hints: [], ...over,
  };
}
function snap(over: Partial<Snapshot> = {}, me: Partial<PlayerPublic> = {}): Snapshot {
  return {
    phase: 'day', paused: false, day: 1, minuteOfDay: 600, players: [player(me)], plots: MAP.plots.map((p) => ({
      ...p, state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0, boost: null,
    })),
    missions: [], entregas: 0, moral: 50, summon: null, blocks: [], station: { busyBy: null }, process: null,
    meeting: { present: 0, required: 1, heldMs: 0 }, daily: null, ceremony: null, ...over,
  };
}
const FAR = { x: 19.5 * 32, y: 16.5 * 32 }; // spawn, longe de tudo
const ALL_BUT = (...keep: TutorialId[]) => new Set(TUTORIAL_ORDER.filter((t) => !keep.includes(t)));
const center = (id: string) => {
  const r = MAP.zones.find((z) => z.id === id)!.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};
const meeting = (status: Mission['status']): Mission => ({
  id: 'm', templateId: 'm', type: 'meeting', title: 'R', description: '', target: 1, progress: 0, deadlineMin: 900, status, mudancinha: false,
});
const summon = (called: string[]): SummonPublic => ({
  phase: 'calling', calledIds: called, arrivedIds: [], remainingMs: 1000, title: 't', text: 'x', teamTaps: 0, tapsPerCut: 30, taps: {},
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
  it('reunião ativa e dentro da sala dispara reuniao; sem missão ativa, não', () => {
    const room = center('central');
    const inRoom = { x: MAP.meetingRoom.x + MAP.meetingRoom.w / 2, y: MAP.meetingRoom.y + MAP.meetingRoom.h / 2 };
    expect(dueTutorials(snap({ missions: [meeting('active')] }), inRoom, ME, ALL_BUT('reuniao'))).toEqual(['reuniao']);
    expect(dueTutorials(snap({ missions: [meeting('done')] }), inRoom, ME, ALL_BUT('reuniao'))).toEqual([]);
    expect(dueTutorials(snap({ missions: [meeting('active')] }), { x: room.x, y: MAP.meetingRoom.y + MAP.meetingRoom.h + 200 }, ME, ALL_BUT('reuniao'))).toEqual([]);
  });
  it('convocação que chama o jogador dispara convocacao; que chama outro, não', () => {
    expect(dueTutorials(snap({ summon: summon([ME]) }), FAR, ME, ALL_BUT('convocacao'))).toEqual(['convocacao']);
    expect(dueTutorials(snap({ summon: summon(['outro']) }), FAR, ME, ALL_BUT('convocacao'))).toEqual([]);
  });
  it('dentro da Mina dispara mina; dentro do Pântano dispara pantano', () => {
    expect(dueTutorials(snap(), center('mina'), ME, ALL_BUT('mina'))).toEqual(['mina']);
    expect(dueTutorials(snap(), center('processos'), ME, ALL_BUT('pantano'))).toEqual(['pantano']);
    expect(dueTutorials(snap(), FAR, ME, ALL_BUT('mina', 'pantano'))).toEqual([]);
  });
  it('vários devidos saem na ordem de TUTORIAL_ORDER', () => {
    const due = dueTutorials(snap({ summon: summon([ME]) }, { tokens: 50 }), center('mina'), ME, new Set());
    expect(due).toEqual(['inicio', 'tokens', 'convocacao', 'mina']);
  });
});

describe('textos', () => {
  it('missionHowTo cobre os 4 tipos e tipo desconhecido não quebra', () => {
    for (const t of ['harvest', 'meeting', 'clean', 'clean-harvest']) {
      const h = missionHowTo(t);
      expect(h.howTo.length).toBeGreaterThan(0);
      expect(h.unit.length).toBeGreaterThan(0);
    }
    expect(missionHowTo('clean').unit).toContain('dados limpos');
    expect(missionHowTo('xyz')).toEqual({ howTo: '', unit: 'feitos' });
  });
  it('ICON_LEGEND tem os 13 ícones sem repetir, incluindo 🔎', () => {
    expect(ICON_LEGEND).toHaveLength(13);
    expect(ICON_LEGEND.map((i) => i.icon)).toContain('🔎');
    expect(new Set(ICON_LEGEND.map((i) => i.icon)).size).toBe(13);
    for (const i of ICON_LEGEND) expect(i.desc.length).toBeGreaterThan(0);
  });
});
