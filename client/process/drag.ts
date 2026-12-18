import type { BoardAction } from '../../shared/types';

/** De onde sai e onde cai um post-it arrastado no Quadro do Processo. */
export type DragEnd =
  | { kind: 'hand'; postitId: number }
  | { kind: 'slot'; slot: number }
  | { kind: 'trash' }
  | { kind: 'handArea' };

/** Traduz um arraste numa ação do Quadro; null quando não faz nada. */
export function dropAction(from: DragEnd, to: DragEnd | null): BoardAction | null {
  if (!to) return null;
  if (from.kind === 'hand') {
    if (to.kind === 'slot') return { type: 'place', postitId: from.postitId, slot: to.slot };
    if (to.kind === 'trash') return { type: 'discard', postitId: from.postitId };
    return null;
  }
  if (from.kind === 'slot') {
    if (to.kind === 'slot' && to.slot !== from.slot) return { type: 'swap', a: from.slot, b: to.slot };
    if (to.kind === 'handArea') return { type: 'return', slot: from.slot };
  }
  return null;
}
