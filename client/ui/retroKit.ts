// Kit retrô neon "em bits" das telas cheias da Sala de Descompressão (ping-pong, fliperama, batata quente).
// Fundo preto, faixa magenta no topo com o placar nas pontas e uma aba no meio, cor fixa por jogador, objeto do jogo em rosa.

export const NEON = {
  bg: '#000000',
  header: '#c2337a',
  headerInk: '#1d0010',
  ball: '#ff4fa3',
  dim: '#8a8a8a',
  line: '#3a3a3a',
  white: '#ffffff',
  players: ['#3d8bff', '#ff8a3d', '#3ddc84', '#ffd23d', '#b36bff'],
} as const;

export const playerColor = (i: number): string => NEON.players[((i % NEON.players.length) + NEON.players.length) % NEON.players.length];

const DIGITS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
/** Segmentos acesos do dígito (a topo, b direita-cima, c direita-baixo, d base, e esquerda-baixo, f esquerda-cima, g meio). */
export const digitSegments = (d: number): string => DIGITS[Math.max(0, Math.min(9, Math.floor(d)))];

export interface RetroGeom { W: number; H: number; header: number; pad: number; top: number; h: number; footer: number }

/** Faixa do topo, quadra no meio e rodapé (para os controles e o selo de Moral). */
export function retroGeom(W: number, H: number): RetroGeom {
  const header = Math.max(28, Math.round(H * 0.075));
  const pad = Math.max(6, Math.round(H * 0.02));
  const footer = Math.max(24, Math.round(H * 0.06));
  const top = header + pad;
  return { W, H, header, pad, top, h: H - top - footer - pad, footer };
}

/** Número em blocos de 7 segmentos; `align` diz de que lado de x ele fica. Devolve a largura. */
export function drawDigits(c: CanvasRenderingContext2D, n: number, x: number, y: number, h: number, color: string, align: 'left' | 'right' | 'center'): number {
  const w = Math.round(h * 0.55), t = Math.max(2, Math.round(h * 0.14)), gap = t * 2;
  const ds = String(Math.max(0, Math.floor(n))).split('').map(Number);
  const total = ds.length * w + (ds.length - 1) * gap;
  let cx = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  c.fillStyle = color;
  for (const d of ds) {
    const seg: Record<string, [number, number, number, number]> = {
      a: [0, 0, w, t], b: [w - t, 0, t, h / 2], c: [w - t, h / 2, t, h / 2], d: [0, h - t, w, t],
      e: [0, h / 2, t, h / 2], f: [0, 0, t, h / 2], g: [0, h / 2 - t / 2, w, t],
    };
    for (const k of digitSegments(d)) { const [sx, sy, sw, sh] = seg[k]; c.fillRect(Math.round(cx + sx), Math.round(y + sy), Math.ceil(sw), Math.ceil(sh)); }
    cx += w + gap;
  }
  return total;
}

/** Texto em "bits": números viram blocos; o resto é monoespaçada sem suavização. */
export function drawBits(c: CanvasRenderingContext2D, text: string | number, x: number, y: number, size: number, color: string, align: 'left' | 'right' | 'center'): void {
  const s = String(text);
  if (/^\d+$/.test(s)) { drawDigits(c, Number(s), x, y, size, color, align); return; }
  c.font = `bold ${Math.round(size)}px monospace`;
  c.textAlign = align;
  c.textBaseline = 'top';
  c.fillStyle = color;
  c.fillText(s, Math.round(x), Math.round(y));
}

export interface HeaderInfo {
  left: string | number; right: string | number; leftColor?: string; rightColor?: string;
  tabLabel: string; tabValue: string | number;
}

/** Fundo preto + faixa magenta com placar nas pontas e a aba trapezoidal no meio. */
export function drawHeader(c: CanvasRenderingContext2D, g: RetroGeom, info: HeaderInfo): void {
  c.fillStyle = NEON.bg;
  c.fillRect(0, 0, g.W, g.H);
  c.fillStyle = NEON.header;
  c.fillRect(0, 0, g.W, g.header);
  const dh = Math.round(g.header * 0.55), y = Math.round((g.header - dh) / 2);
  const mark = Math.round(dh * 0.45);
  const lx = g.W * 0.14, rx = g.W * 0.86;
  if (info.leftColor) { c.fillStyle = info.leftColor; c.fillRect(lx - mark * 2.2, y + dh / 2 - mark / 2, mark, mark); }
  if (info.rightColor) { c.fillStyle = info.rightColor; c.fillRect(rx + mark * 1.2, y + dh / 2 - mark / 2, mark, mark); }
  drawBits(c, info.left, lx, y, dh, NEON.headerInk, 'left');
  drawBits(c, info.right, rx, y, dh, NEON.headerInk, 'right');
  // aba central: trapézio escuro que desce um pouco abaixo da faixa
  const tw = Math.max(110, g.W * 0.13), tb = tw * 0.78, th = g.header * 1.3, cx = g.W / 2;
  c.fillStyle = NEON.bg;
  c.beginPath();
  c.moveTo(cx - tw / 2, 0); c.lineTo(cx + tw / 2, 0); c.lineTo(cx + tb / 2, th); c.lineTo(cx - tb / 2, th); c.closePath();
  c.fill();
  drawBits(c, info.tabLabel, cx, th * 0.12, Math.max(9, th * 0.2), NEON.dim, 'center');
  drawBits(c, info.tabValue, cx, th * 0.42, th * 0.42, NEON.white, 'center');
}

/** Linha fina vertical no meio da quadra. */
export function drawCenterLine(c: CanvasRenderingContext2D, g: RetroGeom): void {
  c.fillStyle = NEON.line;
  c.fillRect(Math.round(g.W / 2) - 1, g.top, 2, g.h);
}

/** Rodapé com fundo preto (não deixa a quadra passar por cima do texto). */
export function drawFooter(c: CanvasRenderingContext2D, g: RetroGeom, text: string): void {
  const size = Math.max(12, Math.round(g.footer * 0.45));
  c.font = `${size}px monospace`;
  const w = c.measureText(text).width + 24, y = g.H - g.footer;
  c.fillStyle = NEON.bg;
  c.fillRect(g.W / 2 - w / 2, y, w, g.footer);
  c.fillStyle = '#777777';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, g.W / 2, y + g.footer / 2);
}
