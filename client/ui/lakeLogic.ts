import { LAKE_APPEAR_TILES, TILE } from '../../shared/constants';

/** O Head de Dados "aparece": invisível de longe, inteiro a até 2 tiles, com fade no meio. */
export function headAlpha(distPx: number): number {
  const far = LAKE_APPEAR_TILES * TILE, full = 2 * TILE;
  if (distPx >= far) return 0;
  if (distPx <= full) return 1;
  return (far - distPx) / (far - full);
}

export const lakePrompt = (asked: number): string => (asked > 0 ? 'E: Perguntar de novo' : 'E: Perguntar sobre o data lake');
