import { MORAL_START } from '../shared/constants';
import { MAP } from '../shared/map';
import type { CeremonyResult, DailySummary, Mission, Phase, Plot, PlayerPublic } from '../shared/types';

export interface Stats {
  plants: number; waterings: number; wateredOthers: number; harvests: number; withered: number;
  cleared: number; meetings: number; emotes: number; chats: number;
}

export interface ServerPlayer extends PlayerPublic {
  socketId: string | null;
  token: string | null;
  stats: Stats;
  emotesToday: number;
  holdingMeeting: boolean;
}

export interface ActiveEvent { kind: 'email-meeting'; title: string; texts: string[]; remainingMs: number }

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
  event: ActiveEvent | null;
  meetingHeldMs: number;
  eventPlan: { atMin: number } | null;
  daily: Omit<DailySummary, 'remainingMs'> | null;
  ceremony: CeremonyResult | null;
  harvestsToday: number;
}

export const emptyStats = (): Stats => ({
  plants: 0, waterings: 0, wateredOthers: 0, harvests: 0, withered: 0, cleared: 0, meetings: 0, emotes: 0, chats: 0,
});

export const initialPlots = (): Plot[] =>
  MAP.plots.map((p) => ({ ...p, state: 'empty', growthMs: 0, wetMs: 0, dryMs: 0, plantedBy: null, name: null }));

export function createInitialState(): ServerState {
  return {
    phase: 'lobby', paused: false, autoPaused: false, day: 0, dayElapsedMs: 0, dailyRemainingMs: 0,
    players: new Map(), plots: initialPlots(), missions: [], entregas: 0, moral: MORAL_START,
    event: null, meetingHeldMs: 0, eventPlan: null, daily: null, ceremony: null, harvestsToday: 0,
  };
}
