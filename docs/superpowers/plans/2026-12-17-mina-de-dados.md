# Mina de Dados: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Abrir a Mina de Dados como cadeia de produção: minerar blocos → limpar arquivos num minijogo de 5 s → regar canteiros com dados limpos (crescem 2× e dão bônus) ou duvidosos (+5 na hora, número errado e −3 de Moral na colheita).

**Architecture:** Um módulo puro novo, `server/mine.ts` (blocos, mochila, minijogo de limpeza), ticado por `Game.tick` como os outros. A Plantação (`farm.ts`) ganha o `boost` do canteiro; as missões ganham os tipos `clean` e `clean-harvest`. O minijogo é privado: o servidor manda o caso só para o jogador (`cleanCase`) e nunca manda a resposta antes dela (`cleanResult`). O cliente desenha a Mina na `WorldScene` e o minijogo em DOM (`client/ui/clean.ts`).

**Tech Stack:** O mesmo: Node 20+, TypeScript, Express, Socket.IO 4, Phaser 3, Vite, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-mina-de-dados-design.md](../specs/2026-12-17-mina-de-dados-design.md). Complementa os dois specs anteriores na mesma pasta.

## Global Constraints

- Branch de trabalho: `mina-de-dados`. A `main` está no ar no Render e não recebe commits diretos.
- Interface em PT-BR; identificadores em inglês.
- Todos os números da spec (seção 6) ficam em `shared/constants.ts` com os valores exatos.
- O servidor é a fonte da verdade da mochila, dos blocos e do minijogo. O snapshot nunca expõe `defectId` nem a resposta certa.
- Timers novos (renascimento dos blocos, relógio do minijogo) avançam só por `Game.tick(dtMs)` na fase `day`, que não roda com `paused`/`autoPaused`.
- Textos de piada só em `content/*.json`, validados por `loadContent` (erros apontam arquivo e item `#n`).
- Nenhum handler de socket pode lançar exceção: o evento novo entra no `guard()` de `server/index.ts`.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Minijogo interrompido** (convocação do jogador, desconexão, fim do dia, reset): os 5 tokens voltam, o arquivo continua bruto/duvidoso e a estação fica livre. *(Task 4)*
2. **Respostas fora de hora**: resposta depois do tempo, de quem não está limpando, repetida ou com índice inválido é ignorada sem efeito. *(Task 2 e Task 4)*
3. **Mochila cheia**: com 3 arquivos de dados o bloco não quebra, não gasta token e não renasce; dashboards não contam. *(Task 2)*
4. **Canteiro já marcado**: regar de novo não gasta arquivo nem troca a marca; o +5 dos duvidosos sai uma vez por canteiro. *(Task 3 e Task 4)*
5. **Vazamento da resposta**: nem o snapshot nem o `cleanCase` contêm `defectId` ou o índice certo. *(Task 4)*

---

## Constantes (acrescentar a `shared/constants.ts`)

```ts
// Mina de Dados
export const MINE_BLOCKS = 12;
export const BLOCK_RESPAWN_MS = 60_000;
export const BAG_DATA_MAX = 3;
export const CLEAN_TIME_MS = 5_000;
export const CLEAN_RESULT_MS = 1_500; // só cliente
export const CLEAN_OPTIONS = 3;
export const PTS_MINE = 1, PTS_CLEAN_OK = 5, PTS_BOOST_HARVEST = 5, PTS_DUBIOUS_WATER = 5;
export const BOOST_GROWTH_MULT = 2;
export const MORAL_DUBIOUS_HARVEST = -3;
export const DUBIOUS_DASHBOARD_NAME = '📉 Dashboard com número errado';
```

## Tipos (mudanças)

- `shared/types.ts`:
  - `export type DataKind = 'raw' | 'clean' | 'dubious'`; `export interface DataFile { kind: DataKind; name: string }`.
  - `PlayerPublic` + `bag: DataFile[]`.
  - `Plot` + `boost: 'clean' | 'dubious' | null`.
  - `export interface MineBlock { id: number; x: number; y: number; ready: boolean }`.
  - `Mission.type`: `'harvest' | 'meeting' | 'clean' | 'clean-harvest'`.
  - `export interface CleanCase { file: string; header: string[]; rows: string[][]; options: string[]; timeMs: number }`.
  - `export interface CleanResult { ok: boolean; correct: string; cancelled?: boolean }` (`correct` é o `label` do defeito; vazio se `cancelled`).
  - `Snapshot` + `blocks: MineBlock[]; station: { busyBy: string | null }`.
- `server/state.ts`:
  - `ServerDataFile = DataFile & { defectId: string }`; `ServerPlayer.bag: ServerDataFile[]` (entra em `freshPlayerScore()`, então join e reset começam com `[]`).
  - `Stats` + `blocksMined`, `cleansOk`, `dubiousUsed`.
  - `ServerState` + `blocks: { id: number; x: number; y: number; respawnMs: number }[]` (pronto quando `respawnMs <= 0`) e `cleaning: ActiveClean | null`, com `ActiveClean = { playerId: string; bagIndex: number; correct: number; remainingMs: number }`.
  - `initialBlocks()` a partir de `MAP.mineBlocks`; `createInitialState` e `resetToLobby` usam `initialBlocks()` e `cleaning: null`.
- `shared/protocol.ts`:
  - `InteractPayload = { kind: 'plot'; id: number; expect?: PlotState } | { kind: 'block'; id: number } | { kind: 'station' }`.
  - `ClientToServer.cleanAnswer(choice: number): void`.
  - `ServerToClient.cleanCase(c: CleanCase): void; cleanResult(r: CleanResult): void`.

---

### Task 1: Mapa, tipos, constantes e conteúdo

**Files:**
- Modify: `shared/map.ts`, `shared/constants.ts`, `shared/types.ts`, `shared/protocol.ts`, `server/state.ts`, `server/clock.ts`, `server/content.ts`, `server/game.ts` (só o snapshot e o que o tsc pedir), `content/missions.json`, `content/awards.json`
- Create: `content/defects.json`, `content/files.json`
- Test: `tests/shared/map.test.ts`, `tests/server/clock.test.ts` (validação do conteúdo)

**Interfaces:**
- Produces:
  - `MAP.mineBlocks: { id: number; x: number; y: number }[]` (12, centros de tile dentro da zona `mina`: colunas 2,4,6,8,10 nas linhas 2 e 4, mais (2,6) e (4,6)); `MAP.station: { x: number; y: number }` = `c(12, 5)`; zona `mina` com `open: true` e sem `sign`; parede nova `t(13, 1, 1, 5)`.
  - `DefectTemplate = { id: string; label: string; header: string[]; rows: string[][] }`; `Content` + `defects: DefectTemplate[]` e `files: string[]`.
  - `MissionTemplate.type` aceita `'clean'` e `'clean-harvest'`.
- Validação nova: `defects.json` com pelo menos `CLEAN_OPTIONS` defeitos, `id` únicos, `header` não vazio e cada linha com o mesmo tamanho do `header`; `files.json` lista de textos não vazia; `missions.json` precisa de uma missão `clean` disponível no dia 1 (além das de `harvest` e `meeting`).
- Conteúdo provisório: os 8 defeitos da seção 4.4 da spec, ~10 nomes de arquivo, 2 missões `clean` ("Base pra ontem", dia 1) e 1 `clean-harvest` ("Dashboard da Diretoria", `fromDay: 2`), e os 3 prêmios da seção 4.7 no começo de `awards.json`.

- [ ] **Step 1: Testes que falham.**
  - map: `12 blocos dentro da zona mina, sem colidir com parede`; `estação dentro da zona mina e a menos de 2 tiles da boca (13,6)`; `boca da mina (13,6) não colide; (13,3) colide`; `zona mina aberta`.
  - clock (conteúdo): `defects.json com linha de tamanho errado falha apontando o item`; `defects.json com só 2 defeitos falha`; `files.json vazio falha`; `missions.json sem clean no dia 1 falha`; `conteúdo real carrega com defects e files`.
- [ ] **Step 2:** `npx vitest run tests/shared/map.test.ts tests/server/clock.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. O snapshot passa a incluir `bag` (sem `defectId`), `boost` nos plots, `blocks` com `ready` e `station.busyBy` (= `s.cleaning?.playerId ?? null`).
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json`. Esperado: PASS (ajustar fixtures de teste que montam `ServerPlayer`/`Plot` à mão).
- [ ] **Step 5:** Commit "mina: mapa, tipos e conteúdo".

---

### Task 2: `server/mine.ts`: minerar e limpar

**Files:**
- Create: `server/mine.ts`
- Test: `tests/server/mine.test.ts`

**Interfaces:**
- Consumes: Task 1, `INTERACT_RADIUS`.
- Produces:
  - `mineBlock(s, playerId, blockId, rng, files: string[], defects: DefectTemplate[]): { ok: boolean; message: string }`. Recusa (sem efeito) se: bloco inexistente ou não pronto ("Esse bloco já foi minerado"), distância > `INTERACT_RADIUS` ("Chegue mais perto"), `frozen`, ou `bag.length >= BAG_DATA_MAX` ("🎒 Mochila cheia: limpe ou use seus dados"). Se ok: empurra `{ kind: 'raw', name: <arquivo sorteado>, defectId: <defeito sorteado> }`, `respawnMs = BLOCK_RESPAWN_MS`, `stats.blocksMined++`, mensagem `⛏️ Minerou: <nome>`.
  - `startClean(s, playerId, rng, defects): { ok: true; case: CleanCase } | { ok: false; message: string }`. Recusa se: longe da estação ("Chegue mais perto"), `frozen`, estação ocupada ("🧹 Estação ocupada: alguém está limpando"), ou sem arquivo bruto/duvidoso ("Nada para limpar: minere dados primeiro"). Escolhe o primeiro `raw` da mochila, senão o primeiro `dubious`. Opções: o defeito certo + `CLEAN_OPTIONS − 1` outros distintos sorteados, embaralhados com `rng`. Grava `s.cleaning = { playerId, bagIndex, correct, remainingMs: CLEAN_TIME_MS }`. O `CleanCase` leva `file`, `header`, `rows`, `options` (labels) e `timeMs`.
  - `answerClean(s, playerId, choice, defects): CleanResult | null`. `null` se não há limpeza desse jogador ou `choice` não é inteiro em `[0, CLEAN_OPTIONS)`. Acerto: o arquivo vira `clean`, `stats.cleansOk++`. Erro: vira `dubious`. Limpa `s.cleaning`. `correct` = label do defeito.
  - `tickMine(s, dtMs, defects): { playerId: string; result: CleanResult } | null`: desconta `respawnMs` dos blocos (mínimo 0) e o `remainingMs` da limpeza; se o tempo acabou, resolve como erro e devolve o resultado para o `Game` avisar o jogador.
  - `cancelClean(s): string | null`: se há limpeza, limpa `s.cleaning` sem mudar o arquivo e devolve o `playerId` (o `Game` devolve os tokens e avisa).
  - `dataCount(p): number` = `p.bag.length`.

- [ ] **Step 1: Testes que falham** em `tests/server/mine.test.ts` (rng controlado):
  - `minerar perto de bloco pronto põe arquivo bruto na mochila e agenda renascimento`.
  - `bloco minerado não quebra de novo até renascer; renasce após BLOCK_RESPAWN_MS`.
  - `longe do bloco não minera`.
  - `mochila com 3 arquivos não minera e o bloco continua pronto`.
  - `dashboards no inventário não contam para a mochila`.
  - `startClean escolhe bruto antes de duvidoso e devolve 3 opções distintas com a certa entre elas`.
  - `o CleanCase não contém o defectId nem o índice certo` (só `file/header/rows/options/timeMs`).
  - `estação ocupada recusa um segundo jogador`.
  - `sem arquivo para limpar recusa com mensagem`.
  - `acerto vira clean e conta cleansOk; erro vira dubious`.
  - `resposta de outro jogador, repetida ou com índice inválido retorna null sem efeito`.
  - `tempo acabou: tickMine resolve como erro e libera a estação`.
  - `cancelClean devolve o jogador e mantém o arquivo como estava` (bruto e duvidoso).
  - `limpar de novo um duvidoso pode virar clean`.
- [ ] **Step 2:** `npx vitest run tests/server/mine.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit "mina: minerar e limpar".

---

### Task 3: Plantação com dados e missões da Mina

**Files:**
- Modify: `server/farm.ts`, `server/missions.ts`
- Test: `tests/server/farm.test.ts`, `tests/server/missions.test.ts`

**Interfaces:**
- Produces:
  - `interactPlot` (caso `growing`): se `plot.boost === null` e a mochila tem `clean` ou `dubious`, remove o primeiro `clean` (senão o primeiro `dubious`), marca `plot.boost` e devolve `applied: 'clean' | 'dubious'` no `InteractResult`; mensagem "Regado com dados limpos 💎" / "Regado com dados duvidosos ⚠️". Canteiro já marcado: rega comum, sem gastar arquivo.
  - `tickFarm`: crescimento molhado multiplicado por `BOOST_GROWTH_MULT` quando `boost !== null`.
  - Colheita: `InteractResult.boost` = marca do canteiro colhido; com `dubious`, o item do inventário se chama `DUBIOUS_DASHBOARD_NAME`. `resetPlot` zera `boost`.
  - `missions.ts`:
    - `toMission`: `clean` e `clean-harvest` usam o mesmo alvo da colheita (`max(2, perPlayer × conectados)`).
    - `dealMissions`: 1 `harvest`, 1 `meeting` e 1 da Mina (`clean` no dia 1; do dia 2 em diante sorteada entre os modelos `clean` e `clean-harvest` disponíveis). A segunda colheita do dia 3 sai.
    - `onClean(s)` e `onCleanHarvest(s)`: somam 1 nas missões ativas do tipo.
    - Mudancinha: todo tipo menos `meeting` sobe o alvo em `MUDANCINHA_EXTRA`; `meeting` continua zerando o progresso.

- [ ] **Step 1: Testes que falham.**
  - farm: `regar com dados limpos consome 1 arquivo e marca clean`; `limpos têm prioridade sobre duvidosos`; `canteiro já marcado não gasta arquivo nem troca a marca`; `sem dados, regar é como antes`; `canteiro marcado cresce 2× mais rápido`; `colher canteiro duvidoso dá dashboard com número errado`; `colheita devolve boost e zera a marca`.
  - missions: `quadro tem harvest, meeting e clean no dia 1`; `do dia 2 em diante a terceira é clean ou clean-harvest`; `dia 3 não tem mais a segunda colheita`; `onClean e onCleanHarvest avançam só o próprio tipo`; `mudancinha em clean sobe o alvo e mantém o progresso`.
- [ ] **Step 2:** `npx vitest run tests/server/farm.test.ts tests/server/missions.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar (ajustar testes antigos que esperavam 2 colheitas no dia 3).
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit "mina: plantação com dados e missões".

---

### Task 4: Ligação no `Game`, socket e prêmios

**Files:**
- Modify: `server/game.ts`, `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/socket.test.ts`, `tests/server/awards.test.ts`

**Interfaces:**
- Consumes: Tasks 1 a 3.
- Produces:
  - `Emitter` + `cleanCase(playerId: string, c: CleanCase): void` e `cleanResult(playerId: string, r: CleanResult): void`; `index.ts` manda para o socket do jogador.
  - `Game.interact`:
    - `kind: 'block'`: `canAct` → `mineBlock` → se ok, `spendTokens(5)` e `award(PTS_MINE)`; toast com a mensagem.
    - `kind: 'station'`: `canAct` → `startClean` → se ok, `spendTokens(5)` e `emit.cleanCase`; senão toast.
    - `kind: 'plot'`: como hoje, mais: `applied === 'dubious'` → `award(PTS_DUBIOUS_WATER)` e `stats.dubiousUsed++`; colheita com `boost === 'clean'` → `award(PTS_BOOST_HARVEST)` e `onCleanHarvest`; colheita com `boost === 'dubious'` → `addMoral(MORAL_DUBIOUS_HARVEST)` e toast geral "📉 Um dashboard com número errado foi parar na diretoria".
  - `Game.cleanAnswer(socketId, choice)`: `answerClean` → se resultado, `emit.cleanResult`; acerto → `award(PTS_CLEAN_OK)` e `onClean`.
  - `Game.move`: ignora quem está limpando (`s.cleaning?.playerId === p.id`).
  - `Game.tick` (fase `day`): `tickMine` depois do `tickSummons`; resultado por tempo vai por `emit.cleanResult`. Se a limpeza em curso é de um convocado (`s.summon?.calledIds` contém o jogador), cancela.
  - Cancelamento (convocação, `disconnect`, `onDayEnd`): `cancelClean` → devolve `TOKEN_ACTION_COST` (sem passar de `tokensMax`) e `emit.cleanResult(id, { ok: false, correct: '', cancelled: true })`. O reset para o lobby só zera (`cleaning: null`).
  - `index.ts`: `socket.on('cleanAnswer', guard('cleanAnswer', (c) => game.cleanAnswer(socket.id, c)))`.

- [ ] **Step 1: Testes que falham.**
  - game: `minerar gasta 5 tokens e dá 1 ⭐`; `limpar certo dá 5 ⭐ e avança a missão clean`; `limpar envia cleanCase só para o jogador`; `regar com duvidosos dá 5 ⭐ uma vez por canteiro`; `colher canteiro limpo dá +5 extra e avança clean-harvest`; `colher canteiro duvidoso baixa a Moral em 3`; `quem está limpando não anda`; `convocação durante a limpeza devolve os tokens, mantém o arquivo e libera a estação`; `desconectar durante a limpeza cancela igual`; `fim do dia cancela a limpeza`; `tempo da limpeza não anda com o jogo pausado`; `snapshot não tem defectId em lugar nenhum` (`JSON.stringify(snapshot)` não contém nenhum `id` de defeito).
  - socket: acrescentar `'cleanAnswer'` à lista do teste de lixo; `cleanCase chega só ao socket de quem limpa`.
  - awards: `quem tem mais cleansOk leva "Faxineiro(a) de Dados"`.
- [ ] **Step 2:** Rodar. Esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json`. Esperado: PASS.
- [ ] **Step 5:** Commit "mina: ligação no jogo".

---

### Task 5: Cliente

**Files:**
- Modify: `client/art.ts`, `client/scenes/WorldScene.ts`, `client/ui/hud.ts`, `client/ui/chat.ts`, `client/ui/lobby.ts`, `client/ui/overlay.css`
- Create: `client/ui/clean.ts`

- [ ] **Step 1: Arte e mapa.** Texturas novas por código: `mine-floor`, `mine-block` (rocha com planilha), `mine-block-broken`, `station` (mesa com monitor). A zona `mina` deixa de ser "em obras": chão `mine-floor`, título "⛏️ Mina de Dados", blocos e estação com rótulo "Estação de Limpeza". Blocos trocam de textura pelo `ready` do snapshot.
- [ ] **Step 2: Interação.** `findTarget` ganha `block` (o mais perto pronto, dentro de `INTERACT_RADIUS`) e `station`. Prompts: "Segure E: Minerar", "E: Limpar <arquivo>" (primeiro bruto, senão duvidoso), "Mochila cheia" quando aplicável. Bloco usa o mesmo segurar-E de 1 s do canteiro; estação é toque em E. No canteiro `growing` sem marca e com dados na mochila: "Segure E: Regar com dados limpos 💎" / "com dados duvidosos ⚠️".
- [ ] **Step 3: Minijogo** (`clean.ts`): ao receber `cleanCase`, painel central com arquivo, tabela, 3 botões `[1] [2] [3]` e barra de 5 s; teclas 1–3 e clique enviam `cleanAnswer`. Enquanto aberto, `uiState.modal = true` e as teclas 1–5 não mandam emoji (`chat.ts` checa `uiState.modal`). Ao receber `cleanResult`: "✅ Era: <label>" / "❌ Era: <label>" por `CLEAN_RESULT_MS` e fecha; `cancelled` fecha na hora com toast "Limpeza interrompida: tokens devolvidos".
- [ ] **Step 4: HUD e canteiros.** Linha da mochila `🎒 📄 1 · 💎 1 · ⚠️ 0 (2/3)` e `📊 N dashboards`; brilho azul (limpos) ou amarelo (duvidosos) por cima do canteiro com `boost`. Lobby: linha "⛏️ Minere na Mina, limpe na Estação e regue com dados limpos: o dashboard cresce 2× mais rápido!".
- [ ] **Step 5:** `npx tsc -p tsconfig.json`. Esperado: exit 0.
- [ ] **Step 6: Verificar** com `DEBUG_SPEED=3 npm run dev` e 2 abas (Playwright, `window.__vale`): minerar até a mochila encher; limpar acertando e errando (a resposta certa vem do `cleanResult`, então testar um acerto por tentativa); regar com limpos e ver o brilho e o crescimento; colher e ver os ⭐; convocação no meio da limpeza devolve tokens. Screenshots.
- [ ] **Step 7:** Commit "mina: cliente".

---

### Task 6: Piadas com o usuário, docs e deploy

**Files:**
- Modify: `content/defects.json`, `content/files.json`, `content/missions.json`, `content/awards.json`, `README.md`

- [ ] **Step 1:** Sessão com o usuário para reescrever defeitos, nomes de arquivo, missões e prêmios da Mina. Rodar `npm test`.
- [ ] **Step 2:** README: seção "Mina de Dados" (a cadeia em 5 linhas) e as linhas de `defects.json` e `files.json` na tabela de conteúdo.
- [ ] **Step 3:** Commit "mina: piadas e docs".
- [ ] **Step 4: Deploy com o usuário.** `git push -u origin mina-de-dados`; o usuário abre o PR e faz o merge; verificar `/health`, o bundle novo e a entrada com código errado no Render.
