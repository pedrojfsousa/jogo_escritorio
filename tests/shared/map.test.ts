import { it, expect } from 'vitest';
import { MAP, isInside, collides } from '../../shared/map';
import { TILE } from '../../shared/constants';

it('mapa tem 10 canteiros dentro da zona dashboards', () => {
  const z = MAP.zones.find((z) => z.id === 'dashboards')!;
  expect(MAP.plots).toHaveLength(10);
  MAP.plots.forEach((p) => expect(isInside(z.rect, p.x, p.y)).toBe(true));
});

it('só dashboards e central estão abertas', () => {
  expect(MAP.zones.filter((z) => z.open).map((z) => z.id).sort()).toEqual(['central', 'dashboards']);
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
