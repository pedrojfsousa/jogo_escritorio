import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { interactPlot, tickFarm } from '../../server/farm';
import { DUBIOUS_DASHBOARD_NAME, GROW_MS, WATER_DURATION_MS, WITHER_DRY_MS } from '../../shared/constants';

let s: ServerState;
const rng = () => 0;
const names = ['Dash A', 'Dash B'];

function player(name: string): ServerPlayer {
  const r = joinPlayer(s, { code: 'v', name, avatar: 0, socketId: name }, 'v');
  if (!r.ok) throw new Error();
  const p = s.players.get(r.playerId)!;
  p.x = s.plots[0].x; p.y = s.plots[0].y + 20;
  return p;
}

beforeEach(() => { s = createInitialState(); s.phase = 'day'; });

describe('interactPlot', () => {
  it('jogador longe não interage', () => {
    const p = player('A');
    p.x += 200;
    expect(interactPlot(s, p.id, 0, rng, names)).toMatchObject({ ok: false, message: 'Chegue mais perto' });
  });
  it('plantar marca growing, plantedBy, molhado e stats.plants++', () => {
    const p = player('A');
    expect(interactPlot(s, p.id, 0, rng, names).ok).toBe(true);
    expect(s.plots[0]).toMatchObject({ state: 'growing', plantedBy: p.id, wetMs: WATER_DURATION_MS });
    expect(p.stats.plants).toBe(1);
  });
  it('regar canteiro de outro incrementa waterings e wateredOthers', () => {
    const a = player('A'), b = player('B');
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].wetMs = 0;
    interactPlot(s, b.id, 0, rng, names);
    expect(s.plots[0].wetMs).toBe(WATER_DURATION_MS);
    expect(b.stats).toMatchObject({ waterings: 1, wateredOthers: 1 });
    interactPlot(s, a.id, 0, rng, names);
    expect(a.stats).toMatchObject({ waterings: 1, wateredOthers: 0 });
  });
  it('dia de 3 min: o tempo de crescimento para o bônus vem na escala do dia de 10 min', () => {
    s.rules = { ...s.rules, dayMinutes: 3 };
    const a = player('A');
    s.plots[0].state = 'ready';
    s.plots[0].plantedAtMs = 0;
    s.activeMs = 30_000;
    expect(interactPlot(s, a.id, 0, rng, names).growMs).toBeCloseTo(100_000);
  });
  it('colher ready adiciona item, stats.harvests++, canteiro volta a empty', () => {
    const a = player('A');
    s.plots[0].state = 'ready';
    const r = interactPlot(s, a.id, 0, rng, names);
    expect(r.harvested).toEqual({ kind: 'dashboard', name: 'Dash A' });
    expect(a.inventory).toEqual([{ kind: 'dashboard', name: 'Dash A' }]);
    expect(a.stats.harvests).toBe(1);
    expect(s.harvestsToday).toBe(1);
    expect(s.plots[0]).toMatchObject({ state: 'empty', plantedBy: null, growthMs: 0 });
  });
  it('segunda colheita do mesmo canteiro falha', () => {
    const a = player('A'), b = player('B');
    s.plots[0].state = 'ready';
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].state = 'empty';
    // b viu o canteiro pronto no snapshot anterior; a intenção (expect) é colher, não plantar
    expect(interactPlot(s, b.id, 0, rng, names, 'ready')).toMatchObject({ ok: false, message: 'Alguém já colheu esse' });
  });
  it('limpar withered volta a empty e stats.cleared++', () => {
    const a = player('A');
    s.plots[0].state = 'withered';
    interactPlot(s, a.id, 0, rng, names);
    expect(s.plots[0].state).toBe('empty');
    expect(a.stats.cleared).toBe(1);
  });
  it('jogador congelado não interage', () => {
    const a = player('A');
    a.frozen = true;
    expect(interactPlot(s, a.id, 0, rng, names).ok).toBe(false);
  });
  it('canteiro inexistente não quebra', () => {
    const a = player('A');
    expect(interactPlot(s, a.id, 99, rng, names).ok).toBe(false);
  });
});

describe('tickFarm', () => {
  it('cresce só enquanto molhado', () => {
    const a = player('A');
    interactPlot(s, a.id, 0, rng, names);
    tickFarm(s, 80_000, vi.fn());
    expect(s.plots[0]).toMatchObject({ state: 'growing', growthMs: WATER_DURATION_MS, wetMs: 0, dryMs: 50_000 });
  });
  it('fica pronto após GROW_MS molhado', () => {
    const a = player('A');
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].wetMs = GROW_MS;
    tickFarm(s, GROW_MS, vi.fn());
    expect(s.plots[0].state).toBe('ready');
  });
  it('dia de 3 min: a plantação anda 10/3 vezes mais rápido (pronto em 30% do tempo)', () => {
    s.rules = { ...s.rules, dayMinutes: 3 };
    const a = player('A');
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].wetMs = GROW_MS;
    tickFarm(s, GROW_MS * 0.3 - 1000, vi.fn());
    expect(s.plots[0].state).toBe('growing');
    tickFarm(s, 1000, vi.fn());
    expect(s.plots[0].state).toBe('ready');
  });
  it('dia de 3 min: a rega também acaba proporcionalmente mais rápido', () => {
    s.rules = { ...s.rules, dayMinutes: 3 };
    const a = player('A');
    interactPlot(s, a.id, 0, rng, names);
    tickFarm(s, WATER_DURATION_MS * 0.3, vi.fn());
    expect(s.plots[0].wetMs).toBeCloseTo(0);
  });
  it('murcha após WITHER_DRY_MS seco, chamando onWithered uma vez', () => {
    const a = player('A');
    interactPlot(s, a.id, 0, rng, names);
    const onW = vi.fn();
    tickFarm(s, WATER_DURATION_MS, onW);
    tickFarm(s, WITHER_DRY_MS, onW);
    tickFarm(s, WITHER_DRY_MS, onW);
    expect(s.plots[0].state).toBe('withered');
    expect(onW).toHaveBeenCalledOnce();
    expect(a.stats.withered).toBe(1);
  });
  it('canteiro ready não murcha', () => {
    s.plots[0].state = 'ready';
    tickFarm(s, WITHER_DRY_MS * 3, vi.fn());
    expect(s.plots[0].state).toBe('ready');
  });
});

describe('ids inválidos', () => {
  it('id "length", "constructor", negativo ou fracionário não quebra', () => {
    const a = player('A');
    for (const id of ['length', 'constructor', -1, 1.5] as unknown as number[]) {
      expect(interactPlot(s, a.id, id, rng, names)).toMatchObject({ ok: false });
    }
  });
});

describe('dados para pontuação', () => {
  it('plantar grava plantedAtMs; colher devolve action e growMs', () => {
    const a = player('A');
    s.activeMs = 1000;
    expect(interactPlot(s, a.id, 0, rng, names)).toMatchObject({ action: 'plant' });
    expect(s.plots[0].plantedAtMs).toBe(1000);
    s.plots[0].state = 'ready';
    s.activeMs = 95_000;
    expect(interactPlot(s, a.id, 0, rng, names)).toMatchObject({ action: 'harvest', growMs: 94_000 });
  });
  it('regar de outro devolve waterOther true; o próprio, false', () => {
    const a = player('A'), b = player('B');
    interactPlot(s, a.id, 0, rng, names);
    expect(interactPlot(s, b.id, 0, rng, names)).toMatchObject({ action: 'water', waterOther: true });
    expect(interactPlot(s, a.id, 0, rng, names)).toMatchObject({ action: 'water', waterOther: false });
  });
  it('limpar devolve action clear', () => {
    const a = player('A');
    s.plots[0].state = 'withered';
    expect(interactPlot(s, a.id, 0, rng, names)).toMatchObject({ action: 'clear' });
  });
});

describe('dados na plantação', () => {
  const file = (kind: 'clean' | 'dubious' | 'raw') => ({ kind, name: kind, defectId: 'a' });
  const grow = (p: ServerPlayer) => { interactPlot(s, p.id, 0, rng, names); return s.plots[0]; };
  it('regar com dados limpos consome 1 arquivo e marca clean', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('clean'), file('raw')];
    expect(interactPlot(s, a.id, 0, rng, names)).toMatchObject({ ok: true, applied: 'clean' });
    expect(s.plots[0].boost).toBe('clean');
    expect(a.bag.map((x) => x.kind)).toEqual(['raw']);
  });
  it('limpos têm prioridade sobre duvidosos', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('dubious'), file('clean')];
    interactPlot(s, a.id, 0, rng, names);
    expect(s.plots[0].boost).toBe('clean');
    expect(a.bag.map((x) => x.kind)).toEqual(['dubious']);
  });
  it('canteiro já marcado não gasta arquivo nem troca a marca', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('dubious'), file('clean')];
    interactPlot(s, a.id, 0, rng, names);
    const r = interactPlot(s, a.id, 0, rng, names);
    expect(r.applied).toBeUndefined();
    expect(s.plots[0].boost).toBe('clean');
    expect(a.bag).toHaveLength(1);
  });
  it('sem dados, regar é como antes', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('raw')];
    const r = interactPlot(s, a.id, 0, rng, names);
    expect(r).toMatchObject({ ok: true, action: 'water' });
    expect(r.applied).toBeUndefined();
    expect(s.plots[0].boost).toBeNull();
  });
  it('canteiro marcado cresce 2× mais rápido', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('clean')];
    interactPlot(s, a.id, 0, rng, names);
    tickFarm(s, 10_000, () => {});
    expect(s.plots[0].growthMs).toBe(20_000);
  });
  it('colher canteiro duvidoso dá dashboard com número errado', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('dubious')];
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].state = 'ready';
    const r = interactPlot(s, a.id, 0, rng, names);
    expect(r).toMatchObject({ action: 'harvest', boost: 'dubious' });
    expect(a.inventory.at(-1)!.name).toBe(DUBIOUS_DASHBOARD_NAME);
  });
  it('colheita devolve boost e zera a marca', () => {
    const a = player('A');
    grow(a);
    a.bag = [file('clean')];
    interactPlot(s, a.id, 0, rng, names);
    s.plots[0].state = 'ready';
    expect(interactPlot(s, a.id, 0, rng, names).boost).toBe('clean');
    expect(s.plots[0].boost).toBeNull();
    expect(GROW_MS).toBeGreaterThan(0);
  });
});
