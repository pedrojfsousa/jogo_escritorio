import type { Negotiation } from '../../shared/types';
import { esc } from './dom';

/** HTML do painel da negociação da mudancinha (função pura, testável sem DOM). */
export function negotiateHtml(o: { secs: number; negotiation: Negotiation; attendee: boolean }): string {
  const n = o.negotiation;
  const pct = n.full > 0 ? Math.min(100, Math.round((n.meter / n.full) * 100)) : 0;
  const halfAt = n.full > 0 ? Math.round((n.half / n.full) * 100) : 50;
  return `<div class="summon-title">🗣️ Negociação: ${o.secs}s</div>
    <div class="hint">"${esc(n.missionTitle)}": +${n.extra} se ninguém negociar</div>
    <div class="neg-meter"><span class="bar"><span style="width:${pct}%;background:var(--sky)"></span></span>
      <i class="neg-half" style="left:${halfAt}%" title="Metade: o extra cai pela metade"></i></div>
    <div class="hint">Cheio cancela a mudança; na marca, ela fica pela metade. Mas há 25% de chance de o Diretor não ceder.</div>
    ${o.attendee
      ? '<button class="btn" data-a="negotiate">🗣️ Negociar!</button><div class="hint">Aperte E: cada toque gasta 1 🪙. Zerou, trava.</div>'
      : '<div class="hint">Você ficou de fora. O time negocia; você segue trabalhando.</div>'}`;
}
