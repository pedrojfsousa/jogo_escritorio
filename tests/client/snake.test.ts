import { describe, it, expect } from 'vitest';
import { createSnake, step, turn, type SnakeState } from '../../client/interview/snake';
import { INTERVIEW_GOAL, INTERVIEW_GRID_H, INTERVIEW_GRID_W } from '../../shared/constants';

const PH = ['Qual a sua dor?', 'Depende…', 'A regra é não ter regra'];
const rng = () => 0.5;
const same = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x === b.x && a.y === b.y;

/** Estado montado à mão: cobrinha horizontal indo para a direita, balões longe. */
function fixed(over: Partial<SnakeState> = {}): SnakeState {
  return {
    body: [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }],
    dir: 'right', nextDir: 'right',
    balloons: [{ x: 0, y: 0, kind: 'useful' }, { x: 0, y: 9, kind: 'fluff', phrase: PH[0] }, { x: 15, y: 9, kind: 'fluff', phrase: PH[1] }],
    score: 0, won: false, lastPhrase: null, phrases: PH,
    ...over,
  };
}

describe('cobrinha da entrevista', () => {
  it('começa com 3 segmentos, 1 💡 e 2 enrolações em células livres', () => {
    const st = createSnake(PH, Math.random);
    expect(st.body).toHaveLength(3);
    expect(st.balloons.filter((b) => b.kind === 'useful')).toHaveLength(1);
    expect(st.balloons.filter((b) => b.kind === 'fluff')).toHaveLength(2);
    for (const b of st.balloons) {
      expect(st.body.some((c) => same(c, b))).toBe(false);
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x).toBeLessThan(INTERVIEW_GRID_W);
      expect(b.y).toBeGreaterThanOrEqual(0); expect(b.y).toBeLessThan(INTERVIEW_GRID_H);
    }
    expect(new Set(st.balloons.map((b) => `${b.x},${b.y}`)).size).toBe(3);
    for (const b of st.balloons.filter((x) => x.kind === 'fluff')) expect(PH).toContain(b.phrase);
  });
  it('anda uma célula por passo', () => {
    const st = fixed();
    step(st, rng);
    expect(st.body).toEqual([{ x: 6, y: 5 }, { x: 5, y: 5 }, { x: 4, y: 5 }]);
  });
  it('atravessa a borda e reaparece do outro lado', () => {
    const st = fixed({ body: [{ x: INTERVIEW_GRID_W - 1, y: 5 }, { x: INTERVIEW_GRID_W - 2, y: 5 }, { x: INTERVIEW_GRID_W - 3, y: 5 }] });
    step(st, rng);
    expect(st.body[0]).toEqual({ x: 0, y: 5 });
    const up = fixed({ body: [{ x: 5, y: 0 }, { x: 5, y: 1 }, { x: 5, y: 2 }], dir: 'up', nextDir: 'up' });
    step(up, rng);
    expect(up.body[0]).toEqual({ x: 5, y: INTERVIEW_GRID_H - 1 });
  });
  it('comer 💡 soma 1, cresce 1 e nasce outro 💡 em outro lugar', () => {
    const st = fixed({ balloons: [{ x: 6, y: 5, kind: 'useful' }, { x: 0, y: 9, kind: 'fluff', phrase: PH[0] }, { x: 15, y: 9, kind: 'fluff', phrase: PH[1] }] });
    step(st, rng);
    expect(st.score).toBe(1);
    expect(st.body).toHaveLength(4);
    const u = st.balloons.filter((b) => b.kind === 'useful');
    expect(u).toHaveLength(1);
    expect(st.body.some((c) => same(c, u[0]))).toBe(false);
  });
  it('comer enrolação tira 1 (mínimo 0) e guarda a frase em lastPhrase', () => {
    const st = fixed({ score: 1, balloons: [{ x: 0, y: 0, kind: 'useful' }, { x: 6, y: 5, kind: 'fluff', phrase: PH[2] }, { x: 15, y: 9, kind: 'fluff', phrase: PH[1] }] });
    step(st, rng);
    expect(st.score).toBe(0);
    expect(st.lastPhrase).toBe(PH[2]);
    expect(st.body).toHaveLength(3);
    expect(st.balloons.filter((b) => b.kind === 'fluff')).toHaveLength(2);
    st.balloons = [{ x: 0, y: 0, kind: 'useful' }, { x: 7, y: 5, kind: 'fluff', phrase: PH[0] }, { x: 15, y: 9, kind: 'fluff', phrase: PH[1] }];
    step(st, rng);
    expect(st.score).toBe(0);
    step(st, rng);
    expect(st.lastPhrase).toBeNull();
  });
  it('bater em si mesma tira 1 e não morre', () => {
    // Cobrinha em U: a cabeça vai para baixo e cai em cima do próprio corpo.
    const st = fixed({
      score: 2,
      body: [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }, { x: 4, y: 6 }],
      dir: 'down', nextDir: 'down',
    });
    step(st, rng);
    expect(st.score).toBe(1);
    expect(st.body[0]).toEqual({ x: 5, y: 6 });
    expect(st.body).toHaveLength(5);
  });
  it('virar 180° é ignorado; virar 90° vale no próximo passo', () => {
    const st = fixed();
    turn(st, 'left');
    step(st, rng);
    expect(st.body[0]).toEqual({ x: 6, y: 5 });
    turn(st, 'up');
    step(st, rng);
    expect(st.body[0]).toEqual({ x: 6, y: 4 });
  });
  it('dois toques rápidos no mesmo passo não fazem a cobrinha voltar sobre si', () => {
    const st = fixed();
    turn(st, 'up');
    turn(st, 'left');
    step(st, rng);
    expect(st.body[0]).toEqual({ x: 5, y: 4 });
  });
  it(`chegar a ${INTERVIEW_GOAL} 💡 marca won`, () => {
    const st = fixed({ score: INTERVIEW_GOAL - 1, balloons: [{ x: 6, y: 5, kind: 'useful' }, { x: 0, y: 9, kind: 'fluff', phrase: PH[0] }, { x: 15, y: 9, kind: 'fluff', phrase: PH[1] }] });
    step(st, rng);
    expect(st.won).toBe(true);
  });
  it('depois de vencer, step não faz mais nada', () => {
    const st = fixed({ won: true });
    step(st, rng);
    expect(st.body[0]).toEqual({ x: 5, y: 5 });
  });
});
