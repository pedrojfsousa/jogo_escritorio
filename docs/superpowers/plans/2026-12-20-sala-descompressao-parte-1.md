# Sala de Descompressão (Parte 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma Sala de Descompressão aberta no lobby e no expediente, com Ping-pong da copa (2) e Reestruturação (dança das cadeiras, 3–5), que dá Moral ao time só quando a partida começa com todas as demandas em grupo do dia concluídas.

**Architecture:** Lógica pura em `server/relax.ts` (filas, partidas, julgamento dos toques, Moral), com relógio próprio (`s.relax.clockMs`) que anda no lobby e no expediente. `Game` liga eventos, avisos e cancelamentos. O cliente desenha os equipamentos, anima a bolinha a partir do snapshot e mostra um painel por `patchHtml` com ouvinte delegado.

**Tech Stack:** TypeScript, Node/Express/Socket.IO, Phaser + DOM, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-20-sala-descompressao-design.md` (Parte 1).

## Global Constraints

- Servidor autoritativo: o cliente só manda `relaxJoin(game)`, `relaxStart()`, `relaxTap()`, `relaxLeave()`; entradas validadas, handlers dentro de `guard`.
- Jogos da sala dão **só Moral do time** (nunca ⭐, tokens, ranking, prêmios). Moral só se a partida **começou** com `phase === 'day'` e todas as demandas em grupo do dia `done` (`s.missions.length > 0`). Limite de Moral da sala por dia: `RELAX_MORAL_CAP_PER_DAY = 10`.
- Sala jogável com `phase` `lobby` ou `day` e sem pausa; na `daily`/`ceremony` toda partida/fila é cancelada sem efeito.
- Quem é convocado, cai, dá F5 ou sai da sala durante a partida sai dela; partida sem gente suficiente acaba sem Moral. Ninguém fica `frozen`/`freeWalk` por causa da sala depois de sair, **exceto** se a convocação já mexeu nesses campos (não sobrescrever `frozen`/`freeWalk` de quem está em `s.summon.calledIds`).
- Jogar não gasta tokens; andar durante uma partida da Reestruturação é de graça (`freeWalk`). Travado (`locked`) não entra na fila da Reestruturação; pode jogar ping-pong.
- Painéis: nada de `onclick` em HTML reescrito por snapshot (usar `patchHtml` + ouvinte delegado num contêiner estável).
- Textos em pt-BR, sátira de situações; textos novos provisórios (Task 5 revisa com o usuário).
- Nunca commitar na `main`; commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisões do plano

- Janela do toque do ping-pong mais larga que a da spec (−300 ms / +450 ms em vez de −250 / +200) e piso de 600 ms por travessia: o jogador reage ao que vê, que chega ~100–200 ms atrasado do Render, e o toque leva outro tanto para voltar. A spec marca esses valores como iniciais.
- Um só evento de toque (`relaxTap`) para os dois jogos: o servidor sabe em que partida o jogador está.

## Review Focus

1. Toques do ping-pong na borda da janela e com latência: cedo demais, dentro, atrasado; toque de quem não está recebendo; vários toques no mesmo voo. (Task 2)
2. Saídas no meio da partida (queda, F5, convocação, sair da sala, Daily começando): ninguém fica preso `frozen`, nenhuma Moral indevida, e a convocação não perde o `freeWalk` que ela deu. (Tasks 2 e 3)
3. Moral: vale pelo início da partida; limite diário; dia que termina com demanda falhada; lobby nunca dá Moral. (Task 2)
4. Reestruturação: dois toques no mesmo instante numa cadeira; tempo de "SENTA!" acaba com vários de pé; todos de pé; jogador fora da sala. (Task 2)
5. Filas: sair de perto tira da fila; uma pessoa em uma fila/partida por vez; travado na fila das cadeiras. (Task 2)

---

### Task 1: Mapa, conteúdo, constantes, tipos e estado

**Files:**
- Modify: `shared/map.ts`, `shared/constants.ts`, `shared/types.ts`, `server/state.ts`, `server/clock.ts` (`resetToLobby`), `server/content.ts`, `client/scenes/WorldScene.ts` (desenho), `client/art.ts` (texturas novas), `README.md` (tabela "Editar as piadas")
- Create: `content/relax.json`
- Test: `tests/shared/map.test.ts`, `tests/server/clock.test.ts`, `tests/client/tutorial.test.ts` (fixture)

**Interfaces:**
- Produces (mapa): `ZoneId` ganha `'descompressao'`; zona `{ id: 'descompressao', name: 'Sala de Descompressão', rect: t(27, 15, 12, 7), open: true }`; zona `design` passa a `rect: t(27, 23, 12, 6)` com `sign: c(38, 21)` (dentro da sala, encostada na parede do data lake). Paredes: troca `t(26, 8, 1, 21)` por `t(26, 8, 1, 10)` + `t(26, 19, 1, 10)` (porta no tile (26, 18)); acrescenta `t(27, 22, 12, 1)`. `MAP.relax = { room: t(27, 15, 12, 7), door: c(26, 18), pong: c(31, 17), pongSides: [c(29, 17), c(33, 17)], radio: c(37, 16), chairs: [c(30, 20), c(32, 20), c(34, 20), c(36, 20)] }`.
- Produces (constantes): `RELAX_MORAL_CAP_PER_DAY = 10`, `RELAX_QUEUE_RADIUS = 2 * INTERACT_RADIUS`; `PONG_FIRST_MS = 1200, PONG_SPEEDUP = 0.92, PONG_MIN_MS = 600, PONG_EARLY_MS = 300, PONG_LATE_MS = 450, PONG_POINTS = 5, PONG_SERVE_MS = 1500, PONG_LONG_RALLY = 10, MORAL_PONG = 1, MORAL_PONG_RALLY = 1`; `CHAIRS_MIN = 3, CHAIRS_MAX = 5, CHAIRS_MUSIC_MIN_MS = 5000, CHAIRS_MUSIC_MAX_MS = 12000, CHAIRS_GRAB_MS = 8000, MORAL_CHAIRS = 3`.
- Produces (tipos em `shared/types.ts`): `RelaxGame = 'pong' | 'chairs'`; `PongPublic { players: [string, string]; score: [number, number]; rally: number; flight: { from: 0 | 1; elapsedMs: number; durMs: number } | null; worth: boolean }`; `ChairsPublic { players: string[]; out: string[]; phase: 'music' | 'grab'; chairs: number; seated: (string | null)[]; round: number; worth: boolean }`; `RelaxPublic { worth: boolean; moralLeft: number; pong: { queue: string[]; match: PongPublic | null }; chairs: { queue: string[]; match: ChairsPublic | null } }`; `Snapshot.relax: RelaxPublic`.
- Produces (estado): `ServerState.relax: RelaxState` com `emptyRelax()` exportado de `server/state.ts`: `{ clockMs: 0, moralToday: 0, pong: { queue: [], match: null }, chairs: { queue: [], match: null } }`; tipos internos `PongMatch { players: [string, string]; score: [number, number]; rally: number; bestRally: number; flight: { from: 0 | 1; startMs: number; durMs: number } | null; serveAtMs: number; nextServe: 0 | 1; worth: boolean }`, `ChairsMatch { players: string[]; out: string[]; phase: 'music' | 'grab'; phaseEndMs: number; chairs: number; seated: (string | null)[]; round: number; worth: boolean }`. `resetToLobby` zera para `emptyRelax()`.
- Produces (conteúdo): `content/relax.json` = `{ "warnings": string[] (≥3), "welcome": string, "pongLines": string[] (≥3), "rhLines": string[] (≥3) }`; `Content.relax` validado em `server/content.ts` (erro cita `relax.json` e o campo).
- Produces (cliente): `drawMap` desenha a sala (piso, mesa de ping-pong com textura nova `pong-table`, `radio`, 4 `chair`), rótulo "🛋️ Sala de Descompressão"; `snapshot()` do `Game` devolve `relax: relaxPublic(...)` **provisório** `{ worth: false, moralLeft: 10, pong: { queue: [], match: null }, chairs: { queue: [], match: null } }` até a Task 3.

- [ ] **Step 1: Write the failing tests:** em `tests/shared/map.test.ts`: `'Sala de Descompressão: zona aberta, porta (26,18) passável, (26,16) parede, caminho livre da porta até o centro'`; `'equipamentos da sala dentro dela, sem colidir, a mais de 1,5 tile uns dos outros e da porta'` (pong, pongSides, radio, chairs); `'Data lake continua fechado, com placa alcançável (sem colidir) e encostada na parede (27,22)'`; atualizar `'dashboards, central, … estão abertas'` para incluir `descompressao`. Substituir `'a placa do Data lake fica fora da Sala da Diretoria, dentro do Escritório Central'` por `'a placa do Data lake fica dentro da Sala de Descompressão e fora da Sala da Diretoria'`. Em `tests/server/clock.test.ts`: `relax.json` sem `warnings`, com `warnings` vazio e com `rhLines` não-texto → erro citando `relax.json`.
- [ ] **Step 2: Run** `npx vitest run tests/shared/map.test.ts tests/server/clock.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement** mapa, constantes, tipos, estado, conteúdo (textos provisórios: avisos tipo "Você tem demandas! Seja responsável.", "O Jira está te olhando.", "Pausa estratégica de 5 minutos (faz 40).", boas-vindas "Daily cumprida. Pode descomprimir sem culpa.", falas do RH "Estamos otimizando a estrutura.", "Não é pessoal, é planilha.", "Seu crachá foi desativado com carinho.", falas do ping-pong "Isso não é escopo meu!", "Devolvo pra você com cópia pro gestor.", "Vamos alinhar isso na próxima."), desenho, fixture `relax` em `tests/client/tutorial.test.ts`.
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `descompressão: sala no mapa, conteúdo, constantes e estado`.

---

### Task 2: Regras puras (`server/relax.ts`)

**Files:**
- Create: `server/relax.ts`
- Test: `tests/server/relax.test.ts`

**Interfaces:**
- Consumes: Task 1 (tipos, constantes, `MAP.relax`, `emptyRelax`); `addMoral` de `server/missions.ts`; `isInside` de `shared/map`.
- Produces:
  - `relaxOpen(s): boolean` — `phase` lobby|day e `!s.paused`.
  - `relaxWorth(s): boolean` — `phase === 'day'`, `s.missions.length > 0` e todas `status === 'done'`.
  - `type JoinResult = 'ok' | 'closed' | 'far' | 'busy' | 'locked' | 'full'`; `joinQueue(s, playerId, game: RelaxGame): JoinResult` — `closed` se `!relaxOpen`; `far` se mais longe que `RELAX_QUEUE_RADIUS` do equipamento (`MAP.relax.pong` / `MAP.relax.radio`); `busy` se já está em alguma fila/partida ou o equipamento tem partida; `locked` só para `chairs` com `p.locked`; `full` se a fila já tem o máximo (2 / `CHAIRS_MAX`). Ping-pong começa sozinho quando a fila chega a 2 (`startPong`).
  - `startChairs(s, playerId, rng): boolean` — quem está na fila e com `queue.length >= CHAIRS_MIN` começa a partida.
  - `relaxTap(s, playerId, emit: RelaxEmit): void` — no ping-pong julga o toque; na Reestruturação, na fase `grab`, senta na cadeira ativa livre mais próxima dentro de `INTERACT_RADIUS`.
  - `leaveRelax(s, playerId, emit): void` — tira de filas e partidas; ping-pong com 1 jogador acaba sem Moral; Reestruturação com < 2 ativos antes do fim natural acaba sem Moral.
  - `tickRelax(s, dtMs, rng, emit): void` — avança `clockMs` (só se `relaxOpen`), tira das filas quem se afastou, julga voo perdido, saque, fases da música, quem saiu da sala.
  - `cancelAllRelax(s): void` — encerra tudo sem efeito (para Daily/cerimônia/reset).
  - `relaxPublic(s): RelaxPublic` — sem `phaseEndMs` (a música não pode vazar quando para).
  - `interface RelaxEmit { toast(id: string | null, text: string): void; banner(title: string, text: string): void }`.
- Regras (o que os testes fixam):
  - **Começo de partida:** grava `worth = relaxWorth(s)`; ping-pong: jogadores vão para `pongSides[0/1]`, `frozen = true`, `dir` virados um para o outro; primeiro saque em `clockMs + PONG_SERVE_MS` do lado 0. Reestruturação: `freeWalk = true` para os participantes, `chairs = n - 1`, `phase = 'music'`, `phaseEndMs = clock + sorteio[CHAIRS_MUSIC_MIN_MS, CHAIRS_MUSIC_MAX_MS]`.
  - **Ping-pong:** voo `{ from, startMs, durMs }`, chegada `A = startMs + durMs`. Só o recebedor (`players[1 - from]`) conta. Toque com `clock ∈ [A − PONG_EARLY_MS, A + PONG_LATE_MS]` = rebatida: `rally++`, `bestRally = max`, novo voo do recebedor com `durMs = max(PONG_MIN_MS, durMs × PONG_SPEEDUP)` e `startMs = clock`. Toque antes de `A − PONG_EARLY_MS` = errou. No tick, `clock > A + PONG_LATE_MS` sem rebatida = errou. Erro: ponto para o outro, `rally = 0`, `flight = null`, saca quem perdeu o ponto em `clock + PONG_SERVE_MS`. Primeiro a `PONG_POINTS` vence: toast para os dois com o placar; se `worth`, Moral `MORAL_PONG` + `MORAL_PONG_RALLY` se `bestRally >= PONG_LONG_RALLY`, respeitando o limite diário (`moralToday`); todos destravados (`frozen = false`).
  - **Reestruturação:** ao fim da música, `phase = 'grab'`, `phaseEndMs = clock + CHAIRS_GRAB_MS`, toast/banner "🪑 SENTA!" só para os participantes (via `emit.toast(id, …)`). Toque na fase `music` não senta. Sentar: jogador vai para a cadeira e fica `frozen`; uma cadeira, uma pessoa (o primeiro toque ganha). Quando todas as cadeiras ativas estão ocupadas ou o tempo acaba: quem está ativo e de pé vai para `out` (perde `freeWalk`), os sentados levantam (`frozen = false`). Ativos ≥ 2: nova rodada (`chairs = ativos − 1`, `round++`, música de novo). Ativos ≤ 1: fim; com 1, toast "X sobreviveu à reestruturação" para os participantes; com 0, "Todos desligados. A empresa agora é só a Diretoria."; Moral `MORAL_CHAIRS` se `worth` (limite diário). Participante ativo fora de `MAP.relax.room` no tick vai para `out`.
  - **Moral:** `delta = min(valor, RELAX_MORAL_CAP_PER_DAY − moralToday)`; se `delta > 0`, `addMoral(s, delta)` e `moralToday += delta`. Fase `lobby` nunca dá Moral (porque `worth` é falso ao começar).
  - **Campos da convocação:** `leaveRelax`, fim de partida e eliminação não mexem em `frozen`/`freeWalk` de quem está em `s.summon?.calledIds`.

- [ ] **Step 1: Write the failing tests** em `tests/server/relax.test.ts` (estado com `createInitialState`, `startSession`, `s.phase = 'day'`, jogadores via `joinPlayer`, posicionados nos equipamentos):
  - filas: `'joinQueue: longe é far; perto entra; segunda fila é busy; lobby ok; daily é closed; pausado é closed'`; `'travado não entra na fila das cadeiras, mas entra no ping-pong'`; `'quem se afasta além de RELAX_QUEUE_RADIUS sai da fila no tick'`; `'ping-pong começa sozinho com 2 e põe cada um num lado, frozen'`; `'Reestruturação só começa com 3+ e por quem está na fila; 6º não entra (full)'`.
  - ping-pong: `'rebatida dentro da janela acelera a bola'`; `'toque cedo demais (antes de A−300) é ponto do outro'`; `'toque em A+450 ainda vale; sem toque até A+451 é ponto do outro'`; `'toque de quem sacou é ignorado'`; `'segundo toque no mesmo voo não conta de novo'`; `'velocidade não passa de PONG_MIN_MS'`; `'5 pontos encerra, destrava e, com worth, dá +1 de Moral; com rally ≥ 10, +2'`; `'partida começada com demanda pendente não dá Moral mesmo se a demanda fecha no meio'`.
  - Reestruturação: `'toque durante a música não senta'`; `'na fase SENTA! o toque senta na cadeira livre mais próxima; cadeira ocupada não aceita outro'`; `'todas as cadeiras ocupadas fecham a rodada: quem ficou de pé sai e a próxima tem uma cadeira a menos'`; `'tempo de SENTA! acaba com dois de pé: os dois saem'`; `'sobra 1: fim com toast de sobrevivente e +3 de Moral se worth'`; `'participante que sai da sala é eliminado'`; `'música não vaza no relaxPublic (sem phaseEndMs)'`.
  - saídas e limites: `'leaveRelax no ping-pong acaba a partida sem Moral e destrava o outro'`; `'leaveRelax de convocado não apaga o freeWalk/frozen da convocação'`; `'Reestruturação com 3 e um sai: continua com 2; com 2 e um sai: acaba sem Moral'`; `'limite diário: Moral da sala para em 10'`; `'cancelAllRelax limpa filas e partidas e destrava todos'`; `'relaxWorth: falso no lobby, falso com demanda falhada, verdadeiro com todas done'`.
- [ ] **Step 2: Run** `npx vitest run tests/server/relax.test.ts` → Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implement** `server/relax.ts`.
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `descompressão: regras do ping-pong e da Reestruturação`.

---

### Task 3: Ligação no Game, protocolo e snapshot

**Files:**
- Modify: `server/game.ts`, `server/index.ts`, `shared/protocol.ts`
- Test: `tests/server/game.test.ts` (bloco novo), `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces (protocolo cliente→servidor): `relaxJoin(game: RelaxGame): void`, `relaxStart(): void`, `relaxTap(): void`, `relaxLeave(): void`. Nada novo servidor→cliente (estado vai no snapshot; avisos por `toast`/`banner`).
- Produces (`Game`): métodos `relaxJoin(socketId, game: unknown)` (aceita só `'pong'`/`'chairs'`; toasts: `far` "Chegue mais perto", `busy` "Você já está num jogo (ou o equipamento está ocupado)", `locked` "Sem tokens nem para correr atrás de cadeira", `full` "Fila cheia"; `closed` sem toast), `relaxStart(socketId)`, `relaxTap(socketId)`, `relaxLeave(socketId)`.
  - `tick`: `tickRelax` roda quando `phase` é lobby ou day (fora do bloco `day`, ainda respeitando a pausa); fora disso, `cancelAllRelax` se houver fila/partida. Depois de `tickSummons`, `leaveRelax` para cada `s.summon.calledIds`.
  - `disconnect` e `join` com `replaced`: `leaveRelax`.
  - `move`: ao **entrar** em `MAP.relax.room` com `phase === 'day'`: toast pessoal — `relaxWorth` ? `content.relax.welcome` : aviso sorteado de `content.relax.warnings`. Um por entrada (só na transição fora→dentro).
  - `missionEmit` `'done'`: se `relaxWorth(s)` passou a ser verdade, banner "🎉 Demandas do dia entregues!" / "Os jogos da Sala de Descompressão agora dão Moral." (uma vez por dia).
  - `onDayStart`: `s.relax.moralToday = 0`.
  - `snapshot().relax = relaxPublic(s)` (troca o provisório da Task 1).
- [ ] **Step 1: Write the failing tests** (`tests/server/game.test.ts`, bloco `'Sala de Descompressão no Game'`): `'ping-pong pelo Game: dois relaxJoin perto da mesa começam a partida e relaxTap rebate'`; `'relaxJoin com lixo (null, 1, "x", {}) é ignorado'`; `'no lobby dá para jogar ping-pong (o relógio da sala anda) e não dá Moral'`; `'start da sessão (Daily) cancela partida do lobby e destrava'`; `'convocação tira o jogador da partida e ele segue com freeWalk da convocação'`; `'queda no meio do ping-pong acaba a partida e destrava o outro'`; `'entrar na sala com demanda pendente dá aviso; com tudo done dá boas-vindas; andar dentro da sala não repete'`; `'última demanda concluída solta o banner do pós-jogo uma vez'`; `'moralToday zera no dia seguinte'`; `'snapshot expõe relax'`. Em `tests/server/socket.test.ts`: acrescentar `'relaxJoin', 'relaxStart', 'relaxTap', 'relaxLeave'` à lista de lixo.
- [ ] **Step 2: Run** `npx vitest run tests/server/game.test.ts tests/server/socket.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement** a ligação.
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `descompressão: ligação no Game, protocolo e snapshot`.

---

### Task 4: Cliente (alvos, painel, bolinha, tutorial)

**Files:**
- Create: `client/ui/relax.ts`, `client/ui/relaxView.ts`
- Modify: `client/scenes/WorldScene.ts`, `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `client/ui/overlay.css`
- Test: `tests/client/relax.test.ts` (novo), `tests/client/tutorial.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces (`relaxView.ts`): `relaxHtml(o: { relax: RelaxPublic; myId: string; names: Record<string, string> }): string` — vazio se o jogador não está em fila nem partida; fila: nome do jogo, quem está na fila, e para `chairs` com ≥ `CHAIRS_MIN` a dica "E: começar"; partida: selo "💪 vale Moral" ou "😌 só diversão" (`match.worth`), placar do ping-pong `Ana 3 × 2 Bia` e rally, ou a rodada da Reestruturação (`🎵 A música está tocando…` / `🪑 SENTA!`, cadeiras, quem saiu); botão `data-a="leave"` "Sair". Nomes escapados.
- Produces (`relax.ts`): `initRelax()`; painel no canto (como o da convocação) atualizado por `patchHtml` a cada snapshot, com **um** ouvinte `pointerdown` delegado no contêiner (botão Sair → `relaxLeave`); Esc também sai.
- Produces (`WorldScene`):
  - alvos `{ kind: 'pong' }` (perto de `MAP.relax.pong`) e `{ kind: 'radio' }` (perto de `MAP.relax.radio`), válidos no lobby e no expediente (sem pausa); prompts: fora de fila "E: Jogar ping-pong" / "E: Entrar na Reestruturação"; na fila das cadeiras com ≥3 "E: Começar a Reestruturação"; equipamento ocupado "🏓 Partida em andamento".
  - E: sem fila → `relaxJoin`; na fila das cadeiras → `relaxStart`; **em partida** (ping-pong recebendo ou Reestruturação em `grab`) → `relaxTap` (tem prioridade sobre os alvos, como o E da negociação).
  - bolinha: um círculo entre `pongSides` animado por `flight` (`elapsedMs` + tempo desde o snapshot, até `durMs`); cadeiras ativas destacadas na partida.
- Produces (tutorial): `TutorialId` ganha `'descompressao'` (no fim de `TUTORIAL_ORDER`), devido dentro da zona `descompressao`; cartão explicando: jogos para relaxar; só dão Moral depois das demandas do dia; ping-pong = E quando a bolinha chega; Reestruturação = quando a música para, corra e E numa cadeira. `ICON_LEGEND` ganha 🏓 e 🪑.
- [ ] **Step 1: Write the failing tests:** `tests/client/relax.test.ts` — `relaxHtml` vazio fora; fila de cadeiras com 2 sem a dica e com 3 com a dica; placar e selo "vale Moral"/"só diversão"; fase `grab` mostra "SENTA!"; nome com `<b>` escapado; botão `data-a="leave"`. `tests/client/tutorial.test.ts` — `'dentro da Sala de Descompressão dispara descompressao'`, legenda com 22 ícones incluindo 🏓 e 🪑.
- [ ] **Step 2: Run** `npx vitest run tests/client` → Expected: FAIL.
- [ ] **Step 3: Implement** painel, alvos, E, bolinha, tutorial, CSS.
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `descompressão: painel, ping-pong animado e tutorial`.

---

### Task 5: Teste no navegador, README, textos com o usuário e publicação

**Files:**
- Modify: `README.md`, `content/relax.json` (textos conforme a conversa)

- [ ] **Step 1: Teste no navegador** (`npm run dev`, 2 a 3 abas Playwright; teleportar com `window.__vale.socket.emit('move', …)`): no lobby, 2 jogadores jogam ping-pong (bolinha anima, E rebate, placar sobe, partida acaba); no expediente, entrar na sala com demanda pendente mostra o aviso; Reestruturação com 3 (música, SENTA!, alguém sai, nova rodada, sobrevivente); "Sair" e queda no meio; selo "vale Moral" depois de forçar as demandas como `done` **só localmente** (reverter e conferir `git diff`). Registrar o que foi visto.
- [ ] **Step 2: README:** seção "Sala de Descompressão" (quando abre, quando dá Moral, limite diário, os dois jogos, avisos) e linha `relax.json` na tabela de piadas.
- [ ] **Step 3: Textos com o usuário:** avisos, boas-vindas, falas do RH e do ping-pong, banner do pós-jogo, cartão do tutorial, placa do Data lake.
- [ ] **Step 4:** `npm test` e `tsc` verdes; revisão independente do branch inteiro; corrigir Crítico/Importante com teste que falha antes.
- [ ] **Step 5: Push** do branch e entregar ao usuário o link do pull request com os "Deferred items".
