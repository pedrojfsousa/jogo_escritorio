import { describe, it, expect } from 'vitest';
import { relaxHtml } from '../../client/ui/relaxView';
import type { RelaxPublic } from '../../shared/types';

const names = { a: 'Ana', b: 'Bia', c: 'Caio', d: '<b>Duda</b>' };
const base = (over: Partial<RelaxPublic> = {}): RelaxPublic => ({
  worth: false, moralLeft: 10, pong: { queue: [], match: null }, chairs: { queue: [], match: null },
  arcade: { player: null, elapsedMs: 0, worth: false, record: null }, potato: { queue: [], match: null }, ...over,
});

describe('relaxHtml', () => {
  it('fora de fila e de partida não mostra nada', () => {
    expect(relaxHtml({ relax: base(), myId: 'a', names })).toBe('');
    expect(relaxHtml({ relax: base({ pong: { queue: ['b'], match: null } }), myId: 'a', names })).toBe('');
  });
  it('fila das cadeiras: com 2 não oferece começar; com 3 oferece', () => {
    const two = relaxHtml({ relax: base({ chairs: { queue: ['a', 'b'], match: null } }), myId: 'a', names });
    expect(two).toContain('Reestruturação');
    expect(two).not.toContain('data-a="start"');
    const three = relaxHtml({ relax: base({ chairs: { queue: ['a', 'b', 'c'], match: null } }), myId: 'a', names });
    expect(three).toContain('data-a="start"');
    expect(three).toContain('E: começar');
  });
  it('fila do ping-pong mostra que espera parceiro e o botão de sair', () => {
    const h = relaxHtml({ relax: base({ pong: { queue: ['a'], match: null } }), myId: 'a', names });
    expect(h).toContain('Ping-pong');
    expect(h).toContain('data-a="leave"');
  });
  it('partida de ping-pong: placar, rally e selo de Moral', () => {
    const match = { players: ['a', 'b'] as [string, string], score: [3, 2] as [number, number], rally: 4, flight: null, worth: true, paddles: [0.5, 0.5] as [number, number] };
    const h = relaxHtml({ relax: base({ pong: { queue: [], match } }), myId: 'b', names });
    expect(h).toContain('Ana 3 × 2 Bia');
    expect(h).toContain('vale Moral');
    expect(h).toContain('4');
    expect(relaxHtml({ relax: base({ pong: { queue: [], match: { ...match, worth: false } } }), myId: 'a', names })).toContain('só diversão');
  });
  it('Reestruturação: música, SENTA!, quem saiu; nomes escapados', () => {
    const match = { players: ['a', 'b', 'c', 'd'], out: ['d'], phase: 'music' as const, chairs: 2, seated: [null, null], round: 2, worth: false };
    const music = relaxHtml({ relax: base({ chairs: { queue: [], match } }), myId: 'a', names });
    expect(music).toContain('música');
    expect(music).toContain('&lt;b&gt;Duda');
    expect(music).not.toContain('<b>Duda</b>');
    const grab = relaxHtml({ relax: base({ chairs: { queue: [], match: { ...match, phase: 'grab' } } }), myId: 'a', names });
    expect(grab).toContain('SENTA!');
    expect(grab).toContain('data-a="leave"');
  });
  it('quem já saiu da Reestruturação continua vendo a partida, sem botão de sair', () => {
    const match = { players: ['a', 'b', 'c'], out: ['a'], phase: 'music' as const, chairs: 1, seated: [null], round: 2, worth: false };
    const h = relaxHtml({ relax: base({ chairs: { queue: [], match } }), myId: 'a', names });
    expect(h).toContain('desligado');
    expect(h).not.toContain('data-a="leave"');
  });
  it('fila da batata quente: nomes, quantos faltam e Começar com 3', () => {
    const two = relaxHtml({ relax: base({ potato: { queue: ['a', 'd'], match: null } }), myId: 'a', names });
    expect(two).toContain('Batata quente');
    expect(two).toContain('Na fila (2/5)');
    expect(two).toContain('&lt;b&gt;Duda');
    expect(two).toContain('Faltam 1');
    const three = relaxHtml({ relax: base({ potato: { queue: ['a', 'b', 'c'], match: null } }), myId: 'b', names });
    expect(three).toContain('data-a="start"');
  });
});
