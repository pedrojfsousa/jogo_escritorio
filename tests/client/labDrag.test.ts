import { describe, it, expect } from 'vitest';
import { labDropAction } from '../../client/lab/drag';

describe('arrastar e soltar na montagem do prompt', () => {
  it('gaveta → espaço = place', () => expect(labDropAction({ kind: 'drawer', cardId: 3 }, { kind: 'slot', slot: 2 })).toEqual({ type: 'place', cardId: 3, slot: 2 }));
  it('espaço → outro espaço = swap', () => expect(labDropAction({ kind: 'slot', slot: 1 }, { kind: 'slot', slot: 4 })).toEqual({ type: 'swap', a: 1, b: 4 }));
  it('espaço → gaveta = return', () => expect(labDropAction({ kind: 'slot', slot: 1 }, { kind: 'drawerArea' })).toEqual({ type: 'return', slot: 1 }));
  it('mesmo espaço, fora de alvo, gaveta → gaveta: null', () => {
    expect(labDropAction({ kind: 'slot', slot: 1 }, { kind: 'slot', slot: 1 })).toBeNull();
    expect(labDropAction({ kind: 'drawer', cardId: 3 }, null)).toBeNull();
    expect(labDropAction({ kind: 'drawer', cardId: 3 }, { kind: 'drawerArea' })).toBeNull();
  });
});
