import { describe, it, expect } from 'vitest';
import { dropAction } from '../../client/process/drag';

describe('arrastar e soltar no Quadro', () => {
  it('mão → espaço = place', () => expect(dropAction({ kind: 'hand', postitId: 4 }, { kind: 'slot', slot: 2 })).toEqual({ type: 'place', postitId: 4, slot: 2 }));
  it('mão → lixeira = discard', () => expect(dropAction({ kind: 'hand', postitId: 4 }, { kind: 'trash' })).toEqual({ type: 'discard', postitId: 4 }));
  it('espaço → outro espaço = swap', () => expect(dropAction({ kind: 'slot', slot: 1 }, { kind: 'slot', slot: 3 })).toEqual({ type: 'swap', a: 1, b: 3 }));
  it('espaço → área da mão = return', () => expect(dropAction({ kind: 'slot', slot: 1 }, { kind: 'handArea' })).toEqual({ type: 'return', slot: 1 }));
  it('mesmo espaço, fora de alvo, espaço → lixeira, mão → mão: null', () => {
    expect(dropAction({ kind: 'slot', slot: 1 }, { kind: 'slot', slot: 1 })).toBeNull();
    expect(dropAction({ kind: 'hand', postitId: 4 }, null)).toBeNull();
    expect(dropAction({ kind: 'slot', slot: 1 }, { kind: 'trash' })).toBeNull();
    expect(dropAction({ kind: 'hand', postitId: 4 }, { kind: 'handArea' })).toBeNull();
    expect(dropAction({ kind: 'hand', postitId: 4 }, { kind: 'hand', postitId: 5 })).toBeNull();
  });
});
