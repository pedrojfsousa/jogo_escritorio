# Laboratório de Vibecoding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Abrir o Laboratório de Vibecoding: 3 terminais, corrida "Deploy na Sexta" que revela as frases de um pedido e montagem do prompt com cores estilo Wordle, uma vez por pessoa por dia do jogo.

**Architecture:** Módulo puro `server/lab.ts` (estado do desafio de cada pessoa, caixas sorteadas no servidor, envio com cores) chamado pelo `Game`, como `server/process.ts`. A corrida roda no navegador (`client/lab/race.ts`, puro e testado, como a cobrinha) e avisa o servidor a cada caixa pega; o servidor sorteia o conteúdo, guarda o que foi revelado e fecha a corrida por prazo. A montagem é estado do servidor exibido só para o dono (`PlayerPublic.lab`).

**Tech Stack:** Node 24 + TypeScript, Express 5, Socket.IO 4.8 tipado, Phaser 3.90 + DOM, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-laboratorio-vibecoding-design.md`

## Global Constraints

- Sátira sobre situações e papéis genéricos, nunca sobre pessoas reais.
- Cada pessoa: 1 corrida e 1 montagem por **dia do jogo** (5 dias por sessão).
- 3 terminais; um terminal ocupado não abre para outra pessoa: "Terminal ocupado, pegue outro".
- Ordem lógica dos 5 espaços: Persona → Pedido → Detalhe → Exigência → Reclamação final.
- Cores: 🟩 lugar certo, 🟨 verdadeira no lugar errado, ⬛ intrusa.
- Frases fixas: "Não ficou bom, faz de novo", "Quero um sistema completo para poder controlar o controle"; resposta da IA "Você tem razão... devemos seguir por outro caminho."; desistência "A IA desistiu de você e abriu um chamado para TI."; fim do dia "O expediente acabou e o prompt ficou no rascunho."; já jogou "Você já vibecodou hoje. Volte amanhã."
- Constantes (spec §6): `LAB_RACE_COST=10`, `LAB_RACE_MS=30_000`, `LAB_BUG_PENALTY_MS=3_000`, `LAB_BOX_TOKENS=15`, `LAB_BOX_POINTS=3`, `LAB_BOX_TIME_MS=5_000`, `LAB_ALL_REVEALED_PTS=5`, `LAB_SEND_COST=5`, `LAB_MAX_SENDS=6`, `LAB_PTS_BY_TRY=[30,25,20,15,10,5]`.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca commitar na `main`.

## Review Focus

1. Duas pessoas apertam E no mesmo terminal no mesmo tick → só a primeira abre; a segunda recebe "Terminal ocupado, pegue outro" (Task 2).
2. Cliente manda `labBox` rápido demais, depois do prazo ou mais vezes que o possível → caixas extras ignoradas; nada de tokens/pontos infinitos (Task 2).
3. Queda, convocação, alinhamento ou F5 no meio da corrida → corrida fechada com o que já foi revelado, terminal liberado; na montagem, progresso intacto e retomável em outro terminal (Tasks 2 e 3).
4. Fim do dia com montagem pela metade → descartada sem pontos nem `chamados`; no dia seguinte, desafio novo (Task 2).
5. Cartão corrompido que fica 🟩 → texto revelado; o envio vencedor com cartões corrompidos funciona (Task 2).

---

### Task 1: Conteúdo, constantes, tipos, mapa e missão `vibe`

**Files:**
- Create: `content/prompts.json`
- Modify: `shared/constants.ts`, `shared/types.ts`, `shared/map.ts`, `server/content.ts`, `server/missions.ts`, `content/missions.json`, `content/awards.json`, `server/state.ts` (Stats)
- Test: `tests/server/clock.test.ts` (validação de conteúdo), `tests/server/missions.test.ts`

**Interfaces:**
- Produces:
  - Constantes da spec §6 e `LAB_BOX_GAP_MS = 400` (intervalo mínimo entre caixas), `LAB_MAX_BOXES = 40`, `LAB_RACE_GRACE_MS = 2_000`, `LAB_TIME_BOX_MAX = 6` (no máximo 6 caixas de tempo por corrida), `LAB_BOX_WEIGHTS = { phrase: 55, tokens: 15, points: 15, time: 15 }`.
  - `shared/types.ts`: `MissionType` ganha `'vibe'`;
    ```ts
    export type LabColor = 'green' | 'yellow' | 'black';
    export interface LabCard { id: number; text: string | null } // null = corrompida
    export interface LabPublic {
      stage: 'race' | 'build' | 'done'; title: string; terminal: number | null;
      cards: LabCard[];               // gaveta + espaços (todas as cartas visíveis)
      slots: (number | null)[];       // 5 ids de carta
      sends: number; colors: LabColor[] | null; reply: string | null; won: boolean | null;
    }
    export type LabBox = { kind: 'phrase'; text: string } | { kind: 'tokens'; n: number } | { kind: 'points'; n: number } | { kind: 'time'; ms: number };
    export type LabAction = { type: 'place'; cardId: number; slot: number } | { type: 'swap'; a: number; b: number } | { type: 'return'; slot: number } | { type: 'send' };
    ```
    `PlayerPublic.lab: LabPublic | null` (só o dono exibe).
  - `shared/map.ts`: zona `vibecoding` com `open: true`; parede `t(26,1,1,28)` partida para abrir passagem na linha 7 (`t(26,1,1,6)`, `t(26,8,1,21)`); `labTerminals: [c(30,4), c(33,4), c(36,4)]` (posições exatas ficam com quem constrói, dentro de `t(27,1,12,13)`).
  - `server/content.ts`: `PromptRequest { id; title; phrases: string[] /*5, ordem certa*/; fakes: string[] /*2*/ }`, `PromptReplies { low; mid; high; win; giveUp: string[] }`, `Content.prompts: { requests: PromptRequest[]; replies: PromptReplies }`. Regras da spec §5 (≥3 pedidos, exatamente 5+2 frases não vazias sem repetir no pedido, cada lista de replies não vazia); `MISSION_TYPES` aceita `vibe`.
  - `server/missions.ts`: `dealMissions` escolhe também 1 missão `vibe` (3 missões); `toMission` para `vibe`: alvo `clamp(round(perPlayer × conectados), 1, conectados)`; mudancinha de `vibe` soma +1 limitado aos conectados; `onVibe(s)` soma progresso.
  - `Stats` ganha `apps`, `chamados`.
- Consumes: nada novo.

- [ ] **Step 1: testes que falham**
  - `clock.test.ts`: copiar `prompts.json` junto dos outros arquivos de conteúdo; `"prompts.json com pedido de 4 frases falha"`, `"prompts.json sem replies.giveUp falha"`, `"prompts.json com só 2 pedidos falha"`.
  - `missions.test.ts`: `"quadro tem 3 missões: colheita, Mina e Laboratório"`; `"alvo da vibe com perPlayer 0.6 e 5 conectados é 3"`; `"alvo da vibe nunca passa dos conectados (perPlayer 2, 2 conectados → 2)"`; `"mudancinha da vibe não passa dos conectados"`; `"onVibe soma progresso só na missão vibe"`.
- [ ] **Step 2:** `npx vitest run tests/server/clock.test.ts tests/server/missions.test.ts` → FAIL.
- [ ] **Step 3:** implementar. `content/prompts.json` com 3 pedidos provisórios (o da spec §5 e mais 2), replies com as frases fixas. `missions.json` ganha 2 missões `vibe` provisórias ("Entregar apps vibecodados", `perPlayer: 0.6`). `awards.json` ganha "Prompt Engineer Sênior" (`apps`) e "Abriu Chamado pra IA" (`chamados`). Ajustar fixtures que montam `Stats`/`PlayerPublic`.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json` → verdes.
- [ ] **Step 5:** commit "lab: conteúdo, mapa e missão vibe".

### Task 2: Regras do Laboratório no servidor (`server/lab.ts`)

**Files:**
- Create: `server/lab.ts`, `tests/server/lab.test.ts`
- Modify: `server/state.ts`

**Interfaces:**
- Consumes: Task 1 (tipos, constantes, `Content.prompts`, `onVibe`, `Stats.apps/chamados`).
- Produces (`server/state.ts`):
  ```ts
  export interface LabRun {
    requestId: string; title: string;
    /** order 0..4 verdadeira; -1 intrusa. Nunca sai do servidor. */
    cards: { id: number; text: string; order: number; revealed: boolean }[];
    revealQueue: number[];          // ids na ordem de revelação (embaralhada)
    stage: 'race' | 'build' | 'done';
    race: { elapsedMs: number; deadlineMs: number; boxes: number; timeBoxes: number; lastBoxAt: number } | null;
    slots: (number | null)[]; sends: number; colors: LabColor[] | null; reply: string | null; won: boolean | null;
  }
  ServerState.lab: { runs: Map<string, LabRun>; terminals: (string | null)[]; usedToday: string[] }
  ```
- Produces (`server/lab.ts`), todas puras, `rng` injetado:
  - `openTerminal(s, playerId, terminal, prompts, rng): { kind: 'race'; timeMs: number } | { kind: 'build' } | { kind: 'fail'; message: string }` — distância ≤ `INTERACT_RADIUS`; terminal ocupado → "Terminal ocupado, pegue outro"; `stage === 'done'` → "Você já vibecodou hoje. Volte amanhã."; sem run → sorteia pedido (sem repetir `usedToday` enquanto houver outros), cria run em `race` e ocupa o terminal; run em `build` → ocupa o terminal e volta à montagem. Cobrar tokens é do Game (Task 3).
  - `labBox(s, playerId, rng): LabBox | null` — só em `race`; ignora se `activeMs - lastBoxAt < LAB_BOX_GAP_MS`, se passou de `deadlineMs + LAB_RACE_GRACE_MS` ou se `boxes ≥ LAB_MAX_BOXES`. Sorteia por `LAB_BOX_WEIGHTS`; `time` acima de `LAB_TIME_BOX_MAX` vira `points`; `phrase` revela o próximo de `revealQueue`, e sem frases restantes vira `points`. `time` soma `LAB_BOX_TIME_MS` ao `deadlineMs`. Quando a última frase é revelada, a corrida termina (`finishRace`) e o retorno leva isso (o Game dá `LAB_ALL_REVEALED_PTS`).
  - `finishRace(s, playerId): boolean` — `race` → `build`; frases verdadeiras não reveladas viram cartas corrompidas (text `null` no público); intrusas não reveladas somem da gaveta. Mantém o terminal ocupado.
  - `labAction(s, playerId, a, replies, rng): { sent?: { colors: LabColor[]; won: boolean; gaveUp: boolean; sends: number } } | null` — só em `build` e com terminal ocupado por quem age; place/swap/return como no Quadro do Pântano (place em espaço cheio devolve o anterior à gaveta); `send` exige 5 espaços cheios: calcula cores, revela corrompidas que ficaram 🟩, `reply` sorteada por número de 🟩 (0–1 low, 2–3 mid, 4 high, 5 win); ganhou → `done`, `won = true`, `stats.apps++`, `onVibe`; 6º envio sem acertar → `done`, `won = false`, `reply` de `giveUp`, `stats.chamados++`. Cobrar `LAB_SEND_COST` e dar pontos é do Game.
  - `leaveTerminal(s, playerId): void` — libera o terminal; se em `race`, chama `finishRace` antes.
  - `tickLab(s, dtMs): string[]` — avança `race.elapsedMs`; corrida que passou de `deadlineMs + LAB_RACE_GRACE_MS` termina; devolve ids encerrados.
  - `endLabDay(s): string[]` — fecha corridas, descarta runs em `build` (sem stats), libera terminais; devolve ids cuja montagem foi descartada (para o aviso). `beginLabDay(s)` zera `runs`, `terminals`, `usedToday`.
  - `labPublic(s, playerId): LabPublic | null` — cartas reveladas + corrompidas (text `null`), nunca `order`.

- [ ] **Step 1: testes que falham** em `tests/server/lab.test.ts` (estado montado com `createInitialState` + jogador perto do terminal, `rng` determinístico):
  - `"abre corrida no terminal livre e ocupa o terminal"`; `"segundo jogador no mesmo terminal: Terminal ocupado, pegue outro"`; `"longe do terminal não abre"`.
  - `"depois de done: Você já vibecodou hoje. Volte amanhã."`; `"pedidos não repetem no mesmo dia enquanto houver outros"`.
  - `"labBox revela frases na ordem de revealQueue"`; `"caixas mais rápidas que LAB_BOX_GAP_MS são ignoradas"`; `"caixa depois do prazo é ignorada"`; `"caixa de tempo estende o prazo e vira pontos depois de LAB_TIME_BOX_MAX"`; `"revelar a última frase termina a corrida"`.
  - `"finishRace: verdadeiras não reveladas viram corrompidas, intrusas não reveladas somem"`.
  - `"send com espaço vazio é ignorado"`; `"cores: verde, amarelo, preto"`; `"corrompida em lugar certo revela o texto"`; `"acerto: done, won, stats.apps e progresso da missão vibe"`; `"6 envios errados: done, giveUp, stats.chamados"`.
  - `"place em espaço cheio devolve a carta anterior à gaveta"`; `"labAction de quem não está no terminal é ignorada"`.
  - `"leaveTerminal na corrida fecha com o revelado e libera o terminal"`; `"montagem fica guardada e retoma em outro terminal"`.
  - `"tickLab encerra corrida vencida"`; `"endLabDay descarta montagem sem stats e devolve os ids"`; `"beginLabDay zera o dia"`.
  - `"labPublic nunca expõe order nem texto de corrompida"`.
- [ ] **Step 2:** `npx vitest run tests/server/lab.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `server/lab.ts` e o campo `lab` em `createInitialState`/`resetToLobby`.
- [ ] **Step 4:** `npm test` → verde.
- [ ] **Step 5:** commit "lab: regras no servidor".

### Task 3: Ligação com o jogo (`Game`, protocolo, snapshot)

**Files:**
- Modify: `shared/protocol.ts`, `server/game.ts`, `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `InteractPayload` ganha `{ kind: 'terminal'; id: number }`.
  - Cliente → servidor: `labBox(): void`, `labRaceEnd(): void`, `labAction(a: LabAction): void`, `labLeave(): void`.
  - Servidor → cliente: `labRaceStart(r: { timeMs: number }): void`, `labBoxResult(b: LabBox): void`, `labRaceEnd(): void`.
  - `Game`: `interact` terminal → `openTerminal`; corrida cobra `LAB_RACE_COST` (sem tokens: `LIMIT_TOAST`, não abre); `labBox` aplica tokens (`p.tokens = min(max, +n)`), pontos (`award`) e repassa ao cliente; fim antecipado dá `LAB_ALL_REVEALED_PTS` e emite `labRaceEnd`; `labAction` `send` cobre `LAB_SEND_COST` antes (sem tokens: toast e nada acontece) e no acerto dá `LAB_PTS_BY_TRY[sends-1]` com toast "Deploy feito!"; `move` bloqueado enquanto o jogador ocupa um terminal; `disconnect`, chamada de convocação/alinhamento (`calledIds`) → `leaveTerminal` + `labRaceEnd` ao cliente; `onDayEnd` → `endLabDay` + toast "O expediente acabou e o prompt ficou no rascunho." para os descartados; `beginDay` → `beginLabDay`; reset → `beginLabDay`; `tick` → `tickLab` e emite `labRaceEnd` aos encerrados. Snapshot: `lab: labPublic(s, p.id)` e terminais ocupados `labTerminals: (string | null)[]` em `Snapshot`.
  - Todos os handlers novos em `guard()`; payload inválido ignorado.

- [ ] **Step 1: testes que falham** (`game.test.ts`, describe "Laboratório no Game"): `"terminal cobra LAB_RACE_COST e emite labRaceStart"`; `"sem tokens não abre a corrida"`; `"labBox de tokens soma até o máximo"`; `"send sem tokens não envia"`; `"acerto no 2º envio dá 25 pontos"`; `"convocação fecha a corrida e libera o terminal"`; `"fim do dia descarta montagem e avisa"`; `"move bloqueado no terminal"`; `"snapshot expõe lab do jogador e terminais"`. `socket.test.ts`: lixo em `labBox`, `labRaceEnd`, `labAction`, `labLeave` não derruba o servidor.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json` → verdes.
- [ ] **Step 5:** commit "lab: ligado ao jogo".

### Task 4: Lógica da corrida no cliente (`client/lab/race.ts`)

**Files:**
- Create: `client/lab/race.ts`, `tests/client/race.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Thing = { lane: 0 | 1 | 2; y: number; kind: 'bug' | 'box' };
  export interface RaceState { lane: 0|1|2; things: Thing[]; elapsedMs: number; timeLeftMs: number; blinkMs: number; speed: number; spawnMs: number; over: boolean }
  export function createRace(timeMs: number): RaceState;
  export function steer(st: RaceState, d: -1 | 1): void;                 // limitado a 0..2
  export function stepRace(st: RaceState, dtMs: number, rng: () => number): { hitBug: boolean; gotBox: boolean };
  export function addTime(st: RaceState, ms: number): void;
  ```
  Pista de 3 faixas, linhas novas no topo a cada `spawnMs`, **cada linha deixa pelo menos 1 faixa livre**; velocidade cresce com `elapsedMs`; bater em bug tira `LAB_BUG_PENALTY_MS` e dá 1 s de pisca (sem nova batida); `timeLeftMs ≤ 0` → `over`.

- [ ] **Step 1: testes que falham** em `tests/client/race.test.ts`: `"steer não sai das 3 faixas"`; `"toda linha gerada tem uma faixa livre"` (1000 passos com rng aleatório); `"bater em bug tira 3 s e pisca 1 s sem nova batida"`; `"pegar caixa devolve gotBox e remove a caixa"`; `"velocidade cresce com o tempo"`; `"acaba quando o tempo zera"`; `"addTime soma tempo"`.
- [ ] **Step 2:** `npx vitest run tests/client/race.test.ts` → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** verde.
- [ ] **Step 5:** commit "lab: lógica da corrida".

### Task 5: Tela do Laboratório, mapa, tutorial e ajuda

**Files:**
- Create: `client/ui/lab.ts`
- Modify: `client/scenes/WorldScene.ts`, `client/art.ts`, `client/ui/overlay.css`, `client/ui/help.ts`, `client/ui/board.ts`, `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `README.md`
- Test: `tests/client/tutorial.test.ts`

**Interfaces:**
- Consumes: Tasks 3 e 4; `dropAction` de `client/process/drag.ts` como modelo (a montagem do Lab tem sua própria tradução `labDropAction(from, to): LabAction | null` em `client/lab/drag.ts`, testada como a do Pântano).
- Produces:
  - Painel modal `client/ui/lab.ts` (`uiState.modal` enquanto aberto): fase corrida (tela verde de LCD, 3 faixas, carrinho, 🐛, 🎁, tempo, frases reveladas na lateral, ← →/A D) e fase montagem (5 espaços rotulados Persona/Pedido/Detalhe/Exigência/Reclamação final, gaveta, arrastar e soltar, botão "Enviar prompt (−5 🪙)", cores e resposta da IA, contagem de envios, resultado). Esc/✕ → `labLeave`.
  - WorldScene: 3 terminais desenhados, alvo `terminal` com prompt "E: Terminal de Vibecoding" (ou "ocupado"), placa da zona aberta.
  - Tutorial `laboratorio` (entrar na zona `vibecoding`), cartão animado (carrinho desviando, caixa virando frase, três cores). Ajuda: 🐛, 🎁, 🟩🟨⬛. Quadro: "👉 Como fazer" da missão `vibe`. README: seção do Laboratório e `prompts.json` na tabela de conteúdo.

- [ ] **Step 1: testes que falham**: `tests/client/tutorial.test.ts` `"entrar no Laboratório mostra o cartão laboratorio"`; `tests/client/labDrag.test.ts` (gaveta → espaço = place, espaço → espaço = swap, espaço → gaveta = return, mesmo espaço = null).
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` + `npx tsc -p tsconfig.json` verdes. Verificar no navegador com `npm run dev` e 2 abas: entrar no Lab, abrir terminal, correr (desviar, pegar caixas, ver frase), montar e enviar até acertar ou desistir; segunda pessoa vê "Terminal ocupado"; voltar no mesmo dia mostra "Você já vibecodou hoje".
- [ ] **Step 5:** commit "lab: tela, mapa e tutorial".

### Task 6: Piadas com o usuário e publicação

- [ ] Mostrar ao usuário os pedidos, frases, intrusas, respostas da IA, missões e prêmios; aplicar o que ele mudar (8 a 10 pedidos no fim).
- [ ] `npm test` verde; enviar o branch `laboratorio-vibecoding`; passar link e texto do PR; depois do merge, verificar o Render.
