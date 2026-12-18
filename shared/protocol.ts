import type { CardInfo, RelaxGame, SprintRules, BoardAction, CleanCase, CleanResult, InterviewEnd, InterviewStart, LabAction, LabBox, Dir, HostAction, JoinError, PlotState, Snapshot } from './types';
import type { MishapAnim } from './constants';

/** token: identifica a aba (sessionStorage) para retomar o próprio boneco mesmo antes do servidor notar a queda. */
export interface JoinPayload { code: string; name: string; avatar: number; token?: string }
export type JoinResult = { ok: true; playerId: string } | { ok: false; error: JoinError };
export interface MovePayload { x: number; y: number; dir: Dir; moving: boolean }
export type InteractPayload =
  | { kind: 'plot'; id: number; expect?: PlotState }
  | { kind: 'block'; id: number }
  | { kind: 'station' }
  | { kind: 'npc'; id: number }
  | { kind: 'terminal'; id: number };

export interface ClientToServer {
  join(p: JoinPayload, ack: (r: JoinResult) => void): void;
  move(p: MovePayload): void;
  start(rules?: SprintRules): void;
  dailyReady(): void;
  interact(p: InteractPayload): void;
  chat(text: string): void;
  emote(i: number): void;
  host(a: HostAction): void;
  lectureTap(): void;
  alignTap(): void;
  negotiateTap(): void;
  cleanAnswer(choice: number): void;
  passPostits(): void;
  boardAction(a: BoardAction): void;
  interviewResult(won: boolean): void;
  labBox(): void;
  labRaceEnd(): void;
  labAction(a: LabAction): void;
  labLeave(): void;
  shopOpen(): void;
  shopBuy(): void;
  shopPick(slot: number): void;
  relaxJoin(game: RelaxGame): void;
  relaxStart(): void;
  relaxTap(): void;
  relaxLeave(): void;
  /** Ping-pong: a bola encostou na minha raquete (altura 0..1). */
  pongHit(paddleY: number): void;
  /** Ping-pong: posição da minha raquete (0..1). */
  pongPaddle(y: number): void;
  /** Fliperama: fim da partida com os e-mails apagados. */
  arcadeEnd(score: number): void;
  /** Batata quente: passar o chamado. */
  potatoPass(dir: 'next' | 'left' | 'right'): void;
  /** Data lake em obras: perguntar ao Head de Dados. */
  lakeAsk(): void;
}

export interface ServerToClient {
  snapshot(s: Snapshot): void;
  chat(m: { playerId: string; name: string; text: string }): void;
  emote(m: { playerId: string; emoji: string }): void;
  toast(m: { playerId?: string; text: string }): void;
  banner(m: { title: string; text: string }): void;
  cleanCase(c: CleanCase): void;
  cleanResult(r: CleanResult): void;
  interviewStart(i: InterviewStart): void;
  interviewEnd(e: InterviewEnd): void;
  labRaceStart(r: { timeMs: number }): void;
  labBoxResult(b: LabBox): void;
  labRaceEnd(): void;
  shopDeal(): void;
  shopReveal(r: { slot: number; card: CardInfo }): void;
  /** Resposta do Head de Dados (só para quem perguntou). */
  lakeSay(m: { question: string; answer: string }): void;
  /** Algo engraçado aconteceu com o personagem de alguém (só a animação; o texto vai como toast). */
  mishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }): void;
}
