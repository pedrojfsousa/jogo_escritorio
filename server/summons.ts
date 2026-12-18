import {
  ALIGN_CENTER_MAX, ALIGN_CENTER_MIN, ALIGN_FALL_PER_S, ALIGN_GAP_MIN, ALIGN_HOLD_MS, ALIGN_MARGIN, ALIGN_SHOW_MS, ALIGN_START_Y,
  ALIGN_TAP_LIFT, ALIGN_TIME_MS, MORAL_ALIGN, MORAL_ALIGN_FAIL, PTS_ALIGN, MORAL_LECTURE_LATE, MORAL_LECTURE_ON_TIME,
  LECTURE_CUT_MS, LECTURE_MAX_TAPS_PER_S, LECTURE_MIN_MS, LECTURE_MS, LECTURE_TAPS_PER_CUT, LECTURE_TAPS_PER_POINT,
  PTS_SUMMON_ARRIVE, PTS_SUMMON_FIRST, PTS_SUMMON_LATE, SUMMON_ALL_CHANCE, SUMMON_CALL_MS, SUMMON_MIN_GAP_MIN,
  SUMMON_WINDOW_MIN, TILE, TOKEN_TAP_COST, MUDANCINHA_EXTRA, NEGOTIATE_MS, NEGOTIATE_STUBBORN_CHANCE, NEGOTIATE_TAPS_FULL, NEGOTIATE_TAPS_HALF, PTS_CHANGE_ARRIVE,
} from '../shared/constants';
import { MAP, isInside, type Rect } from '../shared/map';
import type { Mission, SummonKind } from '../shared/types';
import { minuteOfDay } from './clock';
import type { AlignmentTexts, EventTemplate } from './content';
import { addMoral, failAlign, hasMission, onAligned, vibeCap } from './missions';
import type { PlannedSummon, ServerPlayer, ServerState } from './state';
import { spendTokens } from './tokens';

export interface SummonEmit {
  banner(title: string, text: string): void;
  toast(playerId: string | null, text: string): void;
  points(playerId: string, delta: number): void;
}

const between = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

const pickOf = <T>(arr: T[], rng: () => number): T => arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

/** Plano do dia: 1 ou 2 palestras do Diretor e 1 Reunião de Alinhamento longe delas. */
export function planSummons(s: ServerState, rng: () => number): void {
  const [ini, fim] = SUMMON_WINDOW_MIN;
  let lectures: number[];
  if (rng() < 0.5) lectures = [between(rng, ini, fim)];
  else {
    const a = between(rng, ini, fim - SUMMON_MIN_GAP_MIN);
    lectures = [a, between(rng, a + SUMMON_MIN_GAP_MIN, fim)];
  }
  // Com palestras a ≥ 120 min uma da outra, sempre sobra um minuto a ≥ 60 min de todas.
  const free: number[] = [];
  for (let m = ini; m <= fim; m++) if (lectures.every((l) => Math.abs(m - l) >= ALIGN_GAP_MIN)) free.push(m);
  const plan: PlannedSummon[] = lectures.map((minute) => ({ minute, kind: 'lecture' }));
  if (free.length > 0) plan.push({ minute: pickOf(free, rng), kind: 'alignment' });
  s.summonPlan = plan.sort((x, y) => x.minute - y.minute);
}

/** Sala usada pela convocação: a mudancinha é na Diretoria; o resto na sala de reunião. */
const roomOf = (kind: SummonKind): Rect => (kind === 'change' ? MAP.directorRoom : MAP.meetingRoom);

/** Lugares distintos dentro de uma sala. */
function seat(i: number, r: Rect = MAP.meetingRoom): { x: number; y: number } {
  const cols = Math.floor(r.w / TILE) - 1;
  return { x: r.x + TILE * (1 + (i % cols)), y: r.y + TILE * (1 + Math.floor(i / cols) % 3) };
}

/** Senta na primeira cadeira livre (quem já está sentado mantém a sua). */
export function sit(s: ServerState, p: ServerPlayer, room: Rect = MAP.meetingRoom): void {
  const taken = [...s.players.values()].filter((o) => o !== p && o.frozen).map((o) => `${o.x},${o.y}`);
  let i = 0;
  while (taken.includes(`${seat(i, room).x},${seat(i, room).y}`)) i++;
  Object.assign(p, seat(i, room), { frozen: true, freeWalk: false, moving: false, dir: 'up' });
}

/** Daily: todos os conectados sentados na sala de reunião. */
export function seatAll(s: ServerState): void {
  for (const p of s.players.values()) p.frozen = false;
  for (const p of s.players.values()) if (p.connected) sit(s, p);
}

/** Reunião terminou sem alinhar. */
function alignFailed(s: ServerState): void {
  if (hasMission(s, 'align')) failAlign(s);
  else addMoral(s, MORAL_ALIGN_FAIL);
}

function startAlignment(s: ServerState, texts: AlignmentTexts, rng: () => number, emit: SummonEmit): void {
  const called = [...s.players.values()].filter((p) => p.connected);
  if (called.length === 0) return;
  const callText = pickOf(texts.callTexts, rng) ?? '';
  for (const p of called) Object.assign(p, { freeWalk: true, locked: false });
  s.summon = {
    kind: 'alignment', phase: 'calling', calledIds: called.map((p) => p.id), arrivedIds: [], onTimeIds: [],
    remainingMs: SUMMON_CALL_MS, title: '🤝 Reunião de Alinhamento', teamTaps: 0, tapsPerCut: LECTURE_TAPS_PER_CUT, taps: {},
    callText, texts: [], lectureElapsedMs: 0, align: null,
  };
  emit.banner('🔔 Reunião de Alinhamento! Todo mundo na sala', callText);
}

function startSummon(s: ServerState, templates: EventTemplate[], rng: () => number, emit: SummonEmit): void {
  const candidates = [...s.players.values()].filter((p) => p.connected);
  if (candidates.length === 0) return;
  let called = candidates;
  if (candidates.length > 1 && rng() >= SUMMON_ALL_CHANCE) {
    const k = rng() < 0.5 ? 2 : 3;
    if (k < candidates.length) {
      const pool = [...candidates];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      called = pool.slice(0, k);
    }
  }
  const t = templates[Math.floor(rng() * templates.length)];
  // Começa numa fala sorteada: a palestra só tem tempo para algumas, assim todas aparecem ao longo da semana.
  const k = Math.floor(rng() * t.texts.length);
  const texts = [...t.texts.slice(k), ...t.texts.slice(0, k)];
  const callText = t.callTexts[Math.floor(rng() * t.callTexts.length)] ?? '';
  for (const p of called) Object.assign(p, { freeWalk: true, locked: false });
  s.summon = {
    kind: 'lecture', align: null, onTimeIds: [],
    phase: 'calling', calledIds: called.map((p) => p.id), arrivedIds: [], remainingMs: SUMMON_CALL_MS,
    title: t.title, teamTaps: 0, tapsPerCut: LECTURE_TAPS_PER_CUT, taps: {}, callText, texts, lectureElapsedMs: 0,
  };
  emit.banner(`📣 O Diretor convocou: ${called.map((p) => p.name).join(', ')}`, callText);
}

export function tickSummons(
  s: ServerState, dtMs: number, templates: EventTemplate[], alignment: AlignmentTexts, rng: () => number, emit: SummonEmit,
): void {
  const sm = s.summon;
  if (!sm) {
    if (s.summonPlan.length > 0 && s.summonPlan[0].minute <= minuteOfDay(s)) {
      const next = s.summonPlan.shift()!;
      if (next.kind === 'alignment') startAlignment(s, alignment, rng, emit);
      else startSummon(s, templates, rng, emit);
    }
    return;
  }
  if (sm.kind === 'change') { tickChange(s, dtMs, rng, emit); return; }
  const called = sm.calledIds.map((id) => s.players.get(id)).filter((p): p is ServerPlayer => !!p);
  if (sm.phase === 'calling') {
    for (const p of called) {
      if (!p.connected || sm.arrivedIds.includes(p.id)) continue;
      // "O Diretor não quer saber se seu plano acabou": quem zerou no caminho continua andando de graça.
      Object.assign(p, { locked: false, freeWalk: true });
      if (!isInside(MAP.meetingRoom, p.x, p.y)) continue;
      const first = sm.arrivedIds.length === 0;
      sm.arrivedIds.push(p.id);
      sm.onTimeIds.push(p.id);
      sit(s, p);
      emit.points(p.id, PTS_SUMMON_ARRIVE + (first ? PTS_SUMMON_FIRST : 0));
      if (first) p.stats.summonsFirst++;
    }
    sm.remainingMs -= dtMs;
    const pending = called.filter((p) => p.connected && !sm.arrivedIds.includes(p.id));
    if (pending.length > 0 && sm.remainingMs > 0) return;
    for (const p of pending) {
      emit.points(p.id, PTS_SUMMON_LATE);
      p.stats.summonsLate++;
      sit(s, p);
      sm.arrivedIds.push(p.id);
      emit.toast(p.id, `⏰ Atrasado(a) para a reunião: ${PTS_SUMMON_LATE} ⭐`);
    }
    if (sm.kind === 'alignment') { beginAlign(s, rng); return; }
    addMoral(s, pending.length === 0 ? MORAL_LECTURE_ON_TIME : MORAL_LECTURE_LATE * pending.length);
    Object.assign(sm, { phase: 'lecture', remainingMs: LECTURE_MS, lectureElapsedMs: 0 });
    return;
  }
  if (sm.kind === 'alignment') { tickAlign(s, dtMs, alignment, rng, emit); return; }
  sm.lectureElapsedMs += dtMs;
  sm.remainingMs -= dtMs;
  if (sm.remainingMs > 0) return;
  const summary = called
    .filter((p) => (sm.taps[p.id] ?? 0) > 0)
    .map((p) => `${p.name} ${Math.floor(sm.taps[p.id] / LECTURE_TAPS_PER_POINT)}⭐`)
    .join(' · ');
  cancelSummon(s);
  emit.banner('🎤 Palestra encerrada', summary || 'Ninguém prestou atenção. Como sempre.');
}

/** Mudancinha: o time é chamado à Diretoria; negociar (E) enche o medidor; o resultado muda a meta da demanda. */
export function startChange(s: ServerState, mission: Mission, text: string, emit: SummonEmit): void {
  const called = [...s.players.values()].filter((p) => p.connected);
  const extra = mission.type === 'vibe' ? Math.min(vibeCap(s), mission.target + 1) - mission.target : MUDANCINHA_EXTRA;
  for (const p of called) Object.assign(p, { freeWalk: true, locked: false });
  s.summon = {
    kind: 'change', phase: 'calling', calledIds: called.map((p) => p.id), arrivedIds: [], onTimeIds: [],
    remainingMs: SUMMON_CALL_MS, title: '🔁 Só uma mudancinha…', teamTaps: 0, tapsPerCut: LECTURE_TAPS_PER_CUT, taps: {},
    callText: text, texts: [text], lectureElapsedMs: 0, align: null,
    negotiation: { missionId: mission.id, missionTitle: mission.title, extra, meter: 0, full: 0, half: 0 },
  };
  emit.banner('🔁 Só uma mudancinha… Todo mundo na Diretoria!', `${text} (+${extra} em "${mission.title}")`);
}

function tickChange(s: ServerState, dtMs: number, rng: () => number, emit: SummonEmit): void {
  const sm = s.summon!;
  const neg = sm.negotiation!;
  const target = s.missions.find((x) => x.id === neg.missionId);
  if (!target || target.status !== 'active') {
    // O prazo da demanda venceu durante a chamada/negociação: não há mais o que negociar.
    if (target) target.negotiating = false;
    cancelSummon(s);
    emit.banner('🔁 Só uma mudancinha…', `Prazo vencido: "${neg.missionTitle}" já foi encerrada. Reunião cancelada.`);
    return;
  }
  if (sm.phase === 'calling') {
    const called = sm.calledIds.map((id) => s.players.get(id)).filter((p): p is ServerPlayer => !!p);
    for (const p of called) {
      if (!p.connected || sm.arrivedIds.includes(p.id)) continue;
      Object.assign(p, { locked: false, freeWalk: true });
      if (!isInside(MAP.directorRoom, p.x, p.y)) continue;
      sm.arrivedIds.push(p.id);
      sm.onTimeIds.push(p.id);
      sit(s, p, MAP.directorRoom);
      emit.points(p.id, PTS_CHANGE_ARRIVE);
    }
    sm.remainingMs -= dtMs;
    const pending = called.filter((p) => p.connected && !sm.arrivedIds.includes(p.id));
    if (pending.length > 0 && sm.remainingMs > 0) return;
    // Quem não foi não é punido: volta ao trabalho e fica fora da negociação.
    for (const p of pending) Object.assign(p, { freeWalk: false });
    sm.calledIds = [...sm.arrivedIds];
    if (sm.arrivedIds.length === 0) { resolveChange(s, rng, emit); return; }
    neg.full = NEGOTIATE_TAPS_FULL * sm.arrivedIds.length;
    neg.half = NEGOTIATE_TAPS_HALF * sm.arrivedIds.length;
    Object.assign(sm, { phase: 'negotiate', remainingMs: NEGOTIATE_MS });
    return;
  }
  sm.remainingMs -= dtMs;
  const alive = sm.arrivedIds.some((id) => s.players.get(id)?.connected);
  if (neg.meter >= neg.full || sm.remainingMs <= 0 || !alive) resolveChange(s, rng, emit);
}

/** Aplica o resultado na demanda (só se ainda estiver ativa) e encerra a convocação. */
export function resolveChange(s: ServerState, rng: () => number, emit: SummonEmit): void {
  const sm = s.summon!;
  const neg = sm.negotiation!;
  const nobody = sm.arrivedIds.length === 0;
  const wouldYield = !nobody && neg.meter >= neg.half;
  // O Diretor pode ser irredutível: o sorteio só acontece quando a negociação teria adiantado.
  const stubborn = wouldYield && rng() < NEGOTIATE_STUBBORN_CHANCE;
  const applied = stubborn || !wouldYield ? neg.extra : neg.meter >= neg.full ? 0 : Math.floor(neg.extra / 2);
  const m = s.missions.find((x) => x.id === neg.missionId);
  if (m) {
    m.negotiating = false;
    if (m.status === 'active') {
      m.mudancinha = true;
      // Laboratório: se alguém caiu, o teto (1 app por pessoa) pode ter baixado desde o início.
      m.target = m.type === 'vibe' ? Math.min(m.target + applied, Math.max(m.target, vibeCap(s))) : m.target + applied;
    }
  }
  cancelSummon(s);
  const name = neg.missionTitle;
  if (stubborn) emit.banner('🧱 O Diretor não cedeu', `Irredutível: "${name}" cresce +${applied}. Ele agradece o esforço e o café.`);
  else if (nobody) emit.banner('🔁 Só uma mudancinha…', `Ninguém foi negociar. O escopo de "${name}" cresceu sozinho (+${applied}).`);
  else if (applied === 0) emit.banner('🤝 Escopo negociado!', `A mudança foi cancelada: "${name}" fica como estava.`);
  else if (applied < neg.extra) emit.banner('🤝 Escopo reduzido', `Negociaram o possível: "${name}" cresce só +${applied}.`);
  else emit.banner('😬 Negociação fracassada', `O cliente não cedeu: "${name}" cresce +${applied}.`);
}

/** Toque em E na negociação: enche o medidor do time e gasta 1 token (zerou: trava até recarregar). */
export function negotiateTap(s: ServerState, playerId: string): void {
  const sm = s.summon;
  const p = s.players.get(playerId);
  if (sm?.kind !== 'change' || sm.phase !== 'negotiate' || !sm.negotiation || !p || !p.connected || !sm.arrivedIds.includes(p.id)) return;
  p.tapTimes = p.tapTimes.filter((t) => t > s.activeMs - 1000 && t <= s.activeMs);
  if (p.tapTimes.length >= LECTURE_MAX_TAPS_PER_S) return;
  if (p.locked || !spendTokens(p, TOKEN_TAP_COST)) return;
  p.tapTimes.push(s.activeMs);
  sm.negotiation.meter++;
}

export function lectureTap(s: ServerState, playerId: string, emit: SummonEmit): void {
  const sm = s.summon;
  const p = s.players.get(playerId);
  if (!sm || sm.phase !== 'lecture' || !p || !p.connected || p.locked || !sm.arrivedIds.includes(p.id)) return;
  p.tapTimes = p.tapTimes.filter((t) => t > s.activeMs - 1000 && t <= s.activeMs);
  if (p.tapTimes.length >= LECTURE_MAX_TAPS_PER_S) return;
  p.tapTimes.push(s.activeMs);
  if (!spendTokens(p, TOKEN_TAP_COST)) return;
  sm.taps[p.id] = (sm.taps[p.id] ?? 0) + 1;
  p.stats.lectureTaps++;
  if (sm.taps[p.id] % LECTURE_TAPS_PER_POINT === 0) emit.points(p.id, 1);
  sm.teamTaps++;
  if (sm.teamTaps % LECTURE_TAPS_PER_CUT === 0) {
    sm.remainingMs = Math.max(0, Math.max(sm.remainingMs - LECTURE_CUT_MS, LECTURE_MIN_MS - sm.lectureElapsedMs));
  }
}

function beginAlign(s: ServerState, rng: () => number): void {
  const sm = s.summon!;
  const ids = sm.onTimeIds.filter((id) => s.players.get(id)?.connected);
  if (ids.length === 0) { if (hasMission(s, 'align')) failAlign(s); cancelSummon(s); return; }
  sm.phase = 'align';
  sm.remainingMs = ALIGN_TIME_MS;
  sm.align = {
    heldMs: 0,
    pieces: ids.map((playerId) => ({
      playerId, y: ALIGN_START_Y, center: ALIGN_CENTER_MIN + rng() * (ALIGN_CENTER_MAX - ALIGN_CENTER_MIN),
    })),
  };
}

function tickAlign(s: ServerState, dtMs: number, texts: AlignmentTexts, rng: () => number, emit: SummonEmit): void {
  const sm = s.summon!;
  const al = sm.align;
  sm.remainingMs -= dtMs;
  if (sm.phase === 'aligned') {
    if (sm.remainingMs <= 0) cancelSummon(s);
    return;
  }
  if (!al) { cancelSummon(s); return; }
  al.pieces = al.pieces.filter((x) => s.players.get(x.playerId)?.connected);
  for (const x of al.pieces) x.y = Math.max(0, x.y - (ALIGN_FALL_PER_S * dtMs) / 1000);
  if (al.pieces.length > 0 && al.pieces.every((x) => Math.abs(x.y - x.center) <= ALIGN_MARGIN)) al.heldMs += dtMs;
  if (al.heldMs >= ALIGN_HOLD_MS) {
    for (const x of al.pieces) {
      s.players.get(x.playerId)!.stats.alignments++;
      emit.points(x.playerId, PTS_ALIGN);
    }
    if (hasMission(s, 'align')) onAligned(s);
    else { addMoral(s, MORAL_ALIGN); s.entregas++; }
    sm.phase = 'aligned';
    sm.remainingMs = ALIGN_SHOW_MS;
    emit.banner('🤝 Alinhados!', pickOf(texts.doneTexts, rng) ?? '');
    return;
  }
  if (sm.remainingMs <= 0 || al.pieces.length === 0) {
    alignFailed(s);
    cancelSummon(s);
    emit.banner('🤝 Reunião de Alinhamento', 'Reunião terminou sem alinhamento. Nova reunião marcada.');
  }
}

/** Toque em E no alinhamento: sobe a própria peça. Não gasta tokens. */
export function alignTap(s: ServerState, playerId: string): void {
  const sm = s.summon;
  const p = s.players.get(playerId);
  const piece = sm?.phase === 'align' ? sm.align?.pieces.find((x) => x.playerId === playerId) : undefined;
  if (!piece || !p || !p.connected) return;
  p.tapTimes = p.tapTimes.filter((t) => t > s.activeMs - 1000 && t <= s.activeMs);
  if (p.tapTimes.length >= LECTURE_MAX_TAPS_PER_S) return;
  p.tapTimes.push(s.activeMs);
  piece.y = Math.min(1, piece.y + ALIGN_TAP_LIFT);
}

/** Ajusta quem (re)entra no jogo ao estado da convocação. */
export function onRejoin(s: ServerState, p: ServerPlayer): void {
  const sm = s.summon;
  if (!sm || !sm.calledIds.includes(p.id)) {
    Object.assign(p, { frozen: false, freeWalk: false });
    return;
  }
  if (sm.phase !== 'calling' || sm.arrivedIds.includes(p.id)) {
    p.frozen = false; // não contar o próprio lugar ao escolher assento
    sit(s, p, roomOf(sm.kind));
    if (!sm.arrivedIds.includes(p.id)) sm.arrivedIds.push(p.id);
    return;
  }
  Object.assign(p, { freeWalk: true, frozen: false, locked: false });
}

export function cancelSummon(s: ServerState): void {
  s.summon = null;
  for (const p of s.players.values()) Object.assign(p, { frozen: false, freeWalk: false });
}
