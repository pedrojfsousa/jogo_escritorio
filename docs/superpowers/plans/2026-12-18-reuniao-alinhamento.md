# Reunião de Alinhamento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a missão de reunião (segurar E) por um evento surpresa diário em que todos vão à Sala de Reunião e alinham suas peças com toques em E.

**Architecture:** A convocação existente (`server/summons.ts`) ganha um tipo: `lecture` (palestra do Diretor, intocada) ou `alignment`. Chamada, chegada, atraso, assento e reingresso são reaproveitados; depois da chamada, o alinhamento tem as fases `align` (física das peças simulada no servidor) e `aligned` (3 s de desenho formado). O cliente mostra um painel com as colunas e manda `alignTap`.

**Tech Stack:** TypeScript, Socket.IO 4.8, Phaser 3.90, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-reuniao-alinhamento-design.md`

## Global Constraints

- Constantes novas (`shared/constants.ts`): `ALIGN_TIME_MS = 30000`, `ALIGN_HOLD_MS = 4000`, `ALIGN_SHOW_MS = 3000`, `ALIGN_MARGIN = 0.08`, `ALIGN_FALL_PER_S = 0.35`, `ALIGN_TAP_LIFT = 0.07`, `ALIGN_START_Y = 0.2`, `ALIGN_CENTER_MIN = 0.3`, `ALIGN_CENTER_MAX = 0.85`, `ALIGN_GAP_MIN = 60`, `PTS_ALIGN = 10`, `MORAL_ALIGN = 8`, `MORAL_ALIGN_FAIL = -5`.
- A palestra do Diretor não muda de comportamento (todos os testes atuais de palestra continuam valendo, só com o novo formato do plano do dia).
- Toques de alinhamento não gastam tokens; limite de toques por segundo = `LECTURE_MAX_TAPS_PER_S`.
- Sátira mira situações, nunca pessoas reais.
- Todo commit termina com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Só no branch `reuniao-alinhamento`.

## Review Focus

1. Pessoa cai no meio do alinhamento → a peça sai da conta na hora e o time ainda pode alinhar (Task 2).
2. Todos atrasados ou ninguém conectado quando a chamada acaba → termina na hora como não alinhado, sem travar (Task 2).
3. Atrasado (entra em `arrivedIds` no fim da chamada) não ganha peça nem os 10 ⭐ (Task 2).
4. Fim do dia ou reset no meio do alinhamento → todos descongelados, sem prêmio nem punição (Task 3, `cancelSummon` já é chamado).
5. Toque em E de quem não tem peça, fora da fase `align`, ou mais de 12 por segundo → ignorado (Task 2).

---

### Task 1: Tirar a missão de reunião do quadro

**Files:**
- Modify: `content/missions.json`, `content/awards.json`, `server/content.ts`, `server/missions.ts`, `server/game.ts`, `server/index.ts`, `server/state.ts`, `server/room.ts`, `server/clock.ts`, `server/summons.ts`, `shared/types.ts`, `shared/protocol.ts`, `shared/constants.ts`, `client/scenes/WorldScene.ts`, `client/ui/board.ts`, `client/tutorial/logic.ts`
- Test: `tests/server/missions.test.ts`, `tests/server/clock.test.ts`, `tests/server/awards.test.ts`, `tests/server/socket.test.ts`, `tests/server/game.test.ts`, `tests/client/tutorial.test.ts`

**Interfaces:**
- Produces: `MissionType = 'harvest' | 'clean' | 'clean-harvest'`; `Stats.alignments` (substitui `meetings`); `dealMissions` entrega 2 missões (1 harvest + 1 da Mina); `Snapshot` sem `meeting`; protocolo sem `meetingHold`; `ServerPlayer` sem `holdingMeeting`; `ServerState` sem `meetingHeldMs`; sem `MEETING_HOLD_MS` e `PTS_MEETING`.

- [ ] **Step 1: Write the failing tests**
  - `missions.test.ts`: `it('dia 1 com 4 conectados → 1 harvest (target = perPlayer*4) + 1 clean')` com `expect(types).toEqual(['clean', 'harvest'])`; remova o template `m1` e todos os testes de reunião (`meetingStatus`, `setMeetingHold`) e o caso de mudancinha da reunião.
  - `clock.test.ts`: `it('missions.json com type "meeting" falha')` → `loadContent(withBroken('missions.json', [...missions(), { ...missions()[0], id: 'x', type: 'meeting' }]))` lança `/missions\.json.*type/`.
  - `awards.test.ts`: troque `meetings: 2` por `alignments: 2`.
  - `socket.test.ts`: tire `'meetingHold'` da lista de eventos.
  - `tutorial.test.ts`: remova `meeting` do `snap()`, o teste de `missionHowTo` para `'meeting'` e o teste antigo do cartão `reuniao` (o novo vem na Task 4).
- [ ] **Step 2: Run** `npx vitest run tests/server tests/client` — Expected: FAIL (dealMissions ainda entrega 3, `alignments` não existe).
- [ ] **Step 3: Implement**: remova os 2 modelos `meeting` de `content/missions.json`; `MISSION_TYPES` e a exigência de dia 1 sem `meeting`; `dealMissions` sem a escolha de reunião; `tickMissions` sem o bloco de reunião, sem `onMeetingDone` e sem o caso `m.type === 'meeting'` da mudancinha; `game.ts` sem `meetingHold`, `meetingStatus`, `PTS_MEETING`; `index.ts` sem o handler; `Stats.meetings` → `alignments` (e `emptyStats`); `awards.json`: prêmio `alinhamento` passa a usar `"stat": "alignments"`, título "Alinhador(a) Oficial", descrição "Alinhou a peça como quem alinha expectativas: na marra." ; cliente: alvo `meeting`, `setMeetingHold`, prompt e barra de reunião saem do `WorldScene`; `board.ts` sem os casos `meeting`; `missionHowTo` sem `meeting`; o gatilho `reuniao` em `dueTutorials` passa a ser `() => false` até a Task 4.
- [ ] **Step 4: Run** `npm test` e `npx tsc -p tsconfig.json` — Expected: tudo verde.
- [ ] **Step 5: Commit** `git commit -am "reunião: missão de segurar E sai do quadro"` (com a linha Co-Authored-By).

---

### Task 2: Alinhamento na convocação (servidor puro)

**Files:**
- Modify: `shared/constants.ts`, `shared/types.ts`, `server/state.ts`, `server/content.ts`, `server/summons.ts`
- Create: `content/alignment.json`
- Test: `tests/server/summons.test.ts`, `tests/server/clock.test.ts`

**Interfaces:**
- Consumes: Task 1 (`Stats.alignments`).
- Produces:
  - `shared/types.ts`: `interface AlignPiece { playerId: string; y: number; center: number }`; `SummonPublic` ganha `kind: 'lecture' | 'alignment'`, `phase: 'calling' | 'lecture' | 'align' | 'aligned'` e `align: { pieces: AlignPiece[]; heldMs: number } | null`.
  - `server/state.ts`: `summonPlan: { minute: number; kind: 'lecture' | 'alignment' }[]`; `ActiveSummon` ganha `onTimeIds: string[]`.
  - `server/content.ts`: `Content.alignment: { callTexts: string[]; doneTexts: string[] }` de `content/alignment.json` (cada lista com pelo menos 1 texto).
  - `server/summons.ts`:
    - `planSummons(s, rng)`: palestras como hoje + 1 alinhamento num minuto inteiro da janela a ≥ `ALIGN_GAP_MIN` de toda palestra; `summonPlan` em ordem de minuto.
    - `tickSummons(s, dtMs, templates, alignment, rng, emit)` (novo parâmetro `alignment`).
    - `alignTap(s, playerId): void`.
    - O fim do alinhamento chama `emit.points` (+`PTS_ALIGN` por peça), `addMoral`, `s.entregas++`, `stats.alignments++` e `emit.banner`.

- [ ] **Step 1: Write the failing tests** em `tests/server/summons.test.ts`. Adapte os existentes: `s.summonPlan = [{ minute: 600, kind: 'lecture' }]`; `tick` passa `A = { callTexts: ['Entra nesse link!'], doneTexts: ['Ficou alinhado.'] }`. Novos:

```ts
describe('planSummons com alinhamento', () => {
  it('1 ou 2 palestras + 1 alinhamento, em ordem, alinhamento a ≥ 60 min de cada palestra', () => {
    for (const r of [0, 0.3, 0.49, 0.5, 0.7, 0.999]) {
      planSummons(s, () => r);
      const lec = s.summonPlan.filter((e) => e.kind === 'lecture');
      const al = s.summonPlan.filter((e) => e.kind === 'alignment');
      expect(lec.length).toBe(r < 0.5 ? 1 : 2);
      expect(al).toHaveLength(1);
      for (const l of lec) expect(Math.abs(al[0].minute - l.minute)).toBeGreaterThanOrEqual(ALIGN_GAP_MIN);
      expect(s.summonPlan.map((e) => e.minute)).toEqual([...s.summonPlan.map((e) => e.minute)].sort((a, b) => a - b));
    }
  });
});

describe('alinhamento', () => {
  const fireAlign = () => {
    s.summonPlan = [{ minute: 600, kind: 'alignment' }];
    s.dayElapsedMs = DAY_REAL_MS / 2;
    tick(0, PART); // alinhamento chama todos, mesmo com rng de chamada parcial
  };
  const toAlign = (ps: ServerPlayer[]) => { fireAlign(); ps.forEach(inRoom); tick(0); };
  const piece = (p: ServerPlayer) => s.summon!.align!.pieces.find((x) => x.playerId === p.id)!;
  const centerAll = () => s.summon!.align!.pieces.forEach((x) => { x.y = x.center; });

  it('chama todos os conectados com kind alignment e banner de alinhamento', () => {
    const ps = players(4);
    fireAlign();
    expect(s.summon).toMatchObject({ kind: 'alignment', phase: 'calling' });
    expect(s.summon!.calledIds).toHaveLength(4);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('Alinhamento'), 'Entra nesse link!');
    void ps;
  });
  it('fim da chamada vira fase align com peça só para quem chegou a tempo', () => {
    const [a, b] = players(2);
    fireAlign();
    inRoom(a); tick(0);
    tick(SUMMON_CALL_MS);
    expect(s.summon!.phase).toBe('align');
    expect(s.summon!.remainingMs).toBe(ALIGN_TIME_MS);
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
    expect(piece(a).y).toBe(ALIGN_START_Y);
    expect(piece(a).center).toBeGreaterThanOrEqual(ALIGN_CENTER_MIN);
    expect(piece(a).center).toBeLessThanOrEqual(ALIGN_CENTER_MAX);
    expect(b.frozen).toBe(true);
  });
  it('peça cai com o tempo e sobe com toque, sem gastar tokens, limitada a 0..1', () => {
    const [a] = players(1);
    toAlign([a]);
    const t0 = a.tokens;
    tick(1000);
    expect(piece(a).y).toBeCloseTo(Math.max(0, ALIGN_START_Y - ALIGN_FALL_PER_S));
    alignTap(s, a.id);
    expect(piece(a).y).toBeCloseTo(ALIGN_TAP_LIFT);
    expect(a.tokens).toBe(t0);
    piece(a).y = 0.99; alignTap(s, a.id);
    expect(piece(a).y).toBe(1);
  });
  it('toque de quem não tem peça, fora da fase ou acima de 12/s é ignorado', () => {
    const [a, b] = players(2);
    fireAlign(); inRoom(a); tick(0);
    alignTap(s, a.id); // ainda na chamada
    tick(SUMMON_CALL_MS);
    alignTap(s, b.id); // atrasado, sem peça
    expect(s.summon!.align!.pieces).toHaveLength(1);
    const y0 = piece(a).y;
    for (let i = 0; i < 20; i++) alignTap(s, a.id);
    expect(piece(a).y).toBeCloseTo(Math.min(1, y0 + LECTURE_MAX_TAPS_PER_S * ALIGN_TAP_LIFT));
  });
  it('barra enche só com todas na faixa e para (sem esvaziar) quando uma sai', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    centerAll(); tick(100);
    expect(s.summon!.align!.heldMs).toBe(100);
    piece(b).y = 0; tick(100);
    expect(s.summon!.align!.heldMs).toBe(100);
  });
  it('alinhar: fase aligned por 3 s, +10 ⭐ por peça, Moral, entrega, stats e banner; depois libera', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    const moral = s.moral; const ent = s.entregas; const pa = a.points;
    for (let t = 0; t < ALIGN_HOLD_MS; t += 100) { centerAll(); tick(100); }
    expect(s.summon!.phase).toBe('aligned');
    expect(a.points - pa).toBe(PTS_ALIGN);
    expect(s.moral).toBe(Math.min(100, moral + MORAL_ALIGN));
    expect(s.entregas).toBe(ent + 1);
    expect(a.stats.alignments).toBe(1);
    expect(emit.banner).toHaveBeenCalledWith(expect.stringContaining('Alinhados'), 'Ficou alinhado.');
    tick(ALIGN_SHOW_MS);
    expect(s.summon).toBeNull();
    expect(a.frozen).toBe(false);
  });
  it('tempo acabado: Moral cai, banner de fracasso, libera na hora', () => {
    const [a] = players(1);
    toAlign([a]);
    const moral = s.moral;
    tick(ALIGN_TIME_MS);
    expect(s.summon).toBeNull();
    expect(s.moral).toBe(moral + MORAL_ALIGN_FAIL);
    expect(emit.banner).toHaveBeenCalledWith(expect.any(String), expect.stringContaining('sem alinhamento'));
  });
  it('quem cai no meio sai da conta e o resto ainda alinha', () => {
    const [a, b] = players(2);
    toAlign([a, b]);
    disconnectPlayer(s, b.socketId!);
    for (let t = 0; t < ALIGN_HOLD_MS; t += 100) { centerAll(); tick(100); }
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
    expect(s.summon!.phase).toBe('aligned');
  });
  it('ninguém chegou a tempo: termina na hora sem alinhamento e sem punição de Moral extra', () => {
    players(2);
    fireAlign();
    const moral = s.moral;
    tick(SUMMON_CALL_MS);
    expect(s.summon).toBeNull();
    expect(s.moral).toBe(moral);
  });
  it('reconectar no alinhamento senta sem peça', () => {
    const [a, b] = players(2);
    toAlign([a]);
    // b atrasou e caiu; volta no meio
    disconnectPlayer(s, b.socketId!);
    onRejoin(s, b);
    expect(b.frozen).toBe(true);
    expect(s.summon!.align!.pieces.map((x) => x.playerId)).toEqual([a.id]);
  });
});
```

(Ajuste nomes de helpers ao arquivo; `toAlign([a])` com `players(2)` deixa b de fora e cai na punição de atraso: tudo bem.) Em `clock.test.ts`: inclua `alignment.json` na lista de arquivos copiados e um teste `alignment.json sem doneTexts falha` (`/alignment\.json/`).

- [ ] **Step 2: Run** `npx vitest run tests/server/summons.test.ts tests/server/clock.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `planSummons`: mantém o sorteio das palestras; depois coleta os minutos inteiros de `SUMMON_WINDOW_MIN` com distância ≥ `ALIGN_GAP_MIN` de toda palestra e sorteia um; grava tudo ordenado.
  - `startSummon(s, kind, …)`: `alignment` chama todos os conectados, título "🤝 Reunião de Alinhamento", banner `🔔 Reunião de Alinhamento! Todo mundo na sala` com `callTexts` sorteado; `lecture` como hoje. `onTimeIds: []`, `align: null`.
  - Na chamada, quem chega antes do fim entra também em `onTimeIds`. No fim da chamada: `lecture` → como hoje; `alignment` → se não há `onTimeIds` conectados, `cancelSummon` e retorna; senão `phase: 'align'`, `remainingMs: ALIGN_TIME_MS`, peças para `onTimeIds` conectados (`y: ALIGN_START_Y`, `center` sorteado em [MIN, MAX]), `heldMs: 0`.
  - Fase `align` no tick: remove peças de desconectados (se todas saírem no meio, termina como tempo acabado); cada peça cai `ALIGN_FALL_PER_S * dt/1000` (mínimo 0); se todas `|y - center| <= ALIGN_MARGIN`, `heldMs += dt`; `heldMs >= ALIGN_HOLD_MS` → sucesso (pontos, `stats.alignments`, `addMoral(MORAL_ALIGN)`, `entregas++`, banner "🤝 Alinhados!" com `doneTexts` sorteado), `phase: 'aligned'`, `remainingMs: ALIGN_SHOW_MS`. `remainingMs <= 0` → `addMoral(MORAL_ALIGN_FAIL)`, banner "🤝 Reunião de Alinhamento" / "Reunião terminou sem alinhamento. Nova reunião marcada", `cancelSummon`.
  - Fase `aligned`: conta `remainingMs` e então `cancelSummon`.
  - `alignTap`: só na fase `align`, só quem tem peça, limite `LECTURE_MAX_TAPS_PER_S` com `tapTimes` (como `lectureTap`), sem tokens; `y = min(1, y + ALIGN_TAP_LIFT)`.
  - `onRejoin`: fases `lecture`, `align` e `aligned` sentam a pessoa (sem criar peça).
  - `content.ts` + `content/alignment.json` com 3–5 `callTexts` ("Entra nesse link!", "Tem 5 minutinhos?", "Pode entrar num meet rapidão?", …) e 3–5 `doneTexts` ("Ficou alinhado que vamos marcar outra reunião.", …), provisórios.
- [ ] **Step 4: Run** `npx vitest run tests/server/summons.test.ts tests/server/clock.test.ts` — Expected: PASS. (`game.ts` ainda chama `tickSummons` com a assinatura antiga: ajuste a chamada já aqui para manter `tsc` verde.)
- [ ] **Step 5: Commit** `"reunião: alinhamento de peças na convocação"`.

---

### Task 3: Ligação no Game, protocolo e snapshot

**Files:**
- Modify: `shared/protocol.ts`, `server/game.ts`, `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: `ClientToServer.alignTap(): void`; `Game.alignTap(socketId)`; snapshot `summon.kind` e `summon.align` (cópia das peças).

- [ ] **Step 1: Write the failing tests** em `game.test.ts`: troque `g.state.summonPlan = [0]` por `[{ minute: 0, kind: 'lecture' }]` nos testes existentes; novos:
  - `it('alinhamento aparece no snapshot e alignTap sobe a peça')`: `summonPlan = [{ minute: 0, kind: 'alignment' }]`, `g.tick(100)`, leva A e B para a sala, roda `SUMMON_CALL_MS`, checa `snapshot().summon` com `kind: 'alignment'`, `phase: 'align'` e 2 peças; `g.alignTap('A')` aumenta o `y` da peça de A em `ALIGN_TAP_LIFT` (antes de outro tick).
  - `it('alignTap pausado é ignorado')`.
  - `it('fim do dia no meio do alinhamento descongela todos sem prêmio')`: `g.host('A', 'skip-day')` → `summon` null, A sem os 10 ⭐ de alinhamento.
  - `socket.test.ts`: `'alignTap'` na lista de eventos com `guard`.
- [ ] **Step 2: Run** `npx vitest run tests/server/game.test.ts tests/server/socket.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `alignTap` no `Game` (fase `day`, não pausado), handler no `index.ts`, `tickSummons` recebendo `this.content.alignment`, snapshot com `kind` e `align: sm.align ? { pieces: sm.align.pieces.map((x) => ({ ...x })), heldMs: sm.align.heldMs } : null`.
- [ ] **Step 4: Run** `npm test` e `npx tsc -p tsconfig.json` — Expected: verde.
- [ ] **Step 5: Commit** `"reunião: alinhamento ligado ao jogo"`.

---

### Task 4: Tela do alinhamento e tutorial

**Files:**
- Create: `client/ui/align.ts`
- Modify: `client/scenes/WorldScene.ts`, `client/ui/banner.ts`, `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `client/ui/overlay.css`, `README.md`
- Test: `tests/client/tutorial.test.ts`

**Interfaces:**
- Consumes: snapshot `summon.kind`, `summon.phase`, `summon.align`, constantes `ALIGN_*`.
- Produces: `initAlign(): void`, `alignOpen(): boolean`.

- [ ] **Step 1: Write the failing tests** em `tutorial.test.ts` (o helper `summon()` ganha `kind`):
  - `it('chamado para alinhamento dispara reuniao, não convocacao')`.
  - `it('chamado para palestra dispara convocacao, não reuniao')`.
- [ ] **Step 2: Run** `npx vitest run tests/client/tutorial.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**
  - `logic.ts`: `reuniao: () => s.summon?.kind === 'alignment' && s.summon.calledIds.includes(myId)`; `convocacao` exige `kind === 'lecture'`.
  - `tutorialScenes.ts` cartão `reuniao`: colunas de peças subindo com E e barra enchendo; linhas: "🔔 Chamou, todo mundo corre para a <b>Sala de Reunião</b>." / "Aperte <b>E</b> para segurar a sua peça na faixa. Com todas na faixa, a barra enche e o desenho se forma. Não gasta tokens!".
  - `align.ts`: em cada snapshot com `summon.kind === 'alignment'` e fase `align`/`aligned`, mostra um painel central (sem `uiState.modal`, para o E continuar indo ao `WorldScene`) com uma coluna por peça: nome e cor do jogador, faixa-alvo (`center ± ALIGN_MARGIN`), a peça na altura `y` (interpolada entre snapshots com CSS `transition` curta), a própria coluna destacada, barra `heldMs / ALIGN_HOLD_MS` e tempo restante. Quem está sentado sem peça vê "Você chegou atrasado(a): assista e torça". Na fase `aligned`, as peças viram as partes de uma figura abstrata (formas geométricas coloridas que se encaixam, sorteada por evento entre 3 modelos) com a frase do banner. Esconde quando o evento acaba.
  - `WorldScene` `onKey`: na fase `align`, se o jogador tem peça e não está pausado, `socket.emit('alignTap')` (em vez de `lectureTap`).
  - `banner.ts`: chamada de alinhamento mostra "🔔 Alinhamento: Ns para chegar à sala"; nas fases `align`/`aligned` a caixa lateral some (o painel central assume).
  - `README.md`: seção curta "Reunião de Alinhamento" e `alignment.json` na tabela de conteúdo; remove a menção à missão de reunião.
- [ ] **Step 4: Run** `npm test` e `npx tsc -p tsconfig.json` — Expected: verde.
- [ ] **Step 5: Verificar no navegador** com `npm run dev` e 2 abas: rode o servidor com `DEBUG_SPEED=20` para o relógio correr e espere o alinhamento do dia (1 por dia, entre 9h30 e 17h): as duas jogadoras correm para a sala, o painel aparece, E sobe a peça, segurar as duas na faixa enche a barra, o desenho aparece e todos são liberados.
- [ ] **Step 6: Commit** `"reunião: tela do alinhamento e tutorial"`.

---

### Task 5: Piadas com o usuário e publicação

- [ ] Mostrar ao usuário as falas de chamada e de alinhamento, o nome do prêmio e a frase de fracasso; aplicar o que pedir (`npm test` verde).
- [ ] Revisão final independente do branch; Critical/Important com teste RED→GREEN.
- [ ] `GIT_TERMINAL_PROMPT=0 git push -u origin reuniao-alinhamento`; entregar link do PR e texto com "Deferred items".
- [ ] Depois do merge: `main` atualizada, `npm test`, conferir o Render.
