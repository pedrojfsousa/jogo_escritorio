# Daily e sprint configurável Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Regras da sprint no lobby (tarefas em grupo, tarefas individuais, dailies, duração do dia), Daily no começo de cada dia na Sala de Reunião, tarefas individuais secretas e aleatórias, barra de inventário embaixo e "Data lake em obras".

**Architecture:** O relógio (`server/clock.ts`) passa a começar cada dia pela fase `daily` e a ler `s.rules` (dias e duração) em vez de `DAYS`/`DAY_REAL_MS`. Tarefas individuais num módulo puro `server/tasks.ts` chamado pelo `Game` nos mesmos pontos em que as missões avançam. O cliente troca o painel da daily, o lobby e o HUD.

**Tech Stack:** Node 24 + TypeScript, Express 5, Socket.IO 4.8 tipado, Phaser 3.90 + DOM, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-daily-sprint-design.md`

## Global Constraints

- Regras e faixas (spec §4.1): áreas de tarefa em grupo marcadas (plantacao, mina, lab, pantano, reuniao; pelo menos 1; padrão todas), individuais 0–3 (padrão 2), dailies 1–10 (padrão 5), duração 3–20 min (padrão 10). Valor inválido vira o padrão.
- Daily: todo dia começa nela; relógio parado em 9h; todos sentados na Sala de Reunião sem andar; termina quando todos os conectados clicam "Bora!" ou após `DAILY_MS` (30 s). Depois do último dia, direto para a cerimônia.
- Tarefas individuais: tipos diferentes por pessoa; dashboards 1–3, Mina 1–2, app 1; concluída +3 Moral e +5 ⭐; não concluída no fim do dia −2 Moral, só para quem está conectado; quem cai e volta mantém as suas; só a própria pessoa as vê na tela.
- Tarefas em grupo (spec §4.4): uma por área marcada; Pântano = mapear o processo do dia; Reunião = alinhar na reunião do dia (perdida se terminar sem alinhar). Todas ±10 Moral e +1 entrega; quando Pântano/Reunião são tarefa, a Moral/entrega própria deles dá lugar à da tarefa.
- Palestra do Diretor (spec §4.9): todos os chamados a tempo +3 Moral; senão −2 por atrasado.
- Zona `design`: "Data lake em obras (até o final do ano fica pronto)".
- A mecânica da palestra e do alinhamento não muda (só a Moral).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Nunca commitar na `main`.

## Review Focus

1. Alguém cai durante a Daily → a Daily não espera essa pessoa; termina quando todos os **conectados** clicam ou o tempo acaba (Task 1).
2. Pessoa entra no meio do dia → recebe tarefas na hora; quem cai e volta no mesmo dia mantém tarefas e progresso (Task 2).
3. `start` com regras malformadas (strings, negativos, faltando, fora da faixa, áreas desconhecidas ou vazias) → padrões, sem quebrar (Task 1).
4. Regra de 1 dia ou de 3 min → a sprint fecha certinho (Daily → dia → cerimônia) e as convocações continuam no expediente (Task 1).
5. Pular o dia (host) durante a Daily e durante o dia → fluxo continua coerente, tarefas fechadas uma vez só (Tasks 1 e 2).

---

### Task 1: Regras da sprint e o novo relógio (Daily de manhã)

**Files:**
- Modify: `shared/constants.ts`, `shared/types.ts`, `shared/protocol.ts`, `shared/map.ts` (assentos da sala), `server/state.ts`, `server/clock.ts`, `server/game.ts`, `server/missions.ts`, `server/content.ts`, `server/index.ts`
- Test: `tests/server/clock.test.ts`, `tests/server/game.test.ts`, `tests/server/missions.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Produces:
  - `shared/types.ts`: `export type GroupArea = 'plantacao' | 'mina' | 'lab' | 'pantano' | 'reuniao'`; `MissionType` ganha `'process' | 'align'`; `export interface SprintRules { groupAreas: GroupArea[]; individualTasks: number; days: number; dayMinutes: number }`; `Snapshot.rules: SprintRules`; `Snapshot.dailyReady: string[]`.
  - Constantes: `GROUP_AREAS: GroupArea[]` (as 5, padrão), `INDIVIDUAL_TASKS_DEFAULT=2` (0–3), `SPRINT_DAYS_DEFAULT=5` (1–10, `SPRINT_DAYS_MAX=10`), `DAY_MINUTES_DEFAULT=10` (3–20). `DAYS` e `DAY_REAL_MS` deixam de ser usados pelo relógio (podem continuar como padrões).
  - `server/rules.ts`: `export const DEFAULT_RULES: SprintRules`; `export function sanitizeRules(input: unknown): SprintRules` (cada número inteiro dentro da faixa, senão o padrão; `groupAreas` filtrada para áreas válidas sem repetição, vazia → todas).
  - `ServerState.rules: SprintRules` (padrão; voltam ao padrão no reset) e `ServerState.dailyReady: string[]`.
  - `server/clock.ts`: `dayMs(s) = s.rules.dayMinutes * 60_000`; `minuteOfDay` usa `dayMs(s)`. `startSession(s, rules)` → `phase 'daily'`, `day 1`, `dailyRemainingMs = DAILY_MS`, `rules` gravadas. Fluxo: `daily` (conta `DAILY_MS`) → `day` (até `dayMs`) → `onDayEnd` → se `day >= rules.days`: `ceremony` + `onCeremony`; senão `day++`, `daily` + `onDailyStart`. `ClockHooks = { onDayEnd; onDailyStart; onCeremony }` (`onDailyEnd` sai). `endDailyNow(s)` (Daily → dia) para quando todos clicaram. `skipDay`: `day` → fim do dia; `daily` → começa o dia.
  - Protocolo: `start(rules?: SprintRules)`, `dailyReady()`.
  - `Game.start(socketId, rules)`: `startSession(s, sanitizeRules(rules))`, `claimHost`, `beginDay`. `beginDay` (chamado no início da Daily de cada dia): o de hoje + `seatAll()` (cada conectado num assento de `MAP.meetingSeats`, 5 posições dentro de `meetingRoom`), `dailyReady = []`. `Game.dailyReady(socketId)`: só na fase `daily`; adiciona; se todos os conectados estão prontos → `endDailyNow`. `tick` também confere isso (alguém caiu).
  - `dealMissions(s, templates, rng)` sorteia uma missão por área marcada (plantacao→harvest, mina→clean/clean-harvest, lab→vibe, pantano→process, reuniao→align). Missões `process`/`align` têm meta 1 e sem mudancinha. `onProcessMapped(s)` e `onAligned(s)` avançam a missão; `failAlign(s)` marca a de alinhamento como perdida (−10) quando a reunião termina sem alinhar. `hasMission(s, type)`: quando true, o Game/summons pulam `MORAL_PROCESS_DONE`, `MORAL_ALIGN`, `MORAL_ALIGN_FAIL` e a entrega própria do alinhamento.
  - Palestra: ao fim da chamada de `lecture`, `MORAL_LECTURE_ON_TIME=3` se nenhum conectado atrasou, senão `MORAL_LECTURE_LATE=-2` por atrasado.
  - `content/missions.json`: "Mapear o processo antes da auditoria" (`process`, 18h) e "Sair alinhado da reunião de alinhamento" (`align`, 18h).
  - `s.daily` (resumo) passa a ser gravado no `onDayEnd` e mostrado na Daily seguinte (snapshot `daily` presente na fase `daily` do dia 2 em diante; `null` no dia 1). Remover `remainingMs` do resumo se não servir mais; o snapshot ganha `dailyRemainingMs` no lugar.
  - `missions.json` `fromDay` validado contra `SPRINT_DAYS_MAX`.
- Consumes: nada novo.

- [ ] **Step 1: testes que falham** — `clock.test.ts` (reescrever o describe "relógio"): `"startSession começa o dia 1 na daily"`; `"daily termina após DAILY_MS e começa o expediente"`; `"minuteOfDay usa a duração das regras (dayMinutes 4: metade em 2 min = 810)"`; `"fim do dia chama onDayEnd, avança o dia e chama onDailyStart"`; `"fim do último dia (rules.days 2) vai para a cerimônia sem nova daily"`; `"paused não avança daily nem dia"`; `"skipDay no dia vai para a daily seguinte; na daily começa o expediente"`; `"endDailyNow começa o expediente"`. Novo `tests/server/rules.test.ts`: `"sanitizeRules: padrões para undefined, string, negativo, fracionário e fora da faixa"`; `"sanitizeRules mantém valores válidos"`. `game.test.ts` (describe "Daily no Game"): `"start com regras: snapshot.rules e daily no dia 1 com todos sentados na sala"`; `"move ignorado na daily"`; `"todos conectados clicam Bora: expediente começa"`; `"quem caiu não trava a daily"`; `"dailyReady fora da daily é ignorado"`; `"sprint de 1 dia: daily → dia → cerimônia"`; atualizar o teste de sessão completa para 5 dailies no começo. `missions.test.ts`: `"só as áreas marcadas viram missão (plantacao + pantano)"`; `"missão de processo tem meta 1 e conclui ao mapear"`; `"alinhamento sem sucesso perde a missão de reunião (−10)"`; `"com a missão do Pântano o processo mapeado não dá o +10 próprio"`. `summons.test.ts`: `"palestra: todos a tempo +3 Moral"`; `"palestra: −2 Moral por atrasado"`; `"alinhamento com missão: +10 da missão, sem +8 nem entrega dobrada"`. `socket.test.ts`: lixo em `dailyReady` e `start` com lixo.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar; ajustar fixtures (`Snapshot` com `rules`, `dailyReady`).
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json` → verdes.
- [ ] **Step 5:** commit "daily: regras da sprint e daily de manhã".

### Task 2: Tarefas individuais (`server/tasks.ts`)

**Files:**
- Create: `server/tasks.ts`, `tests/server/tasks.test.ts`
- Modify: `shared/types.ts`, `shared/constants.ts`, `server/state.ts`, `server/game.ts`, `server/room.ts` ou `Game.join`, `content/awards.json`
- Test: `tests/server/game.test.ts`

**Interfaces:**
- Consumes: Task 1 (`s.rules.individualTasks`, `beginDay`, `onDayEnd`).
- Produces:
  - `shared/types.ts`: `export type TaskType = 'harvest' | 'clean' | 'vibe'`; `export interface IndividualTask { type: TaskType; target: number; progress: number; done: boolean }`; `PlayerPublic.tasks: IndividualTask[]` (só o dono exibe); `DailySummary.tasks: Record<string, { done: number; total: number }>` (resultado de ontem por pessoa).
  - Constantes: `MORAL_TASK_DONE=3`, `MORAL_TASK_FAILED=-2`, `PTS_TASK_DONE=5`, `TASK_AMOUNTS = { harvest: [1,3], clean: [1,2], vibe: [1,1] }`.
  - `ServerState.tasks: Map<string, IndividualTask[]>` (do dia); `Stats.tasksDone`.
  - `dealTasks(s, playerId, rng): void` — se a pessoa ainda não tem tarefas hoje: `rules.individualTasks` tipos diferentes (embaralhados), quantidade sorteada na faixa do tipo. `dealAllTasks(s, rng)` limpa o mapa e distribui para os conectados.
  - `progressTask(s, playerId, type): boolean` — soma 1 na tarefa do tipo (se não feita); devolve `true` quando ela acabou de ser concluída (o Game dá +3 Moral, +5 ⭐, `stats.tasksDone++`, toast "✅ Tarefa individual concluída: …").
  - `settleTasks(s): Record<string, { done: number; total: number }>` — no fim do dia: para cada pessoa **conectada**, −2 Moral por tarefa não feita; devolve o resumo de todos para `s.daily.tasks`.
  - Game: `beginDay` → `dealAllTasks`; join durante `daily`/`day` → `dealTasks` (quem já tem mantém); colher → `progressTask(harvest)`; limpeza certa → `progressTask(clean)`; app entregue → `progressTask(vibe)`; `onDayEnd` → `settleTasks` antes do resumo. Snapshot: `tasks` de cada jogador. Prêmio "Entrega Tudo Sozinho(a)" (`tasksDone`).

- [ ] **Step 1: testes que falham** (`tests/server/tasks.test.ts`): `"dealAllTasks dá N tarefas de tipos diferentes para cada conectado"`; `"individualTasks 0 não dá tarefa"`; `"quantidades dentro da faixa (vibe sempre 1)"`; `"dealTasks não troca as tarefas de quem já tem"`; `"progressTask conclui na meta e devolve true só uma vez"`; `"progressTask de tipo que a pessoa não tem não faz nada"`; `"settleTasks tira 2 por tarefa não feita só de quem está conectado"`; `"settleTasks devolve done/total de cada pessoa"`. `game.test.ts` (describe "tarefas individuais no Game"): `"colher conclui tarefa de dashboard: +3 Moral, +5 ⭐"`; `"quem entra no meio do dia recebe tarefas"`; `"quem cai e volta mantém tarefas"`; `"fim do dia: resumo na daily seguinte com done/total"`; `"skip-day duas vezes não cobra duas vezes"`.
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json` → verdes.
- [ ] **Step 5:** commit "daily: tarefas individuais".

### Task 3: Tela — lobby, Daily, barra de inventário, Data lake

**Files:**
- Modify: `client/ui/lobby.ts`, `client/ui/daily.ts`, `client/ui/hud.ts`, `client/ui/ranking.ts` (ou `dom.ts`/`rightCol`), `client/ui/help.ts`, `client/ui/overlay.css`, `client/scenes/WorldScene.ts`, `shared/map.ts`, `client/tutorial/logic.ts`, `README.md`
- Create (se ajudar a testar): `client/daily/text.ts` com `howItWorks(rules: SprintRules): string[]` e `weekday(day: number): string`
- Test: `tests/client/daily.test.ts`, `tests/shared/map.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 2 (`Snapshot.rules`, `dailyReady`, `dailyRemainingMs`, `daily.tasks`, `PlayerPublic.tasks`, `start(rules)`, `dailyReady()`).
- Produces:
  - Lobby: formulário "⚙️ Regras da sprint" (5 caixas de área marcadas + 3 campos numéricos com faixa e padrão) acima do "Começar o expediente"; `start` envia as regras.
  - Daily (`client/ui/daily.ts`): painel na fase `daily`: dia 1 → "Como funciona" (`howItWorks(rules)`); dia ≥ 2 → resumo de ontem (missões feitas/perdidas, dashboards, suas tarefas `done/total`) e manchete; tarefas do time (missões com "Como fazer"); **suas** tarefas; botão "Bora!" (`dailyReady`), "x/y prontos" e contagem regressiva.
  - HUD: barra inferior estilo inventário (espaços: 📊 dashboards, 3 espaços da mochila com o arquivo de cada um, 📝, 🔎, ⭐, barra 🪙); canto superior direito (acima do ranking): dia e dia da semana (`weekday` recomeça depois de sexta), relógio, Moral, entregas e o processo do Pântano; acima da barra, à esquerda: suas tarefas individuais com ✅/⬜ e `progress/target`. O aviso "E: …" e o chat não ficam cobertos.
  - Mapa: zona `design` renomeada para "Data lake em obras (até o final do ano fica pronto)"; ler a placa dá "🚧 Data lake em obras. Previsão: até o final do ano. Qual ano? Não perguntaram."
  - Ajuda (H): seção "📋 Regras da sprint" com `howItWorks(rules)`.

- [ ] **Step 1: testes que falham**: `tests/client/daily.test.ts`: `"howItWorks cita as regras escolhidas (3 em grupo, 2 individuais, 5 dailies, 10 min)"`; `"howItWorks com 0 individuais não fala de tarefa secreta"`; `"weekday recomeça depois de sexta (dia 6 = Seg)"`. `tests/shared/map.test.ts`: `"zona design se chama Data lake em obras (até o final do ano fica pronto)"`; `"5 assentos dentro da Sala de Reunião sem colidir"` (se ainda não coberto na Task 1).
- [ ] **Step 2:** rodar → FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` + `npx tsc -p tsconfig.json` verdes. Verificar no navegador com `npm run dev` e 2 abas (regras com dia de 3 min e 2 dailies): lobby com formulário; Daily do dia 1 com "Como funciona", todos sentados, "Bora!" das duas abas começa o dia; barra inferior e canto superior; tarefas individuais diferentes em cada aba e só as próprias; concluir uma tarefa (colher) dá toast; Daily do dia 2 com o resumo; fim do dia 2 vai para a cerimônia; placa do Data lake.
- [ ] **Step 5:** commit "daily: tela".

### Task 4: Textos com o usuário e publicação

- [ ] Mostrar ao usuário o texto do "Como funciona", da placa do Data lake e o prêmio novo; aplicar o que ele mudar.
- [ ] `npm test` verde; enviar o branch `daily-sprint`; passar link e texto do PR; depois do merge, verificar o Render.
