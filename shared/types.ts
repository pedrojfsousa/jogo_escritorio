export type Phase = 'lobby' | 'day' | 'daily' | 'ceremony';
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Item { kind: 'dashboard'; name: string }
export type DataKind = 'raw' | 'clean' | 'dubious';
export interface DataFile { kind: DataKind; name: string }
export interface MineBlock { id: number; x: number; y: number; ready: boolean }
export interface CleanCase { file: string; header: string[]; rows: string[][]; options: string[]; timeMs: number }
/** correct: label do defeito (vazio quando cancelled). */
export interface CleanResult { ok: boolean; correct: string; cancelled?: boolean }
export interface Postit { id: number; text: string }
export interface InterviewStart { npcName: string; timeMs: number; goal: number; phrases: string[] }
export interface InterviewEnd { won: boolean; cancelled?: boolean; message: string }
export type ProcessSlot = { postit: Postit; placedBy: string } | null;
export interface NpcPublic { id: number; x: number; y: number; name: string; left: number }
export interface ProcessPublic { name: string; slots: ProcessSlot[]; mapped: boolean; cooldownMs: number; npcs: NpcPublic[] }
export type BoardAction =
  | { type: 'place'; postitId: number; slot: number }
  | { type: 'swap'; a: number; b: number }
  | { type: 'return'; slot: number }
  | { type: 'discard'; postitId: number }
  | { type: 'validate' };
export type LabColor = 'green' | 'yellow' | 'black';
/** text null = frase corrompida (não revelada na corrida). */
export interface LabCard { id: number; text: string | null }
export interface LabPublic {
  stage: 'race' | 'build' | 'done'; title: string; terminal: number | null;
  cards: LabCard[];
  slots: (number | null)[];
  sends: number; colors: LabColor[] | null; reply: string | null; won: boolean | null;
}
export type LabBox = { kind: 'phrase'; text: string } | { kind: 'tokens'; n: number } | { kind: 'points'; n: number } | { kind: 'time'; ms: number };
export type LabAction =
  | { type: 'place'; cardId: number; slot: number }
  | { type: 'swap'; a: number; b: number }
  | { type: 'return'; slot: number }
  | { type: 'send' };
export interface PlayerPublic {
  id: string; name: string; avatar: number; x: number; y: number; dir: Dir; moving: boolean;
  connected: boolean; isHost: boolean; frozen: boolean; inventory: Item[];
  points: number; tokens: number; tokensMax: number; locked: boolean; bag: DataFile[]; hand: Postit[];
  /** Dicas de ordem do próprio jogador (os outros clientes não exibem). */
  hints: string[];
  /** Desafio do Laboratório do próprio jogador (os outros clientes não exibem). */
  lab: LabPublic | null;
  /** Tarefas individuais do dia (só o dono exibe). */
  tasks: IndividualTask[];
}
export type TaskType = 'harvest' | 'clean' | 'vibe' | 'lake';
export interface IndividualTask { type: TaskType; target: number; progress: number; done: boolean }
export type PlotState = 'empty' | 'growing' | 'ready' | 'withered';
export interface Plot {
  id: number; x: number; y: number; state: PlotState; growthMs: number; wetMs: number; dryMs: number;
  plantedBy: string | null; name: string | null; plantedAtMs: number; boost: 'clean' | 'dubious' | null;
}
export type MissionType = 'harvest' | 'clean' | 'clean-harvest' | 'vibe' | 'process' | 'align';
/** Áreas que o admin marca como tarefas em grupo da Daily. */
export type GroupArea = 'plantacao' | 'mina' | 'lab' | 'pantano' | 'reuniao';
export interface SprintRules { groupAreas: GroupArea[]; individualTasks: number; days: number; dayMinutes: number; surprises: number }
export interface Mission {
  id: string; templateId: string; type: MissionType; title: string; description: string;
  target: number; progress: number; deadlineMin: number; status: 'active' | 'done' | 'failed'; mudancinha: boolean;
  /** O time está na Diretoria negociando uma mudança de escopo desta demanda. */
  negotiating?: boolean;
  /** Fechou protegida por uma carta de Escopo congelado. */
  frozen?: boolean;
}
/** Resumo do dia anterior, mostrado na Daily seguinte. */
export interface DailySummary {
  day: number; done: number; failed: number; harvests: number; headline: string;
  /** Quanto a Moral do time mudou ao longo do dia (da Daily ao fim do expediente). */
  moralDelta: number;
  /** Tarefas individuais de ontem, por pessoa. */
  tasks: Record<string, { done: number; total: number }>;
}
export interface Award { playerId: string; playerName: string; title: string; description: string }
export interface PodiumEntry { playerId: string; playerName: string; avatar: number; points: number }
export interface CeremonyResult { entregas: number; moral: number; awards: Award[]; podium: PodiumEntry[] }
export interface AlignPiece { playerId: string; y: number; center: number }
/** Cartas da loja da Diretoria. */
export type CardId = 'cafe' | 'recarga' | 'email' | 'escopo' | 'brinde' | 'bonus';
export interface CardInfo { id: CardId; emoji: string; title: string; text: string }
export type SummonKind = 'lecture' | 'alignment' | 'change';
/** Negociação da mudancinha: medidor compartilhado; full/half são toques absolutos (0 até a chamada acabar). */
export interface Negotiation { missionId: string; missionTitle: string; extra: number; meter: number; full: number; half: number }
export interface SummonPublic {
  kind: SummonKind;
  phase: 'calling' | 'lecture' | 'align' | 'aligned' | 'negotiate';
  /** Só no alinhamento: peças de quem chegou a tempo e barra somada. */
  align: { pieces: AlignPiece[]; heldMs: number } | null;
  /** Só na mudancinha. */
  negotiation?: Negotiation | null;
  calledIds: string[]; arrivedIds: string[]; remainingMs: number;
  title: string; text: string; teamTaps: number; tapsPerCut: number; taps: Record<string, number>;
}
export interface Snapshot {
  phase: Phase; paused: boolean; day: number; minuteOfDay: number; players: PlayerPublic[]; plots: Plot[];
  missions: Mission[]; entregas: number; moral: number; summon: SummonPublic | null;
  blocks: MineBlock[]; station: { busyBy: string | null }; process: ProcessPublic | null;
  daily: DailySummary | null; ceremony: CeremonyResult | null;
  rules: SprintRules; dailyRemainingMs: number; dailyReady: string[];
  /** Quem mais gastou na loja da Diretoria (destaque 💸), ou ninguém. */
  topSpenderId: string | null;
  relax: RelaxPublic;
  /** Quem ocupa cada terminal do Laboratório. */
  labTerminals: (string | null)[];
  /** 🎲 Surpresas no escritório ligadas? */
  surprises: boolean;
}
export type JoinError = 'codigo' | 'cheio' | 'nome-em-uso' | 'nome-invalido';
export type HostAction = 'pause' | 'resume' | 'skip-day' | 'reset' | 'toggle-surprises';

export type RelaxGame = 'pong' | 'chairs' | 'arcade' | 'potato';
export interface PongPublic {
  players: [string, string]; score: [number, number]; rally: number;
  flight: { from: 0 | 1; elapsedMs: number; durMs: number; y0: number; dy: number } | null; worth: boolean;
  paddles: [number, number];
}
export interface ChairsPublic {
  players: string[]; out: string[]; phase: 'music' | 'grab'; chairs: number; seated: (string | null)[]; round: number; worth: boolean;
}
export interface ArcadePublic {
  player: string | null; elapsedMs: number; worth: boolean; record: { name: string; score: number } | null;
}
export interface PotatoPublic {
  players: string[]; holder: string | null; flying: { from: string; to: string; progress: number } | null;
  lastFrom: string | null; spark: 0 | 1 | 2; worth: boolean;
}
export interface RelaxPublic {
  /** Os jogos que começarem agora valem Moral? */
  worth: boolean;
  moralLeft: number;
  pong: { queue: string[]; match: PongPublic | null };
  chairs: { queue: string[]; match: ChairsPublic | null };
  arcade: ArcadePublic;
  potato: { queue: string[]; match: PotatoPublic | null };
}
