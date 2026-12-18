import { describe, it, expect } from 'vitest';
import { patchHtml } from '../../client/ui/dom';
import { hostMenuHtml } from '../../client/ui/hostMenuView';

describe('patchHtml', () => {
  it('compara com o que foi enviado, mesmo que o navegador reescreva o HTML', () => {
    let html = '';
    let writes = 0;
    const target = { get innerHTML() { return html; }, set innerHTML(v: string) { html = v.replace(/disabled/g, 'disabled=""'); writes++; } };
    patchHtml(target, '<button disabled>a</button>');
    expect(patchHtml(target, '<button disabled>a</button>')).toBe(false);
    expect(writes).toBe(1);
  });
  it('se alguém mudou o painel por fora, escreve de novo', () => {
    let html = '';
    const target = { get innerHTML() { return html; }, set innerHTML(v: string) { html = v; } };
    patchHtml(target, '<p>x</p>');
    target.innerHTML = '';
    expect(patchHtml(target, '<p>x</p>')).toBe(true);
    expect(html).toBe('<p>x</p>');
  });
  it('só troca o conteúdo quando ele muda (os botões não são recriados à toa)', () => {
    let writes = 0;
    let html = '';
    const target = { get innerHTML() { return html; }, set innerHTML(v: string) { html = v; writes++; } };
    expect(patchHtml(target, '<button>a</button>')).toBe(true);
    expect(patchHtml(target, '<button>a</button>')).toBe(false);
    expect(patchHtml(target, '<button>a</button>')).toBe(false);
    expect(writes).toBe(1);
    expect(patchHtml(target, '<button>b</button>')).toBe(true);
    expect(writes).toBe(2);
  });
});

describe('Menu do host', () => {
  it('a confirmação do reinício fica até a pessoa responder', () => {
    const h = hostMenuHtml({ paused: false, ceremony: false, confirmReset: true });
    expect(h).toContain('data-a="reset-yes"');
    expect(h).toContain('data-a="reset-no"');
    expect(h).not.toContain('data-a="pause"');
  });
  it('sem confirmação: pausar/pular/reiniciar; na cerimônia só reiniciar', () => {
    const h = hostMenuHtml({ paused: false, ceremony: false, confirmReset: false });
    expect(h).toContain('data-a="pause"');
    expect(h).toContain('data-a="skip-day"');
    expect(h).toContain('data-a="reset"');
    expect(hostMenuHtml({ paused: true, ceremony: false, confirmReset: false })).toContain('data-a="resume"');
    const c = hostMenuHtml({ paused: false, ceremony: true, confirmReset: false });
    expect(c).not.toContain('data-a="skip-day"');
    expect(c).toContain('data-a="reset"');
  });
  it('o mesmo estado gera o mesmo HTML (não redesenha a cada atualização)', () => {
    const o = { paused: false, ceremony: false, confirmReset: false };
    expect(hostMenuHtml(o)).toBe(hostMenuHtml({ ...o }));
  });
});
