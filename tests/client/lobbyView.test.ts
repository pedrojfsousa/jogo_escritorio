import { describe, expect, it } from 'vitest';
import { lobbyHtml } from '../../client/ui/lobbyView';

const RULES = '<details class="rules">REGRAS</details>';
const idx = (h: string, s: string) => h.indexOf(s);

describe('painel do pré-jogo', () => {
  it('com dicas: mostra o "Como jogar" e o botão de tutorial antes das regras e do botão de começar', () => {
    const h = lobbyHtml({ confirming: false, compact: false, rules: RULES });
    expect(h).toContain('Como jogar');
    expect(h).toContain('data-a="help"');
    expect(idx(h, 'Como jogar')).toBeLessThan(idx(h, 'REGRAS'));
    expect(idx(h, 'REGRAS')).toBeLessThan(idx(h, 'data-a="start"'));
  });
  it('sem dicas (compacto): some o "Como jogar", e o botão de começar vem primeiro, antes de quem está na sala e das regras', () => {
    const h = lobbyHtml({ confirming: false, compact: true, rules: RULES });
    expect(h).not.toContain('Como jogar');
    expect(h).not.toContain('data-a="help"');
    expect(idx(h, 'data-a="start"')).toBeGreaterThanOrEqual(0);
    expect(idx(h, 'data-a="start"')).toBeLessThan(idx(h, 'online-title'));
    expect(idx(h, 'data-a="start"')).toBeLessThan(idx(h, 'REGRAS'));
    expect(h).toContain('class="online"');
  });
  it('confirmando, nos dois modos: pergunta se todo mundo chegou, com Sim e Ainda não, sem o botão de começar', () => {
    for (const compact of [false, true]) {
      const h = lobbyHtml({ confirming: true, compact, rules: RULES });
      expect(h).toContain('Todo mundo chegou?');
      expect(h).toContain('data-a="go"');
      expect(h).toContain('data-a="no"');
      expect(h).not.toContain('data-a="start"');
    }
  });
});
