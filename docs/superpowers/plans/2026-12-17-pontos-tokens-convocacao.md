# Pontos, Tokens do Claude e Convocação Surpresa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar pontos individuais (⭐), estamina individual (Tokens do Claude, com upgrade por pontos e recarga influenciada pela Moral do time) e convocação surpresa com palestra de apertar E, no lugar do evento fixo. A cerimônia ganha um pódio.

**Architecture:** Três módulos puros novos no servidor autoritativo existente: `server/scoring.ts`, `server/tokens.ts` e `server/summons.ts`. O último substitui `server/events.ts`. A classe `Game` aplica custos e pontos ao redor das ações que já existem. O cliente só desenha os campos novos do snapshot e envia `lectureTap`.

**Tech Stack:** O mesmo do jogo atual: Node 20+, TypeScript, Express, Socket.IO 4, Phaser 3, Vite e Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-pontos-tokens-convocacao-design.md](../specs/2026-12-17-pontos-tokens-convocacao-design.md), incluindo a seção 6.1. Complementa [2026-12-17-vale-dos-dados-design.md](../specs/2026-12-17-vale-dos-dados-design.md).

## Global Constraints

- Branch de trabalho: `pontos-tokens-convocacao`. A `main` está no ar no Render e não deve receber commits diretos.
- Toda a interface fica em PT-BR. Identificadores ficam em inglês.
- Todos os números da spec ficam em `shared/constants.ts`, com os valores exatos da tabela abaixo.
- O servidor é a fonte da verdade para pontos, tokens e convocação. O cliente só bloqueia o input com base no snapshot.
- Todo timer novo avança só por `Game.tick(dtMs)`, que não roda com `paused` ou `autoPaused`. `s.activeMs` só avança na fase `day`.
- Textos de piada só em `content/*.json`, validados por `loadContent`.
- Nenhum handler de socket pode lançar exceção. O `guard()` de `server/index.ts` já cobre isso, e o novo evento entra nele.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Jogador travado no momento da convocação.** Ele é destravado na hora e anda sem gastar tokens até chegar, mantendo o saldo. Na palestra as regras normais voltam. *(Task 4)*
2. **Desconectar ou reconectar durante o chamado ou a palestra.** Desconectado não é punido e não conta para "todos chegaram". Quem reconecta na palestra volta sentado. Quem reconecta no chamado continua convocado e com caminhada grátis. *(Task 4)*
3. **Pausa no meio da convocação ou da recarga.** Nada avança: nem o chamado, nem a palestra, nem a recarga de tokens. *(Task 2 e Task 4)*
4. **Apertar E com repetição automática ou macro.** Acima de 12 apertos/s o excedente é ignorado sem custo. Quem está travado não pontua. Quem não foi convocado ou não está sentado não consegue apertar. *(Task 4)*
5. **Pontos que caem ou saltam.** Perder ⭐ não reduz `tokensMax`. Um ganho que cruza um limiar dá exatamente um upgrade, e um teleporte (atraso, reset ou entrada na sala) nunca é cobrado como caminhada. *(Task 1 e Task 3)*

---

## Constantes (acrescentar a `shared/constants.ts`; remover `EVENT_FREEZE_MS` e `EVENT_WINDOW_MIN`)

```ts
// Tokens do Claude
export const TOKENS_BASE = 100, TOKENS_CAP = 200;
export const TOKENS_UPGRADE_EVERY = 50, TOKENS_UPGRADE_STEP = 20;
export const TOKEN_PX_PER_TOKEN = 40;
export const TOKEN_ACTION_COST = 5;
export const TOKEN_TAP_COST = 1;
export const TOKEN_RECHARGE_PER_S = 6;
export const TOKEN_IDLE_MS = 1_000;
export const TELEPORT_PX = 160;
// Pontos
export const PTS_HARVEST = 10, PTS_SPEED_BONUS_MAX = 10;
export const SPEED_BONUS_FULL_FACTOR = 1.2, SPEED_BONUS_ZERO_FACTOR = 3;
export const PTS_WATER_OTHER = 3, PTS_CLEAR = 2, PTS_MEETING = 5;
export const PTS_SUMMON_ARRIVE = 10, PTS_SUMMON_FIRST = 5, PTS_SUMMON_LATE = -5;
export const LECTURE_TAPS_PER_POINT = 5;
// Convocação
export const SUMMON_WINDOW_MIN: [number, number] = [9 * 60 + 30, 17 * 60];
export const SUMMON_MIN_GAP_MIN = 120;
export const SUMMON_ALL_CHANCE = 0.5;
export const SUMMON_CALL_MS = 15_000;
export const LECTURE_MS = 20_000, LECTURE_MIN_MS = 5_000;
export const LECTURE_TAPS_PER_CUT = 30, LECTURE_CUT_MS = 2_000;
export const LECTURE_MAX_TAPS_PER_S = 12;
```

## Tipos (mudanças em `shared/types.ts` e `server/state.ts`)

- `PlayerPublic`: adicionar `points: number; tokens: number; tokensMax: number; locked: boolean`.
- `SummonPublic`: `{ phase: 'calling' | 'lecture'; calledIds: string[]; arrivedIds: string[]; remainingMs: number; title: string; text: string; teamTaps: number; tapsPerCut: number; taps: Record<string, number> }`.
- `Snapshot`: substituir `event: GameEventPublic | null` por `summon: SummonPublic | null`, e remover `GameEventPublic`.
- `CeremonyResult`: adicionar `podium: { playerId: string; playerName: string; avatar: number; points: number }[]`.
- `Stats`: adicionar `lectureTaps`, `lockouts`, `summonsFirst` e `summonsLate`.
- `ServerPlayer`: adicionar `points`, `tokens`, `tokensMax`, `locked`, `idleMs: number`, `freeWalk: boolean` e `tapTimes: number[]` (os `activeMs` dos apertos recentes).
- `Plot`: adicionar `plantedAtMs: number`.
- `ServerState`:
  - substituir `event` por `summon: ActiveSummon | null`;
  - substituir `eventPlan` por `summonPlan: number[]` (minutos do dia, em ordem crescente);
  - adicionar `activeMs: number`.
- `ActiveSummon` = `SummonPublic` sem `text`, mais `callText: string`, `texts: string[]` e `lectureElapsedMs: number`.
- `shared/protocol.ts`: adicionar `lectureTap(): void` em `ClientToServer`.

---

### Task 1: Pontos e upgrade de plano

**Files:**
- Modify: `shared/constants.ts`, `shared/types.ts`, `server/state.ts`, `shared/protocol.ts`
- Create: `server/scoring.ts`
- Test: `tests/server/scoring.test.ts`

**Interfaces:**
- Produces:
  - `addPoints(s: ServerState, playerId: string, delta: number, onUpgrade?: (p: ServerPlayer, newMax: number) => void): void`. Os pontos ficam em `max(0, …)`. O novo máximo é `min(TOKENS_CAP, TOKENS_BASE + TOKENS_UPGRADE_STEP * floor(points / TOKENS_UPGRADE_EVERY))`. Se ele for maior que o atual, soma a diferença também ao saldo e chama `onUpgrade`. O máximo nunca diminui.
  - `speedBonus(elapsedMs: number): number`. Vale `PTS_SPEED_BONUS_MAX` até `1.2 × GROW_MS`, cai linearmente até 0 em `3 × GROW_MS` e é arredondado.
  - `ranking(players: ServerPlayer[]): ServerPlayer[]`, em ordem decrescente de pontos e, no empate, pela ordem de entrada.
  - Os campos novos de tipo e estado listados acima. `createInitialState` e `joinPlayer` inicializam `points: 0`, `tokens: TOKENS_BASE`, `tokensMax: TOKENS_BASE`, `locked: false`, `idleMs: 0`, `freeWalk: false` e `tapTimes: []`. O `resetToLobby` restaura esses mesmos valores.

- [ ] **Step 1: Escrever os testes que falham.**
  - `addPoints soma e nunca fica negativo`: com 3 e depois −10, o resultado é 0.
  - `upgrade aos 50`: de 45, somar +10 dá `tokensMax = 120`, o saldo sobe 20 e `onUpgrade` é chamado uma vez.
  - `cruzar dois limiares de uma vez dá dois níveis`: de 40, somar +65 dá `tokensMax = 140`.
  - `perder pontos não rebaixa`: aos 60 (máximo 120), somar −30 mantém `tokensMax = 120`.
  - `teto 200`: com 1000 pontos, `tokensMax = 200`.
  - `speedBonus`: `GROW_MS` → 10, `1.2×GROW_MS` → 10, `2.1×GROW_MS` → 5 e `3×GROW_MS` → 0.
  - `ranking com empate mantém ordem de entrada`.
- [ ] **Step 2:** Rodar `npx vitest run tests/server/scoring.test.ts`. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar as constantes, os tipos e os campos de estado, e o `server/scoring.ts`. Ajustar o helper `mk` de `tests/server/awards.test.ts` aos campos novos.
- [ ] **Step 4:** Rodar `npm test` e `npx tsc -p tsconfig.json`. Resultado esperado: tudo PASS. Os testes de `events` continuam passando, porque o `event` só some na Task 4. Até lá, `ServerState` mantém `event` e `eventPlan` junto com os campos novos.
- [ ] **Step 5:** Commit com a mensagem "pontos e upgrade de plano".

---

### Task 2: Tokens do Claude

**Files:**
- Create: `server/tokens.ts`
- Test: `tests/server/tokens.test.ts`

**Interfaces:**
- Consumes: `ServerState`, `ServerPlayer`, as constantes e `s.moral`.
- Produces:
  - `spendTokens(p: ServerPlayer, amount: number): boolean`. Retorna `false` sem gastar nada se `p.locked` ou se `p.tokens <= 0`. Caso contrário desconta `min(amount, tokens)` e zera `idleMs`. Se o saldo chegar a 0, faz `locked = true` e soma 1 em `stats.lockouts`. Retorna `true`.
  - `walkCost(p: ServerPlayer, fromX: number, fromY: number, toX: number, toY: number): boolean`. A distância `d` é calculada entre os dois pontos.
    - `d === 0`: retorna `true` sem gasto e sem zerar `idleMs`.
    - `d > TELEPORT_PX`: retorna `true` sem gasto.
    - `p.freeWalk`: zera `idleMs`, não gasta nada e retorna `true`.
    - Caso contrário, chama `spendTokens(p, d / TOKEN_PX_PER_TOKEN)` (o gasto é fracionário e o saldo é guardado com fração). Se essa chamada devolver `false`, a função também devolve `false`, o que indica que o movimento deve ser rejeitado.
  - `tickTokens(s: ServerState, dtMs: number): void`. Vale para os conectados. A taxa é `TOKEN_RECHARGE_PER_S × (0.5 + s.moral/100)` por segundo.
    - Se o jogador está travado, recarrega e destrava ao encher.
    - Se não está, soma `idleMs += dt` e recarrega só com `idleMs >= TOKEN_IDLE_MS`, até o máximo.
  - `refillAll(s: ServerState): void`: deixa todos com o tanque cheio, `locked = false` e `idleMs = 0`.
  - `canAct(p: ServerPlayer): boolean`: `!p.locked && p.tokens > 0`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `spendTokens desconta e zera idle`.
  - `zerar trava e conta lockout`: com 3 tokens, gastar 5 deixa o saldo em 0, `locked` ativo e `stats.lockouts` em 1. Um novo gasto retorna `false`.
  - `walkCost cobra 1 token a cada 40 px`: 80 px custam 2.
  - `walkCost ignora teleporte`: 200 px não custam nada.
  - `walkCost grátis com freeWalk`.
  - `recarga só depois de 1 s parado`: com Moral 50, `tick(500)` não recarrega nada. Depois de `tick(1500)` a mais, o saldo sobe `≈ 6 × 1` (tolerância de 0.01).
  - `fator da Moral`: com Moral 100, a recarga em 1 s é 9. Com Moral 0, é 3.
  - `travado recarrega sem esperar e só destrava cheio`: com máximo 100 e Moral 50, travado em 0, `tick(10_000)` deixa o saldo em 60 e ainda travado. Mais `tick(7_000)` deixa o saldo em 100 e destravado.
  - `desconectado não recarrega`.
  - `refillAll enche e destrava`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar os testes. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "tokens do Claude".

---

### Task 3: Ligar pontos e tokens às ações (plantação, reunião do quadro, movimento)

**Files:**
- Modify: `server/farm.ts`, `server/missions.ts`, `server/game.ts`
- Test: `tests/server/farm.test.ts`, `tests/server/game.test.ts`, `tests/server/missions.test.ts`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - `InteractResult` ganha `action?: 'plant' | 'water' | 'harvest' | 'clear'`, `waterOther?: boolean` e `growMs?: number`. O `growMs` é `s.activeMs - plot.plantedAtMs`, calculado na colheita.
  - O `interactPlot` grava `plot.plantedAtMs = s.activeMs` ao plantar.
  - Mudanças no `Game`:
    - **`interact`**:
      - Antes de agir, se `!canAct(p)`, manda o toast `⛔ Limite de uso atingido. Aguarde a renovação do plano…` e não faz mais nada.
      - Depois de uma ação `ok`, chama `spendTokens(p, TOKEN_ACTION_COST)` e soma os pontos com `addPoints`:
        - colher: `PTS_HARVEST + speedBonus(growMs)`;
        - regar o canteiro de outra pessoa: `PTS_WATER_OTHER`;
        - limpar: `PTS_CLEAR`.
      - O `onUpgrade` manda o toast `🚀 Upgrade de plano! Agora você tem ${max} tokens` só para o jogador.
    - **`move`**:
      - Ignora o jogador se `p.locked`.
      - Calcula `walkCost` da posição atual até a nova. Se retornar `false`, a posição não muda.
      - A posição é limitada às bordas do mapa antes do cálculo, como já é hoje.
    - **`tick`**: na fase `day`, faz `s.activeMs += dt` e roda `tickTokens` antes dos outros ticks.
    - **`beginDay`**: chama `refillAll`.
  - Em `missions.ts`, `tickMissions` ganha um parâmetro opcional `onMeetingDone?: (presentIds: string[]) => void`, chamado ao concluir a reunião sem "mudancinha". O `Game` dá `PTS_MEETING` a cada presente.
  - O snapshot expõe `points`, `tokens` (arredondado para baixo), `tokensMax` e `locked`.

- [ ] **Step 1: Escrever os testes que falham.**
  - farm: `plantar grava plantedAtMs = s.activeMs`. `colher devolve action 'harvest' e growMs`. `regar de outro devolve waterOther true`.
  - game:
    - `colher rápido dá 20 ⭐`: plantar, deixar molhado e avançar `GROW_MS` de tempo ativo regando, depois colher. Os pontos dão 20.
    - `ação gasta 5 tokens`.
    - `travado não interage e recebe toast de limite`.
    - `andar 400 px em passos de 40 gasta 10 tokens`.
    - `move com salto de 500 px não gasta` (teleporte).
    - `move travado é ignorado`.
    - `novo dia reabastece tokens`.
    - `upgrade manda toast para o jogador` (verificar o `emit.toast` com o id e o texto que contém "Upgrade").
    - `snapshot expõe points/tokens/tokensMax/locked`.
  - missions: `conclusão da reunião chama onMeetingDone com os presentes`. Na "mudancinha", não chama.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar `npm test`. Resultado esperado: tudo PASS.
- [ ] **Step 5:** Commit com a mensagem "pontos e tokens nas ações".

---

### Task 4: Convocação surpresa e palestra (substitui o evento)

**Files:**
- Create: `server/summons.ts`
- Delete: `server/events.ts`, `tests/server/events.test.ts`. Os casos ainda válidos (seats distintos, quem reconecta no meio, pausa) são reescritos em `summons.test.ts`.
- Modify: `server/state.ts` (remove `event`/`eventPlan`), `shared/types.ts`, `shared/protocol.ts`, `server/room.ts`, `server/game.ts`, `server/index.ts`, `server/content.ts`, `content/events.json`
- Test: `tests/server/summons.test.ts`, `tests/server/game.test.ts`, `tests/server/clock.test.ts` (validação), `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: Tasks 1 a 3, `minuteOfDay`, `connectedCount` e `MAP.meetingRoom`.
- Produces:
  - `EventTemplate` passa a ser `{ kind: 'email-meeting'; title: string; callTexts: string[]; texts: string[] }`. A validação exige as duas listas com textos não vazios. O `content/events.json` ganha `callTexts` provisórios, por exemplo "O Diretor quer 'cinco minutinhos' com vocês." e "Reunião rápida, juro. Só um alinhamento.", que serão reescritos com o usuário na Task 7.
  - `planSummons(s, rng): void`, chamada no início do dia:
    - O número de convocações é `rng() < 0.5 ? 1 : 2`.
    - Com 1, sorteia `a` uniforme em `SUMMON_WINDOW_MIN`.
    - Com 2, sorteia `a` em `[ini, fim − GAP]` e depois `b` em `[a + GAP, fim]`.
    - Todos os valores são inteiros, e o resultado vai para `s.summonPlan` em ordem crescente.
  - `tickSummons(s, dtMs, templates, rng, emit: SummonEmit): void`, com `SummonEmit = { banner(title, text): void; toast(playerId: string | null, text: string): void; points(playerId: string, delta: number): void }`. O `points` é como `addPoints` chega até aqui, sem dependência circular. A cada tick:
    1. **Disparo**: sem convocação ativa e com `summonPlan[0] <= minuteOfDay(s)`, tira o primeiro do plano e cria a convocação.
       - Os candidatos são os conectados. Se houver no máximo 1, ou se `rng() < SUMMON_ALL_CHANCE`, chama todos.
       - Caso contrário, `k = rng() < 0.5 ? 2 : 3` e, se `k >= candidatos`, chama todos. Senão sorteia `k` por embaralhamento com `rng`.
       - Para cada convocado: `freeWalk = true`, `locked = false` (o saldo continua o mesmo), `holdingMeeting = false`.
       - O texto é rotacionado a partir de uma fala sorteada, como na Fase 1.
       - Emite o banner `('📣 O Diretor convocou: ' + nomes, callText)`.
    2. **Fase `calling`**:
       - Para cada convocado conectado que ainda não chegou e está dentro de `meetingRoom`: vai para `arrivedIds`, é sentado e congelado (`frozen = true`, `freeWalk = false`) e ganha `PTS_SUMMON_ARRIVE`. O primeiro a chegar ganha mais `PTS_SUMMON_FIRST` e soma 1 em `stats.summonsFirst`.
       - Desconta `remainingMs`.
       - Quando todos os convocados **conectados** chegaram, ou `remainingMs <= 0`: cada convocado conectado que não chegou leva `PTS_SUMMON_LATE`, soma 1 em `stats.summonsLate`, recebe `freeWalk = false`, é sentado e congelado (teleporte), e entra em `arrivedIds`.
       - Então a fase vira `lecture` com `remainingMs = LECTURE_MS` e `lectureElapsedMs = 0`.
    3. **Fase `lecture`**: avança `lectureElapsedMs` e desconta `remainingMs`. Ao chegar a `<= 0`:
       - descongela todos os convocados;
       - emite o banner `('🎤 Palestra encerrada', 'Ana 7⭐ · Beto 4⭐')`, com os pontos que cada um ganhou apertando E (`floor(taps / LECTURE_TAPS_PER_POINT)`) e só para quem tem `taps > 0`, ou `'Ninguém prestou atenção. Como sempre.'` se ninguém apertou;
       - faz `s.summon = null`.
  - `lectureTap(s, playerId, emit): void`. Só funciona se todas estas condições valerem:
    - a fase é `lecture`;
    - o jogador está conectado, em `arrivedIds` e não travado;
    - os `tapTimes` dentro de `(activeMs − 1000, activeMs]` são menos que `LECTURE_MAX_TAPS_PER_S`.

    Se o aperto conta:
    - grava o `activeMs` em `tapTimes`, chama `spendTokens(p, TOKEN_TAP_COST)` (se retornar `false`, para aqui) e soma 1 em `taps[id]` e em `stats.lectureTaps`;
    - a cada `LECTURE_TAPS_PER_POINT` apertos do jogador, chama `emit.points(id, 1)`;
    - soma 1 em `teamTaps`. A cada `LECTURE_TAPS_PER_CUT` apertos do time, faz `remainingMs = max(0, max(remainingMs − LECTURE_CUT_MS, LECTURE_MIN_MS − lectureElapsedMs))`.
  - `onRejoin(s, p): void`, chamada por `joinPlayer`, nos casos de reconexão e de entrada nova:
    - sem convocação: `frozen = false` e `freeWalk = false`;
    - se `p` é convocado e (a fase é `lecture` ou `p` está em `arrivedIds`): é sentado e congelado;
    - se `p` é convocado, a fase é `calling` e ele ainda não chegou: `freeWalk = true`, `frozen = false` e `locked = false`;
    - se não é convocado: `frozen = false`.
  - `cancelSummon(s): void`: descongela todos, faz `freeWalk = false` em todos e `s.summon = null`. É chamada em `onDayEnd` (que também cobre o `skip-day`) e no `resetToLobby`.
  - Ligação no `Game`:
    - `beginDay` chama `planSummons`;
    - `tick` chama `tickSummons` no lugar de `tickEvents`;
    - novo método `lectureTap(socketId)`;
    - o snapshot expõe `summon`, com `text = texts[floor(lectureElapsedMs / 5000) % len]` na palestra e `callText` no chamado;
    - em `server/index.ts`, `socket.on('lectureTap', guard(…))`.
  - `setMeetingHold` continua ignorando jogadores congelados.

- [ ] **Step 1: Escrever os testes que falham** em `tests/server/summons.test.ts`, com `rng` controlado e `emit` falso.
  - `planSummons gera 1 ou 2 horários na janela, com 120 min de distância`.
  - `dispara no minuto planejado e chama todos com rng < 0.5`.
  - `chamada parcial com 4 conectados chama 2 ou 3, nunca desconectados`.
  - `com 1 conectado, chama ele`.
  - `convocado travado é destravado, mantém saldo e anda de graça` (`walkCost` retorna `true` sem gastar).
  - `quem entra na sala é sentado, congelado e ganha 10; o primeiro ganha +5 e summonsFirst`.
  - `todos chegaram encerra o chamado antes do tempo`.
  - `atrasado perde 5, conta summonsLate, é teleportado para a sala e congelado`.
  - `desconectado no chamado não é punido e não segura o fim`.
  - `reconectar na palestra volta sentado; reconectar no chamado mantém freeWalk`.
  - `quem entra durante a convocação não é convocado nem congelado`.
  - Palestra:
    - `cada aperto custa 1 token, conta stats, e a cada 5 dá 1 ⭐`;
    - `não convocado ou fora de arrivedIds não aperta`;
    - `travado não pontua`;
    - `13º aperto no mesmo segundo é ignorado sem custo`;
    - `30 apertos do time cortam 2 s`;
    - `a palestra dura no mínimo 5 s`;
    - `fim da palestra descongela e emite banner com o resumo`.
  - `cancelSummon no fim do dia descongela todos`.
  - `pausa: Game.tick com paused não avança chamado nem palestra` (em `game.test.ts`).
  - Validação do conteúdo (em `clock.test.ts`): `events.json sem callTexts falha apontando o item`.
  - Socket (em `socket.test.ts`): `lectureTap com lixo não derruba` (acrescentar `'lectureTap'` à lista de eventos do teste de payloads).
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar, removendo `server/events.ts` e o teste dele. Ajustar `room.ts` para chamar `onRejoin` no lugar de `placeInMeeting`.
- [ ] **Step 4:** Rodar `npm test` e `npx tsc -p tsconfig.json`. Resultado esperado: tudo PASS.
- [ ] **Step 5:** Commit com a mensagem "convocação surpresa e palestra".

---

### Task 5: Pódio e prêmios novos

**Files:**
- Modify: `server/game.ts` (`onCeremony`), `content/awards.json`
- Test: `tests/server/game.test.ts`, `tests/server/awards.test.ts`

**Interfaces:**
- Produces: `CeremonyResult.podium`, com o top 3 de `ranking()` mais o avatar e os pontos de cada um (menos itens se houver menos jogadores). O `content/awards.json` ganha 4 prêmios para as stats novas, com os textos da tabela 5.5 da spec, inseridos **no começo** da lista para terem prioridade.

- [ ] **Step 1: Escrever os testes que falham.**
  - `pódio tem top 3 ordenado por pontos`.
  - `com 2 jogadores, o pódio tem 2`.
  - `quem tem mais lectureTaps leva "Apertador(a) Compulsivo(a) de E"`.
- [ ] **Step 2:** Rodar os testes. Resultado esperado: FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar `npm test`. Resultado esperado: PASS.
- [ ] **Step 5:** Commit com a mensagem "pódio e prêmios novos".

---

### Task 6: Cliente: HUD, ranking, trava, convocação, palestra e pódio

**Files:**
- Modify: `client/ui/hud.ts`, `client/ui/banner.ts`, `client/ui/ceremony.ts`, `client/ui/overlay.css`, `client/scenes/WorldScene.ts`
- Create: `client/ui/ranking.ts`

**Interfaces:**
- Consumes: `Snapshot.summon`, os campos novos de `PlayerPublic`, `CeremonyResult.podium` e o emit `lectureTap`.

- [ ] **Step 1: HUD.**
  - Abaixo do inventário, mostrar `⭐ N` e a barra `🪙 Tokens 87/120`, que fica vermelha abaixo de 20%.
  - Com `locked`, mostrar um overlay central semitransparente, que não bloqueia o chat: `⛔ Limite de uso atingido. Seu plano renova em Ns…`. O `N` é `ceil((max − tokens) / (6 × (0.5 + moral/100)))`.
- [ ] **Step 2: Ranking.** Em `ranking.ts`, um painel no canto superior direito, visível fora do lobby, com os conectados ordenados por ⭐ e o jogador local em negrito.
- [ ] **Step 3: WorldScene.**
  - `canMove` também exige `!locked`.
  - Com `summon.phase === 'calling'` e o jogador local convocado e ainda não chegado, desenhar uma seta (Graphics) a 28 px do boneco, apontando para o centro de `MAP.meetingRoom`, com animação de pulso.
  - Com `summon.phase === 'lecture'` e o jogador local em `arrivedIds`, cada `keydown` de E sem `e.repeat` envia `lectureTap`.
  - O palestrante e a fala aparecem só na fase `lecture`, como o evento da Fase 1.
- [ ] **Step 4: Painel da convocação** (`banner.ts`, no lugar do `event-box`):
  - No chamado: `📣 Convocação: Ns para chegar à sala`, mais a lista dos convocados com ✅ para quem já chegou.
  - Na palestra: `🎤 Palestra termina em Ns`, uma barra de paciência (`teamTaps % tapsPerCut / tapsPerCut`) e `Seus apertos: N` com a dica "Aperte E (cada aperto gasta 1 token)".
- [ ] **Step 5: Pódio** (`ceremony.ts`). Antes dos cartões de prêmio, mostrar 🥇🥈🥉 com boneco, nome e ⭐, com alturas diferentes.
- [ ] **Step 6:** Rodar `npx tsc -p tsconfig.json`. Resultado esperado: exit 0.
- [ ] **Step 7: Verificar** com `DEBUG_SPEED=20 npm run dev` e 2 abas (Playwright, usando `window.__vale` e `window.__game` do modo dev):
  1. plantar e colher, e conferir que os ⭐ e os tokens mudam;
  2. andar até zerar os tokens e conferir a trava, o overlay e a liberação ao encher;
  3. esperar a convocação, que acontece de 1 a 2 vezes por dia (em `DEBUG_SPEED=20`, um dia dura 30 s). Ao detectar `snapshot.summon` pelo `__vale.socket`, enviar `host pause` para fotografar e `resume` para seguir. Conferir a seta, a chegada, o bônus do primeiro e a punição de quem não foi;
  4. na palestra, apertar E nas 2 abas e ver a barra encher e o tempo encurtar;
  5. pular até a cerimônia e conferir o pódio.

  Tirar screenshots.
- [ ] **Step 8:** Commit com a mensagem "cliente: pontos, tokens, convocação e pódio".

---

### Task 7: Falas do Diretor com o usuário, docs e deploy

**Files:**
- Modify: `content/events.json` (`callTexts`), `README.md`

- [ ] **Step 1:** Sessão com o usuário para escrever as falas do Diretor ao convocar (`callTexts`) e, se ele quiser, os textos dos prêmios novos. Depois, rodar `npm test`.
- [ ] **Step 2:** No README, adicionar a seção "Pontos e Tokens" (regras em 6 linhas) e trocar a descrição do evento pela da convocação.
- [ ] **Step 3:** Commit com a mensagem "falas do Diretor e docs".
- [ ] **Step 4: Deploy, junto com o usuário.** Enviar o branch `pontos-tokens-convocacao` com `git push -u origin`, o usuário abre o PR e faz o merge na `main`, o Render publica, e verificamos `/health` e a entrada com código errado no link do Render.
