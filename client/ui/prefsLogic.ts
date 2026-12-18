import { EMOTES } from '../../shared/constants';

/** O que cada pessoa escolheu mostrar na tela (guardado no navegador dela). */
export interface Prefs { shortcuts: boolean; tips: boolean }
export const DEFAULT_PREFS: Prefs = { shortcuts: true, tips: true };

export function parsePrefs(raw: string | null): Prefs {
  try {
    const o = JSON.parse(raw ?? 'null') as Record<string, unknown> | null;
    if (!o || typeof o !== 'object') return { ...DEFAULT_PREFS };
    const bool = (k: keyof Prefs) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : DEFAULT_PREFS[k]);
    if ((o.shortcuts !== undefined && typeof o.shortcuts !== 'boolean') || (o.tips !== undefined && typeof o.tips !== 'boolean')) {
      return { ...DEFAULT_PREFS };
    }
    return { shortcuts: bool('shortcuts'), tips: bool('tips') };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Atalhos do teclado mostrados na tela; P (menu do host) só para quem é host. */
export function shortcutList(isHost: boolean): [string, string][] {
  const list: [string, string][] = [
    ['WASD / setas', 'andar'],
    ['E', 'interagir'],
    ['T', 'passar post-its'],
    ['Enter', 'chat'],
    ['1-5', `emojis ${EMOTES.join('')}`],
    ['H', 'ajuda'],
  ];
  if (isHost) list.push(['P', 'menu do host']);
  return list;
}
