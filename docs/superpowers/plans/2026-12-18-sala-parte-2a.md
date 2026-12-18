# Sala de Descompressão Parte 2a (kit retrô, Fliperama, Batata quente) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dois jogos novos em tela cheia retrô neon (Fliperama de 1 pessoa, Batata quente de 3 a 5) e o ping-pong repaginado com o mesmo visual.

**Architecture:** Regras puras em `server/relax.ts` (mesmo padrão de fila/partida/Moral/saídas da Parte 1). O Fliperama roda no navegador com a cadência de e-mails em `shared/arcade.ts` (compartilhada), e o servidor só confere tempo e teto de pontos. A Batata quente é por eventos (passar, pousar, estourar) e o servidor manda tudo. O cliente ganha um kit de desenho retrô (`client/ui/retroKit.ts`) usado pelas três telas cheias.

**Tech Stack:** TypeScript, Socket.IO, Canvas 2D, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-sala-parte-2-design.md` (e as regras gerais de `2026-12-20-sala-descompressao-design.md`).

## Global Constraints

- Regras gerais da Parte 1 valem para os jogos novos: aberto em `lobby`/`day` sem pausa; `worth` gravado ao começar; `award()` com o limite `RELAX_MORAL_CAP_PER_DAY` compartilhado; convocação/queda/F5/Esc/sair da sala tiram da partida; `cancelAllRelax` na Daily/cerimônia; `holdFlags` mantém `frozen` de quem está em partida.
- Constantes novas em `shared/constants.ts`: `ARCADE_MS=60000, ARCADE_GRACE_MS=3000, ARCADE_MIN_MS=2000, ARCADE_TARGET=25, ARCADE_INBOX_MAX=10, ARCADE_FIRST_GAP_MS=1100, ARCADE_GAP_DECAY=0.97, ARCADE_MIN_GAP_MS=350, ARCADE_RE_EVERY=10, ARCADE_RE_VALUE=3, MORAL_ARCADE=1`; `POTATO_MIN=3, POTATO_MAX=5, POTATO_MIN_MS=10000, POTATO_MAX_MS=25000, POTATO_FLY_MS=300, MORAL_POTATO=2`.
- Mapa: `MAP.relax.arcade = c(28, 15)`, `MAP.relax.potato = c(35, 18)`.
- Paleta neon (kit): fundo `#000`, faixa `#c2337a`, jogadores `['#3d8bff', '#ff8a3d', '#3ddc84', '#ffd23d', '#b36bff']`, bola/objeto `#ff4fa3`, texto apagado `#8a8a8a`.
- Textos provisórios novos em `content/relax.json`: `potatoLines` ("O chamado foi atribuído com sucesso.", "Quem pegou, resolve.", "O SLA começa a contar agora.", "Parabéns, agora é seu.").
- Nada de `onclick` em HTML reescrito por snapshot. Tela cheia só para quem está na partida.

## Review Focus

1. Fliperama: pontuação acima do teto para o tempo jogado, fim antes de `ARCADE_MIN_MS`, resultado depois do prazo, resultado repetido ou de quem não está jogando, lixo no lugar do número: recusados sem quebrar, e o jogador é solto.
2. Batata quente: passar enquanto o chamado voa, passar sem estar com ele, ←/→ para o remetente (com 3+ e com 2), E com o remetente no sentido horário; quem sai com o chamado na mão ou com ele voando para si; partida que cai para 1.
3. Estouro com o chamado no ar conta para quem ia receber; o snapshot nunca revela `boomMs` (só o nível de faísca).
4. Recorde do dia do Fliperama: troca só com pontuação maior, zera quando o dia começa, aparece no prompt do mapa.
5. Telas cheias: só uma ativa por vez, somem no fim, no Esc, na queda e na Daily; as setas, W/S e E não vazam para o mapa nem para outros atalhos; ajuda e chat abrem por cima.

---

### Task 1: mapa, constantes, conteúdo e tipos

**Files:** `shared/map.ts`, `shared/constants.ts`, `shared/types.ts`, `server/state.ts`, `server/content.ts`, `content/relax.json`, `client/art.ts`, `client/scenes/WorldScene.ts` (desenho dos equipamentos), `tests/shared/map.test.ts`, `tests/server/clock.test.ts`.

**Interfaces (produz):**
- `RelaxGame = 'pong' | 'chairs' | 'arcade' | 'potato'`.
- `ArcadeState { player: string | null; startedMs: number; worth: boolean; record: { name: string; score: number } | null }`; `PotatoMatch { players: string[]; holder: string | null; flying: { from: string; to: string; landMs: number } | null; lastFrom: string | null; startMs: number; boomMs: number; worth: boolean }`; `RelaxState.arcade: ArcadeState`, `RelaxState.potato: { queue: string[]; match: PotatoMatch | null }`.
- Público: `ArcadePublic { player: string | null; elapsedMs: number; worth: boolean; record: { name: string; score: number } | null }`; `PotatoPublic { players: string[]; holder: string | null; flying: { from: string; to: string; progress: number } | null; lastFrom: string | null; spark: 0 | 1 | 2; worth: boolean }`; `RelaxPublic.arcade`, `RelaxPublic.potato: { queue; match }`.
- `RelaxTexts.potatoLines: string[]` (validado como as outras listas).

- [ ] **Step 1: testes** — mapa: `arcade` e `potato` dentro de `MAP.relax.room`, fora de parede, alcançáveis da porta, a ≥ 2 tiles de todos os outros equipamentos e lados da mesa; clock: `relax.json` sem `potatoLines` falha a carga. Ver falhar.
- [ ] **Step 2: implementar** mapa, constantes, tipos, estado inicial (`emptyRelax`), conteúdo e desenho em bits do fliperama e da rodinha com rótulos "🕹️ Fliperama" e "🔥 Batata quente". `relaxPublic` devolve os campos novos vazios. Suíte e `tsc` verdes.
- [ ] **Step 3: commit** `sala parte 2a: equipamentos, constantes e tipos`.

### Task 2: Fliperama no servidor

**Files:** Create `shared/arcade.ts`, `tests/shared/arcade.test.ts`. Modify `server/relax.ts`, `tests/server/relax.test.ts`.

**Interfaces:**
- `arcadeGapMs(n: number): number` = `max(ARCADE_MIN_GAP_MS, round(ARCADE_FIRST_GAP_MS * ARCADE_GAP_DECAY^n))` (intervalo antes do e-mail n+1).
- `arcadeSpawnCount(elapsedMs: number): number` — quantos e-mails da cadência já caíram até `elapsedMs` (o primeiro sai em `ARCADE_FIRST_GAP_MS`).
- `arcadeMaxScore(elapsedMs: number): number` = `n + ARCADE_RE_VALUE * floor(n / ARCADE_RE_EVERY)` com `n = arcadeSpawnCount(elapsedMs)`.
- `server/relax.ts`: `joinQueue(s, id, 'arcade')` começa na hora (`'busy'` se ocupado); `arcadeEnd(s, id, score: unknown, emit): boolean`; `leaveRelax` solta sem resultado; `tickRelax` encerra sem resultado depois de `ARCADE_MS + ARCADE_GRACE_MS`; `onDayStart` (via `Game`) zera `record`.

- [ ] **Step 1: testes de `shared/arcade.ts`** — `arcadeSpawnCount(0)=0`, `(ARCADE_FIRST_GAP_MS)=1`, crescente; `arcadeGapMs` nunca abaixo do piso; `arcadeMaxScore` soma o bônus a cada 10.
- [ ] **Step 2: testes de regras** — começa na hora, congela e grava `worth`; segundo jogador recebe `'busy'`; `arcadeEnd` aceita inteiro ≤ teto no tempo certo, solta, atualiza recorde só se maior, dá `MORAL_ARCADE` só com `worth` e `score >= ARCADE_TARGET`; recusa (devolve false, solta sem resultado) antes de `ARCADE_MIN_MS`, acima do teto, depois do prazo, não inteiro/negativo/NaN/string; de quem não está jogando, ignora; tick depois do prazo + folga solta; `relaxPublic.arcade` com `elapsedMs` e recorde.
- [ ] **Step 3: ver falhar; Step 4: implementar; Step 5: suíte verde; Step 6: commit** `sala parte 2a: fliperama no servidor`.

### Task 3: Batata quente no servidor

**Files:** `server/relax.ts`, `tests/server/relax.test.ts`.

**Interfaces:**
- `joinQueue(s, id, 'potato')` como a fila das cadeiras (máx. `POTATO_MAX`, começa sozinha com 5); `startQueued(s, id, rng): boolean` substitui `startChairs` como alvo de `relaxStart` — começa a fila em que `id` está (cadeiras com `CHAIRS_MIN`, batata com `POTATO_MIN`); `startChairs` continua exportada.
- `potatoPass(s, id, dir: unknown, emit): boolean` com `dir` em `'next' | 'left' | 'right'`.
- Ao começar: roda = ordem da fila; `holder` sorteado; `boomMs = clock + POTATO_MIN_MS + rng*(MAX−MIN)`; todos `frozen`.
- `'next'`: vizinho da direita (índice + 1); se for `lastFrom` e houver 3+, o da esquerda. `'left'/'right'` para `lastFrom` com 3+: recusa e toast "🔥 Devolver pro remetente não vale." (provisório). Com 2, qualquer direção vai para o outro.
- Pouso no tick (`clock >= landMs`): `holder = to`, `lastFrom = from`. Estouro (`clock >= boomMs`): perdedor = `holder ?? flying.to`; toast para todos "🔥 {nome} assumiu a demanda. "{fala}"" (+ "+2 de Moral para o time" com `worth`); solta todos.
- Saída: tira da roda; se era `holder` ou `flying.to`, o chamado vai para o próximo da roda (sem voo); se era `lastFrom`, vira `null`; com menos de 2, acaba sem Moral com toast "🔥 A batata esfriou: gente de menos." (provisório).
- `spark`: `0` com mais de 50% do tempo restante, `1` até 20%, `2` abaixo; `progress` do voo de 0 a 1.

- [ ] **Step 1: testes** cobrindo cada linha acima, mais: passar sem ser `holder` ou com o chamado no ar é ignorado; `relaxPublic.potato` nunca tem `boomMs`; Moral respeita o limite diário; `cancelAllRelax` limpa a batata e solta todos; `holdFlags` mantém todos congelados.
- [ ] **Step 2: ver falhar; Step 3: implementar; Step 4: suíte verde; Step 5: commit** `sala parte 2a: batata quente no servidor`.

### Task 4: rede

**Files:** `shared/protocol.ts`, `server/game.ts`, `server/index.ts`, `tests/server/game.test.ts`, `tests/server/socket.test.ts`.

**Interfaces:** `ClientToServer.arcadeEnd(score: number)`, `ClientToServer.potatoPass(dir: 'next' | 'left' | 'right')`; `Game.arcadeEnd(socketId, score: unknown)`, `Game.potatoPass(socketId, dir: unknown)`; `Game.relaxJoin` aceita `'arcade'`/`'potato'` com toasts: ocupado "🕹️ Fliperama ocupado: {nome} está zerando a caixa."; `Game.relaxStart` usa `startQueued`; `onDayStart` zera o recorde; `relaxEmit.potato()` sorteia de `potatoLines`.

- [ ] **Step 1: testes de Game** (fliperama do começo ao resultado com Moral no pós-jogo; batata do começo ao estouro com `rng` fixo; recorde zera no dia seguinte; lixo nos dois eventos) e lista de eventos do socket. **Step 2: ver falhar; Step 3: implementar; Step 4: suíte verde; Step 5: commit** `sala parte 2a: eventos`.

### Task 5: kit retrô e ping-pong repaginado

**Files:** Create `client/ui/retroKit.ts`, `tests/client/retroKit.test.ts`. Modify `client/ui/pongScreen.ts`, `client/ui/pongLogic.ts` (mover `digitSegments` para o kit, reexportar se preciso).

**Interfaces:**
- `NEON` (paleta da seção Global Constraints), `playerColor(i: number): string`.
- `retroGeom(W, H)` → `{ W, H, header, top, h }` (faixa do topo com altura proporcional, quadra abaixo dela).
- `drawHeader(ctx, g, { left: string | number; right: string | number; leftColor; rightColor; tabLabel: string; tabValue: string | number })` — faixa magenta, placar nas pontas, aba trapezoidal no meio.
- `drawBits(ctx, text, x, y, size, color, align)` — texto em blocos (dígitos 7 segmentos; letras em monoespaçada pixelada).
- `drawFooter(ctx, g, text)`.
- Testes: `playerColor` cicla a paleta; `retroGeom` deixa a quadra abaixo da faixa e dentro da tela; `digitSegments` continua igual.
- Ping-pong: usa o kit (faixa magenta com placar, aba "REBATIDAS" com `rally`, raquetes `playerColor(0/1)`, bola `NEON.ball`, linha fina no meio). Mecânica e `BallTimeline` sem mudança.

- [ ] **Step 1: testes; Step 2: ver falhar; Step 3: implementar; Step 4: suíte e tsc verdes; Step 5: commit** `kit retrô e ping-pong repaginado`.

### Task 6: telas do Fliperama e da Batata quente, mapa e textos

**Files:** Create `client/ui/arcadeLogic.ts`, `client/ui/arcadeScreen.ts`, `client/ui/potatoScreen.ts`, `tests/client/arcadeLogic.test.ts`. Modify `client/ui/relax.ts` (`inRelax` devolve também `'arcade' | 'potato'`; painel lateral escondido nessas partidas; fila da batata com "Começar"), `client/ui/relaxView.ts`, `client/scenes/WorldScene.ts` (alvos `arcade`/`potato`, prompts com recorde e ocupado), `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `client/ui/overlay.css`, `README.md`, `tests/client/relax.test.ts`, `tests/client/tutorial.test.ts`.

**Interfaces:**
- `arcadeLogic.ts`: `createArcade(rng: () => number): ArcadeRun`; `stepArcade(run, dtMs, binX: number): void` (cadência de `shared/arcade.ts`, coluna sorteada, velocidade de queda crescente, "Re: Re: Fwd:" a cada `ARCADE_RE_EVERY` apagados caindo em zigue-zague, caixa enche 1 ou 3, fim com caixa ≥ `ARCADE_INBOX_MAX` ou `ARCADE_MS`); `ArcadeRun { elapsedMs; score; inbox; mails: {x; y; re: boolean}[]; over: boolean }`.
- Testes: e-mail na lixeira soma 1 e some; no chão enche a caixa; o Re vale 3; caixa cheia termina; tempo esgotado termina; `score` nunca passa de `arcadeMaxScore(elapsedMs)`.
- `arcadeScreen.ts`: tela cheia com o kit (placar "APAGADOS"/"CAIXA x/10", aba "TEMPO"), lixeira com ←/→, A/D ou mouse; envia `arcadeEnd(score)` uma vez quando `over`; Esc emite `relaxLeave`.
- `potatoScreen.ts`: roda de bonecos em bits na cor de cada um (nome embaixo, "(você)"), chamado em bits com faíscas pelo `spark`, voo animado pelo `progress`; aba "TIC TAC"; E/←/→ emitem `potatoPass` quando sou o `holder`; Esc sai.
- Prompts do mapa: "E: Jogar fliperama · Recorde: {nome} {pontos}" / ocupado; "E: Entrar na roda da batata quente" e "🔥 Na roda (n/5)".
- Tutorial: legenda 🕹️ e 🔥; cartão da sala cita os quatro jogos. README: seção da sala com os dois jogos.

- [ ] **Step 1: testes de `arcadeLogic` e das views; Step 2: ver falhar; Step 3: implementar; Step 4: suíte e tsc verdes.**
- [ ] **Step 5: teste no navegador** — fliperama do começo ao fim (resultado aceito, recorde no prompt), ocupado para a segunda aba; batata com 3 abas (passa com E e setas, aviso de remetente, estoura, toast final), saída no meio; ping-pong com o visual novo.
- [ ] **Step 6: commit** `sala parte 2a: telas do fliperama e da batata quente`.
