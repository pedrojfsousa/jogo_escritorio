import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInitialState, type ServerState } from '../../server/state';
import { advanceClock, minuteOfDay, resetToLobby, skipDay, startSession } from '../../server/clock';
import { loadContent } from '../../server/content';
import { joinPlayer, disconnectPlayer } from '../../server/room';
import { DAILY_MS, DAY_REAL_MS, MORAL_START } from '../../shared/constants';
import { MAP } from '../../shared/map';

let s: ServerState;
const hooks = () => ({ onDayEnd: vi.fn(), onDailyEnd: vi.fn(), onCeremony: vi.fn() });

beforeEach(() => { s = createInitialState(); startSession(s); });

describe('relógio', () => {
  it('minuteOfDay é 540 no início, 810 na metade e 1080 no fim', () => {
    expect(minuteOfDay(s)).toBe(540);
    s.dayElapsedMs = DAY_REAL_MS / 2;
    expect(minuteOfDay(s)).toBe(810);
    s.dayElapsedMs = DAY_REAL_MS;
    expect(minuteOfDay(s)).toBe(1080);
  });
  it('ao fim do dia chama onDayEnd e entra em daily', () => {
    const h = hooks();
    advanceClock(s, DAY_REAL_MS, h);
    expect(h.onDayEnd).toHaveBeenCalledOnce();
    expect(s.phase).toBe('daily');
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
  });
  it('fim do daily nos dias 1 a 4 chama onDailyEnd e avança o dia', () => {
    const h = hooks();
    advanceClock(s, DAY_REAL_MS, h);
    advanceClock(s, DAILY_MS, h);
    expect(h.onDailyEnd).toHaveBeenCalledOnce();
    expect(s.phase).toBe('day');
    expect(s.day).toBe(2);
    expect(s.dayElapsedMs).toBe(0);
  });
  it('fim do daily do dia 5 vai para a cerimônia', () => {
    const h = hooks();
    s.day = 5;
    advanceClock(s, DAY_REAL_MS, h);
    advanceClock(s, DAILY_MS, h);
    expect(s.phase).toBe('ceremony');
    expect(h.onCeremony).toHaveBeenCalledOnce();
    expect(h.onDailyEnd).not.toHaveBeenCalled();
  });
  it('paused não avança dia nem daily', () => {
    const h = hooks();
    s.paused = true;
    advanceClock(s, 1_000_000, h);
    expect(s.dayElapsedMs).toBe(0);
    s.phase = 'daily'; s.dailyRemainingMs = DAILY_MS;
    advanceClock(s, 1_000_000, h);
    expect(s.dailyRemainingMs).toBe(DAILY_MS);
  });
  it('skipDay no meio do dia vai direto para o daily', () => {
    const h = hooks();
    s.dayElapsedMs = 1000;
    skipDay(s, h);
    expect(s.phase).toBe('daily');
    expect(h.onDayEnd).toHaveBeenCalledOnce();
  });
  it('skipDay durante o daily pula para o próximo dia', () => {
    const h = hooks();
    advanceClock(s, DAY_REAL_MS, h);
    skipDay(s, h);
    expect(s.phase).toBe('day');
    expect(s.day).toBe(2);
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
    for (const f of ['missions.json', 'events.json', 'dashboards.json', 'awards.json', 'headlines.json', 'defects.json', 'files.json', 'processes.json', 'npcs.json', 'interview.json', 'alignment.json', 'prompts.json']) {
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
