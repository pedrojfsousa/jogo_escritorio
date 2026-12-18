import { DAY_MINUTES_DEFAULT, BOOST_GROWTH_MULT, DUBIOUS_DASHBOARD_NAME, GROW_MS, INTERACT_RADIUS, WATER_DURATION_MS, WITHER_DRY_MS } from '../shared/constants';
import type { Item, Plot, PlotState } from '../shared/types';
import type { ServerState } from './state';

export type PlotAction = 'plant' | 'water' | 'harvest' | 'clear';
export interface InteractResult {
  ok: boolean; message: string; harvested?: Item;
  action?: PlotAction; waterOther?: boolean; growMs?: number;
  /** Dados usados nesta rega (marcou o canteiro). */
  applied?: 'clean' | 'dubious';
  /** Marca do canteiro colhido. */
  boost?: 'clean' | 'dubious' | null;
}

export function interactPlot(
  s: ServerState, playerId: string, plotId: number, rng: () => number, names: string[], expect?: PlotState,
): InteractResult {
  const p = s.players.get(playerId);
  const plot = Number.isInteger(plotId) && plotId >= 0 ? s.plots[plotId] : undefined;
  if (!p || !plot) return { ok: false, message: 'Canteiro não encontrado' };
  if (p.frozen) return { ok: false, message: 'Você está numa reunião…' };
  if (Math.hypot(p.x - plot.x, p.y - plot.y) > INTERACT_RADIUS) return { ok: false, message: 'Chegue mais perto' };
  if (expect && expect !== plot.state) {
    return { ok: false, message: expect === 'ready' ? 'Alguém já colheu esse' : 'Esse canteiro acabou de mudar' };
  }

  switch (plot.state) {
    case 'empty':
      Object.assign(plot, { state: 'growing', plantedBy: p.id, growthMs: 0, wetMs: WATER_DURATION_MS, dryMs: 0, plantedAtMs: s.activeMs });
      p.stats.plants++;
      return { ok: true, message: 'Semente de dashboard plantada 🌱', action: 'plant' };
    case 'growing': {
      plot.wetMs = WATER_DURATION_MS;
      plot.dryMs = 0;
      p.stats.waterings++;
      const waterOther = !!plot.plantedBy && plot.plantedBy !== p.id;
      if (waterOther) p.stats.wateredOthers++;
      if (plot.boost === null) {
        let i = p.bag.findIndex((d) => d.kind === 'clean');
        if (i < 0) i = p.bag.findIndex((d) => d.kind === 'dubious');
        if (i >= 0) {
          const applied = p.bag[i].kind as 'clean' | 'dubious';
          p.bag.splice(i, 1);
          plot.boost = applied;
          const message = applied === 'clean' ? 'Regado com dados limpos 💎' : 'Regado com dados duvidosos ⚠️';
          return { ok: true, message, action: 'water', waterOther, applied };
        }
      }
      return { ok: true, message: 'Regado com dados frescos 💧', action: 'water', waterOther };
    }
    case 'ready': {
      const boost = plot.boost;
      const name = boost === 'dubious' ? DUBIOUS_DASHBOARD_NAME : names[Math.floor(rng() * names.length)] ?? 'Dashboard';
      const item: Item = { kind: 'dashboard', name };
      p.inventory.push(item);
      p.stats.harvests++;
      s.harvestsToday++;
      const growMs = (s.activeMs - plot.plantedAtMs) * (DAY_MINUTES_DEFAULT / s.rules.dayMinutes);
      resetPlot(plot);
      return { ok: true, message: `Colheu: ${item.name}`, harvested: item, action: 'harvest', growMs, boost };
    }
    case 'withered':
      resetPlot(plot);
      p.stats.cleared++;
      return { ok: true, message: 'Dashboard que ninguém abre removido 🧹', action: 'clear' };
    default:
      return { ok: false, message: 'Canteiro não encontrado' };
  }
}

function resetPlot(plot: Plot): void {
  Object.assign(plot, { state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0, boost: null });
}

export function tickFarm(s: ServerState, realDtMs: number, onWithered: (plot: Plot) => void): void {
  // Dia mais curto, plantação mais rápida: crescer, secar e murchar ocupam a mesma fração do dia que num dia de 10 min.
  const dtMs = realDtMs * (DAY_MINUTES_DEFAULT / s.rules.dayMinutes);
  for (const plot of s.plots) {
    if (plot.state !== 'growing') continue;
    const wet = Math.min(dtMs, plot.wetMs);
    const dry = dtMs - wet;
    if (wet > 0) {
      plot.growthMs = Math.min(GROW_MS, plot.growthMs + wet * (plot.boost ? BOOST_GROWTH_MULT : 1));
      plot.wetMs -= wet;
      plot.dryMs = 0;
    }
    if (plot.growthMs >= GROW_MS) { plot.state = 'ready'; continue; }
    if (dry > 0) {
      plot.dryMs += dry;
      if (plot.dryMs >= WITHER_DRY_MS) {
        plot.state = 'withered';
        const planter = plot.plantedBy ? s.players.get(plot.plantedBy) : undefined;
        if (planter) planter.stats.withered++;
        onWithered(plot);
      }
    }
  }
}
