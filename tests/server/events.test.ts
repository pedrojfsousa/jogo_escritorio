import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createInitialState, type ServerPlayer, type ServerState } from '../../server/state';
import { joinPlayer } from '../../server/room';
import { startSession } from '../../server/clock';
import { planDayEvent, tickEvents } from '../../server/events';
import type { EventTemplate } from '../../server/content';
import { DAY_REAL_MS, EVENT_FREEZE_MS, EVENT_WINDOW_MIN } from '../../shared/constants';
import { MAP, isInside } from '../../shared/map';

const templates: EventTemplate[] = [{ kind: 'email-meeting', title: 'Reunião', texts: ['bla'] }];
let s: ServerState;
let banner: ReturnType<typeof vi.fn<(title: string, text: string) => void>>;

function players(n: number): ServerPlayer[] {
  return Array.from({ length: n }, (_, i) => {
    const r = joinPlayer(s, { code: 'v', name: `P${i}`, avatar: 0, socketId: `P${i}` }, 'v');
    if (!r.ok) throw new Error();
    return s.players.get(r.playerId)!;
  });
}

beforeEach(() => { s = createInitialState(); startSession(s); banner = vi.fn<(title: string, text: string) => void>(); });

describe('evento reunião-email', () => {
  it('planDayEvent sorteia dentro da janela', () => {
    planDayEvent(s, () => 0);
    expect(s.eventPlan!.atMin).toBe(EVENT_WINDOW_MIN[0]);
    planDayEvent(s, () => 0.999);
    expect(s.eventPlan!.atMin).toBeLessThanOrEqual(EVENT_WINDOW_MIN[1]);
  });
  it('dispara uma vez no minuto planejado', () => {
    players(2);
    s.eventPlan = { atMin: 600 };
    tickEvents(s, 100, templates, () => 0, banner);
    expect(s.event).toBeNull();
    s.dayElapsedMs = DAY_REAL_MS; // passou do minuto
    tickEvents(s, 100, templates, () => 0, banner);
    expect(s.event).not.toBeNull();
    expect(banner).toHaveBeenCalledOnce();
    expect(s.eventPlan).toBeNull();
  });
  it('todos os conectados ficam na sala, congelados e sem segurar reunião, em pontos distintos', () => {
    const ps = players(5);
    ps[0].holdingMeeting = true;
    s.eventPlan = { atMin: 0 };
    tickEvents(s, 100, templates, () => 0, banner);
    ps.forEach((p) => {
      expect(isInside(MAP.meetingRoom, p.x, p.y)).toBe(true);
      expect(p.frozen).toBe(true);
      expect(p.holdingMeeting).toBe(false);
    });
    expect(new Set(ps.map((p) => `${p.x},${p.y}`)).size).toBe(5);
  });
  it('quem entra durante o evento também fica congelado e na sala', () => {
    players(1);
    s.eventPlan = { atMin: 0 };
    tickEvents(s, 100, templates, () => 0, banner);
    const r = joinPlayer(s, { code: 'v', name: 'Late', avatar: 0, socketId: 'late' }, 'v');
    if (!r.ok) throw new Error();
    const p = s.players.get(r.playerId)!;
    expect(p.frozen).toBe(true);
    expect(isInside(MAP.meetingRoom, p.x, p.y)).toBe(true);
  });
  it('após EVENT_FREEZE_MS todos descongelam', () => {
    const ps = players(2);
    s.eventPlan = { atMin: 0 };
    tickEvents(s, 100, templates, () => 0, banner);
    tickEvents(s, EVENT_FREEZE_MS, templates, () => 0, banner);
    expect(s.event).toBeNull();
    ps.forEach((p) => expect(p.frozen).toBe(false));
  });
  it('tick com dt 0 antes do minuto não muda nada', () => {
    players(1);
    s.eventPlan = { atMin: 700 };
    tickEvents(s, 0, templates, () => 0, banner);
    expect(s.event).toBeNull();
    expect(s.eventPlan).toEqual({ atMin: 700 });
  });
});

describe('falas do palestrante', () => {
  it('cada reunião começa numa fala sorteada, para todas terem vez', () => {
    players(1);
    const t: EventTemplate[] = [{ kind: 'email-meeting', title: 'R', texts: ['a', 'b', 'c', 'd', 'e'] }];
    s.eventPlan = { atMin: 0 };
    tickEvents(s, 100, t, () => 0.99, banner);
    expect(s.event!.texts).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(banner).toHaveBeenCalledWith('R', 'e');
  });
});
