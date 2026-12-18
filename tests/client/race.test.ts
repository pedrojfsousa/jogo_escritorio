import { describe, it, expect } from 'vitest';
import { CAR_Y, addTime, createRace, spawnRow, steer, stepRace, type RaceState } from '../../client/lab/race';
import { LAB_BUG_PENALTY_MS } from '../../shared/constants';

const NEVER = () => 0.99;
/** Corrida sem novas linhas (spawnMs alto) para testar colisões isoladas. */
function quiet(): RaceState {
  const st = createRace(30_000);
  st.spawnMs = 1e9;
  return st;
}

describe('corrida Deploy na Sexta', () => {
  it('steer não sai das 3 faixas', () => {
    const st = createRace(30_000);
    expect(st.lane).toBe(1);
    steer(st, -1); steer(st, -1);
    expect(st.lane).toBe(0);
    steer(st, 1); steer(st, 1); steer(st, 1);
    expect(st.lane).toBe(2);
  });
  it('toda linha gerada tem uma faixa livre', () => {
    for (let i = 0; i < 1000; i++) {
      const row = spawnRow(Math.random);
      expect(row.length).toBeGreaterThanOrEqual(1);
      expect(row.length).toBeLessThanOrEqual(2);
      expect(new Set(row.map((t) => t.lane)).size).toBe(row.length);
    }
  });
  it('bater em bug tira 3 s e pisca 1 s sem nova batida', () => {
    const st = quiet();
    st.things = [{ lane: 1, y: CAR_Y, kind: 'bug' }, { lane: 1, y: CAR_Y - 0.01, kind: 'bug' }];
    const t0 = st.timeLeftMs;
    const r = stepRace(st, 10, NEVER);
    expect(r.hitBug).toBe(true);
    expect(st.timeLeftMs).toBe(t0 - 10 - LAB_BUG_PENALTY_MS);
    expect(st.blinkMs).toBeGreaterThan(900);
    st.things = [{ lane: 1, y: CAR_Y, kind: 'bug' }];
    expect(stepRace(st, 10, NEVER).hitBug).toBe(false);
  });
  it('bug em outra faixa não bate', () => {
    const st = quiet();
    st.things = [{ lane: 0, y: CAR_Y, kind: 'bug' }];
    expect(stepRace(st, 10, NEVER).hitBug).toBe(false);
  });
  it('pegar caixa devolve gotBox e remove a caixa', () => {
    const st = quiet();
    st.things = [{ lane: 1, y: CAR_Y, kind: 'box' }];
    expect(stepRace(st, 10, NEVER).gotBox).toBe(true);
    expect(st.things).toHaveLength(0);
  });
  it('coisas descem e somem depois do fim da pista', () => {
    const st = quiet();
    st.things = [{ lane: 0, y: 0.1, kind: 'bug' }];
    stepRace(st, 100, NEVER);
    expect(st.things[0].y).toBeGreaterThan(0.1);
    for (let i = 0; i < 100; i++) stepRace(st, 100, NEVER);
    expect(st.things).toHaveLength(0);
  });
  it('velocidade cresce com o tempo', () => {
    const st = quiet();
    const v0 = st.speed;
    stepRace(st, 10_000, NEVER);
    expect(st.speed).toBeGreaterThan(v0);
  });
  it('linhas novas aparecem com o tempo', () => {
    const st = createRace(30_000);
    for (let i = 0; i < 30; i++) stepRace(st, 100, Math.random);
    expect(st.things.length).toBeGreaterThan(0);
  });
  it('acaba quando o tempo zera', () => {
    const st = quiet();
    stepRace(st, 29_000, NEVER);
    expect(st.over).toBe(false);
    stepRace(st, 1_500, NEVER);
    expect(st.over).toBe(true);
    expect(st.timeLeftMs).toBe(0);
    expect(stepRace(st, 100, NEVER)).toEqual({ hitBug: false, gotBox: false });
  });
  it('addTime soma tempo', () => {
    const st = quiet();
    addTime(st, 5000);
    expect(st.timeLeftMs).toBe(35_000);
  });
});
