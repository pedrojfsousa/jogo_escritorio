import { GROW_MS, INTERACT_RADIUS, WATER_DURATION_MS, WITHER_DRY_MS } from '../shared/constants';
import type { Item, Plot, PlotState } from '../shared/types';
import type { ServerState } from './state';

export type PlotAction = 'plant' | 'water' | 'harvest' | 'clear';
export interface InteractResult {
  ok: boolean; message: string; harvested?: Item;
  action?: PlotAction; waterOther?: boolean; growMs?: number;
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
      return { ok: true, message: 'Regado com dados frescos 💧', action: 'water', waterOther };
    }
    case 'ready': {
      const item: Item = { kind: 'dashboard', name: names[Math.floor(rng() * names.length)] ?? 'Dashboard' };
      p.inventory.push(item);
      p.stats.harvests++;
      s.harvestsToday++;
      const growMs = s.activeMs - plot.plantedAtMs;
      resetPlot(plot);
      return { ok: true, message: `Colheu: ${item.name}`, harvested: item, action: 'harvest', growMs };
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
  Object.assign(plot, { state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0 });
}

export function tickFarm(s: ServerState, dtMs: number, onWithered: (plot: Plot) => void): void {
  for (const plot of s.plots) {
    if (plot.state !== 'growing') continue;
    const wet = Math.min(dtMs, plot.wetMs);
    const dry = dtMs - wet;
    if (wet > 0) {
      plot.growthMs = Math.min(GROW_MS, plot.growthMs + wet);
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
