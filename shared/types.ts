export type Phase = 'lobby' | 'day' | 'daily' | 'ceremony';
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Item { kind: 'dashboard'; name: string }
export interface PlayerPublic {
  id: string; name: string; avatar: number; x: number; y: number; dir: Dir; moving: boolean;
  connected: boolean; isHost: boolean; frozen: boolean; inventory: Item[];
  points: number; tokens: number; tokensMax: number; locked: boolean;
}
export type PlotState = 'empty' | 'growing' | 'ready' | 'withered';
export interface Plot {
  id: number; x: number; y: number; state: PlotState; growthMs: number; wetMs: number; dryMs: number;
  plantedBy: string | null; name: string | null; plantedAtMs: number;
}
export interface Mission {
  id: string; templateId: string; type: 'harvest' | 'meeting'; title: string; description: string;
  target: number; progress: number; deadlineMin: number; status: 'active' | 'done' | 'failed'; mudancinha: boolean;
}
export interface DailySummary { day: number; done: number; failed: number; harvests: number; headline: string; remainingMs: number }
export interface Award { playerId: string; playerName: string; title: string; description: string }
export interface PodiumEntry { playerId: string; playerName: string; avatar: number; points: number }
export interface CeremonyResult { entregas: number; moral: number; awards: Award[]; podium: PodiumEntry[] }
export interface SummonPublic {
  phase: 'calling' | 'lecture'; calledIds: string[]; arrivedIds: string[]; remainingMs: number;
  title: string; text: string; teamTaps: number; tapsPerCut: number; taps: Record<string, number>;
}
export interface Snapshot {
  phase: Phase; paused: boolean; day: number; minuteOfDay: number; players: PlayerPublic[]; plots: Plot[];
  missions: Mission[]; entregas: number; moral: number; summon: SummonPublic | null;
  meeting: { present: number; required: number; heldMs: number };
  daily: DailySummary | null; ceremony: CeremonyResult | null;
}
export type JoinError = 'codigo' | 'cheio' | 'nome-em-uso' | 'nome-invalido';
export type HostAction = 'pause' | 'resume' | 'skip-day' | 'reset';
