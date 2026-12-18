import { describe, it, expect } from 'vitest';
import { computeAwards } from '../../server/awards';
import { loadContent } from '../../server/content';
import { emptyStats, freshPlayerScore, type ServerPlayer, type Stats } from '../../server/state';

const content = loadContent();
const mk = (name: string, stats: Partial<Stats> = {}): ServerPlayer => ({
  id: name, name, avatar: 0, x: 0, y: 0, dir: 'down', moving: false, connected: true, isHost: false, frozen: false,
  inventory: [], socketId: null, token: null, stats: { ...emptyStats(), ...stats }, emotesToday: 0, ...freshPlayerScore(),
});

describe('computeAwards', () => {
  it('cada um de 5 jogadores recebe exatamente um prêmio, sem títulos repetidos', () => {
    const ps = [mk('A', { harvests: 5 }), mk('B', { harvests: 4, alignments: 2 }), mk('C', { chats: 9 }), mk('D'), mk('E')];
    const aw = computeAwards(ps, content.awards, content.fallbackAwards);
    expect(aw).toHaveLength(5);
    expect(new Set(aw.map((a) => a.playerId)).size).toBe(5);
    expect(new Set(aw.map((a) => a.title)).size).toBe(5);
  });
  it('quem tem mais harvests leva "Jardineiro(a) de KPI"', () => {
    const aw = computeAwards([mk('A', { harvests: 1 }), mk('B', { harvests: 3 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.title === 'Jardineiro(a) de KPI')!.playerName).toBe('B');
  });
  it('empate vai para quem entrou primeiro', () => {
    const aw = computeAwards([mk('A', { harvests: 2 }), mk('B', { harvests: 2 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.title === 'Jardineiro(a) de KPI')!.playerName).toBe('A');
  });
  it('jogador com stats zeradas recebe prêmio de fallback', () => {
    const aw = computeAwards([mk('A')], content.awards, content.fallbackAwards);
    expect(content.fallbackAwards.map((f) => f.title)).toContain(aw[0].title);
  });
  it('1 jogador → 1 prêmio', () => {
    expect(computeAwards([mk('A', { emotes: 3 })], content.awards, content.fallbackAwards)).toHaveLength(1);
  });
  it('se faltar fallback, ainda dá um prêmio genérico distinto', () => {
    const ps = [mk('A'), mk('B'), mk('C')];
    const aw = computeAwards(ps, content.awards, [{ title: 'Só um', description: '' }]);
    expect(aw).toHaveLength(3);
    expect(new Set(aw.map((a) => a.title)).size).toBe(3);
  });
});

describe('prêmios novos', () => {
  it('quem tem mais lectureTaps leva "Apertador(a) Compulsivo(a) de E"', () => {
    const aw = computeAwards([mk('A', { lectureTaps: 3, harvests: 9 }), mk('B', { lectureTaps: 40 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.title === 'Apertador(a) Compulsivo(a) de E')!.playerName).toBe('B');
  });
});

describe('prêmios da mina', () => {
  it('quem tem mais cleansOk leva "Faxineiro(a) de Dados"', () => {
    const aw = computeAwards([mk('A', { cleansOk: 1 }), mk('B', { cleansOk: 4 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.title === 'Faxineiro(a) de Dados')!.playerName).toBe('B');
  });
});

describe('prêmios do pântano', () => {
  it('quem descarta mais falsos leva "Caçador(a) de Etapa Fantasma"', () => {
    const aw = computeAwards([mk('A', { fakesDiscarded: 2 }), mk('B', { fakesDiscarded: 1 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.title === 'Caçador(a) de Etapa Fantasma')!.playerName).toBe('A');
  });
});

describe('prêmio do maior cliente da Diretoria', () => {
  it('vai para quem mais gastou na loja', () => {
    const aw = computeAwards([mk('A', { harvests: 9 }), mk('B', { spent: 60 }), mk('C', { spent: 20 })], content.awards, content.fallbackAwards);
    expect(aw.find((a) => a.playerId === 'B')!.title).toBe('Maior Cliente da Diretoria');
    expect(aw.find((a) => a.playerId === 'C')!.title).not.toBe('Maior Cliente da Diretoria');
  });
  it('ninguém gastou: ninguém leva', () => {
    const aw = computeAwards([mk('A', { harvests: 3 }), mk('B')], content.awards, content.fallbackAwards);
    expect(aw.some((a) => a.title === 'Maior Cliente da Diretoria')).toBe(false);
  });
});
