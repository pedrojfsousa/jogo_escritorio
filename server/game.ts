import {
  EMOTE_MORAL_CAP_PER_DAY, EMOTES, PTS_CLEAR, PTS_HARVEST, PTS_MEETING, PTS_WATER_OTHER, TOKEN_ACTION_COST, MAP_H, MAP_W, MORAL_EMOTE, MORAL_MISSION_FAILED, MORAL_WITHERED, TILE,
} from '../shared/constants';
import type { InteractPayload, JoinPayload, MovePayload } from '../shared/protocol';
import type { HostAction, Snapshot } from '../shared/types';
import { computeAwards } from './awards';
import { advanceClock, minuteOfDay, resetToLobby, skipDay, startSession, type ClockHooks } from './clock';
import type { Content } from './content';
import { interactPlot, tickFarm } from './farm';
import { addMoral, dealMissions, meetingStatus, onHarvest, setMeetingHold, tickMissions, type MissionEmit } from './missions';
import { claimHost, connectedCount, disconnectPlayer, joinPlayer, type JoinOutcome } from './room';
import { addPoints, ranking, speedBonus } from './scoring';
import { cancelSummon, lectureTap, planSummons, tickSummons, type SummonEmit } from './summons';
import { createInitialState, type ServerPlayer, type ServerState } from './state';
import { canAct, refillAll, spendTokens, tickTokens, walkCost } from './tokens';

export const LIMIT_TOAST = '⛔ Limite de uso atingido. Aguarde a renovação do plano…';

export interface Emitter {
  toast(playerId: string | null, text: string): void;
  banner(title: string, text: string): void;
}

const DIRS = new Set(['up', 'down', 'left', 'right']);
const HOST_ACTIONS = new Set<HostAction>(['pause', 'resume', 'skip-day', 'reset']);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Game {
  readonly state: ServerState = createInitialState();
  private readonly content: Content;
  private readonly roomCode: string;
  private readonly rng: () => number;
  private readonly emit: Emitter;

  constructor(opts: { content: Content; roomCode: string; rng?: () => number; emit: Emitter }) {
    this.content = opts.content;
    this.roomCode = opts.roomCode;
    this.rng = opts.rng ?? Math.random;
    this.emit = opts.emit;
  }

  private bySocket(socketId: string): ServerPlayer | undefined {
    for (const p of this.state.players.values()) if (p.socketId === socketId) return p;
    return undefined;
  }

  private readonly hooks: ClockHooks = {
    onDayEnd: (s) => {
      for (const m of s.missions) {
        if (m.status === 'active') { m.status = 'failed'; addMoral(s, MORAL_MISSION_FAILED); }
      }
      cancelSummon(s);
      s.summonPlan = [];
      for (const p of s.players.values()) { p.frozen = false; p.holdingMeeting = false; }
      const headlines = this.content.headlines;
      s.daily = {
        day: s.day,
        done: s.missions.filter((m) => m.status === 'done').length,
        failed: s.missions.filter((m) => m.status === 'failed').length,
        harvests: s.harvestsToday,
        headline: headlines[Math.floor(this.rng() * headlines.length)],
      };
    },
    onDailyEnd: (s) => this.beginDay(s),
    onCeremony: (s) => {
      s.ceremony = {
        entregas: s.entregas, moral: s.moral,
        awards: computeAwards([...s.players.values()], this.content.awards, this.content.fallbackAwards),
        podium: ranking([...s.players.values()]).slice(0, 3)
          .map((p) => ({ playerId: p.id, playerName: p.name, avatar: p.avatar, points: p.points })),
      };
    },
  };

  private beginDay(s: ServerState): void {
    s.harvestsToday = 0;
    s.daily = null;
    for (const p of s.players.values()) p.emotesToday = 0;
    refillAll(s);
    dealMissions(s, this.content.missions, this.rng);
    planSummons(s, this.rng);
  }

  private readonly missionEmit: MissionEmit = ({ kind, mission }) => {
    if (kind === 'done') this.emit.toast(null, `✅ Missão concluída: ${mission.title}`);
    else if (kind === 'failed') this.emit.toast(null, `❌ Prazo perdido: ${mission.title}`);
    else {
      const t = this.content.missions.find((m) => m.id === mission.templateId);
      this.emit.banner('🔁 Só uma mudancinha…', t?.mudancinhaText ?? 'O diretor pediu só uma mudancinha.');
    }
  };

  private award(playerId: string, delta: number): void {
    addPoints(this.state, playerId, delta, (p, max) => this.emit.toast(p.id, `🚀 Upgrade de plano! Agora você tem ${max} tokens`));
  }

  private readonly summonEmit: SummonEmit = {
    banner: (t, x) => this.emit.banner(t, x),
    toast: (id, x) => this.emit.toast(id, x),
    points: (id, d) => this.award(id, d),
  };

  lectureTap(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p && this.state.phase === 'day' && !this.state.paused) lectureTap(this.state, p.id, this.summonEmit);
  }

  join(socketId: string, p: JoinPayload): JoinOutcome {
    if (!isObj(p)) return { ok: false, error: 'codigo' };
    const r = joinPlayer(this.state, { code: p.code, name: p.name, avatar: p.avatar, token: p.token, socketId }, this.roomCode);
    if (r.ok) this.state.autoPaused = false;
    return r;
  }

  disconnect(socketId: string): void {
    disconnectPlayer(this.state, socketId);
    if (this.state.phase !== 'lobby' && connectedCount(this.state) === 0) this.state.autoPaused = true;
  }

  move(socketId: string, m: MovePayload): void {
    const p = this.bySocket(socketId);
    if (!p || !isObj(m) || p.frozen || p.locked || this.state.phase === 'daily' || this.state.phase === 'ceremony') return;
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    const x = clamp(m.x, TILE, (MAP_W - 1) * TILE);
    const y = clamp(m.y, TILE, (MAP_H - 1) * TILE);
    if (this.state.phase === 'day' && !walkCost(p, p.x, p.y, x, y)) return;
    p.x = x;
    p.y = y;
    if (DIRS.has(m.dir)) p.dir = m.dir;
    p.moving = !!m.moving;
  }

  start(socketId: string): void {
    const p = this.bySocket(socketId);
    if (!p || this.state.phase !== 'lobby') return;
    startSession(this.state);
    claimHost(this.state, p.id);
    this.beginDay(this.state);
  }

  interact(socketId: string, i: InteractPayload): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || !isObj(i) || s.phase !== 'day' || s.paused || i.kind !== 'plot' || !Number.isInteger(i.id)) return;
    if (!canAct(p)) { this.emit.toast(p.id, LIMIT_TOAST); return; }
    const expect = typeof i.expect === 'string' ? i.expect : undefined;
    const r = interactPlot(s, p.id, i.id, this.rng, this.content.dashboards, expect);
    if (r.harvested) onHarvest(s);
    this.emit.toast(p.id, r.message);
    if (!r.ok) return;
    spendTokens(p, TOKEN_ACTION_COST);
    if (r.action === 'harvest') this.award(p.id, PTS_HARVEST + speedBonus(r.growMs ?? Infinity));
    else if (r.action === 'water' && r.waterOther) this.award(p.id, PTS_WATER_OTHER);
    else if (r.action === 'clear') this.award(p.id, PTS_CLEAR);
  }

  meetingHold(socketId: string, holding: boolean): void {
    const p = this.bySocket(socketId);
    if (p) setMeetingHold(this.state, p.id, !!holding);
  }

  chat(socketId: string, text: string): { playerId: string; name: string; text: string } | null {
    const p = this.bySocket(socketId);
    const t = typeof text === 'string' ? text.trim().slice(0, 140) : '';
    if (!p || !t) return null;
    p.stats.chats++;
    return { playerId: p.id, name: p.name, text: t };
  }

  emote(socketId: string, i: number): { playerId: string; emoji: string } | null {
    const p = this.bySocket(socketId);
    if (!p || !Number.isInteger(i) || i < 0 || i >= EMOTES.length) return null;
    const emoji = EMOTES[i];
    p.stats.emotes++;
    if (this.state.phase === 'day' && p.emotesToday < EMOTE_MORAL_CAP_PER_DAY) {
      p.emotesToday++;
      addMoral(this.state, MORAL_EMOTE);
    }
    return { playerId: p.id, emoji };
  }

  host(socketId: string, action: HostAction): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p?.isHost || s.phase === 'lobby' || !HOST_ACTIONS.has(action)) return;
    if (action === 'pause') s.paused = true;
    else if (action === 'resume') s.paused = false;
    else if (action === 'skip-day') skipDay(s, this.hooks);
    else if (action === 'reset') resetToLobby(s);
  }

  tick(dtMs: number): void {
    const s = this.state;
    if (s.paused || s.autoPaused) return;
    if (s.phase === 'day') {
      s.activeMs += dtMs;
      tickTokens(s, dtMs);
      tickFarm(s, dtMs, () => {
        addMoral(s, MORAL_WITHERED);
        this.emit.toast(null, '🥀 Um dashboard murchou e virou "Dashboard que ninguém abre"');
      });
      tickMissions(s, dtMs, this.rng, this.missionEmit, (ids) => ids.forEach((id) => this.award(id, PTS_MEETING)));
      tickSummons(s, dtMs, this.content.events, this.rng, this.summonEmit);
    }
    advanceClock(s, dtMs, this.hooks);
  }

  snapshot(): Snapshot {
    const s = this.state;
    const sm = s.summon;
    return {
      phase: s.phase,
      paused: s.paused,
      day: s.day,
      minuteOfDay: minuteOfDay(s),
      players: [...s.players.values()].map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, x: p.x, y: p.y, dir: p.dir, moving: p.moving,
        connected: p.connected, isHost: p.isHost, frozen: p.frozen, inventory: [...p.inventory],
        points: p.points, tokens: Math.floor(p.tokens), tokensMax: p.tokensMax, locked: p.locked,
        bag: p.bag.map((f) => ({ kind: f.kind, name: f.name })),
      })),
      plots: s.plots.map((pl) => ({ ...pl })),
      missions: s.missions.map((m) => ({ ...m })),
      entregas: s.entregas,
      moral: s.moral,
      summon: sm
        ? {
            phase: sm.phase, calledIds: [...sm.calledIds], arrivedIds: [...sm.arrivedIds],
            remainingMs: Math.max(0, sm.remainingMs), title: sm.title, teamTaps: sm.teamTaps,
            tapsPerCut: sm.tapsPerCut, taps: { ...sm.taps },
            text: sm.phase === 'calling'
              ? sm.callText
              : sm.texts[Math.floor(sm.lectureElapsedMs / 5000) % sm.texts.length] ?? '',
          }
        : null,
      meeting: meetingStatus(s),
      blocks: s.blocks.map((b) => ({ id: b.id, x: b.x, y: b.y, ready: b.respawnMs <= 0 })),
      station: { busyBy: s.cleaning?.playerId ?? null },
      daily: s.daily && s.phase === 'daily' ? { ...s.daily, remainingMs: Math.max(0, s.dailyRemainingMs) } : null,
      ceremony: s.ceremony,
    };
  }
}
