import { it, expect } from 'vitest';
import { MAP, isInside, collides } from '../../shared/map';
import { BOARD_RADIUS, TILE } from '../../shared/constants';

it('mapa tem 10 canteiros dentro da zona dashboards', () => {
  const z = MAP.zones.find((z) => z.id === 'dashboards')!;
  expect(MAP.plots).toHaveLength(10);
  MAP.plots.forEach((p) => expect(isInside(z.rect, p.x, p.y)).toBe(true));
});

it('dashboards, central, descompressão, diretoria, mina, processos e vibecoding estão abertas', () => {
  expect(MAP.zones.filter((z) => z.open).map((z) => z.id).sort()).toEqual(['central', 'dashboards', 'descompressao', 'diretoria', 'mina', 'processos', 'vibecoding']);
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

it('Sala da Diretoria fica centralizada no Escritório Central, com corredores dos dois lados', () => {
  const central = MAP.zones.find((z) => z.id === 'central')!.rect;
  const room = MAP.directorRoom;
  const left = room.x - central.x, right = central.x + central.w - (room.x + room.w);
  expect(Math.abs(left - right)).toBeLessThan(TILE);
});

it('porta do Data lake: parede sólida no corredor leste; Head e placa em chão livre e perto dela', () => {
  const central = MAP.zones.find((z) => z.id === 'central')!.rect;
  const { door, head, sign } = MAP.lake;
  expect(collides(door.x, door.y, 10)).toBe(true);
  for (const p of [head, sign]) {
    expect(isInside(central, p.x, p.y)).toBe(true);
    expect(collides(p.x, p.y, 10)).toBe(false);
    expect(isInside(MAP.directorRoom, p.x, p.y)).toBe(false);
    expect(isInside(MAP.relax.room, p.x, p.y)).toBe(false);
  }
  expect(Math.hypot(head.x - door.x, head.y - door.y)).toBeLessThanOrEqual(1.5 * TILE);
  expect(Math.hypot(sign.x - door.x, sign.y - door.y)).toBeLessThanOrEqual(3 * TILE);
  expect(MAP.zones.find((z) => z.id === 'design')!.sign).toEqual(sign);
});

it('corredores: cinco jogadores passam de cima a baixo dos dois lados da Diretoria', () => {
  for (const tx of [24, 25]) for (let ty = 1.5; ty <= 28.5; ty += 0.5) expect(collides((tx + 0.5) * TILE, ty * TILE, 10)).toBe(false);
  for (const tx of [14, 15]) for (let ty = 9.5; ty <= 28.5; ty += 0.5) expect(collides((tx + 0.5) * TILE, ty * TILE, 10)).toBe(false);
});

it('do ponto de nascimento até o Head de Dados o caminho é livre', () => {
  const via = { x: MAP.lake.head.x, y: 12.5 * TILE };
  for (const [p, q] of [[MAP.spawn, via], [via, MAP.lake.head]] as const) {
    for (let i = 0; i <= 60; i++) expect(collides(p.x + ((q.x - p.x) * i) / 60, p.y + ((q.y - p.y) * i) / 60, 10)).toBe(false);
  }
});

it('Sala de Descompressão: zona aberta, porta (26,18) passável, (26,16) parede, caminho livre da porta até o centro', () => {
  const z = MAP.zones.find((z) => z.id === 'descompressao')!;
  expect(z.open).toBe(true);
  expect(z.rect).toEqual(MAP.relax.room);
  expect(collides(MAP.relax.door.x, MAP.relax.door.y, 10)).toBe(false);
  expect(collides(26.5 * TILE, 16.5 * TILE, 10)).toBe(true);
  expect(collides(26.5 * TILE, 20.5 * TILE, 10)).toBe(true);
  const r = MAP.relax.room;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const from = { x: MAP.relax.door.x - TILE, y: MAP.relax.door.y };
  for (let i = 0; i <= 60; i++) {
    const x = from.x + ((cx - from.x) * i) / 60, y = from.y + ((cy - from.y) * i) / 60;
    expect(collides(x, y, 10)).toBe(false);
  }
});

it('equipamentos da sala dentro dela, sem colidir, a mais de 1,5 tile uns dos outros e da porta', () => {
  const R = MAP.relax;
  const pts = [R.pong, ...R.pongSides, R.radio, ...R.chairs];
  expect(R.chairs).toHaveLength(4);
  for (const p of pts) {
    expect(isInside(R.room, p.x, p.y)).toBe(true);
    expect(collides(p.x, p.y, 10)).toBe(false);
    expect(Math.hypot(p.x - R.door.x, p.y - R.door.y)).toBeGreaterThan(1.5 * TILE);
  }
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(1.5 * TILE);
  }
});

it('fliperama e batata quente: dentro da sala, sem parede, a 2+ tiles dos outros equipamentos e alcançáveis da porta', () => {
  const R = MAP.relax;
  const others = [R.pong, ...R.pongSides, R.radio, ...R.chairs, R.door];
  for (const p of [R.arcade, R.potato]) {
    expect(isInside(R.room, p.x, p.y)).toBe(true);
    expect(collides(p.x, p.y, 10)).toBe(false);
    for (const o of others) expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeGreaterThanOrEqual(2 * TILE);
    // da entrada até o equipamento, em L (primeiro em x, depois em y), sem parede
    const from = { x: R.door.x + TILE, y: R.door.y };
    for (let i = 0; i <= 40; i++) expect(collides(from.x + ((p.x - from.x) * i) / 40, from.y, 10)).toBe(false);
    for (let i = 0; i <= 40; i++) expect(collides(p.x, from.y + ((p.y - from.y) * i) / 40, 10)).toBe(false);
  }
  expect(Math.hypot(R.arcade.x - R.potato.x, R.arcade.y - R.potato.y)).toBeGreaterThanOrEqual(2 * TILE);
});

it('Data lake continua fechado, só na metade de baixo, sem caminho a partir da sala', () => {
  const z = MAP.zones.find((z) => z.id === 'design')!;
  expect(z.open).toBe(false);
  expect(z.rect.y).toBeGreaterThanOrEqual(MAP.relax.room.y + MAP.relax.room.h);
  expect(collides(32.5 * TILE, 22.5 * TILE, 10)).toBe(true);
});

it('balcão da loja: dentro da Sala da Diretoria, sem colidir e longe da porta', () => {
  expect(isInside(MAP.directorRoom, MAP.shop.x, MAP.shop.y)).toBe(true);
  expect(collides(MAP.shop.x, MAP.shop.y, 10)).toBe(false);
  expect(Math.hypot(MAP.shop.x - MAP.directorDoor.x, MAP.shop.y - MAP.directorDoor.y)).toBeGreaterThan(1.5 * TILE);
});
