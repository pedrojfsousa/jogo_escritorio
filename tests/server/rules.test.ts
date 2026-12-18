import { describe, it, expect } from 'vitest';
import { DEFAULT_RULES, sanitizeRules } from '../../server/rules';

describe('sanitizeRules', () => {
  it('padrões: 5 áreas, 2 individuais, 5 dailies, 10 min, 8 surpresas', () => {
    expect(DEFAULT_RULES).toEqual({ groupAreas: ['plantacao', 'mina', 'lab', 'pantano', 'reuniao'], individualTasks: 2, days: 5, dayMinutes: 10, surprises: 8 });
  });
  it('padrões para undefined, string, negativo, fracionário e fora da faixa', () => {
    expect(sanitizeRules(undefined)).toEqual(DEFAULT_RULES);
    expect(sanitizeRules('x')).toEqual(DEFAULT_RULES);
    expect(sanitizeRules({ individualTasks: -1, days: 2.5, dayMinutes: 99, groupAreas: 'mina', surprises: -1 })).toEqual(DEFAULT_RULES);
    expect(sanitizeRules({ individualTasks: '2', days: 0, dayMinutes: 2, surprises: '3' })).toEqual(DEFAULT_RULES);
    expect(sanitizeRules({ individualTasks: 4, days: 11, dayMinutes: 21, surprises: 13 })).toEqual(DEFAULT_RULES);
  });
  it('mantém valores válidos', () => {
    expect(sanitizeRules({ groupAreas: ['pantano', 'mina'], individualTasks: 0, days: 1, dayMinutes: 3, surprises: 0 }))
      .toEqual({ groupAreas: ['mina', 'pantano'], individualTasks: 0, days: 1, dayMinutes: 3, surprises: 0 });
    expect(sanitizeRules({ surprises: 12 }).surprises).toBe(12);
    expect(sanitizeRules({ surprises: 1.5 }).surprises).toBe(8);
    expect(sanitizeRules({ individualTasks: 3, days: 10, dayMinutes: 20 }).days).toBe(10);
  });
  it('áreas desconhecidas e repetidas saem; vazia vira todas', () => {
    expect(sanitizeRules({ groupAreas: ['lab', 'xx', 'lab', 7] }).groupAreas).toEqual(['lab']);
    expect(sanitizeRules({ groupAreas: [] }).groupAreas).toEqual(DEFAULT_RULES.groupAreas);
    expect(sanitizeRules({ groupAreas: ['nada'] }).groupAreas).toEqual(DEFAULT_RULES.groupAreas);
  });
});
