import { it, expect } from 'vitest';
import { MAP, isInside, collides } from '../../shared/map';
import { BOARD_RADIUS, TILE } from '../../shared/constants';

it('mapa tem 10 canteiros dentro da zona dashboards', () => {
  const z = MAP.zones.find((z) => z.id === 'dashboards')!;
  expect(MAP.plots).toHaveLength(10);
  MAP.plots.forEach((p) => expect(isInside(z.rect, p.x, p.y)).toBe(true));
});

it('dashboards, central, diretoria, mina, processos e vibecoding estão abertas', () => {
  expect(MAP.zones.filter((z) => z.open).map((z) => z.id).sort()).toEqual(['central', 'dashboards', 'diretoria', 'mina', 'processos', 'vibecoding']);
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

it('Laboratório aberto, sem placa, com passagem em (26,7)', () => {
  const z = MAP.zones.find((z) => z.id === 'vibecoding')!;
  expect(z.open).toBe(true);
  expect(z.sign).toBeUndefined();
  expect(collides(26.5 * TILE, 7.5 * TILE, 8)).toBe(false);
  expect(collides(26.5 * TILE, 4.5 * TILE, 8)).toBe(true);
});

it('3 terminais dentro do Laboratório, sem colidir', () => {
  const z = MAP.zones.find((z) => z.id === 'vibecoding')!;
  expect(MAP.labTerminals).toHaveLength(3);
  for (const p of MAP.labTerminals) {
    expect(isInside(z.rect, p.x, p.y)).toBe(true);
    expect(collides(p.x, p.y + TILE, 12)).toBe(false);
  }
});

it('zona design se chama Data lake em obras (até o final do ano fica pronto) e continua fechada com placa', () => {
  const z = MAP.zones.find((z) => z.id === 'design')!;
  expect(z.name).toBe('Data lake em obras (até o final do ano fica pronto)');
  expect(z.open).toBe(false);
  expect(z.sign).toBeDefined();
});

it('Sala da Diretoria: dentro do Escritório Central, porta passável, parede ao lado fechada e caminho livre até o centro', () => {
  const central = MAP.zones.find((z) => z.id === 'central')!;
  const room = MAP.directorRoom;
  expect(isInside(central.rect, room.x, room.y)).toBe(true);
  expect(isInside(central.rect, room.x + room.w - 1, room.y + room.h - 1)).toBe(true);
  expect(MAP.zones.find((z) => z.id === 'diretoria')!.rect).toEqual(room);
  expect(collides(MAP.directorDoor.x, MAP.directorDoor.y, 10)).toBe(false);
  expect(collides(MAP.directorDoor.x - 2 * TILE, MAP.directorDoor.y, 10)).toBe(true);
  const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
  expect(collides(cx, cy, 10)).toBe(false);
  // do ponto logo acima da porta até o centro da sala, em linha reta
  const from = { x: MAP.directorDoor.x, y: MAP.directorDoor.y - TILE };
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const x = from.x + ((cx - from.x) * i) / steps, y = from.y + ((cy - from.y) * i) / steps;
    expect(collides(x, y, 10)).toBe(false);
  }
});

it('a placa do Data lake fica fora da Sala da Diretoria, dentro do Escritório Central', () => {
  const sign = MAP.zones.find((z) => z.id === 'design')!.sign!;
  expect(isInside(MAP.directorRoom, sign.x, sign.y)).toBe(false);
  expect(isInside(MAP.zones.find((z) => z.id === 'central')!.rect, sign.x, sign.y)).toBe(true);
});

it('balcão da loja: dentro da Sala da Diretoria, sem colidir e longe da porta', () => {
  expect(isInside(MAP.directorRoom, MAP.shop.x, MAP.shop.y)).toBe(true);
  expect(collides(MAP.shop.x, MAP.shop.y, 10)).toBe(false);
  expect(Math.hypot(MAP.shop.x - MAP.directorDoor.x, MAP.shop.y - MAP.directorDoor.y)).toBeGreaterThan(1.5 * TILE);
});
