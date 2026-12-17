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
