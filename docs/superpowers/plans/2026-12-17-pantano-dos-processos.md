# Pântano dos Processos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Abrir o Pântano dos Processos: entrevistar 4 personagens para juntar post-its (5 etapas verdadeiras + 2 falsas por dia), passar post-its entre colegas e montar o fluxograma em grupo no Quadro do Processo, com recompensa em ⭐, Moral, menos "mudancinha" e manchete garantida.

**Architecture:** Um módulo puro novo, `server/process.ts` (processo do dia, onde está cada post-it, entrevista, passar, quadro, guarda da mão offline), ticado por `Game.tick` como `mine.ts`. O `Game` faz a ligação com tokens, pontos, Moral, missões e daily. O quadro e as mãos vão no snapshot; se um post-it é verdadeiro e sua posição nunca saem do servidor. O cliente desenha a zona na `WorldScene` e o painel do quadro em DOM (`client/ui/process.ts`).

**Tech Stack:** O mesmo: Node 20+, TypeScript, Express, Socket.IO 4, Phaser 3, Vite, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-pantano-dos-processos-design.md](../specs/2026-12-17-pantano-dos-processos-design.md). Complementa os specs anteriores na mesma pasta.

## Global Constraints

- Branch de trabalho: `pantano-dos-processos`. A `main` está no ar no Render e não recebe commits diretos.
- Interface em PT-BR; identificadores em inglês.
- Todos os números da spec (seção 6) ficam em `shared/constants.ts` com os valores exatos.
- O servidor é a fonte da verdade dos post-its. Nem o snapshot nem eventos expõem se um post-it é verdadeiro nem sua ordem; ids de post-it são sorteados a cada dia.
- Timers novos (espera da validação, guarda da mão offline) avançam só por `Game.tick(dtMs)` na fase `day`, que não roda com `paused`/`autoPaused`.
- Textos de piada só em `content/*.json`, validados por `loadContent` (erros apontam arquivo e item `#n`).
- Nenhum handler de socket pode lançar exceção: os eventos novos entram no `guard()` de `server/index.ts`.
- Personagens são cargos genéricos, nunca pessoas reais.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Vazamento da resposta:** nada no snapshot (nem em toasts antes de descartar/validar) permite saber se um post-it é verdadeiro ou sua posição; ids não seguem a ordem. *(Task 2 e Task 3)*
2. **Dono da mão:** colocar ou descartar post-it da mão de outra pessoa, agir longe do quadro, agir com o processo já mapeado ou com payload inválido não tem efeito. *(Task 2 e Task 3)*
3. **Quem cai:** a mão fica guardada 30 s de jogo (pausa não conta), reconectar zera a contagem, depois disso volta aos personagens; post-its no quadro continuam creditados a quem saiu. *(Task 2 e Task 3)*
4. **Validação:** com espaço vazio é recusada; a espera de 5 s é do time; etapa falsa no quadro conta como errada. *(Task 2)*
5. **Troca de dia e reset:** dia novo traz processo novo sem repetir na sessão enquanto houver inéditos; mãos e quadro somem; reset limpa tudo. *(Task 2 e Task 3)*

---

## Constantes (acrescentar a `shared/constants.ts`)

```ts
// Pântano dos Processos
export const PROCESS_STEPS = 5, PROCESS_FAKES = 2;
export const NPC_COUNT = 4;
export const TOKENS_INTERVIEW = 5;
export const PTS_INTERVIEW = 1, PTS_DISCARD_FAKE = 2, PTS_PROCESS_PER_POSTIT = 5;
export const MORAL_PROCESS_DONE = 10;
export const MUDANCINHA_CHANCE_MAPPED = 0.10;
export const VALIDATE_COOLDOWN_MS = 5_000;
export const POSTIT_HOLD_OFFLINE_MS = 30_000;
export const BOARD_RADIUS = 80; // px; o quadro é maior que um canteiro
export const ASIDE_CHANCE = 0.3;
export const PROCESS_HEADLINE = 'Processo mapeado com sucesso: ninguém o segue';
```

## Tipos (mudanças)

- `shared/types.ts`:
  - `export interface Postit { id: number; text: string }`.
  - `PlayerPublic` + `hand: Postit[]`.
  - `export type ProcessSlot = { postit: Postit; placedBy: string } | null`.
  - `export interface NpcPublic { id: number; x: number; y: number; name: string; left: number }`.
  - `export interface ProcessPublic { name: string; slots: ProcessSlot[]; mapped: boolean; cooldownMs: number; npcs: NpcPublic[] }`.
  - `Snapshot` + `process: ProcessPublic | null`.
  - `export type BoardAction = { type: 'place'; postitId: number; slot: number } | { type: 'swap'; a: number; b: number } | { type: 'return'; slot: number } | { type: 'discard'; postitId: number } | { type: 'validate' }`.
- `shared/protocol.ts`: `InteractPayload` + `{ kind: 'npc'; id: number }`; `ClientToServer` + `passPostits(): void; boardAction(a: BoardAction): void`.
- `server/state.ts`:
  - `PostitAt = { kind: 'npc'; npc: number } | { kind: 'hand'; playerId: string } | { kind: 'slot'; slot: number; placedBy: string } | { kind: 'trash' }`.
  - `ServerPostit = Postit & { order: number /* 0..4 verdadeira, -1 falsa */; at: PostitAt }`.
  - `ActiveProcess = { templateId: string; name: string; postits: ServerPostit[]; mapped: boolean; cooldownMs: number }`.
  - `ServerState` + `process: ActiveProcess | null; usedProcesses: string[]`.
  - `ServerPlayer` + `offlineMs: number` (em `freshPlayerScore()`).
  - `Stats` + `interviews`, `fakesDiscarded`, `realsDiscarded`.
- `server/content.ts`: `ProcessTemplate = { id: string; name: string; steps: string[]; fakes: string[] }`; `NpcTemplate = { name: string; lines: string[]; asides: string[] }`; `Content` + `processes`, `npcs`.

---

### Task 1: Mapa, tipos, constantes e conteúdo

**Files:**
- Modify: `shared/map.ts`, `shared/constants.ts`, `shared/types.ts`, `shared/protocol.ts`, `server/state.ts`, `server/clock.ts`, `server/content.ts`, `server/game.ts` (só snapshot e o que o tsc pedir), `content/awards.json`
- Create: `content/processes.json`, `content/npcs.json`
- Test: `tests/shared/map.test.ts`, `tests/server/clock.test.ts`

**Interfaces:**
- Produces:
  - Zona `processos` com `open: true` e sem `sign`; parede nova `t(13, 24, 1, 5)` (a boca fica em (13,23), lateral do Escritório; a parede de cima `t(1, 22, 12, 1)` continua).
  - `MAP.npcs: { id: number; x: number; y: number }[]` = `c(2,24)`, `c(2,27)`, `c(11,27)`, `c(11,24)`; `MAP.processBoard` = `c(7,24)`.
  - `loadContent` valida: `processes.json` com pelo menos 5 processos, `id` únicos, `name` não vazio, `steps` com exatamente `PROCESS_STEPS` textos e `fakes` com exatamente `PROCESS_FAKES`, todos os 7 textos não vazios e distintos entre si; `npcs.json` com exatamente `NPC_COUNT` personagens, `name` não vazio, `lines` não vazia, `asides` lista (pode ser vazia).
  - `createInitialState` e `resetToLobby`: `process: null`, `usedProcesses: []`.
- Conteúdo provisório: 5 processos ("Solicitar acesso ao sistema", "Pedir reembolso", "Aprovar um dashboard novo", "Contratar uma ferramenta", "Mudar uma coluna no relatório"), os 4 personagens da conversa ("Analista do Financeiro", "Gerente que aprovou o processo em 2019", "Estagiário que faz tudo de verdade", "Pessoa que diz 'sempre foi assim'") e os 3 prêmios da seção 4.8 no começo de `awards.json` (`stat`: `interviews`, `fakesDiscarded`, `realsDiscarded`).

- [ ] **Step 1: Testes que falham.**
  - map: `zona processos aberta`; `4 personagens e o quadro dentro da zona processos, sem colidir`; `cada personagem a mais de BOARD_RADIUS do quadro`; `boca (13,23) não colide; (13,26) colide`.
  - clock (conteúdo): `processo com 4 etapas falha apontando o item`; `processo com texto repetido entre steps e fakes falha`; `menos de 5 processos falha`; `npcs.json com 3 personagens falha`; `conteúdo real carrega com processes e npcs`.
- [ ] **Step 2:** `npx vitest run tests/shared/map.test.ts tests/server/clock.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Snapshot: `hand: []` e `process: null` por enquanto (Task 3 preenche).
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json`. Esperado: PASS (ajustar fixtures que montam `ServerPlayer`/`Stats` à mão).
- [ ] **Step 5:** Commit "pântano: mapa, tipos e conteúdo".

---

### Task 2: `server/process.ts`

**Files:**
- Create: `server/process.ts`
- Test: `tests/server/process.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `dealProcess(s, templates: ProcessTemplate[], rng): void`: sorteia um modelo fora de `s.usedProcesses` (se todos usados, zera a lista e sorteia de todos), registra o id, cria 7 post-its com ids = permutação aleatória de 1..7 (sem relação com a ordem), `order` 0..4 para as etapas e −1 para as falsas, e distribui 2,2,2,1 entre os personagens em ordem embaralhada. `mapped: false`, `cooldownMs: 0`.
  - `npcLeft(s, npcId): number`.
  - `interview(s, playerId, npcId, rng, npcs: NpcTemplate[]): { ok: boolean; gave: boolean; message: string }`. `ok: false` (sem efeito) se não há processo, id inválido, `frozen` ou distância > `INTERACT_RADIUS` ("Chegue mais perto"). Personagem sem post-its ou processo mapeado: `gave: false`, mensagem só com uma fala. Senão move um post-it aleatório desse personagem para a mão, `stats.interviews++`, mensagem `🗣️ <cargo>: "<fala>" → 📝 <texto>`, mais ` (<brinde>)` com chance `ASIDE_CHANCE` se `asides` não vazia.
  - `passPostits(s, fromId): { ok: boolean; toId?: string; count: number; message: string }`: colega conectado mais próximo dentro de `INTERACT_RADIUS`; mão vazia ou ninguém perto → `ok: false` com mensagem ("Nenhum post-it na mão" / "Chegue perto de um colega"). Move todos os post-its da mão.
  - `boardAction(s, playerId, a: BoardAction, rng): BoardOutcome`, com `BoardOutcome = { ok: false; message: string } | { ok: true; discard?: 'fake' | 'real'; validation?: { correct: number; mapped: boolean; credits: Record<string, number> } }`. Recusa se: sem processo, mapeado, `frozen`, distância ao quadro > `BOARD_RADIUS`, payload inválido (tipos/índices fora de `[0, PROCESS_STEPS)`).
    - `place`: post-it precisa estar na mão do próprio jogador e o espaço vazio.
    - `swap`: troca o conteúdo de dois espaços (vazios incluídos), mantendo `placedBy`.
    - `return`: post-it do espaço volta para a mão de `placedBy` se conectado; senão para a mão de quem clicou.
    - `discard`: post-it da própria mão; falso → `trash`, `stats.fakesDiscarded++`, `discard: 'fake'`; verdadeiro → volta para personagem aleatório, `stats.realsDiscarded++`, `discard: 'real'`.
    - `validate`: recusa com espaço vazio ("Preencha os 5 espaços") ou `cooldownMs > 0` ("Aguarde para validar de novo"). Conta espaços com `order === slot`; põe `cooldownMs = VALIDATE_COOLDOWN_MS`; 5 certas → `mapped = true` e `credits` = post-its por `placedBy`.
  - `tickProcess(s, dtMs, rng): void`: desconta `cooldownMs` (mínimo 0); para cada jogador, conectado → `offlineMs = 0`; desconectado com post-its na mão → `offlineMs += dtMs` e, ao chegar a `POSTIT_HOLD_OFFLINE_MS`, a mão volta para personagens aleatórios.
  - `processPublic(s, npcs: NpcTemplate[]): ProcessPublic | null`; `handOf(s, playerId): Postit[]`. Nenhum dos dois inclui `order` nem `at`.

- [ ] **Step 1: Testes que falham** em `tests/server/process.test.ts` (rng controlado):
  - `dealProcess cria 7 post-its, 5 verdadeiros e 2 falsos, distribuídos 2,2,2,1`.
  - `ids dos post-its não seguem a ordem das etapas` (com rng fixo, ids das etapas 0..4 ≠ 1..5).
  - `dias seguidos não repetem processo até esgotar; depois recomeça`.
  - `entrevistar perto dá 1 post-it e conta interviews`; `longe não faz nada`; `personagem vazio só fala (gave false)`.
  - `passar move a mão inteira para o colega mais próximo`; `sem ninguém perto recusa`; `colega desconectado não recebe`.
  - `colocar post-it da mão de outra pessoa é recusado`; `colocar em espaço ocupado é recusado`; `longe do quadro é recusado`; `payload com índice fora da faixa é recusado`.
  - `swap troca espaços mantendo quem colocou`; `return devolve para quem colocou; se desconectado, para quem clicou`.
  - `descartar falso vai para a lixeira e conta fakesDiscarded`; `descartar verdadeiro volta para um personagem e conta realsDiscarded`.
  - `validar com espaço vazio é recusado`; `validação conta acertos e falso no quadro é erro`; `espera de 5 s vale para o time`; `5 certas mapeia e credita por quem colocou`; `mapeado recusa novas ações`.
  - `mão de quem caiu fica 30 s e depois volta aos personagens`; `reconectar antes zera a contagem`.
  - `processPublic e handOf não contêm order nem at` (`JSON.stringify` sem `"order"` e sem `"at"`).
- [ ] **Step 2:** `npx vitest run tests/server/process.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit "pântano: processo, entrevista e quadro".

---

### Task 3: Ligação no `Game`, missões, socket e prêmios

**Files:**
- Modify: `server/game.ts`, `server/missions.ts`, `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/missions.test.ts`, `tests/server/socket.test.ts`, `tests/server/awards.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - `beginDay`: `dealProcess`. `onDayEnd`: manchete = `PROCESS_HEADLINE` se `s.process?.mapped`, senão sorteada como hoje.
  - `Game.interact` `kind: 'npc'`: se `npcLeft > 0` e `!canAct(p)` → `LIMIT_TOAST`; `interview`; `gave` → `spendTokens(TOKENS_INTERVIEW)` e `award(PTS_INTERVIEW)`; toast da mensagem para o jogador.
  - `Game.passPostits(socketId)`: bloqueado fora de `day`, em pausa, limpando, ou convocado ainda não chegado (`summon.phase === 'calling'` e no `calledIds` sem estar no `arrivedIds`). Ok → toast para os dois ("📝 Você passou N post-its para <nome>" / "📝 <nome> te passou N post-its").
  - `Game.boardAction(socketId, a)`: bloqueado fora de `day`, em pausa ou limpando. Recusa → toast para o jogador. `discard` → toast "👻 Etapa fantasma descartada!" + `award(PTS_DISCARD_FAKE)`, ou "😬 Essa era de verdade, voltou para alguém". `validation` não mapeada → toast geral "🗂️ Fluxo validado: N de 5 certas"; mapeada → `award(PTS_PROCESS_PER_POSTIT × n)` para cada id em `credits` (mesmo desconectado), `addMoral(MORAL_PROCESS_DONE)`, banner "🗂️ Processo mapeado!" com texto `PROCESS_HEADLINE`.
  - `Game.tick` (fase `day`): `tickProcess` depois do `tickMine`.
  - `missions.ts`: a chance da mudancinha é `s.process?.mapped ? MUDANCINHA_CHANCE_MAPPED : MUDANCINHA_CHANCE`.
  - Snapshot: `hand: handOf(s, p.id)` por jogador e `process: processPublic(s, this.content.npcs)`.
  - `index.ts`: `passPostits` e `boardAction` com `guard`.

- [ ] **Step 1: Testes que falham.**
  - game: `entrevistar gasta 5 tokens e dá 1 ⭐`; `personagem vazio não gasta token`; `sem tokens com personagem cheio mostra o limite`; `passar durante convocação pendente é bloqueado`; `descartar falso dá 2 ⭐`; `mapear dá 5 ⭐ por post-it a cada um, +10 de Moral e banner`; `quem caiu recebe os pontos do que colocou`; `daily do dia mapeado usa PROCESS_HEADLINE`; `dia novo troca o processo e esvazia mãos e quadro`; `reset volta process para null`; `pausa não conta a guarda da mão offline`; `snapshot não revela verdade nem ordem` (`JSON.stringify(snapshot)` sem `"order"`).
  - missions: `com processo mapeado a mudancinha usa 10%` (rng 0.15 não dispara; 0.05 dispara).
  - socket: acrescentar `'passPostits'` e `'boardAction'` ao teste de lixo.
  - awards: `quem descarta mais falsos leva "Caçador(a) de Etapa Fantasma"`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json`. Esperado: PASS.
- [ ] **Step 5:** Commit "pântano: ligação no jogo".

---

### Task 4: Cliente

**Files:**
- Modify: `client/art.ts`, `client/scenes/WorldScene.ts`, `client/ui/hud.ts`, `client/ui/lobby.ts`, `client/ui/overlay.css`
- Create: `client/ui/process.ts`

- [ ] **Step 1: Arte e mapa.** Texturas por código: `swamp-floor`, `npc-0..3` (bonecos com acessório por cargo), `process-board` (cavalete com post-its). Zona `processos` sem "em obras": chão de pântano, título "🗂️ Pântano dos Processos", personagens com o nome em cima e um contador `📝 n` quando ainda têm post-its, quadro com rótulo "Quadro do Processo".
- [ ] **Step 2: Interação.** `findTarget` ganha `npc` (o mais perto dentro de `INTERACT_RADIUS`) e `board` (dentro de `BOARD_RADIUS`). Prompts: "E: Entrevistar <cargo>", "E: Abrir o Quadro". E no personagem manda `interact { kind: 'npc', id }`; E no quadro abre o painel local. Com colega dentro de `INTERACT_RADIUS` e mão não vazia: prompt extra "T: Passar post-its para <nome>"; T manda `passPostits` (ignorado com `uiState.typing` ou `uiState.modal`).
- [ ] **Step 3: Painel** (`process.ts`): nome do processo, 5 espaços, mão do jogador, Lixeira e Validar, re-renderizado a cada snapshot. Clique num post-it da mão seleciona; clique num espaço vazio coloca, na Lixeira descarta. Clique em dois espaços ocupados troca; botão "↩" num espaço devolve. Validar desabilitado com espaço vazio ou em espera (mostra segundos). Mapeado: fluxo completo e "✅ Mapeado". Esc fecha; fecha sozinho se a fase sair de `day`, se o jogador for convocado ou se se afastar além de `BOARD_RADIUS`. `uiState.modal = true` enquanto aberto.
- [ ] **Step 4: HUD e lobby.** Linhas `🗂️ <processo>: N/5 no quadro` (ou `✅ mapeado`) e `📝 n post-its`. Lobby: "🗂️ No Pântano, entreviste os personagens e montem juntos o fluxo no Quadro. Cuidado com as etapas fantasmas!".
- [ ] **Step 5:** `npx tsc -p tsconfig.json`. Esperado: exit 0.
- [ ] **Step 6: Verificar** com `DEBUG_SPEED=3 npm run dev` e 2 abas (Playwright, `window.__vale` e `window.__game`): entrevistar até esvaziar os personagens; passar post-its de uma aba para a outra; colocar, trocar, devolver, descartar; validar errado (toast "N de 5") e depois certo usando a ordem do conteúdo; ver banner, ⭐ e HUD. Screenshots.
- [ ] **Step 7:** Commit "pântano: cliente".

---

### Task 5: Piadas com o usuário, docs e deploy

**Files:**
- Modify: `content/processes.json`, `content/npcs.json`, `content/awards.json`, `README.md`

- [ ] **Step 1:** Sessão com o usuário para reescrever processos, etapas falsas, falas e prêmios. Rodar `npm test`.
- [ ] **Step 2:** README: seção "Pântano dos Processos" (5 linhas) e as linhas de `processes.json` e `npcs.json` na tabela de conteúdo.
- [ ] **Step 3:** Commit "pântano: piadas e docs".
- [ ] **Step 4: Deploy com o usuário.** `git push -u origin pantano-dos-processos`; o usuário abre o PR e faz o merge; verificar `/health`, o bundle novo e a entrada com código errado no Render.
