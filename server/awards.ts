import type { Award } from '../shared/types';
import type { AwardTemplate, FallbackAward } from './content';
import type { ServerPlayer } from './state';

export function computeAwards(players: ServerPlayer[], templates: AwardTemplate[], fallback: FallbackAward[]): Award[] {
  const given = new Map<string, Award>();
  const award = (p: ServerPlayer, title: string, description: string) =>
    given.set(p.id, { playerId: p.id, playerName: p.name, title, description });

  for (const t of templates) {
    let best: ServerPlayer | null = null;
    for (const p of players) {
      if (given.has(p.id) || p.stats[t.stat] <= 0) continue;
      if (!best || p.stats[t.stat] > best.stats[t.stat]) best = p;
    }
    if (best) award(best, t.title, t.description);
  }

  let f = 0;
  for (const p of players) {
    if (given.has(p.id)) continue;
    const fb = fallback[f] ?? { title: `Participação Especial nº ${f + 1}`, description: 'Esteve presente. Isso já é muito.' };
    award(p, fb.title, fb.description);
    f++;
  }
  return players.map((p) => given.get(p.id)!);
}
