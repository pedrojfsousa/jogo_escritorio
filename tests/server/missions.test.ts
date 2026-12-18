import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer, disconnectPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { addMoral, dealMissions, hasMission, onAligned, onClean, onCleanHarvest, onHarvest, onProcessMapped, onVibe, tickMissions } from '../../server/missions';
import { DEFAULT_RULES } from '../../server/rules';
import type { MissionTemplate } from '../../server/content';
import { DAY_REAL_MS } from '../../shared/constants';
import type { Mission } from '../../shared/types';

const templates: MissionTemplate[] = [
  { id: 'h1', type: 'harvest', title: 'H1', description: '', perPlayer: 2, deadlineMin: 1080, mudancinhaText: 'm' },
  { id: 'h2', type: 'harvest', title: 'H2', description: '', perPlayer: 1, deadlineMin: 900, mudancinhaText: 'm' },
  { id: 'h3', type: 'harvest', title: 'H3', description: '', perPlayer: 3, deadlineMin: 1080, mudancinhaText: 'm', fromDay: 3 },
  { id: 'c1', type: 'clean', title: 'C1', description: '', perPlayer: 1, deadlineMin: 1080, mudancinhaText: 'm' },
  { id: 'ch1', type: 'clean-harvest', title: 'CH1', description: '', perPlayer: 1, deadlineMin: 1080, mudancinhaText: 'm', fromDay: 2 },
  { id: 'v1', type: 'vibe', title: 'V1', description: '', perPlayer: 0.6, deadlineMin: 1080, mudancinhaText: 'm' },
];
const groupTemplates: MissionTemplate[] = [
  ...templates,
  { id: 'p1', type: 'process', title: 'P1', description: '', deadlineMin: 1080, mudancinhaText: 'm' },
  { id: 'a1', type: 'align', title: 'A1', description: '', deadlineMin: 1080, mudancinhaText: 'm' },
];
const NO = () => 0.99; // nunca mudancinha
const YES = () => 0.1; // sempre mudancinha

let s: ServerState;
let emitted: { kind: string; mission: Mission }[];
const emit = (e: { kind: 'done' | 'failed' | 'mudancinha'; mission: Mission }) => emitted.push(e);

function players(n: number): ServerPlayer[] {
  return Array.from({ length: n }, (_, i) => {
    const r = joinPlayer(s, { code: 'v', name: `P${i}`, avatar: 0, socketId: `P${i}` }, 'v');
    if (!r.ok) throw new Error();
    return s.players.get(r.playerId)!;
  });
}
beforeEach(() => { s = createInitialState(); startSession(s); emitted = []; });

describe('dealMissions', () => {
  it('dia 1 com 4 conectados → 1 harvest (target = perPlayer*4) + 1 clean', () => {
    players(4);
    dealMissions(s, templates, () => 0);
    expect(s.missions.map((m) => m.type).sort()).toEqual(['clean', 'harvest', 'vibe']);
    expect(s.missions.find((m) => m.type === 'clean')!.target).toBe(4);
    expect(s.missions.find((m) => m.type === 'harvest')!.target).toBe(8);
  });
  it('alvo mínimo de harvest é 2', () => {
    players(1);
    dealMissions(s, [templates[1], templates[3]], () => 0);
    expect(s.missions[0].target).toBe(2);
  });
  it('do dia 2 em diante a terceira é clean ou clean-harvest', () => {
    players(2);
    s.day = 2;
    const kinds = new Set<string>();
    for (const r of [0, 0.3, 0.6, 0.99]) {
      dealMissions(s, templates, () => r);
      expect(s.missions).toHaveLength(3);
      kinds.add(s.missions.find((x) => x.type === 'clean' || x.type === 'clean-harvest')!.type);
    }
    expect([...kinds].sort()).toEqual(['clean', 'clean-harvest']);
  });
  it('dia 3 não tem mais a segunda colheita', () => {
    players(2);
    s.day = 3;
    dealMissions(s, templates, () => 0.5);
    expect(s.missions).toHaveLength(3);
    expect(s.missions.filter((x) => x.type === 'harvest')).toHaveLength(1);
  });
  it('onClean e onCleanHarvest avançam só o próprio tipo', () => {
    players(1);
    s.day = 2;
    dealMissions(s, templates, () => 0);
    const c = s.missions.find((x) => x.type === 'clean' || x.type === 'clean-harvest')!;
    const h = s.missions.find((x) => x.type === 'harvest')!;
    onClean(s);
    expect(c.progress).toBe(c.type === 'clean' ? 1 : 0);
    onCleanHarvest(s);
    expect(c.progress).toBe(1);
    expect(h.progress).toBe(0);
  });
  it('com processo mapeado a mudancinha usa 10%', () => {
    players(1);
    for (const [r, expected] of [[0.15, false], [0.05, true]] as const) {
      dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
      s.process = { templateId: 'p', name: 'p', postits: [], mapped: true, cooldownMs: 0, hintPool: [], hints: {} };
      const c = s.missions.find((x) => x.type === 'clean')!;
      c.progress = c.target;
      tickMissions(s, 10, () => r, emit);
      expect(!!c.negotiating).toBe(expected);
    }
  });
  it('mudancinha em clean abre a negociação: meta e progresso ficam como estão', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    onClean(s); onClean(s);
    const target = c.target;
    tickMissions(s, 10, YES, emit);
    expect(c).toMatchObject({ negotiating: true, status: 'active', target, progress: 2, mudancinha: false });
    expect(emitted.map((e) => e.kind)).toEqual(['mudancinha']);
  });
  it('demanda em negociação não fecha nem rola de novo enquanto negocia', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    tickMissions(s, 10, YES, emit);
    tickMissions(s, 10, YES, emit);
    expect(c.status).toBe('active');
    expect(emitted.map((e) => e.kind)).toEqual(['mudancinha']);
  });
  it('não rola mudancinha com outra convocação ativa: a demanda espera pronta', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    s.summon = { kind: 'lecture' } as never;
    tickMissions(s, 10, YES, emit);
    expect(c.status).toBe('active');
    expect(c.negotiating).toBeFalsy();
    expect(emitted).toHaveLength(0);
    s.summon = null;
    tickMissions(s, 10, YES, emit);
    expect(c.negotiating).toBe(true);
  });
  it('duas demandas na meta: só uma negocia por vez', () => {
    players(2);
    dealMissions(s, templates, () => 0);
    const [a, b] = s.missions.filter((m) => m.type !== 'vibe');
    a.progress = a.target; b.progress = b.target;
    const start = (e: { kind: 'done' | 'failed' | 'mudancinha'; mission: Mission }) => { emitted.push(e); if (e.kind === 'mudancinha') s.summon = { kind: 'change' } as never; };
    tickMissions(s, 10, YES, start);
    expect([a.negotiating, b.negotiating].filter(Boolean)).toHaveLength(1);
    expect([a.status, b.status].sort()).toEqual(['active', 'active']);
  });
  it('demanda pronta que esperava outra convocação fecha no prazo em vez de falhar', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    s.summon = { kind: 'lecture' } as never;
    s.dayElapsedMs = DAY_REAL_MS; // 18h: passou do prazo
    tickMissions(s, 10, YES, emit);
    expect(c.status).toBe('done');
    expect(s.entregas).toBe(1);
    expect(emitted.filter((e) => e.kind === 'failed').map((e) => e.mission.id)).not.toContain(c.id);
  });
  it('convocação planejada já vencida tem prioridade sobre a mudancinha', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    s.summonPlan = [{ minute: 0, kind: 'alignment' }];
    tickMissions(s, 10, YES, emit);
    expect(c.negotiating).toBeFalsy();
    expect(c.status).toBe('active');
    s.summonPlan = [];
    tickMissions(s, 10, YES, emit);
    expect(c.negotiating).toBe(true);
  });
  it('escopo congelado: a próxima demanda na meta fecha sem rolar mudancinha, mesmo com sorte alta', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    s.scopeFrozen = 1;
    tickMissions(s, 10, YES, emit);
    expect(c).toMatchObject({ status: 'done', frozen: true });
    expect(s.scopeFrozen).toBe(0);
    expect(emitted.map((e) => e.kind)).toEqual(['done']);
  });
  it('escopo congelado não é gasto por demanda que não chegou à meta nem por uma em negociação', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    s.scopeFrozen = 1;
    tickMissions(s, 10, YES, emit);
    expect(s.scopeFrozen).toBe(1);
    c.progress = c.target; c.negotiating = true;
    tickMissions(s, 10, YES, emit);
    expect(s.scopeFrozen).toBe(1);
    expect(c.status).toBe('active');
  });
  it('duas demandas na meta com 1 escopo congelado: só a primeira é protegida', () => {
    players(2);
    dealMissions(s, templates, () => 0);
    const [a, b] = s.missions.filter((m) => m.type !== 'vibe');
    a.progress = a.target; b.progress = b.target;
    s.scopeFrozen = 1;
    const start = (e: { kind: 'done' | 'failed' | 'mudancinha'; mission: Mission }) => { emitted.push(e); if (e.kind === 'mudancinha') s.summon = { kind: 'change' } as never; };
    tickMissions(s, 10, YES, start);
    expect(a).toMatchObject({ status: 'done', frozen: true });
    expect(b.negotiating).toBe(true);
    expect(s.scopeFrozen).toBe(0);
  });
  it('sem jogador conectado a demanda fecha sem rolar mudancinha', () => {
    dealMissions(s, [templates[0], templates[3], templates[4]], () => 0);
    const c = s.missions.find((x) => x.type === 'clean')!;
    c.progress = c.target;
    tickMissions(s, 10, YES, emit);
    expect(c.status).toBe('done');
    expect(emitted.map((e) => e.kind)).toEqual(['done']);
  });
});

describe('harvest', () => {
  it('conclui ao atingir o alvo: entregas 1, moral 60', () => {
    players(1);
    dealMissions(s, [templates[1], templates[3]], () => 0);
    onHarvest(s); onHarvest(s);
    tickMissions(s, 100, NO, emit);
    expect(s.missions[0].status).toBe('done');
    expect(s.entregas).toBe(1);
    expect(s.moral).toBe(60);
    expect(emitted.map((e) => e.kind)).toEqual(['done']);
  });
  it('depois de negociada, a mudancinha não rola de novo (uma única vez)', () => {
    players(1);
    dealMissions(s, [templates[1], templates[3]], () => 0);
    onHarvest(s); onHarvest(s);
    tickMissions(s, 100, YES, emit);
    expect(s.missions[0]).toMatchObject({ status: 'active', target: 2, negotiating: true, mudancinha: false });
    Object.assign(s.missions[0], { negotiating: false, mudancinha: true, target: 4 }); // o que a negociação faz
    onHarvest(s); onHarvest(s);
    tickMissions(s, 100, YES, emit);
    expect(s.missions[0].status).toBe('done');
    expect(emitted.map((e) => e.kind)).toEqual(['mudancinha', 'done']);
  });
});

describe('prazo e moral', () => {
  it('prazo vencido marca failed e tira 10 de moral', () => {
    players(1);
    dealMissions(s, [templates[1], templates[3]], () => 0);
    s.dayElapsedMs = DAY_REAL_MS; // 18h
    tickMissions(s, 100, NO, emit);
    expect(s.missions.every((m) => m.status === 'failed')).toBe(true);
    expect(s.moral).toBe(30);
  });
  it('moral fica entre 0 e 100', () => {
    addMoral(s, 1000);
    expect(s.moral).toBe(100);
    addMoral(s, -1000);
    expect(s.moral).toBe(0);
  });
});

describe('missão do Laboratório (vibe)', () => {
  it('quadro tem 3 missões: colheita, Mina e Laboratório', () => {
    players(3);
    dealMissions(s, templates, () => 0);
    expect(s.missions.map((m) => m.type).sort()).toEqual(['clean', 'harvest', 'vibe']);
  });
  it('alvo da vibe com perPlayer 0.6 e 5 conectados é 3', () => {
    players(5);
    dealMissions(s, templates, () => 0);
    expect(s.missions.find((m) => m.type === 'vibe')!.target).toBe(3);
  });
  it('alvo da vibe nunca passa dos conectados (perPlayer 2, 2 conectados → 2)', () => {
    players(2);
    dealMissions(s, [templates[0], templates[3], { ...templates[5], perPlayer: 2 }], () => 0);
    expect(s.missions.find((m) => m.type === 'vibe')!.target).toBe(2);
  });
  it('alvo da vibe é pelo menos 1', () => {
    players(1);
    dealMissions(s, [templates[0], templates[3], { ...templates[5], perPlayer: 0.1 }], () => 0);
    expect(s.missions.find((m) => m.type === 'vibe')!.target).toBe(1);
  });
  it('mudancinha da vibe não passa dos conectados', () => {
    players(2);
    dealMissions(s, [templates[0], templates[3], { ...templates[5], perPlayer: 1 }], () => 0);
    const v = s.missions.find((m) => m.type === 'vibe')!;
    v.progress = v.target;
    tickMissions(s, 100, YES, emit);
    expect(v.target).toBe(2);
  });
  it('mudancinha da vibe não acontece quando todos os conectados já fizeram o Laboratório', () => {
    const ps = players(5);
    dealMissions(s, templates, () => 0);
    const v = s.missions.find((m) => m.type === 'vibe')!;
    v.progress = v.target;
    for (const p of ps) s.lab.runs.set(p.id, { stage: 'done' } as never);
    tickMissions(s, 100, YES, emit);
    expect(v.target).toBe(3);
    expect(v.status).toBe('done');
  });
  it('mudancinha da vibe acontece se alguém ainda pode entregar', () => {
    const ps = players(5);
    dealMissions(s, templates, () => 0);
    const v = s.missions.find((m) => m.type === 'vibe')!;
    v.progress = v.target;
    for (const p of ps.slice(0, 4)) s.lab.runs.set(p.id, { stage: 'done' } as never);
    tickMissions(s, 100, YES, emit);
    expect(v).toMatchObject({ negotiating: true, target: 3, status: 'active' });
  });
  it('onVibe soma progresso só na missão vibe', () => {
    players(2);
    dealMissions(s, templates, () => 0);
    onVibe(s);
    expect(s.missions.find((m) => m.type === 'vibe')!.progress).toBe(1);
    expect(s.missions.filter((m) => m.type !== 'vibe').every((m) => m.progress === 0)).toBe(true);
  });
});

describe('tarefas em grupo por área', () => {
  it('padrão: uma missão de cada uma das 5 áreas, na ordem', () => {
    players(3);
    dealMissions(s, groupTemplates, () => 0);
    expect(s.missions.map((m) => m.type)).toEqual(['harvest', 'clean', 'vibe', 'process', 'align']);
  });
  it('só as áreas marcadas viram missão (plantacao + pantano)', () => {
    players(3);
    s.rules = { ...DEFAULT_RULES, groupAreas: ['plantacao', 'pantano'] };
    dealMissions(s, groupTemplates, () => 0);
    expect(s.missions.map((m) => m.type)).toEqual(['harvest', 'process']);
  });
  it('missão de processo tem meta 1 e conclui ao mapear, sem mudancinha', () => {
    players(5);
    s.rules = { ...DEFAULT_RULES, groupAreas: ['pantano', 'reuniao'] };
    dealMissions(s, groupTemplates, () => 0);
    expect(s.missions.map((m) => m.target)).toEqual([1, 1]);
    expect(hasMission(s, 'process')).toBe(true);
    expect(hasMission(s, 'vibe')).toBe(false);
    onProcessMapped(s);
    onAligned(s);
    const moral = s.moral;
    tickMissions(s, 0, YES, emit);
    expect(s.missions.every((m) => m.status === 'done' && !m.mudancinha)).toBe(true);
    expect(s.moral).toBe(moral + 20);
  });
});
