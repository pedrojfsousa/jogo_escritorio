import { describe, it, expect } from 'vitest';
import { DEFAULT_PREFS, parsePrefs, shortcutList } from '../../client/ui/prefsLogic';

describe('preferências de tela', () => {
  it('padrão: atalhos e dicas visíveis', () => {
    expect(DEFAULT_PREFS).toEqual({ shortcuts: true, tips: true });
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('lixo{')).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('"x"')).toEqual(DEFAULT_PREFS);
  });
  it('lê o que foi guardado e ignora campos estranhos', () => {
    expect(parsePrefs('{"shortcuts":false,"tips":true}')).toEqual({ shortcuts: false, tips: true });
    expect(parsePrefs('{"tips":false,"x":1}')).toEqual({ shortcuts: true, tips: false });
    expect(parsePrefs('{"tips":"no"}')).toEqual(DEFAULT_PREFS);
  });
  it('lista de atalhos: P só aparece para o host', () => {
    const keys = (h: boolean) => shortcutList(h).map(([k]) => k);
    expect(keys(false)).toEqual(expect.arrayContaining(['WASD / setas', 'E', 'T', 'Enter', '1-5', 'H']));
    expect(keys(false)).not.toContain('P');
    expect(keys(true)).toContain('P');
  });
});
