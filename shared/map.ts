import { MAP_H, MAP_W, TILE } from './constants';

export interface Rect { x: number; y: number; w: number; h: number }
export type ZoneId = 'dashboards' | 'mina' | 'processos' | 'vibecoding' | 'design' | 'central' | 'diretoria' | 'descompressao';
export interface Zone { id: ZoneId; name: string; rect: Rect; open: boolean; sign?: { x: number; y: number } }

/** Retângulo em tiles → px de mundo. */
const t = (x: number, y: number, w: number, h: number): Rect => ({ x: x * TILE, y: y * TILE, w: w * TILE, h: h * TILE });
/** Centro de um tile em px de mundo. */
const c = (x: number, y: number) => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });

const walls: Rect[] = [
  // borda
  t(0, 0, MAP_W, 1), t(0, MAP_H - 1, MAP_W, 1), t(0, 0, 1, MAP_H), t(MAP_W - 1, 0, 1, MAP_H),
  // zonas fechadas à esquerda (Mina em cima, Processos embaixo)
  t(1, 7, 12, 1), t(1, 22, 12, 1),
  // zonas à direita (Vibecoding com passagem na linha 7; Design fechado)
  t(26, 1, 1, 6), t(26, 8, 1, 10), t(26, 19, 1, 10), t(27, 14, 12, 1),
  // Sala de Descompressão (porta a oeste no tile (26,18)); embaixo, o Data lake continua em obras
  t(27, 22, 12, 1),
  // lateral da Mina: a boca fica na coluna 13, linha 6
  t(13, 1, 1, 5),
  // lateral do Pântano: a boca fica na coluna 13, linha 23
  t(13, 24, 1, 5),
  // sala de reunião (porta embaixo, no tile x=19)
  t(15, 2, 9, 1), t(15, 2, 1, 7), t(23, 2, 1, 7), t(15, 8, 4, 1), t(20, 8, 4, 1),
  // Sala da Diretoria, centralizada no Escritório Central (porta em cima, no tile x=19); corredores de 2 tiles dos dois lados.
  // A parede leste (x=26) segue inteira: a porta do Data lake, no tile (26,25), é trancada.
  t(16, 20, 3, 1), t(20, 20, 4, 1), t(16, 20, 1, 9), t(23, 20, 1, 9),
];

const plots: { id: number; x: number; y: number }[] = [];
[12, 14].forEach((ty) => [3, 5, 7, 9, 11].forEach((tx) => plots.push({ id: plots.length, ...c(tx, ty) })));

const mineBlocks: { id: number; x: number; y: number }[] = [];
[2, 4].forEach((ty) => [2, 4, 6, 8, 10].forEach((tx) => mineBlocks.push({ id: mineBlocks.length, ...c(tx, ty) })));
[2, 4].forEach((tx) => mineBlocks.push({ id: mineBlocks.length, ...c(tx, 6) }));

export const MAP = {
  walls,
  zones: [
    { id: 'dashboards', name: 'Plantação de Dashboards', rect: t(1, 8, 13, 14), open: true },
    { id: 'central', name: 'Escritório Central', rect: t(14, 1, 12, 28), open: true },
    { id: 'diretoria', name: 'Sala da Diretoria', rect: t(17, 21, 6, 8), open: true },
    { id: 'mina', name: 'Mina de Dados', rect: t(1, 1, 12, 6), open: true },
    { id: 'processos', name: 'Pântano dos Processos', rect: t(1, 23, 12, 6), open: true },
    { id: 'vibecoding', name: 'Laboratório de Vibecoding', rect: t(27, 1, 12, 13), open: true },
    { id: 'descompressao', name: 'Sala de Descompressão', rect: t(27, 15, 12, 7), open: true },
    { id: 'design', name: 'Data lake em obras (até o final do ano fica pronto)', rect: t(27, 23, 12, 6), open: false, sign: c(25, 23) },
  ] as Zone[],
  plots,
  mineBlocks,
  station: c(12, 5),
  npcs: [c(2, 24), c(2, 27), c(11, 27), c(11, 24)].map((p, id) => ({ id, ...p })),
  processBoard: c(7, 24),
  labTerminals: [c(30, 3), c(33, 3), c(36, 3)],
  meetingRoom: t(16, 3, 7, 5),
  directorRoom: t(17, 21, 6, 8),
  /** Balcão do Orçamento da Diretoria (loja de cartas). */
  shop: c(20, 27),
  /** Data lake em obras: porta trancada na parede leste, o Head de Dados na frente e a placa de obras no corredor. */
  lake: { door: c(26, 25), head: c(25, 25), sign: c(25, 23) },
  /** Sala de Descompressão: equipamentos dos jogos. */
  relax: {
    room: t(27, 15, 12, 7),
    door: c(26, 18),
    pong: c(31, 17),
    pongSides: [c(29, 17), c(33, 17)] as [{ x: number; y: number }, { x: number; y: number }],
    radio: c(37, 16),
    chairs: [c(30, 20), c(32, 20), c(34, 20), c(36, 20)],
    arcade: c(28, 15),
    potato: c(35, 18),
  },
  board: c(19, 12),
  directorDoor: c(19, 20),
  spawn: c(19, 16),
};

export function isInside(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** Círculo (x,y,radius) encosta em alguma parede? */
export function collides(x: number, y: number, radius: number): boolean {
  return walls.some((w) => {
    const nx = Math.max(w.x, Math.min(x, w.x + w.w));
    const ny = Math.max(w.y, Math.min(y, w.y + w.h));
    return (x - nx) ** 2 + (y - ny) ** 2 < radius * radius;
  });
}
