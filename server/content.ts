import fs from 'node:fs';
import path from 'node:path';
import { MISHAP_ANIMS, MISHAP_MIN_MS, MISHAP_MAX_MS, MISHAP_TOKENS_MIN, MISHAP_TOKENS_MAX, MISHAP_POINTS_MAX, MISHAP_WEIGHT_MAX, type MishapAnim, LAB_FAKES, LAB_MIN_REQUESTS, LAB_SLOTS, CLEAN_OPTIONS, DAY_END_MIN, DAY_START_MIN, SPRINT_DAYS_MAX, NPC_COUNT, PROCESS_FAKES, PROCESS_STEPS } from '../shared/constants';
import type { CardId, CardInfo, MissionType } from '../shared/types';
import { emptyStats, type Stats } from './state';

export interface MissionTemplate {
  id: string; type: MissionType; title: string; description: string;
  perPlayer?: number; deadlineMin: number; mudancinhaText: string; fromDay?: number;
}
export interface EventTemplate { kind: 'email-meeting'; title: string; callTexts: string[]; texts: string[] }
export interface AwardTemplate { id: string; title: string; description: string; stat: keyof Stats }
export interface FallbackAward { title: string; description: string }
export interface ProcessTemplate { id: string; name: string; steps: string[]; fakes: string[] }
export interface NpcTemplate { name: string; lines: string[]; asides: string[] }
export interface DefectTemplate { id: string; label: string; header: string[]; rows: string[][] }

export interface MishapTemplate {
  id: string; anim: MishapAnim; emoji: string; ms: number; weight: number; texts: string[];
  effect?: { tokens?: number; points?: number };
}
export interface Content {
  missions: MissionTemplate[];
  events: EventTemplate[];
  headlines: string[];
  dashboards: string[];
  awards: AwardTemplate[];
  fallbackAwards: FallbackAward[];
  defects: DefectTemplate[];
  files: string[];
  processes: ProcessTemplate[];
  npcs: NpcTemplate[];
  /** Frases de enrolação da entrevista (cobrinha). */
  interview: string[];
  /** Falas da Reunião de Alinhamento. */
  alignment: AlignmentTexts;
  /** Pedidos e respostas do Laboratório de Vibecoding. */
  prompts: Prompts;
  /** Textos das cartas da loja da Diretoria (um por carta). */
  cards: CardInfo[];
  relax: RelaxTexts;
  lake: LakeTexts;
  /** Surpresas no escritório (animações engraçadas com o personagem). */
  mishaps: MishapTemplate[];
}
export interface AlignmentTexts { callTexts: string[]; doneTexts: string[] }
/** phrases: 5 frases na ordem certa (Persona, Pedido, Detalhe, Exigência, Reclamação final); fakes: 2 intrusas. */
/** Head de Dados (Data lake em obras): falas do jogador, respostas dele e avisos. Nenhum texto pode ter ano (4 dígitos). */
export interface LakeTexts { questions: string[]; answers: string[]; busy: string; closed: string }
export interface RelaxTexts { warnings: string[]; welcome: string; pongLines: string[]; rhLines: string[]; potatoLines: string[] }
export interface PromptRequest { id: string; title: string; phrases: string[]; fakes: string[] }
export interface PromptReplies { low: string[]; mid: string[]; high: string[]; win: string[]; giveUp: string[] }
export interface Prompts { requests: PromptRequest[]; replies: PromptReplies }

function read(dir: string, file: string): unknown {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) throw new Error(`Arquivo de conteúdo faltando: ${file}`);
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (e) {
    throw new Error(`Arquivo de conteúdo inválido: ${file} (${(e as Error).message})`);
  }
}

type Obj = Record<string, unknown>;
const fail = (file: string, i: number | null, msg: string): never => {
  throw new Error(`Arquivo de conteúdo inválido: ${file}${i === null ? '' : `, item #${i + 1}`}: ${msg}`);
};
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

function list(data: unknown, file: string): unknown[] {
  if (!Array.isArray(data) || data.length === 0) fail(file, null, 'precisa ser uma lista com pelo menos um item');
  return data as unknown[];
}
function obj(v: unknown, file: string, i: number): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(file, i, 'precisa ser um objeto { ... }');
  return v as Obj;
}
function text(o: Obj, key: string, file: string, i: number): string {
  if (!isText(o[key])) fail(file, i, `campo "${key}" precisa ser um texto não vazio`);
  return o[key] as string;
}
function texts(data: unknown, file: string): string[] {
  return list(data, file).map((v, i) => (isText(v) ? v : fail(file, i, 'precisa ser um texto não vazio')));
}

const STATS = Object.keys(emptyStats());
const MISSION_TYPES: MissionType[] = ['harvest', 'clean', 'clean-harvest', 'vibe', 'process', 'align'];

function missions(data: unknown): MissionTemplate[] {
  const F = 'missions.json';
  const out = list(data, F).map((v, i): MissionTemplate => {
    const o = obj(v, F, i);
    const type = o.type;
    if (!MISSION_TYPES.includes(type as MissionType)) fail(F, i, `campo "type" precisa ser um destes: ${MISSION_TYPES.join(', ')}`);
    const d = o.deadlineMin;
    if (typeof d !== 'number' || !Number.isInteger(d) || d < DAY_START_MIN || d > DAY_END_MIN) {
      fail(F, i, `campo "deadlineMin" precisa ser um número entre ${DAY_START_MIN} (9h) e ${DAY_END_MIN} (18h)`);
    }
    if (o.perPlayer !== undefined && (typeof o.perPlayer !== 'number' || !(o.perPlayer > 0))) fail(F, i, 'campo "perPlayer" precisa ser um número maior que 0');
    if (o.fromDay !== undefined && (!Number.isInteger(o.fromDay) || (o.fromDay as number) < 1 || (o.fromDay as number) > SPRINT_DAYS_MAX)) {
      fail(F, i, `campo "fromDay" precisa ser um número de 1 a ${SPRINT_DAYS_MAX}`);
    }
    return {
      id: text(o, 'id', F, i), type: type as MissionTemplate['type'], title: text(o, 'title', F, i),
      description: text(o, 'description', F, i), mudancinhaText: text(o, 'mudancinhaText', F, i),
      deadlineMin: d as number, perPlayer: o.perPlayer as number | undefined, fromDay: o.fromDay as number | undefined,
    };
  });
  for (const kind of ['harvest', 'clean', 'process', 'align'] as const) {
    if (!out.some((m) => m.type === kind && (m.fromDay ?? 1) === 1)) fail(F, null, `precisa de pelo menos uma missão do tipo "${kind}" disponível no dia 1`);
  }
  return out;
}

function events(data: unknown): EventTemplate[] {
  const F = 'events.json';
  return list(data, F).map((v, i) => {
    const o = obj(v, F, i);
    if (o.kind !== 'email-meeting') fail(F, i, 'campo "kind" precisa ser "email-meeting"');
    if (!Array.isArray(o.texts) || o.texts.length === 0 || !o.texts.every(isText)) fail(F, i, 'campo "texts" precisa ser uma lista de falas (textos)');
    if (!Array.isArray(o.callTexts) || o.callTexts.length === 0 || !o.callTexts.every(isText)) fail(F, i, 'campo "callTexts" precisa ser uma lista de falas do Diretor (textos)');
    return { kind: 'email-meeting', title: text(o, 'title', F, i), callTexts: o.callTexts as string[], texts: o.texts as string[] };
  });
}

function awardsFile(data: unknown): { awards: AwardTemplate[]; fallback: FallbackAward[] } {
  const F = 'awards.json';
  if (typeof data !== 'object' || data === null) fail(F, null, 'precisa ser um objeto { "awards": [...], "fallback": [...] }');
  const d = data as Obj;
  const awards = list(d.awards, F).map((v, i): AwardTemplate => {
    const o = obj(v, F, i);
    if (!STATS.includes(o.stat as string)) fail(F, i, `campo "stat" precisa ser um destes: ${STATS.join(', ')}`);
    return { id: text(o, 'id', F, i), title: text(o, 'title', F, i), description: text(o, 'description', F, i), stat: o.stat as keyof Stats };
  });
  const fallback = list(d.fallback, `${F} (fallback)`).map((v, i) => {
    const o = obj(v, `${F} (fallback)`, i);
    return { title: text(o, 'title', `${F} (fallback)`, i), description: text(o, 'description', `${F} (fallback)`, i) };
  });
  return { awards, fallback };
}

function defects(data: unknown): DefectTemplate[] {
  const F = 'defects.json';
  const isText = (v: unknown) => typeof v === 'string';
  const out = list(data, F).map((v, i): DefectTemplate => {
    const o = obj(v, F, i);
    const header = o.header;
    if (!Array.isArray(header) || header.length === 0 || !header.every(isText)) fail(F, i, 'campo "header" precisa ser uma lista de nomes de coluna');
    const rows = o.rows;
    if (!Array.isArray(rows) || rows.length === 0) fail(F, i, 'campo "rows" precisa ser uma lista de linhas');
    (rows as unknown[]).forEach((r) => {
      if (!Array.isArray(r) || r.length !== (header as string[]).length || !r.every(isText)) {
        fail(F, i, `campo "rows": cada linha precisa ter ${(header as string[]).length} textos, um por coluna`);
      }
    });
    return { id: text(o, 'id', F, i), label: text(o, 'label', F, i), header: header as string[], rows: rows as string[][] };
  });
  if (out.length < CLEAN_OPTIONS) fail(F, null, `precisa de pelo menos ${CLEAN_OPTIONS} defeitos`);
  if (new Set(out.map((d) => d.id)).size !== out.length) fail(F, null, 'os "id" dos defeitos precisam ser diferentes');
  return out;
}

const MIN_PROCESSES = 5;

function processes(data: unknown): ProcessTemplate[] {
  const F = 'processes.json';
  const textList = (o: Obj, key: string, n: number, i: number): string[] => {
    const v = o[key];
    if (!Array.isArray(v) || v.length !== n || !v.every(isText)) fail(F, i, `campo "${key}" precisa ser uma lista com exatamente ${n} textos`);
    return v as string[];
  };
  const out = list(data, F).map((v, i): ProcessTemplate => {
    const o = obj(v, F, i);
    const p = { id: text(o, 'id', F, i), name: text(o, 'name', F, i), steps: textList(o, 'steps', PROCESS_STEPS, i), fakes: textList(o, 'fakes', PROCESS_FAKES, i) };
    const all = [...p.steps, ...p.fakes].map((s) => s.trim());
    if (new Set(all).size !== all.length) fail(F, i, 'as etapas ("steps" e "fakes") precisam ter textos todos diferentes');
    return p;
  });
  if (out.length < MIN_PROCESSES) fail(F, null, `precisa de pelo menos ${MIN_PROCESSES} processos`);
  if (new Set(out.map((p) => p.id)).size !== out.length) fail(F, null, 'os "id" dos processos precisam ser diferentes');
  return out;
}

function npcs(data: unknown): NpcTemplate[] {
  const F = 'npcs.json';
  const out = list(data, F).map((v, i): NpcTemplate => {
    const o = obj(v, F, i);
    if (!Array.isArray(o.lines) || o.lines.length === 0 || !o.lines.every(isText)) fail(F, i, 'campo "lines" precisa ser uma lista de falas (textos)');
    if (!Array.isArray(o.asides) || !o.asides.every(isText)) fail(F, i, 'campo "asides" precisa ser uma lista de falas (pode ser vazia)');
    return { name: text(o, 'name', F, i), lines: o.lines as string[], asides: o.asides as string[] };
  });
  if (out.length !== NPC_COUNT) fail(F, null, `precisa ter exatamente ${NPC_COUNT} personagens`);
  return out;
}

const MIN_INTERVIEW_PHRASES = 8;

function interviewPhrases(data: unknown): string[] {
  const F = 'interview.json';
  const out = texts(data, F);
  if (out.length < MIN_INTERVIEW_PHRASES) fail(F, null, `precisa de pelo menos ${MIN_INTERVIEW_PHRASES} frases`);
  return out;
}

const CARD_IDS: CardId[] = ['cafe', 'recarga', 'email', 'escopo', 'brinde', 'bonus'];

function relaxFile(data: unknown): RelaxTexts {
  const F = 'relax.json';
  const o = obj(data, F, 0);
  const many = (key: string) => {
    const v = o[key];
    if (!Array.isArray(v) || v.length === 0 || !v.every(isText)) fail(F, null, `campo "${key}" precisa ser uma lista de textos não vazia`);
    return v as string[];
  };
  if (!isText(o.welcome)) fail(F, null, 'campo "welcome" precisa ser um texto não vazio');
  return { warnings: many('warnings'), welcome: o.welcome as string, pongLines: many('pongLines'), rhLines: many('rhLines'), potatoLines: many('potatoLines') };
}

function lakeFile(data: unknown): LakeTexts {
  const F = 'lake.json';
  const o = obj(data, F, 0);
  const noYear = (s: string) => !/\d{4}/.test(s);
  const many = (key: string) => {
    const v = o[key];
    if (!Array.isArray(v) || v.length === 0 || !v.every(isText)) fail(F, null, `campo "${key}" precisa ser uma lista de textos não vazia`);
    const arr = v as string[];
    if (!arr.every(noYear)) fail(F, null, `campo "${key}" não pode ter número de 4 dígitos (o ano nunca aparece)`);
    if (new Set(arr).size !== arr.length) fail(F, null, `campo "${key}" tem frases repetidas`);
    return v as string[];
  };
  const one = (key: string) => {
    const v = o[key];
    if (!isText(v) || !noYear(v as string)) fail(F, null, `campo "${key}" precisa ser um texto não vazio, sem número de 4 dígitos`);
    return v as string;
  };
  return { questions: many('questions'), answers: many('answers'), busy: one('busy'), closed: one('closed') };
}

function mishapsFile(data: unknown): MishapTemplate[] {
  const F = 'surpresas.json';
  const ids = new Set<string>();
  return list(data, F).map((v, i): MishapTemplate => {
    const o = obj(v, F, i);
    const id = text(o, 'id', F, i);
    if (ids.has(id)) fail(F, i, `campo "id" repetido: ${id}`);
    ids.add(id);
    if (!MISHAP_ANIMS.includes(o.anim as MishapAnim)) fail(F, i, `campo "anim" precisa ser um destes: ${MISHAP_ANIMS.join(', ')}`);
    const emoji = text(o, 'emoji', F, i);
    const int = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
    if (!int(o.ms, MISHAP_MIN_MS, MISHAP_MAX_MS)) fail(F, i, `campo "ms" precisa ser um inteiro de ${MISHAP_MIN_MS} a ${MISHAP_MAX_MS}`);
    const weight = o.weight === undefined ? 1 : o.weight;
    if (!int(weight, 1, MISHAP_WEIGHT_MAX)) fail(F, i, `campo "weight" precisa ser um inteiro de 1 a ${MISHAP_WEIGHT_MAX}`);
    const tx = o.texts;
    if (!Array.isArray(tx) || tx.length === 0 || !tx.every(isText)) fail(F, i, 'campo "texts" precisa ser uma lista de textos não vazia');
    for (const s of tx as string[]) {
      if (!s.includes('{nome}')) fail(F, i, `campo "texts" precisa ter {nome} em cada frase: "${s}"`);
      if (/\d{4}/.test(s)) fail(F, i, `campo "texts" não pode ter número de 4 dígitos (o ano nunca aparece): "${s}"`);
    }
    let effect: MishapTemplate['effect'];
    if (o.effect !== undefined) {
      const e = obj(o.effect, F, i);
      const hasT = e.tokens !== undefined, hasP = e.points !== undefined;
      if (!hasT && !hasP) fail(F, i, 'campo "effect" precisa ter tokens e/ou points');
      if (hasT && !int(e.tokens, MISHAP_TOKENS_MIN, MISHAP_TOKENS_MAX)) fail(F, i, `campo "effect.tokens" precisa ser um inteiro de ${MISHAP_TOKENS_MIN} a ${MISHAP_TOKENS_MAX}`);
      if (hasP && !int(e.points, 0, MISHAP_POINTS_MAX)) fail(F, i, `campo "effect.points" precisa ser um inteiro de 0 a ${MISHAP_POINTS_MAX}`);
      effect = { ...(hasT ? { tokens: e.tokens as number } : {}), ...(hasP ? { points: e.points as number } : {}) };
    }
    return { id, anim: o.anim as MishapAnim, emoji, ms: o.ms as number, weight: weight as number, texts: tx as string[], ...(effect ? { effect } : {}) };
  });
}

function cardsFile(data: unknown): CardInfo[] {
  const F = 'cards.json';
  const out = list(data, F).map((v, i): CardInfo => {
    const o = obj(v, F, i);
    if (!CARD_IDS.includes(o.id as CardId)) fail(F, i, `campo "id" precisa ser um destes: ${CARD_IDS.join(', ')}`);
    return { id: o.id as CardId, emoji: text(o, 'emoji', F, i), title: text(o, 'title', F, i), text: text(o, 'text', F, i) };
  });
  const ids = out.map((c) => c.id);
  for (const id of CARD_IDS) if (ids.filter((x) => x === id).length !== 1) fail(F, null, `precisa de exatamente uma carta com id "${id}"`);
  return out;
}

function alignmentTexts(data: unknown): AlignmentTexts {
  const F = 'alignment.json';
  if (typeof data !== 'object' || data === null || Array.isArray(data)) fail(F, null, 'precisa ser um objeto { "callTexts": [...], "doneTexts": [...] }');
  const o = data as Record<string, unknown>;
  const list2 = (k: string) => {
    const v = o[k];
    if (!Array.isArray(v) || v.length === 0 || !v.every(isText)) fail(F, null, `campo "${k}" precisa ser uma lista de textos`);
    return v as string[];
  };
  return { callTexts: list2('callTexts'), doneTexts: list2('doneTexts') };
}

function prompts(data: unknown): Prompts {
  const F = 'prompts.json';
  if (typeof data !== 'object' || data === null || Array.isArray(data)) fail(F, null, 'precisa ser um objeto { "requests": [...], "replies": {...} }');
  const o = data as Obj;
  const requests = list(o.requests, F).map((v, i): PromptRequest => {
    const r = obj(v, F, i);
    const ph = r.phrases, fk = r.fakes;
    if (!Array.isArray(ph) || ph.length !== LAB_SLOTS || !ph.every(isText)) fail(F, i, `campo "phrases" precisa ter exatamente ${LAB_SLOTS} frases`);
    if (!Array.isArray(fk) || fk.length !== LAB_FAKES || !fk.every(isText)) fail(F, i, `campo "fakes" precisa ter exatamente ${LAB_FAKES} frases`);
    const all = [...(ph as string[]), ...(fk as string[])];
    if (new Set(all.map((x) => x.trim())).size !== all.length) fail(F, i, 'as frases do pedido não podem se repetir');
    return { id: text(r, 'id', F, i), title: text(r, 'title', F, i), phrases: ph as string[], fakes: fk as string[] };
  });
  if (requests.length < LAB_MIN_REQUESTS) fail(F, null, `precisa de pelo menos ${LAB_MIN_REQUESTS} pedidos`);
  if (new Set(requests.map((r) => r.id)).size !== requests.length) fail(F, null, 'os "id" dos pedidos precisam ser diferentes');
  if (typeof o.replies !== 'object' || o.replies === null || Array.isArray(o.replies)) fail(F, null, 'campo "replies" precisa ser um objeto');
  const rp = o.replies as Obj;
  const one = (k: string) => {
    const v = rp[k];
    if (!Array.isArray(v) || v.length === 0 || !v.every(isText)) fail(F, null, `campo "replies.${k}" precisa ser uma lista de textos`);
    return v as string[];
  };
  return { requests, replies: { low: one('low'), mid: one('mid'), high: one('high'), win: one('win'), giveUp: one('giveUp') } };
}

export function loadContent(dir = 'content'): Content {
  const aw = awardsFile(read(dir, 'awards.json'));
  return {
    missions: missions(read(dir, 'missions.json')),
    events: events(read(dir, 'events.json')),
    headlines: texts(read(dir, 'headlines.json'), 'headlines.json'),
    dashboards: texts(read(dir, 'dashboards.json'), 'dashboards.json'),
    awards: aw.awards,
    fallbackAwards: aw.fallback,
    defects: defects(read(dir, 'defects.json')),
    files: texts(read(dir, 'files.json'), 'files.json'),
    processes: processes(read(dir, 'processes.json')),
    npcs: npcs(read(dir, 'npcs.json')),
    interview: interviewPhrases(read(dir, 'interview.json')),
    alignment: alignmentTexts(read(dir, 'alignment.json')),
    prompts: prompts(read(dir, 'prompts.json')),
    cards: cardsFile(read(dir, 'cards.json')),
    relax: relaxFile(read(dir, 'relax.json')),
    lake: lakeFile(read(dir, 'lake.json')),
    mishaps: mishapsFile(read(dir, 'surpresas.json')),
  };
}
