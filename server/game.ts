import {
  LAB_ALL_REVEALED_PTS, LAB_PTS_BY_TRY, LAB_RACE_COST, LAB_SEND_COST, LAKE_ASK_COST,
  INTERVIEW_GOAL, INTERVIEW_TIME_MS, MORAL_PROCESS_DONE, PROCESS_HEADLINE, PTS_DISCARD_FAKE, PTS_INTERVIEW, PTS_PROCESS_PER_POSTIT, TOKENS_INTERVIEW,
  MORAL_DUBIOUS_HARVEST, PTS_BOOST_HARVEST, PTS_CLEAN_OK, PTS_DUBIOUS_WATER, PTS_MINE,
  CARD_CHOICES, CARD_PRICE, INTERACT_RADIUS, EMOTE_MORAL_CAP_PER_DAY, EMOTES, PTS_CLEAR, PTS_HARVEST, PTS_WATER_OTHER, TOKEN_ACTION_COST, MAP_H, MAP_W, MORAL_EMOTE, MORAL_MISSION_FAILED, MORAL_TASK_DONE, PTS_TASK_DONE, MORAL_WITHERED, TILE,
} from '../shared/constants';
import { MAP, isInside } from '../shared/map';
import type { InteractPayload, JoinPayload, MovePayload } from '../shared/protocol';
import type { TaskType, SprintRules, BoardAction, CleanCase, CleanResult, HostAction, InterviewEnd, InterviewStart, LabAction, LabBox, CardInfo, Snapshot } from '../shared/types';
import { computeAwards } from './awards';
import { advanceClock, endDailyNow, minuteOfDay, resetToLobby, skipDay, startSession, type ClockHooks } from './clock';
import { sanitizeRules } from './rules';
import { lakeAsk } from './lake';
import { armMishaps, clearMishaps, tickMishap, type MishapHooks } from './mishap';
import type { MishapAnim } from '../shared/constants';
import { dealAllTasks, dealTasks, progressTask, settleTasks } from './tasks';
import type { Content } from './content';
import { interactPlot, tickFarm } from './farm';
import { answerClean, cancelClean, mineBlock, startClean, tickMine } from './mine';
import { addMoral, dealMissions, finishMission, hasMission, onClean, onCleanHarvest, onHarvest, onProcessMapped, tickMissions, type MissionEmit } from './missions';
import {
  beginLabDay, canSend, endLabDay, finishRace, labAction, labBox, labPublic, leaveTerminal, openTerminal, tickLab,
} from './lab';
import { claimHost, connectedCount, disconnectPlayer, joinPlayer, type JoinOutcome } from './room';
import {
  INTERVIEW_LOST, boardAction, cancelInterviews, dealProcess, finishInterview, handOf, hintsOf, passPostits, processPublic,
  startInterview, tickInterviews, tickProcess,
} from './process';
import { addPoints, ranking, speedBonus } from './scoring';
import { buyCard, pickCard, shopOpen, topSpender } from './shop';
import { arcadeEnd, cancelAllRelax, joinQueue, potatoPass, startQueued, leaveRelax, pongHit, pongPaddle, relaxBusy, relaxPublic, relaxTap, relaxWorth, tickRelax, type RelaxEmit } from './relax';
import { alignTap, cancelSummon, lectureTap, negotiateTap, planSummons, resolveChange, seatAll, sit, startChange, tickSummons, type SummonEmit } from './summons';
import { createInitialState, type ServerPlayer, type ServerState } from './state';
import { canAct, refillAll, spendTokens, tickTokens, walkCost } from './tokens';

export const LIMIT_TOAST = '⛔ Limite de uso atingido. Aguarde a renovação do plano…';

export interface Emitter {
  toast(playerId: string | null, text: string): void;
  banner(title: string, text: string): void;
  cleanCase(playerId: string, c: CleanCase): void;
  cleanResult(playerId: string, r: CleanResult): void;
  interviewStart(playerId: string, i: InterviewStart): void;
  interviewEnd(playerId: string, e: InterviewEnd): void;
  labRaceStart(playerId: string, r: { timeMs: number }): void;
  labBoxResult(playerId: string, b: LabBox): void;
  labRaceEnd(playerId: string): void;
  shopDeal(playerId: string): void;
  shopReveal(playerId: string, r: { slot: number; card: CardInfo }): void;
  lakeSay(playerId: string, m: { question: string; answer: string }): void;
  mishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }): void;
}

export const LAB_DRAFT = 'O expediente acabou e o prompt ficou no rascunho.';

/** Frases de enrolação enviadas por entrevista. */
const PHRASES_PER_INTERVIEW = 8;

const DIRS = new Set(['up', 'down', 'left', 'right']);
const HOST_ACTIONS = new Set<HostAction>(['pause', 'resume', 'skip-day', 'reset', 'toggle-surprises']);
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
      // Negociação em curso: resolve com o medidor atual antes de contar as demandas.
      if (s.summon?.kind === 'change') resolveChange(s, this.rng, this.summonEmit);
      for (const m of s.missions) {
        if (m.status !== 'active') continue;
        if (m.progress >= m.target && !m.negotiating) finishMission(s, m, this.missionEmit); // pronta que esperava a vez
        else { m.status = 'failed'; addMoral(s, MORAL_MISSION_FAILED); }
      }
      cancelSummon(s);
      s.summonPlan = [];
      s.scopeFrozen = 0;
      this.cancelCleaning();
      this.cancelInterviewing();
      for (const id of endLabDay(s)) { this.emit.labRaceEnd(id); this.emit.toast(id, LAB_DRAFT); }
      const tasks = settleTasks(s);
      const headlines = this.content.headlines;
      s.daily = {
        day: s.day,
        done: s.missions.filter((m) => m.status === 'done').length,
        failed: s.missions.filter((m) => m.status === 'failed').length,
        harvests: s.harvestsToday,
        headline: s.process?.mapped ? PROCESS_HEADLINE : headlines[Math.floor(this.rng() * headlines.length)],
        tasks,
        moralDelta: s.moral - s.moralAtDayStart,
      };
    },
    onDailyStart: (s) => this.beginDay(s),
    onDayStart: (s) => {
      s.daily = null;
      s.dailyReady = [];
      for (const p of s.players.values()) p.frozen = false;
      s.relax.moralToday = 0;
      s.relax.arcade.record = null;
      clearMishaps(s, false);
      armMishaps(s, this.rng);
    },
    onCeremony: (s) => {
      cancelAllRelax(s);
      // Carta paga e não escolhida até o fim da sessão: devolve as ⭐ (e o gasto) antes do ranking e dos prêmios.
      for (const p of s.players.values()) {
        if (!p.pendingCard) continue;
        p.pendingCard = null;
        p.stats.spent = Math.max(0, p.stats.spent - CARD_PRICE);
        this.award(p.id, CARD_PRICE);
        this.emit.toast(p.id, `🃏 A carta que você não escolheu foi estornada: +${CARD_PRICE} ⭐`);
      }
      s.ceremony = {
        entregas: s.entregas, moral: s.moral,
        awards: computeAwards([...s.players.values()], this.content.awards, this.content.fallbackAwards),
        podium: ranking([...s.players.values()]).slice(0, 3)
          .map((p) => ({ playerId: p.id, playerName: p.name, avatar: p.avatar, points: p.points })),
      };
    },
  };

  /** Começo da Daily de cada dia: tudo do dia é sorteado e o time senta na sala. */
  private beginDay(s: ServerState): void {
    cancelAllRelax(s); // antes de sentar todos na Daily: a sala destrava quem estava jogando
    s.harvestsToday = 0;
    s.dailyReady = [];
    s.moralAtDayStart = s.moral;
    for (const p of s.players.values()) p.emotesToday = 0;
    refillAll(s);
    dealMissions(s, this.content.missions, this.rng);
    planSummons(s, this.rng);
    dealProcess(s, this.content.processes, this.rng);
    beginLabDay(s);
    dealAllTasks(s, this.rng);
    seatAll(s);
  }

  /** Dia em que o banner do pós-jogo já saiu (uma vez por dia). */
  private postgameDay = -1;

  private readonly relaxEmit: RelaxEmit = {
    toast: (id, x) => this.emit.toast(id, x),
    banner: (t, x) => this.emit.banner(t, x),
    rh: () => { const l = this.content.relax.rhLines; return l[Math.floor(this.rng() * l.length)]; },
    pong: () => { const l = this.content.relax.pongLines; return l[Math.floor(this.rng() * l.length)]; },
    potato: () => { const l = this.content.relax.potatoLines; return l[Math.floor(this.rng() * l.length)]; },
  };

  relaxJoin(socketId: string, game: unknown): void {
    const p = this.bySocket(socketId);
    if (!p || (game !== 'pong' && game !== 'chairs' && game !== 'arcade' && game !== 'potato')) return;
    const r = joinQueue(this.state, p.id, game, this.rng);
    const ap = this.state.relax.arcade.player;
    const msg: Partial<Record<typeof r, string>> = {
      far: 'Chegue mais perto',
      busy: game === 'arcade' && ap && ap !== p.id
        ? `🕹️ Fliperama ocupado: ${this.state.players.get(ap)?.name ?? 'alguém'} está zerando a caixa.`
        : 'Você já está num jogo (ou o equipamento está ocupado)',
      locked: 'Sem tokens nem para correr atrás de cadeira', full: 'Fila cheia',
    };
    if (msg[r]) this.emit.toast(p.id, msg[r]!);
  }

  relaxStart(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p) startQueued(this.state, p.id, this.rng);
  }

  relaxTap(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p) relaxTap(this.state, p.id, this.relaxEmit, this.rng);
  }

  pongHit(socketId: string, paddleY: unknown): boolean {
    const p = this.bySocket(socketId);
    return !!p && pongHit(this.state, p.id, paddleY, this.relaxEmit);
  }

  pongPaddle(socketId: string, y: unknown): void {
    const p = this.bySocket(socketId);
    if (p) pongPaddle(this.state, p.id, y);
  }

  arcadeEnd(socketId: string, score: unknown): boolean {
    const p = this.bySocket(socketId);
    return !!p && arcadeEnd(this.state, p.id, score, this.relaxEmit);
  }

  potatoPass(socketId: string, dir: unknown): boolean {
    const p = this.bySocket(socketId);
    return !!p && potatoPass(this.state, p.id, dir, this.relaxEmit);
  }

  relaxLeave(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p) leaveRelax(this.state, p.id, this.relaxEmit);
  }

  private readonly missionEmit: MissionEmit = ({ kind, mission }) => {
    if (kind === 'done') {
      this.emit.toast(null, `✅ Missão concluída: ${mission.title}`);
      if (relaxWorth(this.state) && this.postgameDay !== this.state.day) {
        this.postgameDay = this.state.day;
        this.emit.banner('🎉 Demandas do dia entregues!', 'Os jogos da Sala de Descompressão agora dão Moral.');
      }
    }
    else if (kind === 'failed') this.emit.toast(null, `❌ Prazo perdido: ${mission.title}`);
    else {
      const t = this.content.missions.find((m) => m.id === mission.templateId);
      startChange(this.state, mission, t?.mudancinhaText ?? 'O cliente pediu só uma mudancinha.', this.summonEmit);
    }
  };

  /** Ação que conta para a tarefa individual do tipo. */
  private taskStep(playerId: string, type: TaskType): void {
    const t = progressTask(this.state, playerId, type);
    const p = this.state.players.get(playerId);
    if (!t || !p) return;
    addMoral(this.state, MORAL_TASK_DONE);
    this.award(playerId, PTS_TASK_DONE);
    p.stats.tasksDone++;
    const what = type === 'harvest' ? `Entregar ${t.target} dashboard(s)` : type === 'clean' ? `Acertar ${t.target} na Mina`
      : type === 'lake' ? 'Arrancar uma previsão do Head de Dados' : 'Entregar um app';
    this.emit.toast(playerId, `✅ Tarefa individual concluída: ${what} (+${PTS_TASK_DONE} ⭐)`);
  }

  private award(playerId: string, delta: number): void {
    addPoints(this.state, playerId, delta, (p, max) => this.emit.toast(p.id, `🚀 Upgrade de plano! Agora você tem ${max} tokens`));
  }

  private readonly mishapHooks: MishapHooks = {
    mishap: (m) => this.emit.mishap(m),
    toast: (id, x) => this.emit.toast(id, x),
    points: (id, d) => this.award(id, d),
  };

  private readonly summonEmit: SummonEmit = {
    banner: (t, x) => this.emit.banner(t, x),
    toast: (id, x) => this.emit.toast(id, x),
    points: (id, d) => this.award(id, d),
  };

  lectureTap(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p && this.state.phase === 'day' && !this.state.paused) lectureTap(this.state, p.id, this.summonEmit);
  }

  negotiateTap(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p && this.state.phase === 'day' && !this.state.paused) negotiateTap(this.state, p.id);
  }

  /** Abre o balcão: com carta já paga (F5, queda), as 3 cartas voltam viradas. */
  shopOpen(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p?.pendingCard) this.emit.shopDeal(p.id);
  }

  shopBuy(socketId: string): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || !shopOpen(s)) { if (p) this.emit.toast(p.id, 'A Diretoria está em reunião'); return; }
    if (Math.hypot(p.x - MAP.shop.x, p.y - MAP.shop.y) > INTERACT_RADIUS) { this.emit.toast(p.id, 'Chegue mais perto do balcão'); return; }
    const r = buyCard(s, p.id, this.rng);
    if (r === 'noStars') this.emit.toast(p.id, `Faltam ⭐ para uma carta (${CARD_PRICE})`);
    else if (r === 'closed') this.emit.toast(p.id, 'A Diretoria está em reunião');
    else this.emit.shopDeal(p.id);
  }

  shopPick(socketId: string, slot: unknown): void {
    const p = this.bySocket(socketId);
    if (!p || typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot >= CARD_CHOICES) return;
    const card = pickCard(this.state, p.id, this.content.cards, (id, d) => this.award(id, d), (id, t) => this.emit.toast(id, t));
    if (card) this.emit.shopReveal(p.id, { slot, card });
  }

  alignTap(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p && this.state.phase === 'day' && !this.state.paused) alignTap(this.state, p.id);
  }

  join(socketId: string, p: JoinPayload): JoinOutcome {
    if (!isObj(p)) return { ok: false, error: 'codigo' };
    const r = joinPlayer(this.state, { code: p.code, name: p.name, avatar: p.avatar, token: p.token, socketId }, this.roomCode);
    if (r.ok) this.state.autoPaused = false;
    // F5 rápido: o socket antigo foi assumido antes do servidor ver a queda; limpeza, entrevista e corrida dele não têm mais tela.
    if (r.ok && r.replaced) { this.cancelCleaning(r.playerId); this.cancelInterviewing(r.playerId); this.leaveLab(r.playerId); leaveRelax(this.state, r.playerId, this.relaxEmit); }
    const me = r.ok ? this.state.players.get(r.playerId) : undefined;
    if (me && this.state.phase === 'daily' && !me.frozen) sit(this.state, me);
    if (me && (this.state.phase === 'daily' || this.state.phase === 'day')) dealTasks(this.state, me.id, this.rng);
    return r;
  }

  /** Limpeza interrompida: arquivo fica como estava, tokens voltam, estação libera. */
  private cancelCleaning(onlyPlayer?: string): void {
    const c = this.state.cleaning;
    if (!c || (onlyPlayer && c.playerId !== onlyPlayer)) return;
    const id = cancelClean(this.state);
    const p = id ? this.state.players.get(id) : undefined;
    if (!p) return;
    p.tokens = Math.min(p.tokensMax, p.tokens + TOKEN_ACTION_COST);
    this.emit.cleanResult(p.id, { ok: false, correct: '', cancelled: true });
  }

  /** Entrevista interrompida: tokens voltam e o painel fecha. */
  private cancelInterviewing(onlyPlayer?: string): void {
    for (const id of cancelInterviews(this.state, onlyPlayer)) {
      const p = this.state.players.get(id);
      if (!p) continue;
      p.tokens = Math.min(p.tokensMax, p.tokens + TOKENS_INTERVIEW);
      this.emit.interviewEnd(id, { won: false, cancelled: true, message: 'Entrevista interrompida' });
    }
  }

  private atTerminal(playerId: string): boolean {
    return this.state.lab.terminals.includes(playerId);
  }

  /** Sai do terminal (fecha a corrida com o revelado) e avisa o cliente. */
  private leaveLab(playerId: string): void {
    if (!this.atTerminal(playerId)) return;
    leaveTerminal(this.state, playerId);
    this.emit.labRaceEnd(playerId);
  }

  private labPlayer(socketId: string): ServerPlayer | undefined {
    const p = this.bySocket(socketId);
    return p && this.state.phase === 'day' && !this.state.paused ? p : undefined;
  }

  labBox(socketId: string): void {
    const p = this.labPlayer(socketId);
    if (!p) return;
    const r = labBox(this.state, p.id, this.rng);
    if (!r) return;
    if (r.box.kind === 'tokens') p.tokens = Math.min(p.tokensMax, p.tokens + r.box.n);
    if (r.box.kind === 'points') this.award(p.id, r.box.n);
    this.emit.labBoxResult(p.id, r.box);
    if (r.allRevealed) {
      this.award(p.id, LAB_ALL_REVEALED_PTS);
      this.emit.toast(p.id, `✨ Todas as frases reveladas! +${LAB_ALL_REVEALED_PTS} ⭐`);
      this.emit.labRaceEnd(p.id);
    }
  }

  labRaceEnd(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p) finishRace(this.state, p.id);
  }

  labAction(socketId: string, a: LabAction): void {
    const p = this.labPlayer(socketId);
    if (!p || !isObj(a)) return;
    if (a.type === 'send') {
      if (!canSend(this.state, p.id)) return;
      if (!canAct(p)) { this.emit.toast(p.id, LIMIT_TOAST); return; }
      spendTokens(p, LAB_SEND_COST);
    }
    const r = labAction(this.state, p.id, a, this.content.prompts.replies, this.rng);
    if (!r?.sent) return;
    if (r.sent.won) {
      const pts = LAB_PTS_BY_TRY[r.sent.sends - 1] ?? 0;
      this.award(p.id, pts);
      this.emit.toast(null, `🚀 ${p.name} entregou um app vibecodado!`);
      this.emit.toast(p.id, `Deploy feito! +${pts} ⭐`);
      this.taskStep(p.id, 'vibe');
    }
  }

  labLeave(socketId: string): void {
    const p = this.bySocket(socketId);
    if (p) this.leaveLab(p.id);
  }

  private interviewing(playerId: string): boolean {
    return this.state.interviews.has(playerId);
  }

  interviewResult(socketId: string, won: boolean): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    // Pausa não descarta o resultado: o prazo da entrevista já fica parado enquanto o jogo está pausado.
    if (!p) return;
    const r = s.phase === 'day' ? finishInterview(s, p.id, won === true, this.rng, this.content.npcs) : null;
    // Sem entrevista aberta (já cancelada, ex.: queda e reconexão): avisa para o cliente fechar o painel.
    if (!r) { this.emit.interviewEnd(p.id, { won: false, cancelled: true, message: 'Entrevista interrompida' }); return; }
    if (r.won) this.award(p.id, PTS_INTERVIEW);
    this.emit.interviewEnd(p.id, { won: r.won, message: r.message });
  }

  cleanAnswer(socketId: string, choice: number): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || s.phase !== 'day') return;
    const r = answerClean(s, p.id, choice, this.content.defects);
    if (!r) return;
    this.emit.cleanResult(p.id, r);
    if (r.ok) { this.award(p.id, PTS_CLEAN_OK); onClean(s); this.taskStep(p.id, 'clean'); }
  }

  disconnect(socketId: string): void {
    const leaving = this.bySocket(socketId);
    if (leaving) { this.cancelCleaning(leaving.id); this.cancelInterviewing(leaving.id); this.leaveLab(leaving.id); leaveRelax(this.state, leaving.id, this.relaxEmit); }
    disconnectPlayer(this.state, socketId);
    if (this.state.phase !== 'lobby' && connectedCount(this.state) === 0) this.state.autoPaused = true;
  }

  move(socketId: string, m: MovePayload): void {
    const p = this.bySocket(socketId);
    if (!p || !isObj(m) || p.frozen || p.locked || this.state.cleaning?.playerId === p.id || this.interviewing(p.id) || this.atTerminal(p.id) || this.state.phase === 'daily' || this.state.phase === 'ceremony') return;
    if (!Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    const x = clamp(m.x, TILE, (MAP_W - 1) * TILE);
    const y = clamp(m.y, TILE, (MAP_H - 1) * TILE);
    if (this.state.phase === 'day' && !walkCost(p, p.x, p.y, x, y)) return;
    const wasInRelax = isInside(MAP.relax.room, p.x, p.y);
    p.x = x;
    p.y = y;
    if (!wasInRelax && this.state.phase === 'day' && isInside(MAP.relax.room, x, y)) {
      const r = this.content.relax;
      this.emit.toast(p.id, relaxWorth(this.state) ? r.welcome : r.warnings[Math.floor(this.rng() * r.warnings.length)]);
    }
    if (DIRS.has(m.dir)) p.dir = m.dir;
    p.moving = !!m.moving;
  }

  start(socketId: string, rules?: SprintRules): void {
    const p = this.bySocket(socketId);
    if (!p || this.state.phase !== 'lobby') return;
    startSession(this.state, sanitizeRules(rules));
    claimHost(this.state, p.id);
    this.beginDay(this.state);
  }

  /** "Bora!" na Daily: quando todos os conectados clicam, o expediente começa. */
  dailyReady(socketId: string): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || s.phase !== 'daily') return;
    if (!s.dailyReady.includes(p.id)) s.dailyReady.push(p.id);
    this.checkDailyReady();
  }

  private checkDailyReady(): void {
    const s = this.state;
    if (s.phase !== 'daily' || s.paused || s.autoPaused) return;
    const on = [...s.players.values()].filter((p) => p.connected);
    if (on.length > 0 && on.every((p) => s.dailyReady.includes(p.id))) endDailyNow(s, this.hooks);
  }

  interact(socketId: string, i: InteractPayload): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || !isObj(i) || s.phase !== 'day' || s.paused || s.cleaning?.playerId === p.id || this.interviewing(p.id) || this.atTerminal(p.id)) return;
    if (i.kind !== 'plot' && i.kind !== 'block' && i.kind !== 'station' && i.kind !== 'npc' && i.kind !== 'terminal') return;
    if (i.kind !== 'station' && !Number.isInteger(i.id)) return;
    if (i.kind === 'terminal') {
      // convocado (a caminho ou na sala) não abre: seria expulso no tick seguinte e perderia os tokens.
      if (s.summon?.calledIds.includes(p.id)) return;
      const r = openTerminal(s, p.id, i.id, this.content.prompts, this.rng, canAct(p));
      if (r.kind === 'noTokens') { this.emit.toast(p.id, LIMIT_TOAST); return; }
      if (r.kind === 'fail') { if (r.message) this.emit.toast(p.id, r.message); return; }
      if (r.kind === 'race') {
        spendTokens(p, LAB_RACE_COST);
        this.emit.labRaceStart(p.id, { timeMs: r.timeMs });
      }
      return;
    }
    if (i.kind === 'npc') {
      const r = startInterview(s, p.id, i.id, this.rng, this.content.npcs);
      if (r.kind !== 'start') { if (r.message) this.emit.toast(p.id, r.message); return; }
      if (!canAct(p)) { cancelInterviews(s, p.id); this.emit.toast(p.id, LIMIT_TOAST); return; }
      spendTokens(p, TOKENS_INTERVIEW);
      const phrases = [...this.content.interview].sort(() => this.rng() - 0.5).slice(0, PHRASES_PER_INTERVIEW);
      this.emit.interviewStart(p.id, { npcName: r.npcName, timeMs: INTERVIEW_TIME_MS, goal: INTERVIEW_GOAL, phrases });
      return;
    }
    if (!canAct(p)) { this.emit.toast(p.id, LIMIT_TOAST); return; }
    if (i.kind === 'block') {
      const r = mineBlock(s, p.id, i.id, this.rng, this.content.files, this.content.defects);
      this.emit.toast(p.id, r.message);
      if (r.ok) { spendTokens(p, TOKEN_ACTION_COST); this.award(p.id, PTS_MINE); }
      return;
    }
    if (i.kind === 'station') {
      const r = startClean(s, p.id, this.rng, this.content.defects);
      if (!r.ok) { this.emit.toast(p.id, r.message); return; }
      spendTokens(p, TOKEN_ACTION_COST);
      this.emit.cleanCase(p.id, r.case);
      return;
    }
    const expect = typeof i.expect === 'string' ? i.expect : undefined;
    const r = interactPlot(s, p.id, i.id, this.rng, this.content.dashboards, expect);
    if (r.harvested) { onHarvest(s); this.taskStep(p.id, 'harvest'); }
    this.emit.toast(p.id, r.message);
    if (!r.ok) return;
    spendTokens(p, TOKEN_ACTION_COST);
    if (r.action === 'harvest') {
      this.award(p.id, PTS_HARVEST + speedBonus(r.growMs ?? Infinity));
      if (r.boost === 'clean') { this.award(p.id, PTS_BOOST_HARVEST); onCleanHarvest(s); }
      if (r.boost === 'dubious') {
        addMoral(s, MORAL_DUBIOUS_HARVEST);
        this.emit.toast(null, '📉 Um dashboard com número errado foi parar na diretoria');
      }
    } else if (r.action === 'water') {
      if (r.applied === 'dubious') { this.award(p.id, PTS_DUBIOUS_WATER); p.stats.dubiousUsed++; }
      if (r.waterOther) this.award(p.id, PTS_WATER_OTHER);
    }
    else if (r.action === 'clear') this.award(p.id, PTS_CLEAR);
  }

  /** Convocado que ainda não chegou à sala. */
  /** Data lake em obras: pergunta ao Head de Dados (custa tokens, tem intervalo e conta para a tarefa 'lake'). */
  lakeAsk(socketId: string): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || !p.connected || p.frozen || s.cleaning?.playerId === p.id || this.interviewing(p.id) || this.atTerminal(p.id) || this.pendingSummon(p.id)) return;
    const r = lakeAsk(s, p, this.content.lake, this.rng, { canAct: canAct(p) });
    if (!r.ok) {
      if (r.why === 'busy') this.emit.toast(p.id, this.content.lake.busy);
      else if (r.why === 'closed') this.emit.toast(p.id, this.content.lake.closed);
      else if (r.why === 'tired') this.emit.toast(p.id, LIMIT_TOAST);
      return;
    }
    spendTokens(p, LAKE_ASK_COST);
    this.emit.lakeSay(p.id, { question: r.question, answer: r.answer });
    this.taskStep(p.id, 'lake');
  }

  private pendingSummon(playerId: string): boolean {
    const sm = this.state.summon;
    return !!sm && sm.phase === 'calling' && sm.calledIds.includes(playerId) && !sm.arrivedIds.includes(playerId);
  }

  passPostits(socketId: string): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || s.phase !== 'day' || s.paused || s.cleaning?.playerId === p.id || this.interviewing(p.id) || this.pendingSummon(p.id)) return;
    const r = passPostits(s, p.id);
    const to = r.toId ? s.players.get(r.toId) : undefined;
    if (!r.ok || !to) { if (r.message) this.emit.toast(p.id, r.message); return; }
    this.emit.toast(p.id, `📝 Você passou ${r.count} post-it(s) para ${to.name}`);
    this.emit.toast(to.id, `📝 ${p.name} te passou ${r.count} post-it(s)`);
  }

  boardAction(socketId: string, a: BoardAction): void {
    const p = this.bySocket(socketId);
    const s = this.state;
    if (!p || s.phase !== 'day' || s.paused || s.cleaning?.playerId === p.id || this.interviewing(p.id)) return;
    const r = boardAction(s, p.id, a, this.rng);
    if (!r.ok) { if (r.message) this.emit.toast(p.id, r.message); return; }
    if (r.discard === 'fake') { this.award(p.id, PTS_DISCARD_FAKE); this.emit.toast(p.id, '👻 Etapa fantasma descartada!'); }
    else if (r.discard === 'real') this.emit.toast(p.id, '😬 Essa era de verdade, voltou para alguém');
    const v = r.validation;
    if (!v) return;
    if (!v.mapped) { this.emit.toast(null, `🗂️ Fluxo validado: ${v.correct} de 5 certas`); return; }
    for (const [id, n] of Object.entries(v.credits)) this.award(id, PTS_PROCESS_PER_POSTIT * n);
    if (hasMission(s, 'process')) onProcessMapped(s);
    else addMoral(s, MORAL_PROCESS_DONE);
    this.emit.banner('🗂️ Processo mapeado!', PROCESS_HEADLINE);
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
    else if (action === 'toggle-surprises') s.mishap.enabled = !s.mishap.enabled;
    else if (action === 'reset') { this.cancelCleaning(); this.cancelInterviewing(); resetToLobby(s); this.postgameDay = -1; }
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
      tickMissions(s, dtMs, this.rng, this.missionEmit);
      tickSummons(s, dtMs, this.content.events, this.content.alignment, this.rng, this.summonEmit);
      if (s.cleaning && s.summon?.calledIds.includes(s.cleaning.playerId)) this.cancelCleaning();
      for (const id of s.summon?.calledIds ?? []) if (s.interviews.has(id)) this.cancelInterviewing(id);
      for (const id of s.summon?.calledIds ?? []) this.leaveLab(id);
      for (const id of s.summon?.calledIds ?? []) leaveRelax(s, id, this.relaxEmit);
      tickMishap(s, dtMs, this.content.mishaps, this.rng, this.mishapHooks);
      for (const id of tickLab(s, dtMs)) this.emit.labRaceEnd(id);
      const timedOut = tickMine(s, dtMs, this.content.defects);
      if (timedOut) this.emit.cleanResult(timedOut.playerId, timedOut.result);
      tickProcess(s, dtMs, this.rng);
      for (const id of tickInterviews(s, dtMs)) this.emit.interviewEnd(id, { won: false, message: INTERVIEW_LOST });
    }
    else if (s.mishap.active.length) clearMishaps(s, false);
    if (s.phase === 'lobby' || s.phase === 'day') tickRelax(s, dtMs, this.rng, this.relaxEmit);
    else if (relaxBusy(s)) cancelAllRelax(s);
    this.checkDailyReady();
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
        hand: handOf(s, p.id),
        hints: hintsOf(s, p.id),
        lab: labPublic(s, p.id),
        tasks: (s.tasks.get(p.id) ?? []).map((t) => ({ ...t })),
      })),
      plots: s.plots.map((pl) => ({ ...pl })),
      missions: s.missions.map((m) => ({ ...m })),
      entregas: s.entregas,
      moral: s.moral,
      summon: sm
        ? {
            kind: sm.kind, phase: sm.phase, calledIds: [...sm.calledIds], arrivedIds: [...sm.arrivedIds],
            align: sm.align ? { heldMs: sm.align.heldMs, pieces: sm.align.pieces.map((x) => ({ ...x })) } : null,
            remainingMs: Math.max(0, sm.remainingMs), title: sm.title, teamTaps: sm.teamTaps,
            tapsPerCut: sm.tapsPerCut, taps: { ...sm.taps },
            negotiation: sm.negotiation ? { ...sm.negotiation } : null,
            text: sm.phase === 'calling'
              ? sm.callText
              : sm.texts[Math.floor(sm.lectureElapsedMs / 5000) % sm.texts.length] ?? '',
          }
        : null,
      blocks: s.blocks.map((b) => ({ id: b.id, x: b.x, y: b.y, ready: b.respawnMs <= 0 })),
      station: { busyBy: s.cleaning?.playerId ?? null },
      topSpenderId: topSpender(s.players.values()),
      relax: relaxPublic(s),
      process: processPublic(s, this.content.npcs),
      daily: s.daily && s.phase === 'daily' ? { ...s.daily } : null,
      rules: { ...s.rules, groupAreas: [...s.rules.groupAreas] },
      dailyRemainingMs: s.phase === 'daily' ? Math.max(0, s.dailyRemainingMs) : 0,
      dailyReady: [...s.dailyReady],
      ceremony: s.ceremony,
      labTerminals: [...s.lab.terminals],
      surprises: s.mishap.enabled,
    };
  }
}
