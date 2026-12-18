import { describe, it, expect } from 'vitest';
import { areaLabel, howItWorks, showHowItWorks, taskLabel, weekday } from '../../client/daily/text';
import type { SprintRules } from '../../shared/types';

const rules: SprintRules = { groupAreas: ['plantacao', 'mina', 'lab', 'pantano', 'reuniao'], individualTasks: 2, days: 5, dayMinutes: 10 };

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
    expect(taskLabel({ type: 'clean', target: 2, progress: 2, done: true })).toBe('💎 Acertar 2 na Mina (2/2)');
    expect(taskLabel({ type: 'vibe', target: 1, progress: 0, done: false })).toBe('💻 Entregar 1 app no Laboratório (0/1)');
  });
});
