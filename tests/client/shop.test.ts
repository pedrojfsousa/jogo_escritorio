import { describe, it, expect } from 'vitest';
import { shopHtml } from '../../client/ui/shopView';
import { rankingHtml } from '../../client/ui/rankingView';
import type { CardInfo, PlayerPublic } from '../../shared/types';

const card: CardInfo = { id: 'cafe', emoji: '☕', title: 'Café <b>pra todos</b>', text: 'Moral "sobe" & o açúcar não' };

describe('shopHtml', () => {
  it('idle: mostra saldo e preço; o botão de comprar só habilita com 20 ⭐', () => {
    const ok = shopHtml({ stage: 'idle', balance: 20, price: 20 });
    expect(ok).toContain('data-a="buy"');
    expect(ok).not.toMatch(/data-a="buy"[^>]*disabled/);
    const no = shopHtml({ stage: 'idle', balance: 19, price: 20 });
    expect(no).toMatch(/data-a="buy"[^>]*disabled/);
    expect(no).toContain('Faltam 1 ⭐');
    expect(ok).not.toContain('Faltam');
  });
  it('deal: três cartas viradas para escolher e a dica das teclas', () => {
    const h = shopHtml({ stage: 'deal', balance: 0, price: 20 });
    expect(h.match(/data-a="pick"/g)).toHaveLength(3);
    for (const i of [0, 1, 2]) expect(h).toContain(`data-i="${i}"`);
    expect(h).toContain('1, 2 ou 3');
  });
  it('reveal: carta escolhida de frente (texto escapado), as outras só o verso, e "Comprar outra"', () => {
    const h = shopHtml({ stage: 'reveal', balance: 40, price: 20, card, slot: 1 });
    expect(h).toContain('☕');
    expect(h).toContain('Café &lt;b&gt;pra todos&lt;/b&gt;');
    expect(h).not.toContain('<b>pra todos</b>');
    expect(h).toContain('&quot;sobe&quot; &amp;');
    expect(h.match(/class="card back"/g)).toHaveLength(2);
    expect(h).toContain('data-a="again"');
    expect(h).not.toMatch(/data-a="again"[^>]*disabled/);
  });
  it('reveal sem saldo: "Comprar outra" desabilitado', () => {
    expect(shopHtml({ stage: 'reveal', balance: 5, price: 20, card, slot: 0 })).toMatch(/data-a="again"[^>]*disabled/);
  });
});

const pl = (id: string, name: string, points: number): PlayerPublic => ({
  id, name, avatar: 0, x: 0, y: 0, dir: 'down', moving: false, connected: true, isHost: false, frozen: false,
  inventory: [], points, tokens: 100, tokensMax: 100, locked: false, bag: [], hand: [], hints: [], lab: null, tasks: [],
});

describe('rankingHtml', () => {
  const ps = [pl('a', 'Ana', 10), pl('b', 'Bia', 30)];
  it('💸 só no maior cliente, ordenado por pontos', () => {
    const h = rankingHtml(ps, 'a', 'b');
    expect(h.match(/💸/g)).toHaveLength(1);
    expect(h.indexOf('Bia')).toBeLessThan(h.indexOf('Ana'));
    expect(h.indexOf('💸')).toBeGreaterThan(h.indexOf('Ana'));
  });
  it('sem maior cliente não há 💸', () => {
    expect(rankingHtml(ps, null, 'a')).not.toContain('💸');
  });
  it('desconectados não aparecem e nomes são escapados', () => {
    const h = rankingHtml([pl('a', '<i>Ana</i>', 1), { ...pl('b', 'Bia', 9), connected: false }], null, 'a');
    expect(h).not.toContain('Bia');
    expect(h).toContain('&lt;i&gt;Ana');
  });
});
