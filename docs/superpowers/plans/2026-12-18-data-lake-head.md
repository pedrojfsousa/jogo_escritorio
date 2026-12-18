# Data lake em obras e Head de Dados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Centralizar a Sala da Diretoria, abrir no corredor a porta trancada do Data lake e pôr o Head de Dados, que responde "final do ano" (sem nunca dizer o ano) e vira uma tarefa individual do dia.

**Architecture:** Mapa em `shared/map.ts` (geometria e posições). Regras puras do servidor em `server/lake.ts` (escolha de frases sem repetir, intervalo, custo), ligadas ao `Game` como `lakeAsk` e ao sistema de tarefas existente (`TaskType` ganha `'lake'`). A resposta vai só para quem perguntou por um evento novo `lakeSay`. O cliente desenha porta e Head (fade-in por distância, só visual) e mostra o balão.

**Tech Stack:** TypeScript, Express 5, Socket.IO 4.8 (eventos tipados), Phaser 3.90 + DOM, Vitest (ambiente node).

**Spec:** `docs/superpowers/specs/2026-12-18-data-lake-head-design.md`

## Global Constraints

- Um commit por tarefa, em branch (nunca na main). Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Textos de jogo em português, em `content/lake.json` (nenhuma resposta do Head pode conter número de 4 dígitos; o ano nunca aparece). Piadas provisórias até a revisão final com o usuário.
- `TILE = 32`; mapa em tiles; `c(x,y)` é o centro do tile, `t(x,y,w,h)` o retângulo em tiles (helpers de `shared/map.ts`).
- Constantes novas em `shared/constants.ts`: `LAKE_ASK_COST = 2`, `LAKE_COOLDOWN_MS = 3000`, `LAKE_APPEAR_TILES = 4`; `TASK_AMOUNTS.lake = [3, 5]`.
- O Head só atende em `phase === 'day'` e sem pausa (`!paused && !autoPaused`). Perguntar custa 2 tokens (`spendTokens`) e exige `canAct(p)`.
- Servidor autoritativo: o cliente só envia `lakeAsk()` sem argumentos; tudo o mais (distância, fase, custo, intervalo) o servidor confere. Entrada inválida nunca derruba o servidor (envolver em `guard`, como os outros handlers).
- Evento de rede privado: `lakeSay({ question, answer })` só para o `socketId` de quem perguntou.
- Suíte inteira (`npx vitest run`) e `npx tsc --noEmit -p tsconfig.json` verdes ao fim de cada tarefa.

## Review Focus

1. Perguntar fora do expediente (lobby, Daily, cerimônia), pausado, ou longe do Head: recusado com aviso, sem gastar token, sem contar na tarefa.
2. Perguntar duas vezes em menos de 3 s: a segunda é recusada com o aviso do Head ocupado, sem gastar token e sem contar na tarefa; a pessoa que está sem tokens recebe o aviso padrão de limite.
3. As respostas nunca repetem a anterior; quando as frases acabam a rodada recomeça sem repetir a última; nenhum texto do arquivo tem número de 4 dígitos (o carregamento recusa o arquivo).
4. Quem está em jogo da sala, entrevista, laboratório, limpeza ou convocação não consegue perguntar; quem acabou de fazer a tarefa pode continuar perguntando (gasta token, não ganha de novo).
5. Mapa: a Sala da Diretoria continua com porta passável e caminho livre até o centro; os corredores dos dois lados (2 tiles) deixam cinco jogadores passarem de cima a baixo; a porta do Data lake é parede sólida (ninguém atravessa); o Head e a placa ficam em chão livre.

---

### Task 1: Mapa: Diretoria centralizada e porta do Data lake

**Files:**
- Modify: `shared/map.ts`, `shared/constants.ts`
- Test: `tests/shared/map.test.ts`

**Interfaces:**
- Consumes: `t`, `c`, `isInside`, `collides` de `shared/map.ts`.
- Produces: `MAP.directorRoom = t(17,21,6,8)`, `MAP.directorDoor = c(19,20)`, `MAP.shop = c(20,27)`, `MAP.lake = { door: c(26,25), head: c(25,25), sign: c(25,23) }`; zona `design` com `sign: MAP.lake.sign`; `LAKE_APPEAR_TILES`, `LAKE_ASK_COST`, `LAKE_COOLDOWN_MS` em constants.

- [ ] **Step 1: Atualizar os testes de mapa (RED).** Em `tests/shared/map.test.ts`:
  - "Sala da Diretoria": manter as asserções e acrescentar que a sala fica **centralizada** no Escritório Central (`room.x - central.rect.x === central.rect.x + central.rect.w - (room.x + room.w) + 0` na prática: 3 tiles de folga de cada lado contando a parede, ou seja `Math.abs((room.x - central.rect.x) - (central.rect.x + central.rect.w - room.x - room.w)) < TILE`).
  - Substituir o teste da placa por "porta do Data lake": `MAP.lake.door` colide (parede sólida) mesmo com raio 10; `MAP.lake.head` e `MAP.lake.sign` estão no Escritório Central, sem colidir; o Head fica a até 1,5 tile da porta; a placa fica a até 3 tiles da porta; a placa não está dentro da Sala da Diretoria nem da Sala de Descompressão; `zones.design.sign` é igual a `MAP.lake.sign`.
  - Novo "corredores": para x = 24,25 (centro dos tiles) e y de 1,5 a 28,5 em passos de meio tile, `collides(x,y,10)` é falso (corredor leste livre); idem x = 14,15 (corredor oeste) entre y = 9,5 e 28,5.
  - Caminho livre do spawn até o Head em linha reta por dois trechos (spawn → (25,12) → Head), sem colisão.
  - Manter o teste do balcão (`shop` dentro da sala, sem colidir, a mais de 1,5 tile da porta).
- [ ] **Step 2: Rodar `npx vitest run tests/shared/map.test.ts`.** Expected: FAIL (propriedades inexistentes, geometria antiga).
- [ ] **Step 3: Implementar em `shared/map.ts`.** Trocar as paredes da Diretoria (`t(19,20,3,1), t(23,20,3,1), t(19,20,1,9)`) por `t(16,20,3,1), t(20,20,4,1), t(16,20,1,9), t(23,20,1,9)` (porta de 1 tile em x=19). `directorRoom`, `zones[diretoria].rect`, `directorDoor`, `shop` como em Interfaces. Criar `MAP.lake`. Zona `design` passa a `sign: c(25,23)` (mesmo valor de `MAP.lake.sign`; a parede x=26 não muda). Atualizar o comentário das paredes. Adicionar as três constantes em `shared/constants.ts`.
- [ ] **Step 4: Rodar a suíte inteira e `tsc`.** Expected: tudo verde (os testes de convocação/sentar usam `MAP.directorRoom` e seguem passando).
- [ ] **Step 5: Commit** `"data lake: Diretoria centralizada e porta do Data lake no corredor"`.

### Task 2: Conteúdo: `content/lake.json` e carregamento

**Files:**
- Create: `content/lake.json`
- Modify: `server/content.ts`
- Test: `tests/server/clock.test.ts` (conteúdo real) e `tests/server/content.test.ts` (se existir; senão no `clock.test.ts`)

**Interfaces:**
- Produces: `LakeTexts { questions: string[]; answers: string[]; busy: string; closed: string }` e `Content.lake: LakeTexts`.

- [ ] **Step 1: Testes (RED).** O conteúdo real carrega com `questions.length >= 12`, `answers.length >= 24`, `busy` e `closed` não vazios, nenhuma frase vazia, **nenhum texto casa `/\d{4}/`**, nenhuma resposta duplicada; um arquivo com `"2027"` numa resposta é recusado com erro que cita `lake.json`.
- [ ] **Step 2: Rodar o teste.** Expected: FAIL (`lake` não existe em `Content`).
- [ ] **Step 3: Escrever `content/lake.json`** (primeira leva, provisória). Perguntas suas: ex. "E o Data lake, como está?", "Já dá para ver o lago?", "Qual a previsão?"... (12+). Respostas dele: ex. "Final do ano.", "Estamos na reta final, só falta uma integração.", "Entrega prevista para o fechamento, depois do próximo fechamento." (24+; nada de números de 4 dígitos). `busy`: "🧊 O Head de Dados está respondendo outro chamado..."; `closed`: "🧊 O Head de Dados só atende em horário comercial.".
- [ ] **Step 4: Implementar o carregamento** em `server/content.ts` seguindo o padrão de `relax.json` (arquivo obrigatório, mensagem de erro com o nome do arquivo, recusa strings vazias e `/\d{4}/`).
- [ ] **Step 5: Suíte e `tsc` verdes. Commit** `"data lake: textos do Head de Dados"`.

### Task 3: Servidor: perguntar ao Head e tarefa `lake`

**Files:**
- Create: `server/lake.ts`
- Modify: `shared/types.ts` (`TaskType` ganha `'lake'`), `shared/constants.ts` (`TASK_AMOUNTS.lake`), `shared/protocol.ts` (`lakeAsk(): void` em `ClientToServer`; `lakeSay(m: { question: string; answer: string }): void` em `ServerToClient`), `server/tasks.ts` (`TYPES` inclui `'lake'`), `server/state.ts` (`lake: Map<string, LakeMemory>` em `ServerState`, vazio no início e **zerado no começo de cada dia**, junto com as tarefas), `server/game.ts` (`lakeAsk(playerId)`, `GameEmit.lakeSay`, texto de conclusão da tarefa), `server/index.ts` (handler `lakeAsk` em `guard`, emit privado `lakeSay`)
- Test: `tests/server/lake.test.ts` (novo), `tests/server/tasks.test.ts`, `tests/server/game.test.ts`, lista de lixo do socket

**Interfaces:**
- Produces:
  - `interface LakeMemory { readyMs: number; usedQ: number[]; usedA: number[]; lastA: number }`
  - `pickFresh(total: number, used: number[], last: number, rng: () => number): number` (devolve um índice fora de `used` e diferente de `last`; quando `used` cobre tudo, o chamador zera `used` e chama de novo)
  - `lakeAsk(s: ServerState, p: ServerPlayer, texts: LakeTexts, rng: () => number): { ok: true; question: string; answer: string } | { ok: false; why: 'closed' | 'far' | 'busy' }` (confere fase, pausa, distância `INTERACT_RADIUS` até `MAP.lake.head` e intervalo; **não** mexe em tokens nem em tarefas)
  - `Game.lakeAsk(playerId: string): void` (regras de estado do jogador como em `interviewStart`; `canAct` e `spendTokens(p, LAKE_ASK_COST)` só depois de `ok`; `progressTask(…,'lake')` via `taskStep`; emite `lakeSay`)

- [ ] **Step 1: Testes de `server/lake.test.ts` (RED):** `pickFresh` nunca devolve índice usado nem `last`, cobre todos os índices antes de acabar, e funciona com `total` pequeno (2, 1); `lakeAsk` recusa `closed` no lobby/Daily/pausa/autopausa, `far` acima do raio, `busy` antes de `readyMs`, e aceita depois do intervalo; a segunda resposta nunca é igual à primeira; ao esgotar as frases recomeça sem repetir a última.
- [ ] **Step 2: Testes de `Game` (RED):** pergunta válida gasta `LAKE_ASK_COST` tokens e emite `lakeSay` só para o jogador; sem tokens: toast de limite e sem `lakeSay`; `busy` não gasta token nem avança tarefa; o terceiro acerto (`target`) conclui a tarefa `lake` com toast "Tarefa individual concluída" e +Moral/+⭐; quem está em entrevista/laboratório/limpeza/jogo da sala não consegue perguntar; `lakeAsk` com argumentos lixo no socket não derruba.
- [ ] **Step 3: Testes de `tasks`:** `TASK_AMOUNTS.lake` está entre 3 e 5; `dealTasks` pode sortear `lake` e respeita o limite de `individualTasks`.
- [ ] **Step 4: Rodar. Expected: FAIL.**
- [ ] **Step 5: Implementar** `server/lake.ts` e as ligações listadas acima, seguindo o padrão de `interviewStart` para o emit privado. `taskStep` ganha o texto "Arrancar uma previsão do Head de Dados" para `lake`.
- [ ] **Step 6: Suíte e `tsc` verdes. Commit** `"data lake: perguntas ao Head de Dados e tarefa individual"`.

### Task 4: Cliente: porta, Head, balão e rótulo da tarefa

**Files:**
- Create: `client/ui/lakeBubble.ts`, `client/ui/lakeLogic.ts`
- Modify: `client/art.ts` (texturas `head-dados`, `lake-door`), `client/scenes/WorldScene.ts`, `client/daily/text.ts` (`taskLabel` para `lake`), `client/ui/overlay.css`
- Test: `tests/client/lakeLogic.test.ts`, `tests/client/daily.test.ts` (rótulo)

**Interfaces:**
- Produces: `headAlpha(distPx: number): number` (0 a mais de `LAKE_APPEAR_TILES` tiles, 1 a até 2 tiles, linear entre os dois); `initLakeBubble(): void` (ouve `lakeSay`, mostra o balão por 6 s); `taskLabel` para `lake` devolve "🧑‍💼 Arrancar uma previsão do Head de Dados (n/alvo)".

- [ ] **Step 1: Testes (RED):** `headAlpha` em 0, entre, e 1; `taskLabel` do tipo `lake` com progresso.
- [ ] **Step 2: Implementar** `lakeLogic.ts`. Em `WorldScene`: desenhar a porta (`lake-door` no tile `MAP.lake.door`, com o texto "🚧 Data lake" e a placa), o Head (`head-dados` em `MAP.lake.head`, `alpha = headAlpha(distância)`, "!" quando visível), alvo `{ kind: 'head' }` em `findTarget` (antes da placa, dentro de `INTERACT_RADIUS`; o prompt mostra "E: Perguntar sobre o data lake", ou "E: Perguntar de novo" depois da primeira), E emite `lakeAsk`. Remover o desenho antigo da placa na Sala de Descompressão; manter o texto do toast da placa agora no corredor. `lakeBubble.ts`: painel embaixo no centro com "Você: …" e "Head de Dados: …"; `body.classList` não precisa mudar; fica abaixo do chat (z-index normal).
- [ ] **Step 3: Suíte e `tsc` verdes.** Verificar à mão no navegador (Task 5).
- [ ] **Step 4: Commit** `"data lake: porta, Head de Dados e balão no cliente"`.

### Task 5: Tutorial, legenda, README, teste no navegador e textos

**Files:**
- Modify: `client/tutorial/logic.ts` (id `datalake` no `TutorialId`/`TUTORIAL_ORDER`, regra: dentro de `2 * INTERACT_RADIUS` do Head; legenda +1: `🧑‍💼 Head de Dados`), `client/ui/tutorialScenes.ts` (cartão), `client/ui/help.ts`, `client/daily/text.ts` (linha sobre tarefas individuais citando "fale com o Head de Dados" só se couber), `README.md`
- Test: `tests/client/tutorial.test.ts` (legenda 25, cartão novo na ordem)

- [ ] **Step 1: Teste (RED):** a legenda passa a 25 ícones sem repetir; `dueTutorials` devolve `datalake` perto do Head e não longe.
- [ ] **Step 2: Implementar** o cartão (cena curta: Head, "E" e as frases), a legenda e o README (seção "Data lake em obras"), e ajustar `help.ts` se citar a lista de tarefas.
- [ ] **Step 3: Suíte e `tsc` verdes.**
- [ ] **Step 4: Teste no navegador (2 abas):** a Sala da Diretoria aparece no centro e a convocação de "mudancinha" ainda senta o time lá; a porta do Data lake no corredor leste não atravessa; o Head surge com fade ao chegar perto; perguntar mostra o balão, gasta 2 tokens, respeita o intervalo de 3 s, não repete a frase; a tarefa conclui com o toast e some do HUD como concluída; fora do expediente o Head recusa.
- [ ] **Step 5: Revisar os textos com o usuário** (perguntas, respostas, avisos) e commitar `"data lake: tutorial, ajuda e README"`.
