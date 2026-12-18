import type { LabAction } from '../../shared/types';

/** De onde sai e onde cai uma frase arrastada na montagem do prompt. */
export type LabDragEnd =
  | { kind: 'drawer'; cardId: number }
  | { kind: 'slot'; slot: number }
  | { kind: 'drawerArea' };

/** Traduz um arraste numa ação da montagem; null quando não faz nada. */
export function labDropAction(from: LabDragEnd, to: LabDragEnd | null): LabAction | null {
  if (!to) return null;
  if (from.kind === 'drawer' && to.kind === 'slot') return { type: 'place', cardId: from.cardId, slot: to.slot };
  if (from.kind === 'slot') {
    if (to.kind === 'slot' && to.slot !== from.slot) return { type: 'swap', a: from.slot, b: to.slot };
    if (to.kind === 'drawerArea') return { type: 'return', slot: from.slot };
  }
  return null;
}
