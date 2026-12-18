// Fliperama "Zerar a caixa de entrada": regras da partida (roda no navegador, testável sem DOM).
// Coordenadas normalizadas: x 0..1 (esquerda→direita), y 0 (topo) → 1 (chão).
import { arcadeGapMs } from '../../shared/arcade';
import { ARCADE_INBOX_MAX, ARCADE_MS, ARCADE_RE_EVERY, ARCADE_RE_VALUE } from '../../shared/constants';

export const BIN_Y = 0.9;
export const BIN_HALF = 0.07;
export const MAIL_HALF = 0.03;
const STEP_MS = 16;

export interface Mail { x: number; y: number; re: boolean; x0: number; phase: number }
export interface ArcadeRun {
  elapsedMs: number; score: number; inbox: number; mails: Mail[]; over: boolean;
  /** e-mails comuns apagados (o Re: Re: Fwd: chega a cada ARCADE_RE_EVERY) */
  normals: number;
  /** Re: Re: Fwd: apagados */
  res: number;
  spawned: number; nextSpawnAt: number; rng: () => number;
}

export function createArcade(rng: () => number): ArcadeRun {
  return { elapsedMs: 0, score: 0, inbox: 0, mails: [], over: false, normals: 0, res: 0, spawned: 0, nextSpawnAt: arcadeGapMs(0), rng };
}

/** Velocidade de queda (telas por segundo): começa calma e acelera com o tempo. */
const fallSpeed = (elapsedMs: number) => 0.32 + 0.011 * (elapsedMs / 1000);

const column = (rng: () => number) => 0.06 + rng() * 0.88;

export function stepArcade(run: ArcadeRun, dtMs: number, binX: number): void {
  // passos curtos: um e-mail rápido não atravessa a lixeira num quadro lento
  for (let left = dtMs; left > 0 && !run.over; left -= STEP_MS) step(run, Math.min(STEP_MS, left), binX);
}

function step(run: ArcadeRun, dt: number, binX: number): void {
  run.elapsedMs += dt;
  while (run.elapsedMs >= run.nextSpawnAt) {
    const x = column(run.rng);
    run.mails.push({ x, x0: x, y: 0, re: false, phase: 0 });
    run.spawned++;
    run.nextSpawnAt += arcadeGapMs(run.spawned);
  }
  const v = fallSpeed(run.elapsedMs) * (dt / 1000);
  const keep: Mail[] = [];
  for (const m of run.mails) {
    const prevY = m.y;
    m.y += m.re ? v * 0.8 : v;
    if (m.re) { m.phase += dt / 260; m.x = Math.max(0.04, Math.min(0.96, m.x0 + 0.12 * Math.sin(m.phase))); }
    if (prevY < BIN_Y && m.y >= BIN_Y && Math.abs(m.x - binX) <= BIN_HALF + MAIL_HALF) {
      if (m.re) { run.score += ARCADE_RE_VALUE; run.res++; }
      else {
        run.score += 1;
        run.normals++;
        if (run.normals % ARCADE_RE_EVERY === 0) { const x = column(run.rng); run.mails.push({ x, x0: x, y: 0, re: true, phase: 0 }); }
      }
      continue;
    }
    if (m.y >= 1) { run.inbox += m.re ? ARCADE_RE_VALUE : 1; continue; }
    keep.push(m);
  }
  run.mails = keep;
  if (run.inbox >= ARCADE_INBOX_MAX || run.elapsedMs >= ARCADE_MS) run.over = true;
}

/** A partida acaba quando a simulação acaba ou quando o relógio do servidor chega ao fim
 *  (aba parada ou máquina lenta atrasam a simulação; o servidor não espera). */
export function arcadeShouldEnd(run: ArcadeRun, serverElapsedMs: number): boolean {
  return run.over || serverElapsedMs >= ARCADE_MS;
}
