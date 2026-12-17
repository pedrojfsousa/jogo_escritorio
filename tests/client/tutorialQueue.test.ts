import { describe, it, expect } from 'vitest';
import { TutorialQueue } from '../../client/tutorial/queue';
import type { TutorialId } from '../../client/tutorial/logic';

const q = (seen: TutorialId[] = []) => {
  const saved: TutorialId[][] = [];
  const queue = new TutorialQueue(new Set(seen), (s) => saved.push([...s]));
  return { queue, saved };
};

describe('fila de tutoriais', () => {
  it('só marca como visto ao mostrar, não ao enfileirar', () => {
    const { queue, saved } = q();
    queue.offer(['inicio', 'tokens', 'plantacao']);
    expect(queue.isSeen('tokens')).toBe(false);
    expect(saved).toEqual([]);
    expect(queue.next(true)).toBe('inicio');
    expect(queue.isSeen('inicio')).toBe(true);
    expect(queue.isSeen('tokens')).toBe(false);
    expect(saved.at(-1)).toEqual(['inicio']);
  });
  it('não enfileira duas vezes nem o que já foi visto', () => {
    const { queue } = q(['mina']);
    queue.offer(['tokens', 'mina']);
    queue.offer(['tokens']);
    expect(queue.next(true)).toBe('tokens');
    expect(queue.next(true)).toBeNull();
  });
  it('fora do dia (canShow false) segura a fila', () => {
    const { queue } = q();
    queue.offer(['mina']);
    expect(queue.next(false)).toBeNull();
    expect(queue.next(true)).toBe('mina');
  });
  it('cartão deslocado volta para a frente da fila', () => {
    const { queue } = q();
    queue.offer(['inicio', 'tokens']);
    expect(queue.next(true)).toBe('inicio');
    queue.requeueFront('inicio');
    expect(queue.next(true)).toBe('inicio');
    expect(queue.next(true)).toBe('tokens');
  });
  it('pending mostra o que ainda vai aparecer', () => {
    const { queue } = q();
    queue.offer(['inicio', 'tokens']);
    expect(queue.pending()).toEqual(['inicio', 'tokens']);
  });
});
