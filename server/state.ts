import { MORAL_START, TOKENS_BASE } from '../shared/constants';
import { MAP } from '../shared/map';
import { DEFAULT_RULES } from './rules';
import type { CardId, IndividualTask, SprintRules, LabColor, CeremonyResult, DailySummary, DataFile, Postit, Mission, Phase, Plot, PlayerPublic, SummonKind, SummonPublic } from '../shared/types';
import type { PongFlight } from '../shared/pong';
import type { LakeMemory } from './lake';

export type ServerDataFile = DataFile & { defectId: string };
export interface ActiveClean { playerId: string; bagIndex: number; correct: number; remainingMs: number }
export type PostitAt =
  | { kind: 'npc'; npc: number }
  | { kind: 'hand'; playerId: string }
  | { kind: 'slot'; slot: number; placedBy: string }
  | { kind: 'trash' };
/** order: 0..4 etapa verdadeira (posição certa); -1 etapa falsa. Nunca sai do servidor. */
export type ServerPostit = Postit & { order: number; at: PostitAt };
export interface ActiveProcess {
  templateId: string; name: string; postits: ServerPostit[]; mapped: boolean; cooldownMs: number;
  /** As 6 dicas do processo do dia (nunca saem do servidor inteiras). */
  hintPool: string[];
  /** Dicas já recebidas, por playerId. */
  hints: Record<string, string[]>;
}
export interface ActiveInterview { npcId: number; elapsedMs: number }
/** order 0..4 frase verdadeira (lugar certo); -1 intrusa. Nunca sai do servidor. */
export interface LabCardServer { id: number; text: string; order: number; revealed: boolean }
export interface LabRun {
  requestId: string; title: string;
  cards: LabCardServer[];
  /** ids na ordem em que as caixas de frase revelam (embaralhada). */
  revealQueue: number[];
  stage: 'race' | 'build' | 'done';
  race: { elapsedMs: number; deadlineMs: number; boxes: number; timeBoxes: number; lastBoxAt: number } | null;
  slots: (number | null)[]; sends: number; colors: LabColor[] | null; reply: string | null; won: boolean | null;
}
/** history: pedidos que cada pessoa já recebeu na sessão (não repetir enquanto houver inéditos para ela). */
export interface LabState { runs: Map<string, LabRun>; terminals: (string | null)[]; usedToday: string[]; history: Record<string, string[]> }
export const emptyLab = (): LabState => ({ runs: new Map(), terminals: MAP.labTerminals.map(() => null), usedToday: [], history: {} });
export interface ServerBlock { id: number; x: number; y: number; respawnMs: number }

export interface Stats {
  plants: number; waterings: number; wateredOthers: number; harvests: number; withered: number;
  cleared: number; alignments: number; emotes: number; chats: number;
  lectureTaps: number; lockouts: number; summonsFirst: number; summonsLate: number;
  blocksMined: number; cleansOk: number; dubiousUsed: number;
  interviews: number; fakesDiscarded: number; realsDiscarded: number;
  apps: number; chamados: number; tasksDone: number;
  /** ⭐ gastas na loja da Diretoria. */
  spent: number;
}

/** A mão de post-its não fica no jogador: vem de ServerState.process (handOf). */
export interface ServerPlayer extends Omit<PlayerPublic, 'hand' | 'hints' | 'lab' | 'tasks'> {
  socketId: string | null;
  token: string | null;
  stats: Stats;
  emotesToday: number;
  idleMs: number;
  freeWalk: boolean;
  /** activeMs dos apertos recentes na palestra (limite por segundo). */
  tapTimes: number[];
  bag: ServerDataFile[];
  /** Tempo de jogo desconectado com post-its na mão. */
  offlineMs: number;
  /** Carta da loja já paga e ainda não escolhida. */
  pendingCard: CardId | null;
}

export type ActiveSummon = Omit<SummonPublic, 'text'> & {
  callText: string; texts: string[]; lectureElapsedMs: number;
  /** Quem chegou antes do fim da chamada (arrivedIds também recebe os atrasados). */
  onTimeIds: string[];
};
export interface PlannedSummon { minute: number; kind: SummonKind }

/** Surpresas no escritório: relógio do próximo disparo e quem está no meio de uma. */
export interface MishapState { enabled: boolean; nextMs: number; active: { id: string; leftMs: number }[]; lastPlayer: string | null; lastKind: string | null; firedToday: number }
export const emptyMishap = (): MishapState => ({ enabled: true, nextMs: 0, active: [], lastPlayer: null, lastKind: null, firedToday: 0 });

export interface ServerState {
  phase: Phase;
  paused: boolean;
  autoPaused: boolean;
  day: number;
  dayElapsedMs: number;
  dailyRemainingMs: number;
  players: Map<string, ServerPlayer>;
  plots: Plot[];
  missions: Mission[];
  entregas: number;
  moral: number;
  summon: ActiveSummon | null;
  /** Cartas de Escopo congeladas ainda não usadas (zeram no fim do dia). */
  scopeFrozen: number;
  /** Sala de Descompressão (filas, partidas e relógio próprio, que anda no lobby e no expediente). */
  relax: RelaxState;
  /** Minutos do dia das convocações ainda por vir, em ordem crescente. */
  summonPlan: PlannedSummon[];
  daily: DailySummary | null;
  /** Regras da sprint escolhidas no lobby. */
  rules: SprintRules;
  /** Quem já clicou "Bora!" na Daily de hoje. */
  dailyReady: string[];
  /** Moral no começo do dia (para o resumo da Daily seguinte). */
  moralAtDayStart: number;
  /** Tarefas individuais de hoje, por jogador (ficam com quem cai e volta). */
  tasks: Map<string, IndividualTask[]>;
  /** O que o Head de Dados já respondeu a cada pessoa hoje (frases e intervalo). */
  lake: Map<string, LakeMemory>;
  mishap: MishapState;
  ceremony: CeremonyResult | null;
  harvestsToday: number;
  /** Relógio ativo da sessão: só anda na fase day, despausado. */
  activeMs: number;
  blocks: ServerBlock[];
  cleaning: ActiveClean | null;
  process: ActiveProcess | null;
  /** Entrevistas abertas, por playerId. */
  interviews: Map<string, ActiveInterview>;
  /** Processos já sorteados nesta sessão (não repetir enquanto houver inéditos). */
  usedProcesses: string[];
  /** Laboratório de Vibecoding: desafio do dia de cada pessoa e terminais ocupados. */
  lab: LabState;
}

export const emptyStats = (): Stats => ({
  plants: 0, waterings: 0, wateredOthers: 0, harvests: 0, withered: 0, cleared: 0, alignments: 0, emotes: 0, chats: 0,
  lectureTaps: 0, lockouts: 0, summonsFirst: 0, summonsLate: 0, blocksMined: 0, cleansOk: 0, dubiousUsed: 0,
  interviews: 0, fakesDiscarded: 0, realsDiscarded: 0, apps: 0, chamados: 0, tasksDone: 0, spent: 0,
});

/** Campos de pontos e tokens de um jogador zerado. */
export const freshPlayerScore = () => ({
  points: 0, tokens: TOKENS_BASE, tokensMax: TOKENS_BASE, locked: false, idleMs: 0, freeWalk: false, tapTimes: [] as number[],
  bag: [] as ServerDataFile[], offlineMs: 0, pendingCard: null as CardId | null,
});

export interface PongMatch {
  players: [string, string]; score: [number, number]; rally: number; bestRally: number;
  flight: PongFlight | null;
  /** Altura de cada raquete (0 teto, 1 chão), como os jogadores avisam. */
  paddles: [number, number];
  serveAtMs: number; nextServe: 0 | 1; worth: boolean;
}
export interface ChairsMatch {
  players: string[]; out: string[]; phase: 'music' | 'grab'; phaseEndMs: number; chairs: number;
  seated: (string | null)[]; round: number; worth: boolean;
}
export interface ArcadeState { player: string | null; startedMs: number; worth: boolean; record: { name: string; score: number } | null }
export interface PotatoMatch {
  players: string[]; holder: string | null; flying: { from: string; to: string; landMs: number } | null;
  lastFrom: string | null; startMs: number; boomMs: number; worth: boolean;
}
export interface RelaxState {
  clockMs: number; moralToday: number;
  pong: { queue: string[]; match: PongMatch | null };
  chairs: { queue: string[]; match: ChairsMatch | null };
  arcade: ArcadeState;
  potato: { queue: string[]; match: PotatoMatch | null };
}
export const emptyRelax = (): RelaxState => ({
  clockMs: 0, moralToday: 0, pong: { queue: [], match: null }, chairs: { queue: [], match: null },
  arcade: { player: null, startedMs: 0, worth: false, record: null }, potato: { queue: [], match: null },
});

export const initialBlocks = (): ServerBlock[] => MAP.mineBlocks.map((b) => ({ ...b, respawnMs: 0 }));

export const initialPlots = (): Plot[] =>
  MAP.plots.map((p) => ({ ...p, state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0, boost: null }));

export function createInitialState(): ServerState {
  return {
    phase: 'lobby', paused: false, autoPaused: false, day: 0, dayElapsedMs: 0, dailyRemainingMs: 0,
    players: new Map(), plots: initialPlots(), missions: [], entregas: 0, moral: MORAL_START,
    summon: null, scopeFrozen: 0, relax: emptyRelax(), summonPlan: [], daily: null, rules: { ...DEFAULT_RULES, groupAreas: [...DEFAULT_RULES.groupAreas] }, dailyReady: [], moralAtDayStart: MORAL_START, tasks: new Map(), lake: new Map(), mishap: emptyMishap(), ceremony: null, harvestsToday: 0, activeMs: 0,
    blocks: initialBlocks(), cleaning: null, process: null, usedProcesses: [], interviews: new Map(), lab: emptyLab(),
  };
}
