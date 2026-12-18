import { MISHAP_MIN_GAP_MS, MISHAP_RETRY_MS, type MishapAnim } from '../shared/constants';
import type { MishapTemplate } from './content';
import { inRelax } from './relax';
import { emptyMishap, type ServerPlayer, type ServerState } from './state';

export { emptyMishap };
export type { MishapState } from './state';

export interface MishapHooks {
  mishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }): void;
  toast(playerId: string | null, text: string): void;
  points(playerId: string, pts: number): void;
}

/** Intervalo médio: o dia dividido em (N + 1) partes, para as N surpresas caírem espalhadas. */
const avgGapMs = (s: ServerState) => (s.rules.dayMinutes * 60_000) / (s.rules.surprises + 1);
const span = (s: ServerState, lo: number, hi: number, rng: () => number) => Math.max(MISHAP_MIN_GAP_MS, avgGapMs(s) * (lo + rng() * (hi - lo)));

/** Começo do dia: zera o contador e arma o primeiro disparo (0,5 a 1,0 da média). Não mexe no botão ligado/desligado. */
export function armMishaps(s: ServerState, rng: () => number): void {
  s.mishap.firedToday = 0;
  s.mishap.nextMs = span(s, 0.5, 1, rng);
}

/** Pode ser sorteada: expediente rodando e nada mais segurando a pessoa. */
export function isEligible(s: ServerState, p: ServerPlayer): boolean {
  if (s.phase !== 'day' || s.paused || s.autoPaused) return false;
  if (!p.connected || p.frozen) return false;
  if (s.cleaning?.playerId === p.id || s.interviews.has(p.id) || s.lab.terminals.includes(p.id)) return false;
  if (inRelax(s, p.id)) return false;
  if (s.summon?.calledIds.includes(p.id)) return false;
  return !s.mishap.active.some((a) => a.id === p.id);
}

/**
 * Só solta se a convocação já sentou a pessoa (fase depois de "calling", ou ela já chegou): enquanto a chamada corre
 * ela precisa poder andar até a sala. Jogos da sala não entram aqui: o holdFlags da sala recongela, a cada tick, quem está em partida.
 */
function releaseSafe(s: ServerState, id: string): void {
  const p = s.players.get(id);
  if (!p) return;
  const sm = s.summon;
  if (sm?.calledIds.includes(id) && (sm.phase !== 'calling' || sm.arrivedIds.includes(id))) return;
  p.frozen = false;
}

/** Esvazia as surpresas em andamento. `release`: solta quem estava preso (fora do expediente quem solta é a Daily/o dia). */
export function clearMishaps(s: ServerState, release: boolean): void {
  if (release) for (const a of s.mishap.active) releaseSafe(s, a.id);
  s.mishap.active = [];
}

function applyEffect(s: ServerState, p: ServerPlayer, t: MishapTemplate, hooks: MishapHooks): void {
  const e = t.effect;
  if (!e) return;
  const parts: string[] = [];
  if (e.tokens) {
    // Negativo nunca leva abaixo de 1 token (nem piora quem já está abaixo); positivo respeita o máximo. Não trava ninguém.
    p.tokens = e.tokens < 0 ? Math.max(Math.min(p.tokens, 1), p.tokens + e.tokens) : Math.min(p.tokensMax, p.tokens + e.tokens);
    parts.push(`${e.tokens > 0 ? '+' : ''}${e.tokens} 🪙`);
  }
  if (e.points) { hooks.points(p.id, e.points); parts.push(`+${e.points} ⭐`); }
  if (parts.length) hooks.toast(p.id, `${t.emoji} ${parts.join(' e ')}`);
}

export function tickMishap(s: ServerState, dtMs: number, templates: MishapTemplate[], rng: () => number, hooks: MishapHooks): void {
  if (s.phase !== 'day' || s.paused || s.autoPaused) return;
  const m = s.mishap;
  for (const a of m.active) a.leftMs -= dtMs;
  const done = m.active.filter((a) => a.leftMs <= 0);
  if (done.length) {
    m.active = m.active.filter((a) => a.leftMs > 0);
    for (const a of done) releaseSafe(s, a.id);
  }
  if (!m.enabled || templates.length === 0 || m.firedToday >= s.rules.surprises) return;
  m.nextMs -= dtMs;
  if (m.nextMs > 0) return;

  let pool = [...s.players.values()].filter((p) => isEligible(s, p));
  if (pool.length === 0) { m.nextMs = MISHAP_RETRY_MS; return; }
  const fresh = pool.filter((p) => p.id !== m.lastPlayer);
  if (fresh.length) pool = fresh;
  const p = pool[Math.floor(rng() * pool.length)];

  let kinds = templates;
  const other = kinds.filter((t) => t.id !== m.lastKind);
  if (other.length) kinds = other;
  const total = kinds.reduce((n, t) => n + t.weight, 0);
  let r = rng() * total;
  let t = kinds[kinds.length - 1];
  for (const k of kinds) { r -= k.weight; if (r < 0) { t = k; break; } }

  m.lastPlayer = p.id; m.lastKind = t.id;
  m.nextMs = span(s, 0.7, 1.3, rng);
  m.firedToday++;
  p.frozen = true; p.moving = false;
  m.active.push({ id: p.id, leftMs: t.ms });
  hooks.mishap({ playerId: p.id, anim: t.anim, emoji: t.emoji, ms: t.ms });
  hooks.toast(null, t.texts[Math.floor(rng() * t.texts.length)].split('{nome}').join(p.name));
  applyEffect(s, p, t, hooks);
}
