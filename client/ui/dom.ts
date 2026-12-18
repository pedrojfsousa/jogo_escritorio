export const uiRoot = () => document.getElementById('ui')!;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (html) e.innerHTML = html;
  return e;
}

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Coluna do canto superior direito (ranking e painel da convocação). */
export function rightCol(): HTMLDivElement {
  let c = document.querySelector<HTMLDivElement>('#ui > .right-col');
  if (!c) { c = el('div', 'right-col'); uiRoot().appendChild(c); }
  return c;
}

/**
 * Troca o HTML só quando ele muda. Painéis redesenhados a cada atualização do servidor (10×/s) recriavam os botões
 * entre o apertar e o soltar do mouse, e o clique se perdia. Devolve true quando trocou (é hora de religar os eventos).
 */
const written = new WeakMap<object, { html: string; dom: string }>();
export function patchHtml(target: { innerHTML: string }, html: string): boolean {
  // Compara com o último HTML enviado (o navegador reescreve aspas e espaços) e confere que ninguém mexeu por fora.
  const w = written.get(target);
  if (w && w.html === html && target.innerHTML === w.dom) return false;
  target.innerHTML = html;
  written.set(target, { html, dom: target.innerHTML });
  return true;
}
