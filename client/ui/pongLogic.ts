// Lógica pura da tela do ping-pong (testável sem DOM).
import { PONG_MIN_MS, PONG_PADDLE_HALF, PONG_PADDLE_SPEED, PONG_SPEEDUP } from '../../shared/constants';
import { arriveY, bounceDy, reaches } from '../../shared/pong';

/** Move a raquete (dir −1 sobe, +1 desce) e limita para ela não sair da quadra. */
export function paddleStep(y: number, dir: -1 | 0 | 1, dtMs: number): number {
  const ny = y + dir * PONG_PADDLE_SPEED * (dtMs / 1000);
  return Math.max(PONG_PADDLE_HALF, Math.min(1 - PONG_PADDLE_HALF, ny));
}

/** A bola cruzou a chegada neste frame? */
export const shouldHit = (prevElapsed: number, elapsed: number, durMs: number): boolean => prevElapsed < durMs && elapsed >= durMs;

const DIGITS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
/** Segmentos acesos do dígito (a topo, b direita-cima, c direita-baixo, d base, e esquerda-baixo, f esquerda-cima, g meio). */
export const digitSegments = (d: number): string => DIGITS[Math.max(0, Math.min(9, Math.floor(d)))];

// ---------- linha do tempo da bola (o que cada tela desenha) ----------

export interface FlightShape { from: 0 | 1; durMs: number; y0: number; dy: number }
type SnapFlight = FlightShape & { elapsedMs: number };

const SMOOTH_SNAP_MS = 40;   // erro maior que isso corrige de vez; menor, aos poucos (sem tremer)
const COMPRESS_MAX_MS = 400; // bola nova que chega atrasada: até isso, começa da raquete e alcança a hora certa
const LATE_HIT_MS = 150;     // raquete que chega até 150 ms depois ainda rebate (o servidor aceita bem mais)
const HOLD_MS = 300;         // quem lançou vê a bola parar na raquete do outro enquanto a resposta chega
const PRED_TTL_MS = 1200;

const keyOf = (f: FlightShape) => `${f.from}|${f.y0}|${f.dy}|${f.durMs}`;
const shape = (f: FlightShape): FlightShape => ({ from: f.from, durMs: f.durMs, y0: f.y0, dy: f.dy });

/**
 * Converte os snapshots (10/s, com atraso variável) numa bola lisa.
 * Quem rebate vê a volta na hora (previsão igual à conta do servidor); quem recebe uma bola atrasada a vê sair da raquete e alcançar a hora certa.
 */
export class BallTimeline {
  private cur: FlightShape | null = null;
  private key = '';
  private localStart = 0;
  private firstSeen = 0;
  private compress = false;
  private paused = false;
  private pausedElapsed = 0;
  private hitKey = '';
  private pred: { flight: FlightShape; localStart: number; at: number } | null = null;

  onSnapshot(f: SnapFlight | null, snapAt: number, paused: boolean): void {
    this.paused = paused;
    if (!f) { this.cur = null; this.key = ''; this.pred = null; return; }
    this.pausedElapsed = f.elapsedMs;
    const k = keyOf(f);
    const cand = snapAt - f.elapsedMs;
    if (this.pred && keyOf(this.pred.flight) === k) {
      this.cur = shape(f); this.key = k; this.localStart = this.pred.localStart; this.compress = false; this.pred = null;
      return;
    }
    if (k !== this.key) {
      this.cur = shape(f); this.key = k; this.localStart = cand; this.firstSeen = snapAt;
      this.compress = f.elapsedMs > 30 && f.elapsedMs <= COMPRESS_MAX_MS && f.elapsedMs < f.durMs;
      return;
    }
    if (paused || Math.abs(cand - this.localStart) > SMOOTH_SNAP_MS) this.localStart = cand;
    else this.localStart += (cand - this.localStart) * 0.1;
  }

  private elapsed(now: number): number {
    const f = this.cur!;
    const real = now - this.localStart;
    if (!this.compress || real >= f.durMs) return real;
    const e0 = this.firstSeen - this.localStart;
    return Math.max(0, (now - this.firstSeen) * f.durMs / (f.durMs - e0));
  }

  /** O que desenhar agora: a trajetória e quanto dela já passou (com a bola parada na raquete do outro enquanto ele responde). */
  view(now: number, mySide: 0 | 1): { flight: FlightShape; elapsed: number } | null {
    if (this.pred && now - this.pred.at > PRED_TTL_MS) this.pred = null;
    let flight: FlightShape, el: number;
    if (this.pred) { flight = this.pred.flight; el = now - this.pred.localStart; }
    else if (this.cur) { flight = this.cur; el = this.paused ? this.pausedElapsed : this.elapsed(now); }
    else return null;
    if (flight.from === mySide && el > flight.durMs && el - flight.durMs < HOLD_MS) el = flight.durMs;
    return { flight, elapsed: el };
  }

  /** Sou quem recebe e a bola está na minha raquete? Se sim, já prevê a volta e devolve true (uma vez por bola). */
  hit(mySide: 0 | 1, myY: number, now: number): boolean {
    const f = this.cur;
    if (!f || this.pred || this.paused || f.from === mySide || this.hitKey === this.key) return false;
    const el = this.elapsed(now);
    if (el < f.durMs || el > f.durMs + LATE_HIT_MS) return false;
    const ay = arriveY(f);
    if (!reaches(myY, ay)) return false;
    this.hitKey = this.key;
    this.pred = {
      flight: { from: mySide, y0: ay, dy: bounceDy(myY, ay), durMs: Math.max(PONG_MIN_MS, Math.round(f.durMs * PONG_SPEEDUP)) },
      localStart: now - (el - f.durMs), at: now,
    };
    return true;
  }
}
