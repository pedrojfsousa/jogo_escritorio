import { MORAL_START, TOKENS_BASE } from '../shared/constants';
import { MAP } from '../shared/map';
import type { CeremonyResult, DailySummary, Mission, Phase, Plot, PlayerPublic, SummonPublic } from '../shared/types';

export interface Stats {
  plants: number; waterings: number; wateredOthers: number; harvests: number; withered: number;
  cleared: number; meetings: number; emotes: number; chats: number;
  lectureTaps: number; lockouts: number; summonsFirst: number; summonsLate: number;
}

export interface ServerPlayer extends PlayerPublic {
  socketId: string | null;
  token: string | null;
  stats: Stats;
  emotesToday: number;
  holdingMeeting: boolean;
  idleMs: number;
  freeWalk: boolean;
  /** activeMs dos apertos recentes na palestra (limite por segundo). */
  tapTimes: number[];
}

export type ActiveSummon = Omit<SummonPublic, 'text'> & { callText: string; texts: string[]; lectureElapsedMs: number };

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
  meetingHeldMs: number;
  /** Minutos do dia das convocações ainda por vir, em ordem crescente. */
  summonPlan: number[];
  daily: Omit<DailySummary, 'remainingMs'> | null;
  ceremony: CeremonyResult | null;
  harvestsToday: number;
  /** Relógio ativo da sessão: só anda na fase day, despausado. */
  activeMs: number;
}

export const emptyStats = (): Stats => ({
  plants: 0, waterings: 0, wateredOthers: 0, harvests: 0, withered: 0, cleared: 0, meetings: 0, emotes: 0, chats: 0,
  lectureTaps: 0, lockouts: 0, summonsFirst: 0, summonsLate: 0,
});

/** Campos de pontos e tokens de um jogador zerado. */
export const freshPlayerScore = () => ({
  points: 0, tokens: TOKENS_BASE, tokensMax: TOKENS_BASE, locked: false, idleMs: 0, freeWalk: false, tapTimes: [] as number[],
});

export const initialPlots = (): Plot[] =>
  MAP.plots.map((p) => ({ ...p, state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null, plantedAtMs: 0 }));

export function createInitialState(): ServerState {
  return {
    phase: 'lobby', paused: false, autoPaused: false, day: 0, dayElapsedMs: 0, dailyRemainingMs: 0,
    players: new Map(), plots: initialPlots(), missions: [], entregas: 0, moral: MORAL_START,
    summon: null, meetingHeldMs: 0, summonPlan: [], daily: null, ceremony: null, harvestsToday: 0, activeMs: 0,
  };
}
