import { describe, it, expect } from 'vitest';
import { areaLabel, howItWorks, joinNames, LATE_ALL, LATE_ME, pickLateJoke, showHowItWorks, taskLabel, weekday } from '../../client/daily/text';
import type { SprintRules } from '../../shared/types';

const rules: SprintRules = { groupAreas: ['plantacao', 'mina', 'lab', 'pantano', 'reuniao'], individualTasks: 2, days: 5, dayMinutes: 10, surprises: 8 };

describe('textos da Daily', () => {
  it('howItWorks cita as regras escolhidas (5 dailies, 10 min, 5 áreas, 2 individuais)', () => {
    const t = howItWorks(rules).join('\n');
    expect(t).toContain('5 dailies');
    expect(t).toContain('10 min');
    for (const a of rules.groupAreas) expect(t).toContain(areaLabel(a));
    expect(t).toContain('2 tarefas individuais');
    expect(t).toContain('+10');
  });
  it('howItWorks com 0 individuais não fala de tarefa secreta; 1 daily no singular', () => {
    const t = howItWorks({ ...rules, individualTasks: 0, days: 1 }).join('\n');
    expect(t).not.toContain('individua');
    expect(t).toContain('1 daily');
  });
  it('howItWorks fala das surpresas (no singular com 1) e cala com 0', () => {
    expect(howItWorks(rules).join('\n')).toContain('Até 8 surpresas por dia');
    expect(howItWorks({ ...rules, surprises: 1 }).join('\n')).toContain('Até 1 surpresa por dia');
    expect(howItWorks({ ...rules, surprises: 0 }).join('\n')).not.toContain('surpresa');
  });
  it('Como funciona aparece no dia 1 e na primeira Daily de quem entrou depois', () => {
    expect(showHowItWorks({ firstDay: true, seen: true })).toBe(true);
    expect(showHowItWorks({ firstDay: false, seen: false })).toBe(true);
    expect(showHowItWorks({ firstDay: false, seen: true })).toBe(false);
  });
  it('weekday recomeça depois de sexta (dia 6 = Seg)', () => {
    expect(weekday(1)).toBe('Seg');
    expect(weekday(5)).toBe('Sex');
    expect(weekday(6)).toBe('Seg');
    expect(weekday(10)).toBe('Sex');
  });
  it('taskLabel descreve cada tarefa individual', () => {
    expect(taskLabel({ type: 'harvest', target: 3, progress: 1, done: false })).toBe('📊 Entregar 3 dashboards (1/3)');
    expect(taskLabel({ type: 'harvest', target: 1, progress: 0, done: false })).toBe('📊 Entregar 1 dashboard (0/1)');
    expect(taskLabel({ type: 'lake', target: 4, progress: 1, done: false })).toBe('🧑‍💼 Arrancar uma previsão do Head de Dados (1/4)');
    expect(taskLabel({ type: 'vibe', target: 1, progress: 0, done: false })).toContain('Laboratório');
    expect(taskLabel({ type: 'clean', target: 2, progress: 2, done: true })).toBe('💎 Acertar 2 na Mina (2/2)');
    expect(taskLabel({ type: 'vibe', target: 1, progress: 0, done: false })).toBe('💻 Entregar 1 app no Laboratório (0/1)');
  });
});

describe('piadas de atraso na Daily', () => {
  const base = { day: 1, elapsedMs: 12_000, iReady: false, missing: ['Ana'], total: 2 };
  it('nos primeiros segundos não tem piada (dá tempo de ler a Daily)', () => {
    expect(pickLateJoke({ ...base, elapsedMs: 3_000 })).toBeNull();
  });
  it('com todo mundo pronto não tem piada', () => {
    expect(pickLateJoke({ ...base, missing: [] })).toBeNull();
  });
  it('quem ainda não clicou recebe uma cutucada', () => {
    const j = pickLateJoke(base)!;
    expect(LATE_ME).toContain(j);
  });
  it('quem já clicou recebe a piada com o nome de quem falta', () => {
    const j = pickLateJoke({ ...base, iReady: true, missing: ['Ana', 'Bia'] })!;
    expect(j).toContain('Ana e Bia');
  });
  it('ninguém clicou ainda: piada do time inteiro atrasado', () => {
    const j = pickLateJoke({ ...base, missing: ['Ana', 'Bia'], total: 2 })!;
    expect(LATE_ME.concat(LATE_ALL)).toContain(j);
  });
  it('é estável dentro da mesma janela e muda ao longo do tempo', () => {
    expect(pickLateJoke({ ...base, elapsedMs: 12_000 })).toBe(pickLateJoke({ ...base, elapsedMs: 13_000 }));
    const seen = new Set([10_000, 17_000, 24_000, 31_000].map((t) => pickLateJoke({ ...base, iReady: true, elapsedMs: t })));
    expect(seen.size).toBeGreaterThan(1);
  });
  it('lista de nomes: um, dois e três', () => {
    expect(joinNames(['Ana'])).toBe('Ana');
    expect(joinNames(['Ana', 'Bia'])).toBe('Ana e Bia');
    expect(joinNames(['Ana', 'Bia', 'Caio'])).toBe('Ana, Bia e Caio');
  });
});
