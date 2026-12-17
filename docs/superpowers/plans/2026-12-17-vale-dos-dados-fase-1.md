# Vale dos Dados, Fase 1 (Base + Plantação de Dashboards): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar uma sessão multiplayer jogável de ponta a ponta para 2 a 5 pessoas, no navegador e hospedada no Render. A sessão tem lobby, 5 dias de jogo com daily, a Plantação de Dashboards, missões de colheita e de reunião, o evento "Reunião que podia ser um e-mail", o menu do host e a cerimônia de encerramento.

**Architecture:** Um único pacote Node/TypeScript. O servidor (Express + Socket.IO) é a autoridade sobre todo o estado do jogo e envia um snapshot completo 10 vezes por segundo. O cliente (Phaser 3 + Vite) só desenha esse snapshot e envia intenções. A lógica do servidor fica em módulos puros, testados com Vitest e dirigidos por `tick(dtMs)`, num tempo "ativo" que não corre durante a pausa. O mapa é definido em código (`shared/map.ts`), compartilhado por cliente e servidor.

**Tech Stack:** Node 20+, TypeScript, Express, Socket.IO 4, Phaser 3, Vite, Vitest, tsx.

**Spec:** [docs/superpowers/specs/2026-12-17-vale-dos-dados-design.md](../specs/2026-12-17-vale-dos-dados-design.md). As seções que valem para esta fase são 5, 6, 6.1 e 6.2.

## Global Constraints

- Toda a interface e todos os textos ficam em PT-BR. Identificadores de código ficam em inglês.
- Um único processo serve o cliente estático e o WebSocket na porta `process.env.PORT` (padrão 3000).
- O código da sala vem de `process.env.ROOM_CODE` (padrão `"vale"`). A comparação ignora maiúsculas e espaços nas pontas.
- Mínimo 1 e máximo 5 jogadores conectados. Só desktop, com teclado.
- O estado fica só em memória e não é salvo entre sessões.
- Nada de assets, nomes, personagens ou músicas de jogos existentes. Nesta fase, toda a arte é desenhada por código (texturas geradas no Phaser).
- Textos de missões, eventos, manchetes, nomes de dashboards e prêmios ficam em `content/*.json`. Nenhum texto de piada fica no código.
- Todo commit termina com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Desvios do spec, decididos neste plano:**
- O mapa é feito em código, e não no Tiled. O servidor precisa das posições (canteiros, sala de reunião), e assim cliente e servidor compartilham uma única definição.
- A arte é gerada por código, e não com pacotes CC0. Isso evita depender de download e de licença agora. Os pacotes CC0 podem entrar numa fase futura.

## Review Focus

1. **Um jogador desconecta no meio de uma ação**, por exemplo segurando E na reunião. A contagem da reunião cai na hora e nada fica travado. Ao reconectar com o mesmo nome, ele recupera boneco, posição e inventário. *(Task 2 e Task 5)*
2. **O host sai, ou todos saem.** O host passa para o próximo conectado. Se ninguém estiver conectado, o jogo pausa sozinho e retoma quando alguém volta. *(Task 2 e Task 8)*
3. **Dois jogadores colhem o mesmo canteiro no mesmo tick.** Só um recebe o dashboard, e o outro recebe o aviso "Alguém já colheu esse". *(Task 4)*
4. **Nomes problemáticos.** Nome vazio, só espaços, com mais de 16 caracteres, ou igual ao de um jogador conectado (sem diferenciar maiúsculas) é recusado com mensagem clara. Nome igual ao de um jogador desconectado é tratado como retorno à sessão. *(Task 2)*
5. **O evento ou a pausa chegam no meio de algo.** O evento congela todos e cancela as ações em andamento. A pausa congela relógio, crescimento, evento e daily, e nenhum timer avança enquanto o jogo está pausado. *(Task 3 e Task 6)*

---

## Mapa de arquivos

```
package.json, tsconfig.json, vite.config.ts, vitest.config.ts, render.yaml, README.md, CREDITS.md, .gitignore
shared/constants.ts      números do jogo (balanceamento)
shared/types.ts          Snapshot e tipos públicos
shared/protocol.ts       mapas de eventos Socket.IO tipados
shared/map.ts            layout do mapa: tamanho, paredes, zonas, canteiros, sala, quadro, spawn
content/missions.json, content/events.json, content/headlines.json, content/dashboards.json, content/awards.json
server/content.ts        carrega e valida content/*.json
server/state.ts          ServerState e createInitialState()
server/room.ts           entrar, sair, reconectar e host
server/clock.ts          relógio, fases e daily
server/farm.ts           canteiros
server/missions.ts       missões, mudancinha e placar
server/events.ts         evento "Reunião que podia ser um e-mail"
server/awards.ts         prêmios da cerimônia
server/game.ts           classe Game: junta os módulos, tick(), snapshot()
server/index.ts          Express + Socket.IO + loop de tick
tests/server/*.test.ts
client/index.html, client/main.ts, client/net.ts
client/art.ts            geração procedural das texturas
client/scenes/TitleScene.ts, client/scenes/WorldScene.ts, client/scenes/HudScene.ts
client/ui/overlay.css, client/ui/chat.ts, client/ui/board.ts, client/ui/daily.ts, client/ui/hostMenu.ts, client/ui/ceremony.ts, client/ui/banner.ts
```

## Constantes (copiar exatamente para `shared/constants.ts`)

```ts
export const TILE = 32;                    // px de mundo por tile
export const MAP_W = 40, MAP_H = 30;       // em tiles
export const MAX_PLAYERS = 5;
export const AVATAR_COUNT = 8;
export const NAME_MAX = 16;
export const DAYS = 5;
export const DAY_START_MIN = 9 * 60;       // 9h
export const DAY_END_MIN = 18 * 60;        // 18h
export const DAY_REAL_MS = 600_000;        // 10 min reais por dia
export const DAILY_MS = 30_000;
export const SNAPSHOT_HZ = 10;
export const MOVE_SEND_HZ = 12;
export const INTERACT_RADIUS = 48;
export const HOLD_ACTION_MS = 1_000;       // barra de progresso no cliente
export const GROW_MS = 90_000;             // tempo molhado para ficar pronto
export const WATER_DURATION_MS = 30_000;   // quanto dura uma regada
export const WITHER_DRY_MS = 60_000;       // seco por isso → murcha
export const MEETING_HOLD_MS = 5_000;
export const MUDANCINHA_CHANCE = 0.25;
export const MUDANCINHA_EXTRA = 2;
export const MORAL_START = 50, MORAL_MIN = 0, MORAL_MAX = 100;
export const MORAL_MISSION_DONE = 10, MORAL_MISSION_FAILED = -10, MORAL_WITHERED = -5;
export const MORAL_EMOTE = 1, EMOTE_MORAL_CAP_PER_DAY = 5;
export const EVENT_FREEZE_MS = 20_000;
export const EVENT_WINDOW_MIN: [number, number] = [10 * 60, 16 * 60];
export const EMOTES = ['👍', '😂', '🔥', '☕', '🙃'] as const;
```

Conversão: `minuteOfDay = DAY_START_MIN + floor(dayElapsedMs / DAY_REAL_MS * (DAY_END_MIN - DAY_START_MIN))`.

## Tipos compartilhados (fixar em `shared/types.ts` na Task 1)

```ts
export type Phase = 'lobby' | 'day' | 'daily' | 'ceremony';
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Item { kind: 'dashboard'; name: string }
export interface PlayerPublic { id: string; name: string; avatar: number; x: number; y: number; dir: Dir; moving: boolean; connected: boolean; isHost: boolean; frozen: boolean; inventory: Item[] }
export type PlotState = 'empty' | 'growing' | 'ready' | 'withered';
export interface Plot { id: number; x: number; y: number; state: PlotState; growthMs: number; wetMs: number; dryMs: number; plantedBy: string | null; name: string | null }
export interface Mission { id: string; templateId: string; type: 'harvest' | 'meeting'; title: string; description: string; target: number; progress: number; deadlineMin: number; status: 'active' | 'done' | 'failed'; mudancinha: boolean }
export interface DailySummary { day: number; done: number; failed: number; harvests: number; headline: string; remainingMs: number }
export interface Award { playerId: string; playerName: string; title: string; description: string }
export interface CeremonyResult { entregas: number; moral: number; awards: Award[] }
export interface GameEventPublic { kind: 'email-meeting'; title: string; text: string; remainingMs: number }
export interface Snapshot { phase: Phase; paused: boolean; day: number; minuteOfDay: number; players: PlayerPublic[]; plots: Plot[]; missions: Mission[]; entregas: number; moral: number; event: GameEventPublic | null; meeting: { present: number; required: number; heldMs: number }; daily: DailySummary | null; ceremony: CeremonyResult | null }
export type JoinError = 'codigo' | 'cheio' | 'nome-em-uso' | 'nome-invalido';
export type HostAction = 'pause' | 'resume' | 'skip-day' | 'reset';
```

`shared/protocol.ts`:
- **Cliente → Servidor:** `join(p: {code,name,avatar}, ack: (r: {ok:true; playerId:string} | {ok:false; error:JoinError}) => void)`, `move(p:{x,y,dir,moving})`, `start()`, `interact(p:{kind:'plot'; id:number})`, `meetingHold(holding:boolean)`, `chat(text:string)`, `emote(i:number)`, `host(a:HostAction)`.
- **Servidor → Cliente:** `snapshot(s:Snapshot)`, `chat(m:{playerId,name,text})`, `emote(m:{playerId,emoji})`, `toast(m:{playerId?:string; text:string})`, `banner(m:{title,text})`.

---

### Task 1: Esqueleto do projeto, tipos compartilhados e servidor que responde

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `shared/constants.ts`, `shared/types.ts`, `shared/protocol.ts`, `shared/map.ts`, `server/index.ts`, `client/index.html`, `client/main.ts`
- Test: `tests/server/health.test.ts`, `tests/shared/map.test.ts`

**Interfaces:**
- Produces:
  - `createApp(): { app: Express; httpServer: http.Server; io: Server<ClientToServer, ServerToClient> }` em `server/index.ts`. Só chama `listen` quando executado direto.
  - `GET /health → 200 "ok"`.
  - `shared/map.ts` exporta `MAP: { walls: Rect[]; zones: Zone[]; plots: {id:number;x:number;y:number}[]; meetingRoom: Rect; board: {x:number;y:number}; directorDoor: {x:number;y:number}; spawn: {x:number;y:number} }`, com `Rect = {x,y,w,h}` em px de mundo e `Zone = {id:'dashboards'|'mina'|'processos'|'vibecoding'|'design'|'central'; name:string; rect:Rect; open:boolean}`.
  - Também exporta `isInside(r: Rect, x:number, y:number): boolean` e `collides(x:number, y:number, radius:number): boolean`.

- [ ] **Step 1:** `git init`. Criar `package.json` com os scripts `dev` (`concurrently "tsx watch server/index.ts" "vite"`), `build` (`vite build && tsc -p tsconfig.json --noEmit`), `start` (`tsx server/index.ts`) e `test` (`vitest run`). Usar `engines.node >= 20`. Instalar express, socket.io, socket.io-client, phaser, tsx, typescript, vite, vitest, supertest, concurrently e os @types. O Vite usa root `client/`, faz build para `dist/client` e, no dev, faz proxy de `/socket.io` com ws para `localhost:3000`.
- [ ] **Step 2: Escrever os testes que falham.**

```ts
// tests/server/health.test.ts
it('GET /health responde ok', async () => {
  const { app } = createApp();
  const r = await request(app).get('/health');
  expect(r.status).toBe(200); expect(r.text).toBe('ok');
});
// tests/shared/map.test.ts
it('mapa tem 10 canteiros dentro da zona dashboards', () => {
  const z = MAP.zones.find(z => z.id === 'dashboards')!;
  expect(MAP.plots).toHaveLength(10);
  MAP.plots.forEach(p => expect(isInside(z.rect, p.x, p.y)).toBe(true));
});
it('só dashboards e central estão abertas', () => {
  expect(MAP.zones.filter(z => z.open).map(z => z.id).sort()).toEqual(['central', 'dashboards']);
});
it('spawn, quadro e sala de reunião não colidem com paredes', () => {
  expect(collides(MAP.spawn.x, MAP.spawn.y, 12)).toBe(false);
  expect(collides(MAP.board.x, MAP.board.y + TILE, 12)).toBe(false);
});
```

- [ ] **Step 3:** Rodar `npm test`. Resultado esperado: FAIL (módulos inexistentes).
- [ ] **Step 4:** Implementar os tipos e o protocolo (exatamente como nas seções acima), as constantes, o mapa e o `createApp`. O `createApp` serve `dist/client` como estático e tem `/health`.
  - O mapa tem 40×30 tiles, com uma borda de parede.
  - A central fica no meio e contém a sala de reunião (com porta), o quadro de missões, a porta da Diretoria e o spawn.
  - A Plantação fica à esquerda, com 10 canteiros em grade 5×2, espaçados 2 tiles.
  - As 4 zonas fechadas ocupam os cantos e o lado direito, cada uma bloqueada por uma parede com uma placa.
  - O `client/main.ts` por enquanto só cria um jogo Phaser vazio de 960×640.
- [ ] **Step 5:** Rodar `npm test` e `npm run build`. Resultado esperado: PASS, e o build gera `dist/client/index.html`.
- [ ] **Step 6:** Commit com a mensagem "esqueleto do projeto".

---

### Task 2: Sala de jogadores (entrar, reconectar, sair, host)

**Files:**
- Create: `server/state.ts`, `server/room.ts`
- Test: `tests/server/room.test.ts`

**Interfaces:**
- Produces:
  - `ServerPlayer = PlayerPublic & { socketId: string | null; stats: Stats; emotesToday: number; holdingMeeting: boolean }`, com `Stats = { plants:number; waterings:number; wateredOthers:number; harvests:number; withered:number; cleared:number; meetings:number; emotes:number; chats:number }`.
  - `ServerState` contém `{ phase, paused, autoPaused, day, dayElapsedMs, dailyRemainingMs, players: Map<string, ServerPlayer>, plots, missions, entregas, moral, event, meetingHeldMs, eventPlan, daily, ceremony }`.
  - `createInitialState(): ServerState`.
  - Em `room.ts`:
    - `joinPlayer(s, {code, name, avatar, socketId}, roomCode: string): {ok:true; playerId} | {ok:false; error: JoinError}`
    - `disconnectPlayer(s, socketId): void`
    - `claimHost(s, playerId): void`
    - `connectedCount(s): number`

- [ ] **Step 1: Escrever os testes que falham.**
  - `recusa código errado` → `error:'codigo'`. Aceita `' VALE '` quando o código é `'vale'`.
  - `recusa nome vazio, só espaços ou com 17 caracteres` → `'nome-invalido'`. O nome é salvo com trim.
  - `recusa o 6º jogador conectado` → `'cheio'`.
  - `recusa nome igual a de um conectado, sem diferenciar maiúsculas` → `'nome-em-uso'`.
  - `nome de jogador desconectado reconecta`: devolve o mesmo `playerId`, com `connected:true`, a posição e o inventário preservados e o novo `socketId`.
  - `aceita entrada atrasada com phase='day'`: o jogador entra com inventário vazio, no spawn.
  - `disconnectPlayer marca connected=false e holdingMeeting=false`.
  - `host passa para o próximo conectado (ordem de entrada) quando o host desconecta`. Se ninguém estiver conectado, ninguém fica host.
  - `avatar fora de 0..AVATAR_COUNT-1 vira 0`.
- [ ] **Step 2:** Rodar `npx vitest run tests/server/room.test.ts`. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Usar `Map` para manter a ordem de entrada. O id é `crypto.randomUUID()`.
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "sala de jogadores".

---

### Task 3: Relógio, fases e daily

**Files:**
- Create: `server/clock.ts`, `content/headlines.json`, `server/content.ts`
- Test: `tests/server/clock.test.ts`

**Interfaces:**
- Consumes: `ServerState` (Task 2).
- Produces:
  - `startSession(s): void`: muda de lobby para day 1, `dayElapsedMs=0`.
  - `advanceClock(s, dtMs, hooks: { onDayEnd(s): void; onDailyEnd(s): void }): void`.
  - `minuteOfDay(s): number`.
  - `skipDay(s, hooks): void`.
  - `resetToLobby(s): void`: zera tudo, mas mantém os jogadores conectados, com stats e inventário zerados e posição no spawn.
  - `loadContent(dir = 'content'): Content`, com `Content = { missions: MissionTemplate[]; events: EventTemplate[]; headlines: string[]; dashboards: string[]; awards: AwardTemplate[]; fallbackAwards: {title:string; description:string}[] }`. Lança erro com o nome do arquivo se algum estiver faltando ou vazio.

- [ ] **Step 1: Escrever os testes que falham.**
  - `minuteOfDay é 540 no início e 1080 após DAY_REAL_MS`. Na metade do dia, vale 810.
  - `ao fim do dia chama onDayEnd e entra em daily com dailyRemainingMs=DAILY_MS`.
  - `fim do daily do dia 1 a 4 chama onDailyEnd e vai para day+1`. No dia 5, vai para `'ceremony'`.
  - `paused=true não avança nada`: o clock com 1.000.000 ms continua em `dayElapsedMs` inalterado, e o daily também não anda.
  - `skipDay no meio do dia vai direto para daily`.
  - `resetToLobby volta para phase='lobby', day=0, moral=MORAL_START, entregas=0`.
  - `loadContent lê content/ real sem erro`. Com um diretório temporário sem `headlines.json`, lança um erro que contém `headlines.json`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Em `content/headlines.json`, colocar 8 manchetes satíricas provisórias (ex.: "Diretoria descobre o Power BI e pede tudo em pizza 3D"). Criar também versões mínimas dos outros 4 JSON, que as próximas tasks completam.
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "relógio e fases".

---

### Task 4: Plantação de Dashboards

**Files:**
- Create: `server/farm.ts`, `content/dashboards.json`
- Test: `tests/server/farm.test.ts`

**Interfaces:**
- Consumes: `ServerState`, `ServerPlayer.stats`, `MAP.plots`, `Content.dashboards`.
- Produces:
  - `interactPlot(s, playerId, plotId, rng: () => number, names: string[]): { ok: boolean; message: string; harvested?: Item }`. A ação depende do estado do canteiro:
    - **empty:** planta.
    - **growing:** rega, o que define `wetMs = WATER_DURATION_MS`.
    - **ready:** colhe e devolve um `Item` com nome sorteado de `names`.
    - **withered:** limpa, e o canteiro volta para empty.
  - `tickFarm(s, dtMs, onWithered: (plot) => void): void`. Se o canteiro está molhado, `growthMs += dt`, `wetMs -= dt` e `dryMs = 0`. Se está seco, `dryMs += dt`. Com `growthMs >= GROW_MS`, o estado vira `ready`. Com `dryMs >= WITHER_DRY_MS` e o canteiro em growing, vira `withered`. Um canteiro `ready` não murcha.

- [ ] **Step 1: Escrever os testes que falham.**
  - `jogador longe (> INTERACT_RADIUS) não interage`: `ok:false`, com mensagem "Chegue mais perto".
  - `plantar marca growing, plantedBy e stats.plants++`. Plantar já deixa o canteiro molhado (`wetMs = WATER_DURATION_MS`).
  - `cresce só enquanto molhado`: com 30 s molhado e 50 s seco, o canteiro continua growing com `growthMs = 30_000`.
  - `murcha após WITHER_DRY_MS seco`: chama `onWithered` uma vez, e o stats.withered do plantador aumenta em 1.
  - `regar canteiro de outro incrementa waterings e wateredOthers`. Regar o próprio incrementa só waterings.
  - `colher ready adiciona Item ao inventário, stats.harvests++, canteiro volta a empty`.
  - `segunda colheita do mesmo canteiro no mesmo tick falha com "Alguém já colheu esse"`.
  - `limpar withered → empty, stats.cleared++`.
  - `jogador congelado (frozen) não interage`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Em `content/dashboards.json`, colocar 15 nomes provisórios (ex.: "Dashboard de Vendas v7 FINAL (2)", "KPI de KPIs", "Gráfico de Pizza com 43 Fatias").
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "plantação de dashboards".

---

### Task 5: Missões, mudancinha e placar

**Files:**
- Create: `server/missions.ts`, `content/missions.json`
- Test: `tests/server/missions.test.ts`

**Interfaces:**
- Consumes: `ServerState`, `connectedCount`, `minuteOfDay`, `MAP.meetingRoom`.
- Produces:
  - `MissionTemplate = { id; type:'harvest'|'meeting'; title; description; perPlayer?: number; deadlineMin: number; mudancinhaText: string; fromDay?: number }`.
  - `dealMissions(s, templates, rng): void`, chamada no início de cada dia. Sorteia 1 missão de harvest e 1 de meeting. A partir do dia 3, sorteia mais 1 harvest diferente, entre os templates com `fromDay <= day`. O alvo de harvest é `perPlayer * connectedCount`, com mínimo 2. Usar `rng` injetado.
  - `onHarvest(s): void`: soma 1 ao progresso de todas as missões de harvest ativas.
  - `setMeetingHold(s, playerId, holding): void`.
  - `tickMissions(s, dtMs, rng, emit: (e: {kind:'done'|'failed'|'mudancinha'; mission: Mission}) => void): void`.
  - `addMoral(s, delta): void`, que limita o valor entre `MORAL_MIN` e `MORAL_MAX`.
  - `meetingStatus(s): {present; required; heldMs}`.
- Regras:
  - **Reunião:** `required = min(3, connectedCount)`. Conta como presentes os jogadores conectados, dentro de `meetingRoom` e com `holdingMeeting`. Se os presentes forem pelo menos o `required`, `meetingHeldMs` aumenta. Se forem menos, zera. Com `meetingHeldMs >= MEETING_HOLD_MS`, a missão é concluída e cada presente recebe `stats.meetings` mais 1.
  - **Conclusão:** quando a missão chega ao alvo, o jogo sorteia uma vez a chance de mudancinha (`rng() < MUDANCINHA_CHANCE`), só se ela ainda não teve uma. Se sair, o alvo aumenta em `MUDANCINHA_EXTRA` (ou a reunião é refeita), `mudancinha` vira `true` e o jogo emite `'mudancinha'`. Se não sair, o status vira `done`, `entregas` aumenta em 1, a moral sobe `MORAL_MISSION_DONE` e o jogo emite `'done'`.
  - **Prazo:** uma missão ainda ativa quando `minuteOfDay >= deadlineMin` vira `failed`, perde `MORAL_MISSION_FAILED` de moral e o jogo emite `'failed'`.

- [ ] **Step 1: Escrever os testes que falham.** Usar um `rng` fixo.
  - `dealMissions com 4 conectados no dia 1 → 1 harvest (target = perPlayer*4) + 1 meeting`. No dia 3, são 3 missões.
  - `onHarvest + tick conclui harvest ao atingir alvo` (com rng que retorna 0.99): `entregas = 1` e `moral = 60`.
  - `mudancinha` (com rng que retorna 0.1): o alvo sobe 2 e a missão continua ativa. Na segunda vez que atinge o alvo, a missão é concluída sem novo sorteio.
  - `reunião com 2 conectados exige 2`: depois de 5 s segurando, conclui. Se um solta aos 3 s, `meetingHeldMs` volta a 0.
  - `jogador desconectado não conta na reunião`.
  - `prazo vencido marca failed e tira 10 de moral`.
  - `moral nunca passa de 100 nem fica abaixo de 0`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Em `content/missions.json`, colocar pelo menos 3 harvest e 2 meeting provisórios. Exemplos:
  - "Dashboard pra ontem": colher, `perPlayer: 2`, prazo 1080.
  - "Reunião de Alinhamento": prazo 900, com `mudancinhaText` "Ficou alinhado que vamos marcar outra reunião".
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "missões e placar".

---

### Task 6: Evento "Reunião que podia ser um e-mail"

**Files:**
- Create: `server/events.ts`, `content/events.json`
- Test: `tests/server/events.test.ts`

**Interfaces:**
- Consumes: `ServerState`, `minuteOfDay`, `MAP.meetingRoom`.
- Produces:
  - `EventTemplate = { kind:'email-meeting'; title; texts: string[] }`.
  - `planDayEvent(s, rng): void`, chamada no início de cada dia. Sorteia `s.eventPlan = { atMin }` uniforme em `EVENT_WINDOW_MIN`.
  - `tickEvents(s, dtMs, templates, rng, emitBanner): void`. Quando `minuteOfDay >= atMin`, a função:
    - teleporta todos os conectados para pontos distintos dentro de `meetingRoom`;
    - marca `frozen=true`;
    - zera `holdingMeeting` de todos;
    - cria `s.event` com `remainingMs = EVENT_FREEZE_MS`;
    - emite o banner;
    - limpa o `eventPlan`.

    Quando o `remainingMs` chega a 0, descongela todos e faz `s.event = null`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `evento dispara uma vez por dia no minuto planejado`.
  - `todos os conectados ficam dentro da meetingRoom e frozen`.
  - `jogador que entra durante o evento também fica frozen e na sala`. Isso exige que o `joinPlayer` consulte `s.event`. Ajustar `room.ts` e adicionar o teste em `room.test.ts`.
  - `após EVENT_FREEZE_MS todos descongelam`.
  - `evento não dispara nem conta tempo com paused=true`. O `Game` não chama tick com pausa, e isso é verificado na Task 8. Aqui basta testar que `tickEvents(s, 0, …)` não muda nada.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Em `content/events.json`, colocar 4 falas provisórias do NPC palestrante (ex.: "Só pra contextualizar, vou compartilhar a tela… vocês estão vendo minha tela?").
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "evento reunião-email".

---

### Task 7: Prêmios da cerimônia

**Files:**
- Create: `server/awards.ts`, `content/awards.json`
- Test: `tests/server/awards.test.ts`

**Interfaces:**
- Consumes: `ServerPlayer.stats`.
- Produces:
  - `AwardTemplate = { id; title; description; stat: keyof Stats }`.
  - `computeAwards(players: ServerPlayer[], templates: AwardTemplate[], fallback: {title;description}[]): Award[]`.
- Algoritmo:
  1. Percorrer os templates na ordem do arquivo. Para cada um, pegar entre os jogadores ainda sem prêmio aquele com o maior valor da `stat`, desde que seja maior que 0. Em caso de empate, vence quem entrou primeiro.
  2. Quem sobrar recebe os `fallback` em ordem.
  3. Considerar todos os jogadores que participaram, inclusive os desconectados.

- [ ] **Step 1: Escrever os testes que falham.**
  - `cada jogador recebe exatamente um prêmio e não há títulos repetidos` (com 5 jogadores).
  - `quem tem mais harvests leva "Jardineiro(a) de KPI"`.
  - `jogador com todas as stats 0 recebe prêmio de fallback`.
  - `1 jogador → 1 prêmio`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar. Em `content/awards.json`, colocar 6 prêmios baseados nas stats da Fase 1 e 5 de fallback. Exemplos:
  - harvests: "Jardineiro(a) de KPI"
  - wateredOthers: "Regador(a) de Dashboard Alheio"
  - withered: "Curador(a) de Dashboards que Ninguém Abre"
  - meetings: "Mestre do Alinhamento"
  - chats: "Podia Ser um E-mail"
  - emotes: "Gerente de Engajamento"
  - fallback: "Participação Especial no Standup"
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "prêmios".

---

### Task 8: Classe Game e ligação com Socket.IO

**Files:**
- Create: `server/game.ts`
- Modify: `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: todos os módulos das Tasks 2 a 7.
- Produces:
  - Construtor: `class Game { constructor(opts: { content: Content; roomCode: string; rng?: () => number; emit: Emitter }) }`.
  - `Emitter = { toast(playerId: string | null, text: string): void; banner(title: string, text: string): void }`.
  - Métodos:
    - `join(socketId, p)`
    - `disconnect(socketId)`
    - `move(socketId, p)`: ignorado se o jogador estiver frozen ou se a fase for `daily` ou `ceremony`. A posição é limitada às bordas do mapa.
    - `start(socketId)`: só no lobby. Quem chama vira host e a sessão começa: dia 1 com `dealMissions` e `planDayEvent`.
    - `interact(socketId, p)`
    - `meetingHold(socketId, holding)`
    - `chat(socketId, text)`: aplica trim e corta em 140 caracteres. Texto vazio é ignorado. Soma 1 em `stats.chats`.
    - `emote(socketId, i)`: soma 1 em `stats.emotes`. Também soma 1 na moral, até o limite de `EMOTE_MORAL_CAP_PER_DAY` por jogador por dia. Retorna o emoji, ou `null` se o índice for inválido.
    - `host(socketId, action)`: só funciona para o host. As ações são pause, resume, skip-day e reset.
    - `tick(dtMs)`: não faz nada com `paused || autoPaused`. Na fase `day`, executa nesta ordem: `tickFarm`, `tickMissions`, `tickEvents` e `advanceClock`. O `onDayEnd` faz o resumo do daily, com manchete sorteada. O `onDailyEnd` distribui as missões e planeja o evento do novo dia. Quando a sessão entra em `ceremony`, calcula os prêmios.
    - `snapshot(): Snapshot`.
  - **Pausa automática:** se `connectedCount` chega a 0 fora do lobby, `autoPaused` vira `true`. No próximo `join`, volta a `false`.
- No `server/index.ts`, criar `new Game` com `loadContent()` e `process.env.ROOM_CODE ?? 'vale'`. Fazer o tick com `setInterval` a cada `1000/SNAPSHOT_HZ` ms, usando dt medido por `performance.now()`, e depois `io.emit('snapshot', game.snapshot())`. Ligar cada evento do protocolo ao método correspondente. Os eventos `chat` e `emote` são repassados com `io.emit`.

- [ ] **Step 1: Escrever os testes que falham.**
  - **game.test.ts**, com rng fixo e `emit` falso:
    - `sessão completa`: com 2 joins, start e `tick` em passos de 1 s, o jogo passa por 5 dias e 5 dailies e termina em `ceremony` com 2 prêmios.
    - `só o host pausa`: com o jogo pausado, `tick(60_000)` não muda `minuteOfDay`.
    - `todos desconectam → autoPaused; reconexão retoma`.
    - `skip-day pelo host leva ao daily`.
    - `reset volta ao lobby mantendo conectados`.
    - `move de jogador frozen é ignorado`.
    - `snapshot não expõe socketId nem stats`.
  - **socket.test.ts:** sobe `createApp()` numa porta aleatória e conecta 2 clientes `socket.io-client`. Testar que `join` com código certo responde `ok`, com código errado responde `'codigo'`, e que os dois clientes recebem `snapshot` com 2 jogadores.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar `npm test`. Resultado esperado: tudo PASS.
- [ ] **Step 5:** Commit com a mensagem "game e socket".

---

### Task 9: Cliente, entrada e mundo com movimento multiplayer

**Files:**
- Create: `client/net.ts`, `client/art.ts`, `client/scenes/TitleScene.ts`, `client/scenes/WorldScene.ts`, `client/ui/overlay.css`
- Modify: `client/main.ts`, `client/index.html`

**Interfaces:**
- Consumes: o protocolo, `MAP`, as constantes e o `Snapshot`.
- Produces:
  - `net.ts`:
    - `connect(): Socket`
    - `join(code,name,avatar): Promise<{ok,…}>`
    - `onSnapshot(cb)`
    - `myId(): string | null`

    Guarda `{code,name,avatar}` em `sessionStorage` e, ao reconectar o socket, refaz o `join` automaticamente.
  - `art.ts`: `generateTextures(scene: Phaser.Scene): void`. Gera com `Graphics.generateTexture` as chaves:
    - `tile-grass`, `tile-floor`, `tile-wall`
    - `plot-empty`, `plot-growing-0..2`, `plot-ready`, `plot-withered`
    - `board`, `sign-obras`
    - `avatar-0..7`, em 4 direções, um frame cada (cabelo e roupa em cores diferentes)
  - `WorldScene`:
    - desenha o mapa a partir de `MAP`, com as paredes como corpos estáticos Arcade;
    - controla o boneco local com WASD ou setas, a 160 px/s;
    - envia `move` a `MOVE_SEND_HZ`;
    - interpola os outros jogadores em direção à posição do snapshot (lerp 0.2 por frame);
    - mostra o nome acima de cada boneco;
    - faz a câmera seguir o jogador local;
    - se o snapshot indicar `frozen`, coloca o boneco local na posição do servidor e bloqueia o input.

- [ ] **Step 1:** Fazer a TitleScene como overlay HTML com: título "Vale dos Dados", campos de código e nome, seletor dos 8 bonecos e o botão "Entrar". Erros mostrados em PT-BR:
  - codigo: "Código da sala errado"
  - cheio: "A sala já tem 5 pessoas"
  - nome-em-uso: "Já tem alguém com esse nome"
  - nome-invalido: "Digite um nome de 1 a 16 letras"
- [ ] **Step 2:** Implementar o `WorldScene`, o `art.ts` e o `net.ts` como descrito em Interfaces.
- [ ] **Step 3: Verificar.** Rodar `npm run dev` e abrir 2 abas em `http://localhost:5173` (Playwright MCP). Conferir que:
  - os dois entram e cada um vê o outro andando;
  - as paredes bloqueiam;
  - o código errado mostra o erro;
  - um F5 numa aba reconecta no mesmo boneco, sem duplicar.

  Tirar screenshot.
- [ ] **Step 4:** Commit com a mensagem "cliente: entrada e mundo".

---

### Task 10: Cliente, interações, HUD, quadro, chat e emotes

**Files:**
- Create: `client/scenes/HudScene.ts`, `client/ui/chat.ts`, `client/ui/board.ts`
- Modify: `client/scenes/WorldScene.ts`, `server/index.ts` (variável `DEBUG_SPEED`)

**Interfaces:**
- Consumes: `Snapshot`, os emits `interact`, `meetingHold`, `chat`, `emote` e os eventos `toast`, `chat` e `emote` do servidor.

- [ ] **Step 1: Interação com E, no WorldScene.**
  - Perto de um canteiro (até `INTERACT_RADIUS`), aparece a dica "E: Plantar", "E: Regar", "E: Colher" ou "E: Limpar", conforme o estado. Segurar E enche uma barra de `HOLD_ACTION_MS` e só então envia `interact`.
  - Na sala de reunião, segurar E envia `meetingHold(true)`, e soltar envia `meetingHold(false)`. Sair da sala também envia `false`. Uma barra mostra `heldMs / MEETING_HOLD_MS` e o texto "x/y presentes".
  - Perto do quadro, E abre o painel de missões (`board.ts`), com título, descrição, progresso, prazo no formato "até 16h", status e o selo "🔁 só uma mudancinha" quando `mudancinha` está ativo.
  - Perto das placas "Em obras 🚧", aparece um texto satírico do tipo "Zona em construção. Previsão: próxima sprint™".
- [ ] **Step 2:** Fazer a HudScene, fixa na tela, com:
  - "Dia N · Seg..Sex", e o relógio "HH:MM";
  - Entregas e uma barra de Moral;
  - o inventário (contagem e nomes dos dashboards ao passar o mouse);
  - os toasts no canto superior.
- [ ] **Step 3: Chat e emotes.** Enter abre um input. Enviar a mensagem mostra um balão sobre o boneco por 5 s e adiciona uma linha ao log, com as últimas 8 mensagens. As teclas 1 a 5 mandam emotes, que aparecem como emoji grande sobre o boneco por 2 s. Enquanto o input está aberto, WASD e E não movem nem interagem.
- [ ] **Step 4: Verificar** com 2 abas (Playwright):
  - plantar, ver o outro jogador regar, esperar ficar pronto e colher; o inventário e o progresso da missão sobem;
  - a reunião só conclui com as 2 abas segurando E;
  - chat e emotes aparecem nas duas abas.

  Para testar mais rápido, rodar com a variável `DEBUG_SPEED=20` no servidor. O `server/index.ts` multiplica o dt por esse valor (padrão 1). Documentar no README.
- [ ] **Step 5:** Commit com a mensagem "cliente: interações e HUD".

---

### Task 11: Cliente, daily, evento, menu do host e cerimônia

**Files:**
- Create: `client/ui/daily.ts`, `client/ui/banner.ts`, `client/ui/hostMenu.ts`, `client/ui/ceremony.ts`
- Modify: `client/scenes/HudScene.ts`, `client/scenes/WorldScene.ts`

- [ ] **Step 1:** Lobby. Com `phase='lobby'`, mostrar o cartaz "Como jogar", com os controles e o objetivo em 4 linhas, e o botão "Começar o expediente". O botão pede confirmação ("Todo mundo chegou?") e, ao confirmar, envia `start`.
- [ ] **Step 2:** Daily (`phase='daily'`). Overlay em tela cheia com: "Daily do dia N", missões concluídas e falhadas, dashboards colhidos, a manchete satírica e a contagem regressiva.
- [ ] **Step 3:** Evento. Ao receber `banner`, mostrar o banner no topo. Enquanto `snapshot.event` existir, aparece um NPC "Palestrante" na sala, com balão trocando o texto a cada 5 s, e a contagem regressiva "Reunião termina em Ns".
- [ ] **Step 4:** Menu do host (tecla P, só para `isHost`), com os botões Pausar/Retomar, "Pular para o próximo dia" e "Reiniciar sessão". Reiniciar pede confirmação. Com `paused` ativo, todos veem o selo "⏸ Pausado pelo host". Com `autoPaused`, não aparece nada, porque ninguém está vendo.
- [ ] **Step 5:** Cerimônia (`phase='ceremony'`). Tela com Entregas e Moral finais e um cartão por jogador, com boneco, título e descrição do prêmio, revelados um a um a cada 2 s. O host vê o botão "Nova sessão", que envia `host('reset')`.
- [ ] **Step 6: Verificar** com 2 abas e `DEBUG_SPEED=60`: uma sessão completa do lobby à cerimônia, com pausa e retomada, um skip-day, o evento aparecendo e congelando os dois, e os prêmios distintos. Tirar screenshots da daily, do evento e da cerimônia.
- [ ] **Step 7:** Commit com a mensagem "cliente: daily, evento, host e cerimônia".

---

### Task 12: Piadas com o usuário, documentação e deploy no Render

**Files:**
- Create: `render.yaml`, `README.md`, `CREDITS.md`
- Modify: `content/*.json`

- [ ] **Step 1: Sessão de piadas com o usuário.** Mostrar os textos provisórios de cada arquivo de `content/` e reescrever junto com ele, com as piadas internas do time. Rodar `npm test` depois, porque o `loadContent` precisa continuar válido.
- [ ] **Step 2:** Criar o `render.yaml`:
  - `type: web`, `env: node`
  - `buildCommand: npm install --include=dev && npm run build`
  - `startCommand: npm start`
  - `healthCheckPath: /health`
  - `envVars: ROOM_CODE (sync: false)`
- [ ] **Step 3:** Escrever o README em PT-BR, com:
  - como rodar local (`npm install`, `npm run dev`) e testar (`npm test`, `DEBUG_SPEED`);
  - como editar as piadas em `content/`;
  - o passo a passo do Render (GitHub privado → New Blueprint → definir `ROOM_CODE`);
  - a dica de abrir o link 5 minutos antes da sessão para acordar o servidor;
  - o plano reserva: `npm run build && npm start`, mais `cloudflared tunnel --url http://localhost:3000`.

  No `CREDITS.md`, registrar que a arte é gerada por código e que não há assets de terceiros.
- [ ] **Step 4: Deploy, junto com o usuário.**
  1. Criar o repositório privado com `gh repo create vale-dos-dados --private --source . --push`, se o `gh` estiver logado. Se não estiver, o usuário cria pelo site e nós fazemos o push.
  2. O usuário conecta o Render ao repositório e define o `ROOM_CODE`.
  3. Abrir a URL do Render em 2 abas e conferir uma sessão curta: entrar, plantar e conversar.
- [ ] **Step 5:** Commit com a mensagem "piadas do time, docs e deploy".
