import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInitialState, type ServerState } from '../../server/state';
import { advanceClock, endDailyNow, minuteOfDay, resetToLobby, skipDay, startSession } from '../../server/clock';
import { DEFAULT_RULES } from '../../server/rules';
import { loadContent } from '../../server/content';
import { joinPlayer, disconnectPlayer } from '../../server/room';
import { DAILY_MS, DAY_REAL_MS, MORAL_START, MISHAP_ANIMS, MISHAP_MIN_MS, MISHAP_MAX_MS, MISHAP_WEIGHT_MAX } from '../../shared/constants';
import { MAP } from '../../shared/map';

let s: ServerState;
const hooks = () => ({ onDayEnd: vi.fn(), onDailyStart: vi.fn(), onDayStart: vi.fn(), onCeremony: vi.fn() });

beforeEach(() => { s = createInitialState(); startSession(s); });

describe('relógio', () => {
  it('startSession começa o dia 1 na daily', () => {
    expect(s.phase).toBe('daily');
    expect(s.day).toBe(1);
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
    expect(s.rules).toEqual(DEFAULT_RULES);
  });
  it('daily termina após DAILY_MS e começa o expediente', () => {
    const h = hooks();
    advanceClock(s, DAILY_MS, h);
    expect(s.phase).toBe('day');
    expect(s.day).toBe(1);
    expect(h.onDayStart).toHaveBeenCalledOnce();
  });
  it('minuteOfDay é 540 no início, 810 na metade e 1080 no fim', () => {
    expect(minuteOfDay(s)).toBe(540);
    s.dayElapsedMs = DAY_REAL_MS / 2;
    expect(minuteOfDay(s)).toBe(810);
    s.dayElapsedMs = DAY_REAL_MS;
    expect(minuteOfDay(s)).toBe(1080);
  });
  it('minuteOfDay usa a duração das regras (dayMinutes 4: metade em 2 min = 810)', () => {
    startSession(s, { ...DEFAULT_RULES, dayMinutes: 4 });
    s.dayElapsedMs = 120_000;
    expect(minuteOfDay(s)).toBe(810);
  });
  it('fim do dia chama onDayEnd, avança o dia e chama onDailyStart', () => {
    const h = hooks();
    advanceClock(s, DAILY_MS, h);
    advanceClock(s, DAY_REAL_MS, h);
    expect(h.onDayEnd).toHaveBeenCalledOnce();
    expect(h.onDailyStart).toHaveBeenCalledOnce();
    expect(s.phase).toBe('daily');
    expect(s.day).toBe(2);
    expect(s.dayElapsedMs).toBe(0);
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
  });
  it('fim do último dia (rules.days 2) vai para a cerimônia sem nova daily', () => {
    const h = hooks();
    startSession(s, { ...DEFAULT_RULES, days: 2 });
    advanceClock(s, DAILY_MS, h);
    advanceClock(s, DAY_REAL_MS, h);
    advanceClock(s, DAILY_MS, h);
    advanceClock(s, DAY_REAL_MS, h);
    expect(s.phase).toBe('ceremony');
    expect(h.onCeremony).toHaveBeenCalledOnce();
    expect(h.onDayEnd).toHaveBeenCalledTimes(2);
    expect(h.onDailyStart).toHaveBeenCalledOnce();
  });
  it('paused não avança daily nem dia', () => {
    const h = hooks();
    s.paused = true;
    advanceClock(s, 1_000_000, h);
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
    s.phase = 'day';
    advanceClock(s, 1_000_000, h);
    expect(s.dayElapsedMs).toBe(0);
  });
  it('skipDay no dia vai para a daily seguinte; na daily começa o expediente', () => {
    const h = hooks();
    skipDay(s, h);
    expect(s.phase).toBe('day');
    expect(s.day).toBe(1);
    s.dayElapsedMs = 1000;
    skipDay(s, h);
    expect(s.phase).toBe('daily');
    expect(s.day).toBe(2);
    expect(h.onDayEnd).toHaveBeenCalledOnce();
  });
  it('endDailyNow começa o expediente', () => {
    const h = hooks();
    endDailyNow(s, h);
    expect(s.phase).toBe('day');
    expect(s.dailyRemainingMs).toBe(0);
    expect(h.onDayStart).toHaveBeenCalledOnce();
  });
});

describe('resetToLobby', () => {
  it('volta ao lobby zerando placar e mantendo só os conectados', () => {
    const a = joinPlayer(s, { code: 'v', name: 'A', avatar: 0, socketId: 'a' }, 'v');
    joinPlayer(s, { code: 'v', name: 'B', avatar: 0, socketId: 'b' }, 'v');
    disconnectPlayer(s, 'b');
    if (!a.ok) throw new Error();
    const p = s.players.get(a.playerId)!;
    p.x = 1; p.stats.harvests = 3; p.inventory.push({ kind: 'dashboard', name: 'x' }); p.isHost = true;
    s.moral = 10; s.entregas = 4;
    resetToLobby(s);
    expect(s.phase).toBe('lobby');
    expect(s.day).toBe(0);
    expect(s.moral).toBe(MORAL_START);
    expect(s.entregas).toBe(0);
    expect(s.players.size).toBe(1);
    expect(p.stats.harvests).toBe(0);
    expect(p.inventory).toEqual([]);
    expect(p.x).toBe(MAP.spawn.x);
    expect(p.isHost).toBe(false);
    expect(s.rules).toEqual(DEFAULT_RULES);
    expect(s.dailyReady).toEqual([]);
  });
});

describe('loadContent', () => {
  it('lê content/ real sem erro', () => {
    const c = loadContent();
    expect(c.headlines.length).toBeGreaterThan(0);
  });
  it('tem 8 processos e pelo menos 8 frases de entrevista', () => {
    const c = loadContent();
    expect(c.processes).toHaveLength(8);
    expect(c.interview.length).toBeGreaterThanOrEqual(8);
  });
  it('lança erro com o nome do arquivo faltando', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vale-'));
    for (const f of ['missions.json', 'events.json', 'dashboards.json', 'awards.json']) {
      fs.copyFileSync(path.join('content', f), path.join(dir, f));
    }
    expect(() => loadContent(dir)).toThrow(/headlines\.json/);
  });
});

describe('validação do conteúdo', () => {
  function withBroken(file: string, data: unknown) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vale-'));
    for (const f of ['missions.json', 'events.json', 'dashboards.json', 'awards.json', 'headlines.json', 'defects.json', 'files.json', 'processes.json', 'npcs.json', 'interview.json', 'alignment.json', 'prompts.json', 'cards.json', 'relax.json', 'lake.json', 'surpresas.json']) {
      fs.copyFileSync(path.join('content', f), path.join(dir, f));
    }
    fs.writeFileSync(path.join(dir, file), JSON.stringify(data));
    return dir;
  }
  it('alignment.json sem doneTexts falha', () => {
    expect(() => loadContent(withBroken('alignment.json', { callTexts: ['a'] }))).toThrow(/alignment\.json/);
  });
  const prompts = () => JSON.parse(fs.readFileSync('content/prompts.json', 'utf8'));
  it('prompts.json com pedido de 4 frases falha', () => {
    const p = prompts(); p.requests[0].phrases = p.requests[0].phrases.slice(0, 4);
    expect(() => loadContent(withBroken('prompts.json', p))).toThrow(/prompts\.json/);
  });
  it('prompts.json sem replies.giveUp falha', () => {
    const p = prompts(); delete p.replies.giveUp;
    expect(() => loadContent(withBroken('prompts.json', p))).toThrow(/prompts\.json/);
  });
  it('prompts.json com só 2 pedidos falha', () => {
    const p = prompts(); p.requests = p.requests.slice(0, 2);
    expect(() => loadContent(withBroken('prompts.json', p))).toThrow(/prompts\.json/);
  });
  it('prompts.json com frase repetida no pedido falha', () => {
    const p = prompts(); p.requests[0].fakes[0] = p.requests[0].phrases[0];
    expect(() => loadContent(withBroken('prompts.json', p))).toThrow(/prompts\.json/);
  });
  const cards = () => JSON.parse(fs.readFileSync('content/cards.json', 'utf8'));
  it('cards.json traz as 6 cartas, cada id uma vez', () => {
    const c = loadContent().cards;
    expect(c.map((x) => x.id).sort()).toEqual(['bonus', 'brinde', 'cafe', 'email', 'escopo', 'recarga']);
    c.forEach((x) => { expect(x.emoji).toBeTruthy(); expect(x.title).toBeTruthy(); expect(x.text).toBeTruthy(); });
  });
  it('cards.json com id repetido ou faltando falha citando o arquivo', () => {
    const dup = cards(); dup[1].id = dup[0].id;
    expect(() => loadContent(withBroken('cards.json', dup))).toThrow(/cards\.json/);
    const miss = cards().slice(1);
    expect(() => loadContent(withBroken('cards.json', miss))).toThrow(/cards\.json/);
  });
  it('cards.json com carta sem texto falha apontando a posição', () => {
    const c = cards(); delete c[2].text;
    expect(() => loadContent(withBroken('cards.json', c))).toThrow(/cards\.json.*#3.*text/);
  });
  const relax = () => JSON.parse(fs.readFileSync('content/relax.json', 'utf8'));
  it('relax.json traz avisos, boas-vindas e falas', () => {
    const r = loadContent().relax;
    expect(r.warnings.length).toBeGreaterThanOrEqual(3);
    expect(r.welcome).toBeTruthy();
    expect(r.pongLines.length).toBeGreaterThanOrEqual(3);
    expect(r.rhLines.length).toBeGreaterThanOrEqual(3);
    expect(r.potatoLines.length).toBeGreaterThanOrEqual(3);
  });
  it('relax.json sem warnings, com warnings vazio ou rhLines não-texto falha citando o arquivo', () => {
    const a = relax(); delete a.warnings;
    expect(() => loadContent(withBroken('relax.json', a))).toThrow(/relax\.json.*warnings/);
    const b = relax(); b.warnings = [];
    expect(() => loadContent(withBroken('relax.json', b))).toThrow(/relax\.json.*warnings/);
    const c = relax(); c.rhLines = ['ok', 'ok', 3];
    expect(() => loadContent(withBroken('relax.json', c))).toThrow(/relax\.json.*rhLines/);
    const d = relax(); delete d.potatoLines;
    expect(() => loadContent(withBroken('relax.json', d))).toThrow(/relax\.json.*potatoLines/);
  });
  const surp = () => JSON.parse(fs.readFileSync('content/surpresas.json', 'utf8'));
  it('surpresas.json: faixas, textos com {nome}, sem ano, todas as animações, poucos efeitos', () => {
    const m = loadContent().mishaps;
    expect(m.length).toBeGreaterThanOrEqual(10);
    expect(new Set(m.map((x) => x.id)).size).toBe(m.length);
    for (const x of m) {
      expect(MISHAP_ANIMS).toContain(x.anim);
      expect(x.ms).toBeGreaterThanOrEqual(MISHAP_MIN_MS); expect(x.ms).toBeLessThanOrEqual(MISHAP_MAX_MS);
      expect(x.weight).toBeGreaterThanOrEqual(1); expect(x.weight).toBeLessThanOrEqual(MISHAP_WEIGHT_MAX);
      expect(x.texts.length).toBeGreaterThan(0);
      for (const s of x.texts) { expect(s).toContain('{nome}'); expect(s).not.toMatch(/\d{4}/); expect(s.trim()).not.toBe(''); }
    }
    expect(new Set(m.map((x) => x.anim))).toEqual(new Set(MISHAP_ANIMS));
    const withEffect = m.filter((x) => x.effect).length;
    expect(withEffect).toBeGreaterThanOrEqual(3); expect(withEffect).toBeLessThanOrEqual(5);
  });
  it('surpresas.json quebrado falha citando o arquivo e o campo', () => {
    const bad = (mut: (a: any[]) => void, re: RegExp) => { const a = surp(); mut(a); expect(() => loadContent(withBroken('surpresas.json', a))).toThrow(re); };
    bad((a) => { a[0].anim = 'dança'; }, /surpresas\.json.*anim/);
    bad((a) => { a[0].ms = 500; }, /surpresas\.json.*ms/);
    bad((a) => { a[0].ms = 9000; }, /surpresas\.json.*ms/);
    bad((a) => { a[0].texts = []; }, /surpresas\.json.*texts/);
    bad((a) => { a[0].texts = ['sem nome aqui']; }, /surpresas\.json.*texts/);
    bad((a) => { a[0].texts = ['{nome} em 2027']; }, /surpresas\.json.*texts/);
    bad((a) => { a[0].weight = 9; }, /surpresas\.json.*weight/);
    bad((a) => { a[0].effect = { tokens: -40 }; }, /surpresas\.json.*effect/);
    bad((a) => { a[0].effect = { tokens: 99 }; }, /surpresas\.json.*effect/);
    bad((a) => { a[0].effect = { points: 11 }; }, /surpresas\.json.*effect/);
    bad((a) => { a[0].effect = { points: 2.5 }; }, /surpresas\.json.*effect/);
    bad((a) => { a[0].effect = {}; }, /surpresas\.json.*effect/);
    bad((a) => { a[1].id = a[0].id; }, /surpresas\.json.*id/);
  });
  const lake = () => JSON.parse(fs.readFileSync('content/lake.json', 'utf8'));
  it('lake.json traz perguntas, respostas e avisos; nada com ano (4 dígitos), nada vazio, sem respostas repetidas', () => {
    const l = loadContent().lake;
    expect(l.questions.length).toBeGreaterThanOrEqual(12);
    expect(l.answers.length).toBeGreaterThanOrEqual(24);
    expect(l.busy).toBeTruthy();
    expect(l.closed).toBeTruthy();
    for (const x of [...l.questions, ...l.answers, l.busy, l.closed]) expect(x).not.toMatch(/\d{4}/);
    expect(new Set(l.answers).size).toBe(l.answers.length);
    expect(new Set(l.questions).size).toBe(l.questions.length);
  });
  it('lake.json com ano numa resposta, lista vazia ou aviso faltando falha citando o arquivo', () => {
    const a = lake(); a.answers[3] = 'Fica pronto em 2027.';
    expect(() => loadContent(withBroken('lake.json', a))).toThrow(/lake\.json.*answers/);
    const b = lake(); b.questions = [];
    expect(() => loadContent(withBroken('lake.json', b))).toThrow(/lake\.json.*questions/);
    const c = lake(); delete c.busy;
    expect(() => loadContent(withBroken('lake.json', c))).toThrow(/lake\.json.*busy/);
    const d = lake(); d.closed = 'Volte em 1999';
    expect(() => loadContent(withBroken('lake.json', d))).toThrow(/lake\.json.*closed/);
  });
  it('interview.json com menos de 8 frases falha', () => {
    expect(() => loadContent(withBroken('interview.json', ['a', 'b']))).toThrow(/interview\.json/);
  });
  const missions = () => JSON.parse(fs.readFileSync('content/missions.json', 'utf8'));
  const awards = () => JSON.parse(fs.readFileSync('content/awards.json', 'utf8'));

  it('prêmio com stat inexistente aponta arquivo e posição', () => {
    const a = awards(); a.awards[1].stat = 'colheitas';
    expect(() => loadContent(withBroken('awards.json', a))).toThrow(/awards\.json.*#2.*stat/);
  });
  it('missão sem título', () => {
    const m = missions(); delete m[0].title;
    expect(() => loadContent(withBroken('missions.json', m))).toThrow(/missions\.json.*#1.*title/);
  });
  it('missão com prazo fora do expediente', () => {
    const m = missions(); m[0].deadlineMin = 2000;
    expect(() => loadContent(withBroken('missions.json', m))).toThrow(/missions\.json.*#1.*deadlineMin/);
  });
  it('missão com tipo errado', () => {
    const m = missions(); m[0].type = 'colher';
    expect(() => loadContent(withBroken('missions.json', m))).toThrow(/missions\.json.*#1.*type/);
  });
  it('events.json sem callTexts falha apontando o item', () => {
    expect(() => loadContent(withBroken('events.json', [{ kind: 'email-meeting', title: 'x', texts: ['a'] }]))).toThrow(/events\.json.*#1.*callTexts/);
  });
  it('defects.json com linha de tamanho errado falha apontando o item', () => {
    const d = JSON.parse(fs.readFileSync('content/defects.json', 'utf8'));
    d[1].rows[0] = ['só uma'];
    expect(() => loadContent(withBroken('defects.json', d))).toThrow(/defects\.json.*#2.*rows/);
  });
  it('defects.json com só 2 defeitos falha', () => {
    const d = JSON.parse(fs.readFileSync('content/defects.json', 'utf8')).slice(0, 2);
    expect(() => loadContent(withBroken('defects.json', d))).toThrow(/defects\.json/);
  });
  it('files.json vazio falha', () => {
    expect(() => loadContent(withBroken('files.json', []))).toThrow(/files\.json/);
  });
  it('missions.json sem clean no dia 1 falha', () => {
    const m = missions().filter((x: { type: string }) => x.type !== 'clean');
    expect(() => loadContent(withBroken('missions.json', m))).toThrow(/missions\.json.*clean/);
  });
  it('conteúdo real carrega com defects e files', () => {
    const c = loadContent();
    expect(c.defects.length).toBeGreaterThanOrEqual(3);
    expect(c.files.length).toBeGreaterThan(0);
    expect(c.missions.some((m) => m.type === 'clean-harvest')).toBe(true);
  });
  const processes = () => JSON.parse(fs.readFileSync('content/processes.json', 'utf8'));
  it('processo com 4 etapas falha apontando o item', () => {
    const p = processes(); p[1].steps = p[1].steps.slice(0, 4);
    expect(() => loadContent(withBroken('processes.json', p))).toThrow(/processes\.json.*#2.*steps/);
  });
  it('processo com texto repetido entre steps e fakes falha', () => {
    const p = processes(); p[0].fakes[0] = p[0].steps[2];
    expect(() => loadContent(withBroken('processes.json', p))).toThrow(/processes\.json.*#1/);
  });
  it('menos de 5 processos falha', () => {
    expect(() => loadContent(withBroken('processes.json', processes().slice(0, 4)))).toThrow(/processes\.json/);
  });
  it('npcs.json com 3 personagens falha', () => {
    const n = JSON.parse(fs.readFileSync('content/npcs.json', 'utf8')).slice(0, 3);
    expect(() => loadContent(withBroken('npcs.json', n))).toThrow(/npcs\.json/);
  });
  it('conteúdo real carrega com processes e npcs', () => {
    const c = loadContent();
    expect(c.processes.length).toBeGreaterThanOrEqual(5);
    expect(c.npcs).toHaveLength(4);
  });
  it('evento sem falas', () => {
    expect(() => loadContent(withBroken('events.json', [{ kind: 'email-meeting', title: 'x', texts: [] }]))).toThrow(/events\.json.*#1.*texts/);
  });
  it('manchete que não é texto', () => {
    expect(() => loadContent(withBroken('headlines.json', ['ok', 3]))).toThrow(/headlines\.json.*#2/);
  });
  it('precisa existir ao menos uma missão de cada tipo', () => {
    const m = missions().filter((x: { type: string }) => x.type === 'harvest');
    expect(() => loadContent(withBroken('missions.json', m))).toThrow(/missions\.json.*clean/);
  });
  it('missions.json com type "meeting" falha', () => {
    const m = missions();
    expect(() => loadContent(withBroken('missions.json', [...m, { ...m[0], id: 'x', type: 'meeting' }]))).toThrow(/missions\.json.*type/);
  });
});
