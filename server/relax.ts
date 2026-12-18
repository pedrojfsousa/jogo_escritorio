// Sala de Descompressão: filas e partidas do Ping-pong da copa e da Reestruturação (regras puras, sem rede).
import {
  CHAIRS_GRAB_MS, CHAIRS_MAX, CHAIRS_MIN, CHAIRS_MUSIC_MAX_MS, CHAIRS_MUSIC_MIN_MS, INTERACT_RADIUS, MORAL_CHAIRS, MORAL_PONG,
  MORAL_PONG_RALLY, PONG_EARLY_MS, PONG_FIRST_MS, PONG_LATE_MS, PONG_LONG_RALLY, PONG_MIN_MS, PONG_POINTS, PONG_SERVE_DY, PONG_SERVE_MS,
  PONG_SPEEDUP, POTATO_MAX, POTATO_MIN, POTATO_MIN_MS, POTATO_MAX_MS, POTATO_FLY_MS, MORAL_POTATO, ARCADE_GRACE_MS, ARCADE_MIN_MS, ARCADE_MS, ARCADE_TARGET, MORAL_ARCADE, RELAX_MORAL_CAP_PER_DAY, RELAX_QUEUE_RADIUS,
} from '../shared/constants';
import { MAP, isInside } from '../shared/map';
import type { PotatoPublic, RelaxGame, RelaxPublic } from '../shared/types';
import { addMoral } from './missions';
import { arriveY, bounceDy, reaches } from '../shared/pong';
import { arcadeMaxScore } from '../shared/arcade';
import type { ChairsMatch, PongMatch, PotatoMatch, ServerPlayer, ServerState } from './state';

export interface RelaxEmit {
  toast(playerId: string | null, text: string): void;
  banner(title: string, text: string): void;
  /** Fala sorteada do RH (Reestruturação). Opcional: sem ela, uma fala padrão. */
  rh?(): string;
  /** Fala sorteada para quem assume a demanda na batata quente. Opcional. */
  potato?(): string;
  /** Fala sorteada do ping-pong. Opcional. */
  pong?(): string;
}

export type JoinResult = 'ok' | 'closed' | 'far' | 'busy' | 'locked' | 'full';

const SPOT: Record<RelaxGame, { x: number; y: number }> = { pong: MAP.relax.pong, chairs: MAP.relax.radio, arcade: MAP.relax.arcade, potato: MAP.relax.potato };
const MAX: Record<RelaxGame, number> = { pong: 2, chairs: CHAIRS_MAX, arcade: 1, potato: POTATO_MAX };
const dist = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
const nameOf = (s: ServerState, id: string) => s.players.get(id)?.name ?? '?';

export function relaxOpen(s: ServerState): boolean {
  return (s.phase === 'lobby' || s.phase === 'day') && !s.paused;
}

/** Pós-jogo: expediente com todas as demandas em grupo do dia concluídas. */
export function relaxWorth(s: ServerState): boolean {
  return s.phase === 'day' && s.missions.length > 0 && s.missions.every((m) => m.status === 'done');
}

/** Solta o jogador da sala. Não mexe no andar de graça que uma convocação deu. */
function release(s: ServerState, id: string): void {
  const p = s.players.get(id);
  if (!p) return;
  p.frozen = false;
  if (!s.summon?.calledIds.includes(id)) p.freeWalk = false;
}

const activeChairs = (m: ChairsMatch) => m.players.filter((id) => !m.out.includes(id));

function busy(s: ServerState, id: string): boolean {
  const r = s.relax;
  return r.pong.queue.includes(id) || r.chairs.queue.includes(id) || r.potato.queue.includes(id) || r.arcade.player === id
    || !!r.pong.match?.players.includes(id) || (!!r.chairs.match && activeChairs(r.chairs.match).includes(id))
    || !!r.potato.match?.players.includes(id);
}

/** A pessoa está em fila ou partida da Sala de Descompressão? */
export const inRelax = busy;

/** Moral da sala, respeitando o limite do dia. */
function award(s: ServerState, amount: number): number {
  const delta = Math.min(amount, RELAX_MORAL_CAP_PER_DAY - s.relax.moralToday);
  if (delta <= 0) return 0;
  addMoral(s, delta);
  s.relax.moralToday += delta;
  return delta;
}

export function joinQueue(s: ServerState, playerId: string, game: RelaxGame, rng: () => number = Math.random): JoinResult {
  const p = s.players.get(playerId);
  if (!p || !p.connected || !relaxOpen(s) || !(typeof game === 'string' && game in SPOT)) return 'closed';
  if (p.frozen) return 'busy'; // parado por surpresa, convocação ou outro jogo: não entra na fila
  if (dist(p, SPOT[game]) > RELAX_QUEUE_RADIUS) return 'far';
  if (game === 'arcade') {
    if (busy(s, playerId) || s.relax.arcade.player) return 'busy';
    startArcade(s, p);
    return 'ok';
  }
  if (busy(s, playerId) || s.relax[game].match) return 'busy';
  if (game === 'chairs' && p.locked) return 'locked';
  const q = s.relax[game].queue;
  if (q.length >= MAX[game]) return 'full';
  q.push(playerId);
  if (game === 'pong' && q.length === 2) startPong(s);
  if (game === 'potato' && q.length === POTATO_MAX) startPotato(s, rng);
  return 'ok';
}

function startPong(s: ServerState): void {
  const ids = s.relax.pong.queue.splice(0, 2) as [string, string];
  ids.forEach((id, i) => {
    const p = s.players.get(id)!;
    const side = MAP.relax.pongSides[i];
    Object.assign(p, { x: side.x, y: side.y, frozen: true, moving: false, dir: i === 0 ? 'right' : 'left' });
  });
  s.relax.pong.match = {
    players: ids, score: [0, 0], rally: 0, bestRally: 0, flight: null, paddles: [0.5, 0.5],
    serveAtMs: s.relax.clockMs + PONG_SERVE_MS, nextServe: 0, worth: relaxWorth(s),
  };
}

const musicMs = (rng: () => number) => CHAIRS_MUSIC_MIN_MS + Math.floor(rng() * (CHAIRS_MUSIC_MAX_MS - CHAIRS_MUSIC_MIN_MS + 1));

export function startChairs(s: ServerState, playerId: string, rng: () => number): boolean {
  const c = s.relax.chairs;
  if (!relaxOpen(s) || c.match || !c.queue.includes(playerId) || c.queue.length < CHAIRS_MIN) return false;
  const players = c.queue.splice(0);
  for (const id of players) { const p = s.players.get(id); if (p) p.freeWalk = true; }
  const n = players.length - 1;
  c.match = {
    players, out: [], phase: 'music', phaseEndMs: s.relax.clockMs + musicMs(rng), chairs: n,
    seated: Array<string | null>(n).fill(null), round: 1, worth: relaxWorth(s),
  };
  return true;
}

/** "Começar" da fila em que a pessoa está (Reestruturação ou Batata quente). */
export function startQueued(s: ServerState, playerId: string, rng: () => number): boolean {
  if (s.relax.chairs.queue.includes(playerId)) return startChairs(s, playerId, rng);
  const q = s.relax.potato.queue;
  if (!relaxOpen(s) || s.relax.potato.match || !q.includes(playerId) || q.length < POTATO_MIN) return false;
  startPotato(s, rng);
  return true;
}

// ---------- batata quente ----------

function startPotato(s: ServerState, rng: () => number): void {
  const players = s.relax.potato.queue.splice(0);
  for (const id of players) { const p = s.players.get(id); if (p) Object.assign(p, { frozen: true, moving: false }); }
  const now = s.relax.clockMs;
  s.relax.potato.match = {
    players, holder: players[Math.min(players.length - 1, Math.floor(rng() * players.length))], flying: null, lastFrom: null,
    startMs: now, boomMs: now + POTATO_MIN_MS + Math.floor(rng() * (POTATO_MAX_MS - POTATO_MIN_MS + 1)), worth: relaxWorth(s),
  };
}

function endPotato(s: ServerState, emit: RelaxEmit, loser: string | null): void {
  const m = s.relax.potato.match!;
  s.relax.potato.match = null;
  m.players.forEach((id) => release(s, id));
  if (!loser) {
    for (const id of m.players) emit.toast(id, '🔥 A batata esfriou: gente de menos.');
    return;
  }
  const line = emit.potato?.() ?? 'Quem pegou, resolve.';
  const moral = m.worth ? award(s, MORAL_POTATO) : 0;
  const text = `🔥 ${nameOf(s, loser)} assumiu a demanda. "${line}"${moral > 0 ? ` · +${moral} de Moral para o time` : ''}`;
  for (const id of [...m.players, ...(m.players.includes(loser) ? [] : [loser])]) emit.toast(id, text);
}

/** Quem está com o chamado passa: 'next' (direita; se for o remetente, esquerda), 'left' ou 'right'. */
export function potatoPass(s: ServerState, playerId: string, dir: unknown, emit: RelaxEmit): boolean {
  const m = s.relax.potato.match;
  if (!m || !relaxOpen(s) || m.flying || m.holder !== playerId || (dir !== 'next' && dir !== 'left' && dir !== 'right')) return false;
  const n = m.players.length;
  const i = m.players.indexOf(playerId);
  const right = m.players[(i + 1) % n], left = m.players[(i - 1 + n) % n];
  const guard = n > 2 ? m.lastFrom : null; // com 2, devolver é o único jeito
  let to: string;
  if (dir === 'next') to = right === guard ? left : right;
  else {
    to = dir === 'right' ? right : left;
    if (to === guard) { emit.toast(playerId, '🔥 Devolver pro remetente não vale.'); return false; }
  }
  m.holder = null;
  m.flying = { from: playerId, to, landMs: s.relax.clockMs + POTATO_FLY_MS };
  return true;
}

function tickPotato(s: ServerState, emit: RelaxEmit): void {
  const m = s.relax.potato.match;
  if (!m) return;
  const now = s.relax.clockMs;
  if (now >= m.boomMs) { endPotato(s, emit, m.holder ?? m.flying?.to ?? null); return; }
  if (m.flying && now >= m.flying.landMs) {
    m.holder = m.flying.to;
    m.lastFrom = m.flying.from;
    m.flying = null;
  }
}

/** Tira alguém da roda; o chamado que estava com ele (ou voando para ele) vai para o próximo. */
function leavePotato(s: ServerState, m: PotatoMatch, playerId: string, emit: RelaxEmit): void {
  const i = m.players.indexOf(playerId);
  const next = m.players[(i + 1) % m.players.length];
  m.players.splice(i, 1);
  release(s, playerId);
  if (m.players.length < 2) { endPotato(s, emit, null); return; }
  if (m.holder === playerId || m.flying?.to === playerId) { m.holder = next; m.flying = null; m.lastFrom = null; }
  if (m.lastFrom === playerId) m.lastFrom = null;
}

// ---------- fliperama ----------

function startArcade(s: ServerState, p: ServerPlayer): void {
  Object.assign(s.relax.arcade, { player: p.id, startedMs: s.relax.clockMs, worth: relaxWorth(s) });
  Object.assign(p, { frozen: true, moving: false });
}

const ARCADE_VOID = '🕹️ Partida não contou: o fliperama perdeu a conta (a aba ficou parada?).';

function stopArcade(s: ServerState): void {
  const id = s.relax.arcade.player;
  s.relax.arcade.player = null;
  if (id) release(s, id);
}

/** Fim da partida do fliperama: o navegador manda os pontos; o servidor confere tempo e teto. */
export function arcadeEnd(s: ServerState, playerId: string, score: unknown, emit: RelaxEmit): boolean {
  const a = s.relax.arcade;
  if (!a.player || a.player !== playerId) return false;
  const elapsed = s.relax.clockMs - a.startedMs;
  const ok = typeof score === 'number' && Number.isInteger(score) && score >= 0
    && elapsed >= ARCADE_MIN_MS && elapsed <= ARCADE_MS + ARCADE_GRACE_MS && score <= arcadeMaxScore(elapsed);
  stopArcade(s);
  if (!ok) { emit.toast(playerId, ARCADE_VOID); return false; }
  const pts = score as number;
  const best = !a.record || pts > a.record.score;
  if (best) a.record = { name: nameOf(s, playerId), score: pts };
  const moral = a.worth && pts >= ARCADE_TARGET ? award(s, MORAL_ARCADE) : 0;
  emit.toast(playerId, `🕹️ Fim de jogo: ${pts} e-mails apagados${best ? ' · recorde do dia!' : ''}${moral > 0 ? ` · +${moral} de Moral para o time` : ''}`);
  return true;
}

function tickArcade(s: ServerState, emit: RelaxEmit): void {
  const a = s.relax.arcade;
  if (!a.player) return;
  const id = a.player;
  if (!s.players.get(id)?.connected) { stopArcade(s); return; }
  if (s.relax.clockMs - a.startedMs > ARCADE_MS + ARCADE_GRACE_MS) { stopArcade(s); emit.toast(id, ARCADE_VOID); }
}

// ---------- ping-pong ----------

function endPong(s: ServerState, emit: RelaxEmit, completed: boolean): void {
  const m = s.relax.pong.match!;
  s.relax.pong.match = null;
  m.players.forEach((id) => release(s, id));
  if (!completed) return;
  const [a, b] = m.players;
  const text = `🏓 Fim de jogo: ${nameOf(s, a)} ${m.score[0]} × ${m.score[1]} ${nameOf(s, b)}`;
  const moral = m.worth ? award(s, MORAL_PONG + (m.bestRally >= PONG_LONG_RALLY ? MORAL_PONG_RALLY : 0)) : 0;
  for (const id of m.players) emit.toast(id, moral > 0 ? `${text} · +${moral} de Moral para o time` : text);
}

function point(s: ServerState, m: PongMatch, scorer: 0 | 1, emit: RelaxEmit): void {
  m.score[scorer]++;
  m.rally = 0;
  m.flight = null;
  m.nextServe = scorer === 0 ? 1 : 0; // quem perdeu o ponto saca
  m.serveAtMs = s.relax.clockMs + PONG_SERVE_MS;
  if (m.score[scorer] >= PONG_POINTS) endPong(s, emit, true);
}

const unit = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null);

/** O navegador de quem recebe avisa que a bola encostou na raquete dele (true = rebatida aceita). Avisos fora da janela ou que não alcançam a bola são ignorados (o tick dá o ponto). */
export function pongHit(s: ServerState, playerId: string, paddleY: unknown, emit: RelaxEmit): boolean {
  const m = s.relax.pong.match;
  const f = m?.flight;
  if (!m || !f || !relaxOpen(s)) return false;
  if (typeof paddleY !== 'number' || !Number.isFinite(paddleY) || paddleY < 0 || paddleY > 1) return false;
  const side = m.players.indexOf(playerId);
  if (side !== 1 - f.from) return false; // só o recebedor rebate
  const t = s.relax.clockMs;
  const arrive = f.startMs + f.durMs;
  if (t < arrive - PONG_EARLY_MS || t > arrive + PONG_LATE_MS) return false;
  const y = arriveY(f);
  if (!reaches(paddleY, y)) return false;
  m.rally++;
  m.bestRally = Math.max(m.bestRally, m.rally);
  m.paddles[side] = paddleY;
  // parte da chegada (não da hora do aviso): as duas telas continuam a bola sem salto
  m.flight = { from: side as 0 | 1, startMs: arrive, durMs: Math.max(PONG_MIN_MS, Math.round(f.durMs * PONG_SPEEDUP)), y0: y, dy: bounceDy(paddleY, y) };
  if (emit.pong && m.rally % 4 === 0) { const line = emit.pong(); for (const id of m.players) emit.toast(id, `🏓 "${line}"`); }
  return true;
}

/** Posição da raquete (só para a outra tela desenhar). */
export function pongPaddle(s: ServerState, playerId: string, y: unknown): void {
  const m = s.relax.pong.match;
  const side = m ? m.players.indexOf(playerId) : -1;
  const v = unit(y);
  if (m && side >= 0 && v !== null) m.paddles[side] = v;
}

function tickPong(s: ServerState, rng: () => number, emit: RelaxEmit): void {
  const m = s.relax.pong.match;
  if (!m) return;
  if (m.players.some((id) => !s.players.get(id)?.connected)) { endPong(s, emit, false); return; }
  const now = s.relax.clockMs;
  if (!m.flight) {
    if (now >= m.serveAtMs) {
      m.flight = { from: m.nextServe, startMs: now, durMs: PONG_FIRST_MS, y0: 0.5, dy: (rng() * 2 - 1) * PONG_SERVE_DY };
    }
    return;
  }
  if (now > m.flight.startMs + m.flight.durMs + PONG_LATE_MS) point(s, m, m.flight.from, emit);
}

// ---------- Reestruturação ----------

function eliminate(s: ServerState, m: ChairsMatch, id: string): void {
  if (!m.out.includes(id)) m.out.push(id);
  const i = m.seated.indexOf(id);
  if (i >= 0) m.seated[i] = null;
  release(s, id);
}

function endChairs(s: ServerState, emit: RelaxEmit, completed: boolean): void {
  const m = s.relax.chairs.match!;
  s.relax.chairs.match = null;
  const alive = activeChairs(m);
  alive.forEach((id) => release(s, id));
  if (!completed) {
    for (const id of alive) emit.toast(id, '🪑 A Reestruturação foi cancelada: gente de menos para demitir.');
    return;
  }
  const text = alive.length === 1
    ? `🏆 ${nameOf(s, alive[0])} sobreviveu à reestruturação.`
    : '📦 Todos desligados. A empresa agora é só a Diretoria.';
  const moral = m.worth && alive.length === 1 ? award(s, MORAL_CHAIRS) : 0; // todos de pé não rende Moral
  for (const id of m.players) emit.toast(id, moral > 0 ? `${text} · +${moral} de Moral para o time` : text);
}

/** Ajusta as cadeiras a quem sobrou (sempre uma a menos) ou encerra se não dá mais para jogar.
 *  Quem estava sentado numa cadeira que some vai para uma que ficou livre; sem cadeira, fica de pé (mas continua na partida). */
function afterLeave(s: ServerState, m: ChairsMatch, rng: () => number, emit: RelaxEmit): void {
  const alive = activeChairs(m);
  if (alive.length < 2) { endChairs(s, emit, false); return; }
  const n = Math.min(m.chairs, alive.length - 1);
  const moved = m.seated.slice(n).filter((id): id is string => !!id);
  m.seated = m.seated.slice(0, n);
  m.chairs = n;
  for (const id of moved) {
    const p = s.players.get(id);
    const i = m.seated.indexOf(null);
    if (i < 0) { if (p) p.frozen = false; continue; }
    m.seated[i] = id;
    const ch = MAP.relax.chairs[i];
    if (p) Object.assign(p, { x: ch.x, y: ch.y, frozen: true, moving: false });
  }
  if (m.phase === 'grab' && m.seated.every(Boolean)) closeRound(s, m, rng, emit);
}

function closeRound(s: ServerState, m: ChairsMatch, rng: () => number, emit: RelaxEmit): void {
  const rh = emit.rh?.() ?? 'Não é pessoal, é planilha.';
  for (const id of activeChairs(m)) {
    if (m.seated.includes(id)) continue;
    eliminate(s, m, id);
    emit.toast(id, `📦 Você foi desligado(a) da Reestruturação. "${rh}"`);
  }
  for (const id of m.seated) if (id) { const p = s.players.get(id); if (p) p.frozen = false; }
  const alive = activeChairs(m);
  if (alive.length <= 1) { endChairs(s, emit, true); return; }
  m.round++;
  m.chairs = alive.length - 1;
  m.seated = Array<string | null>(m.chairs).fill(null);
  m.phase = 'music';
  m.phaseEndMs = s.relax.clockMs + musicMs(rng);
}

function chairsTap(s: ServerState, m: ChairsMatch, p: ServerPlayer, rng: () => number, emit: RelaxEmit): void {
  if (m.phase !== 'grab' || m.seated.includes(p.id) || !activeChairs(m).includes(p.id)) return;
  let best = -1;
  let bestD = INTERACT_RADIUS;
  for (let i = 0; i < m.chairs; i++) {
    if (m.seated[i]) continue;
    const d = dist(p, MAP.relax.chairs[i]);
    if (d <= bestD) { bestD = d; best = i; }
  }
  if (best < 0) return;
  m.seated[best] = p.id;
  const ch = MAP.relax.chairs[best];
  Object.assign(p, { x: ch.x, y: ch.y, frozen: true, moving: false, dir: 'down' });
  if (m.seated.every(Boolean)) closeRound(s, m, rng, emit);
}

function tickChairs(s: ServerState, rng: () => number, emit: RelaxEmit): void {
  const m = s.relax.chairs.match;
  if (!m) return;
  for (const id of activeChairs(m)) {
    const p = s.players.get(id);
    if (!p || !p.connected || !isInside(MAP.relax.room, p.x, p.y)) {
      eliminate(s, m, id);
      if (p?.connected) emit.toast(id, '🚪 Saiu da sala, saiu da Reestruturação.');
    }
  }
  const alive = activeChairs(m);
  if (alive.length < 2 || m.chairs >= alive.length) {
    afterLeave(s, m, rng, emit);
    if (!s.relax.chairs.match) return;
  }
  const now = s.relax.clockMs;
  if (m.phase === 'music' && now >= m.phaseEndMs) {
    m.phase = 'grab';
    m.phaseEndMs = now + CHAIRS_GRAB_MS;
    for (const id of activeChairs(m)) emit.toast(id, '🪑 A música parou! SENTA! (E numa cadeira)');
  } else if (m.phase === 'grab' && now >= m.phaseEndMs) {
    closeRound(s, m, rng, emit);
  }
}

// ---------- API ----------

export function relaxTap(s: ServerState, playerId: string, emit: RelaxEmit, rng: () => number = Math.random): void {
  const p = s.players.get(playerId);
  if (!p || !relaxOpen(s)) return;
  const pm = s.relax.pong.match;
  if (pm?.players.includes(playerId)) return; // o ping-pong não usa E
  const cm = s.relax.chairs.match;
  if (cm) chairsTap(s, cm, p, rng, emit);
}

export function leaveRelax(s: ServerState, playerId: string, emit: RelaxEmit, rng: () => number = Math.random): void {
  const r = s.relax;
  r.pong.queue = r.pong.queue.filter((id) => id !== playerId);
  r.chairs.queue = r.chairs.queue.filter((id) => id !== playerId);
  const pm = r.pong.match;
  if (pm?.players.includes(playerId)) {
    endPong(s, emit, false);
    for (const id of pm.players) if (id !== playerId) emit.toast(id, '🏓 Seu parceiro saiu. Partida encerrada.');
  }
  const cm = r.chairs.match;
  if (cm && activeChairs(cm).includes(playerId)) {
    eliminate(s, cm, playerId);
    afterLeave(s, cm, rng, emit);
  }
  if (r.arcade.player === playerId) stopArcade(s);
  r.potato.queue = r.potato.queue.filter((id) => id !== playerId);
  if (r.potato.match?.players.includes(playerId)) leavePotato(s, r.potato.match, playerId, emit);
}

export function tickRelax(s: ServerState, dtMs: number, rng: () => number, emit: RelaxEmit): void {
  if (!relaxOpen(s)) return;
  s.relax.clockMs += dtMs;
  for (const game of ['pong', 'chairs', 'potato'] as const) {
    s.relax[game].queue = s.relax[game].queue.filter((id) => {
      const p = s.players.get(id);
      return !!p && p.connected && dist(p, SPOT[game]) <= RELAX_QUEUE_RADIUS;
    });
  }
  tickPong(s, rng, emit);
  tickChairs(s, rng, emit);
  tickArcade(s, emit);
  tickPotato(s, emit);
  holdFlags(s);
}

/** Enquanto a partida roda, frozen/freeWalk de quem joga são da sala (o fim de uma convocação não os apaga). */
function holdFlags(s: ServerState): void {
  for (const id of s.relax.pong.match?.players ?? []) { const p = s.players.get(id); if (p) p.frozen = true; }
  for (const id of s.relax.potato.match?.players ?? []) { const p = s.players.get(id); if (p) p.frozen = true; }
  const ap = s.relax.arcade.player && s.players.get(s.relax.arcade.player);
  if (ap) ap.frozen = true;
  const m = s.relax.chairs.match;
  if (!m) return;
  for (const id of activeChairs(m)) {
    const p = s.players.get(id);
    if (!p) continue;
    p.freeWalk = true;
    if (m.phase === 'grab' && m.seated.includes(id)) p.frozen = true;
  }
}

/** Encerra filas e partidas sem efeito (Daily, cerimônia, reset). */
export function cancelAllRelax(s: ServerState): void {
  const r = s.relax;
  for (const id of r.pong.match?.players ?? []) release(s, id);
  if (r.chairs.match) for (const id of activeChairs(r.chairs.match)) release(s, id);
  r.pong = { queue: [], match: null };
  r.chairs = { queue: [], match: null };
  stopArcade(s);
  for (const id of r.potato.match?.players ?? []) release(s, id);
  r.potato = { queue: [], match: null };
}

export const relaxBusy = (s: ServerState): boolean =>
  !!(s.relax.pong.queue.length || s.relax.pong.match || s.relax.chairs.queue.length || s.relax.chairs.match || s.relax.arcade.player || s.relax.potato.queue.length || s.relax.potato.match);

function potatoPublic(s: ServerState): PotatoPublic | null {
  const m = s.relax.potato.match;
  if (!m) return null;
  const now = s.relax.clockMs;
  const left = (m.boomMs - now) / Math.max(1, m.boomMs - m.startMs);
  return {
    players: [...m.players], holder: m.holder, lastFrom: m.lastFrom, worth: m.worth,
    flying: m.flying && { from: m.flying.from, to: m.flying.to, progress: Math.min(1, Math.max(0, 1 - (m.flying.landMs - now) / POTATO_FLY_MS)) },
    spark: left > 0.5 ? 0 : left > 0.2 ? 1 : 2,
  };
}

export function relaxPublic(s: ServerState): RelaxPublic {
  const r = s.relax;
  const pm = r.pong.match;
  const cm = r.chairs.match;
  return {
    worth: relaxWorth(s),
    moralLeft: Math.max(0, RELAX_MORAL_CAP_PER_DAY - r.moralToday),
    pong: {
      queue: [...r.pong.queue],
      match: pm && {
        players: [...pm.players] as [string, string], score: [...pm.score] as [number, number], rally: pm.rally, worth: pm.worth,
        flight: pm.flight && { from: pm.flight.from, elapsedMs: r.clockMs - pm.flight.startMs, durMs: pm.flight.durMs, y0: pm.flight.y0, dy: pm.flight.dy },
        paddles: [...pm.paddles] as [number, number],
      },
    },
    chairs: {
      queue: [...r.chairs.queue],
      match: cm && {
        players: [...cm.players], out: [...cm.out], phase: cm.phase, chairs: cm.chairs, seated: [...cm.seated], round: cm.round, worth: cm.worth,
      },
    },
    arcade: {
      player: r.arcade.player, elapsedMs: r.arcade.player ? r.clockMs - r.arcade.startedMs : 0, worth: r.arcade.worth,
      record: r.arcade.record && { ...r.arcade.record },
    },
    potato: { queue: [...r.potato.queue], match: potatoPublic(s) },
  };
}
