import { describe, it, expect } from 'vitest';
import { negotiateHtml } from '../../client/ui/negotiateView';
import type { Negotiation } from '../../shared/types';

const neg = (over: Partial<Negotiation> = {}): Negotiation =>
  ({ missionId: 'm', missionTitle: 'Dashboard <pra> ontem', extra: 2, meter: 30, full: 120, half: 60, ...over });

describe('painel da negociação', () => {
  it('mostra a demanda (escapada), o extra e o tempo', () => {
    const h = negotiateHtml({ secs: 17, negotiation: neg(), attendee: true });
    expect(h).toContain('Dashboard &lt;pra&gt; ontem');
    expect(h).toContain('+2');
    expect(h).toContain('17s');
  });
  it('a barra mede o medidor sobre a meta cheia, limitada a 100%', () => {
    expect(negotiateHtml({ secs: 5, negotiation: neg({ meter: 30 }), attendee: true })).toContain('width:25%');
    expect(negotiateHtml({ secs: 5, negotiation: neg({ meter: 500 }), attendee: true })).toContain('width:100%');
  });
  it('marca a posição da metade na barra', () => {
    expect(negotiateHtml({ secs: 5, negotiation: neg(), attendee: true })).toContain('left:50%');
    expect(negotiateHtml({ secs: 5, negotiation: neg({ half: 30, full: 120 }), attendee: true })).toContain('left:25%');
  });
  it('quem chegou vê o botão Negociar e a dica do E (1 🪙 por toque)', () => {
    const h = negotiateHtml({ secs: 5, negotiation: neg(), attendee: true });
    expect(h).toContain('data-a="negotiate"');
    expect(h).toContain('cada toque gasta 1 🪙');
  });
  it('quem ficou de fora não vê o botão', () => {
    const h = negotiateHtml({ secs: 5, negotiation: neg(), attendee: false });
    expect(h).not.toContain('data-a="negotiate"');
    expect(h).toContain('Você ficou de fora');
  });
  it('sem meta definida (full 0) não divide por zero', () => {
    const h = negotiateHtml({ secs: 5, negotiation: neg({ full: 0, half: 0, meter: 0 }), attendee: true });
    expect(h).toContain('width:0%');
    expect(h).not.toContain('NaN');
  });
});
