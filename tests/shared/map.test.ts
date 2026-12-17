import { it, expect } from 'vitest';
import { MAP, isInside, collides } from '../../shared/map';
import { BOARD_RADIUS, TILE } from '../../shared/constants';

it('mapa tem 10 canteiros dentro da zona dashboards', () => {
  const z = MAP.zones.find((z) => z.id === 'dashboards')!;
  expect(MAP.plots).toHaveLength(10);
  MAP.plots.forEach((p) => expect(isInside(z.rect, p.x, p.y)).toBe(true));
});

it('dashboards, central, mina e processos estão abertas', () => {
  expect(MAP.zones.filter((z) => z.open).map((z) => z.id).sort()).toEqual(['central', 'dashboards', 'mina', 'processos']);
  expect(MAP.zones.find((z) => z.id === 'mina')!.sign).toBeUndefined();
});

it('12 blocos dentro da zona mina, sem colidir com parede', () => {
  const z = MAP.zones.find((z) => z.id === 'mina')!;
  expect(MAP.mineBlocks).toHaveLength(12);
  expect(new Set(MAP.mineBlocks.map((b) => b.id)).size).toBe(12);
  MAP.mineBlocks.forEach((b) => {
    expect(isInside(z.rect, b.x, b.y)).toBe(true);
    expect(collides(b.x, b.y, 4)).toBe(false);
  });
});

it('estação dentro da zona mina e a menos de 2 tiles da boca (13,6)', () => {
  const z = MAP.zones.find((z) => z.id === 'mina')!;
  expect(isInside(z.rect, MAP.station.x, MAP.station.y)).toBe(true);
  expect(Math.hypot(MAP.station.x - 13.5 * TILE, MAP.station.y - 6.5 * TILE)).toBeLessThan(2 * TILE);
});

it('boca da mina (13,6) não colide; (13,3) colide', () => {
  expect(collides(13.5 * TILE, 6.5 * TILE, 8)).toBe(false);
  expect(collides(13.5 * TILE, 3.5 * TILE, 8)).toBe(true);
});

it('spawn, quadro e sala de reunião não colidem com paredes', () => {
  expect(collides(MAP.spawn.x, MAP.spawn.y, 12)).toBe(false);
  expect(collides(MAP.board.x, MAP.board.y + TILE, 12)).toBe(false);
  const r = MAP.meetingRoom;
  expect(collides(r.x + r.w / 2, r.y + r.h / 2, 12)).toBe(false);
});

it('canteiros não ficam dentro de paredes', () => {
  MAP.plots.forEach((p) => expect(collides(p.x, p.y, 4)).toBe(false));
});

it('zona processos aberta e sem placa', () => {
  const z = MAP.zones.find((z) => z.id === 'processos')!;
  expect(z.open).toBe(true);
  expect(z.sign).toBeUndefined();
});

it('4 personagens e o quadro dentro da zona processos, sem colidir', () => {
  const z = MAP.zones.find((z) => z.id === 'processos')!;
  expect(MAP.npcs).toHaveLength(4);
  for (const n of [...MAP.npcs, MAP.processBoard]) {
    expect(isInside(z.rect, n.x, n.y)).toBe(true);
    expect(collides(n.x, n.y, 4)).toBe(false);
  }
});

it('cada personagem a mais de BOARD_RADIUS do quadro', () => {
  for (const n of MAP.npcs) expect(Math.hypot(n.x - MAP.processBoard.x, n.y - MAP.processBoard.y)).toBeGreaterThan(BOARD_RADIUS);
});

it('boca do pântano (13,23) não colide; (13,26) colide', () => {
  expect(collides(13.5 * TILE, 23.5 * TILE, 8)).toBe(false);
  expect(collides(13.5 * TILE, 26.5 * TILE, 8)).toBe(true);
});
