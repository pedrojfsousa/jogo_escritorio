# Orçamento da Diretoria: loja de cartas (Parte B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma loja de cartas na Sala da Diretoria onde se gastam ⭐ (20 por carta, 3 cartas viradas, uma sorteada pelo servidor), com um destaque 💸 e um prêmio para quem mais gastar.

**Architecture:** Lógica pura em `server/shop.ts` (comprar, sortear, aplicar efeito); `Game` valida (expediente, sem pausa, sem convocação, perto do balcão) e conversa com o cliente por 3 eventos novos; o painel do cliente é montado por evento (não por snapshot) no molde de `client/ui/clean.ts`. Os textos das cartas ficam em `content/cards.json` (editáveis como as outras piadas).

**Tech Stack:** TypeScript, Node/Express/Socket.IO, Phaser + DOM, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-diretoria-jira-loja-design.md` (seção "Parte B" e "Decisões do projetista"). A Parte A (Diretoria, negociação) já está na `main`.

## Global Constraints

- Servidor autoritativo: pagamento, sorteio e efeitos são decididos no servidor; o cliente só manda "abrir", "comprar" e "escolher carta N". Entradas validadas; handlers dentro de `guard`.
- `CARD_PRICE = 20` ⭐; só no expediente (`phase === 'day'`), sem pausa e **sem convocação ativa** (`s.summon === null`); compra exige estar a `INTERACT_RADIUS` do balcão.
- Cartas e pesos: ☕ cafe 25, 🔋 recarga 25, 📧 email 20, 🧊 escopo 15, 🎁 brinde 10, 💰 bonus 5 (bonus devolve `CARD_BONUS_PTS = 30` ⭐ e **não** reduz o gasto; café dá `CARD_MORAL_CAFE = 5` de Moral).
- Efeitos de time (`escopo`) valem para o time inteiro, acumulam como contador e **zeram no fim do dia**; `email` age na hora, removendo a próxima **palestra** planejada (nunca o alinhamento); sem palestra pendente, estorna os 20 ⭐ (e desconta do gasto).
- Gastar reduz `points` (e o ranking). O máximo de tokens nunca desce (`addPoints` já garante).
- 💸 no ranking e prêmio "Maior Cliente da Diretoria": maior `stats.spent` (> 0); empate fica com o primeiro na ordem dos jogadores (a mesma regra de `computeAwards`).
- Textos em português do Brasil, sátira de situações, nunca de pessoas; os textos novos são **provisórios** e a Task 5 os revisa com o usuário.
- Painéis: nada de `onclick` em HTML reescrito por snapshot; o painel da loja só é reescrito por evento/ação do jogador (o saldo é atualizado por `textContent`).
- Nunca commitar na `main`; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Clique duplo/duas abas em "Comprar" não cobra duas vezes: com carta pendente, comprar só reabre as 3 cartas. (Task 2)
2. Saldo exato (20) compra; 19 não; o saldo cair entre comprar e escolher não desfaz a compra. (Task 2)
3. Escolher fora do expediente, pausado ou durante convocação é ignorado e a carta continua pendente. (Task 3)
4. F5/queda com carta pendente: reabrir o balcão devolve as 3 cartas viradas; reset da sessão limpa tudo. (Task 3)
5. 📧 sem palestra pendente estorna 20 ⭐ e desconta do gasto (o 💸 não conta o estornado). (Task 2)
6. 🧊 é consumido na próxima demanda elegível ao chegar na meta, mesmo que a rolagem desse "não"; não mexe numa negociação em curso; zera no fim do dia. (Task 2)
7. 💸: só aparece com gasto > 0; empate; jogador desconectado. (Task 2)
8. Slot inválido (`'a'`, `-1`, `3`, `1.5`, `null`) não derruba o servidor. (Task 3)

---

### Task 1: Conteúdo, constantes, estado e mapa

**Files:**
- Create: `content/cards.json`
- Modify: `shared/constants.ts`, `shared/types.ts`, `shared/map.ts`, `server/state.ts`, `server/content.ts`, `server/clock.ts` (reset), `content/awards.json`, `client/scenes/WorldScene.ts` (rótulo do balcão), `README.md` (tabela "Editar as piadas")
- Test: `tests/server/content.test.ts` (ou o teste de conteúdo existente), `tests/shared/map.test.ts`, `tests/server/awards.test.ts`

**Interfaces:**
- Produces (constants): `CARD_PRICE = 20`, `CARD_BONUS_PTS = 30`, `CARD_MORAL_CAFE = 5`, `CARD_CHOICES = 3`, `CARD_WEIGHTS: Record<CardId, number>`.
- Produces (types): `export type CardId = 'cafe' | 'recarga' | 'email' | 'escopo' | 'brinde' | 'bonus'`; `export interface CardInfo { id: CardId; emoji: string; title: string; text: string }`; `Snapshot.topSpenderId: string | null`; `Mission.frozen?: boolean`.
- Produces (state): `Stats.spent: number` (em `emptyStats`); `ServerPlayer.pendingCard: CardId | null` (em `freshPlayerScore`); `ServerState.scopeFrozen: number` (em `createInitialState` e `resetToLobby`, valor 0).
- Produces (content): `Content.cards: CardInfo[]`, de `content/cards.json` (array de `{ id, emoji, title, text }`; validação: exatamente os 6 ids, cada um uma vez, todos os campos texto não vazios; erro no estilo das outras validações com o nome do arquivo).
- Produces (map): `MAP.shop: {x, y}` = centro do tile (23, 27), dentro de `MAP.directorRoom`, sem colidir.

- [ ] **Step 1: Write the failing tests:** conteúdo (`loadContent()` expõe `cards` com 6 itens, ids únicos e completos; um `cards.json` com id repetido ou faltando falha com mensagem que cita `cards.json`); `tests/shared/map.test.ts` (`MAP.shop` está em `directorRoom`, não colide com raio 10 e fica a mais de 1,5 tile de `MAP.directorDoor`); `tests/server/awards.test.ts` (`computeAwards` dá o prêmio "Maior Cliente da Diretoria" ao jogador com mais `spent` e nenhum quando todos têm 0).
- [ ] **Step 2: Run** `npx vitest run tests/server tests/shared` → Expected: FAIL.
- [ ] **Step 3: Implement** constantes, tipos, `emptyStats().spent = 0`, `pendingCard: null` em `freshPlayerScore`, `scopeFrozen: 0` no estado inicial e no `resetToLobby`, `MAP.shop`, `content/cards.json` com os 6 textos provisórios (emoji, título curto, uma frase de sátira do que a carta faz) e a entrada nova em `content/awards.json` (`{ id: 'maior-cliente', title: 'Maior Cliente da Diretoria', description: 'Gastou tantas ⭐ no orçamento que a Diretoria mandou fazer um cartão de fidelidade.', stat: 'spent' }`, como **primeira** da lista). Desenhar no `WorldScene.drawMap` a imagem `table` em `MAP.shop` com o rótulo "🃏 Orçamento da Diretoria". Adicionar `cards.json` à tabela da README.
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde (corrigir fixtures de testes que montam `Snapshot`/`ServerPlayer`/`Stats` à mão).
- [ ] **Step 5: Commit** `loja: conteúdo, constantes, estado e balcão no mapa`.

---

### Task 2: Regras da loja (servidor, lógica pura)

**Files:**
- Create: `server/shop.ts`
- Modify: `server/missions.ts`, `server/summons.ts` (só se precisar de export), `server/clock.ts`/`server/game.ts` (zerar `scopeFrozen` no fim do dia: Task 3 liga)
- Test: `tests/server/shop.test.ts` (novo), `tests/server/missions.test.ts`

**Interfaces:**
- Consumes: constantes e tipos da Task 1; `addPoints` (`server/scoring.ts`), `addMoral` (`server/missions.ts`).
- Produces (`server/shop.ts`):
  - `shopOpen(s: ServerState): boolean` — `phase === 'day' && !paused && !s.summon`.
  - `drawCard(rng: () => number): CardId` — sorteio ponderado por `CARD_WEIGHTS`.
  - `type BuyResult = 'ok' | 'again' | 'closed' | 'noStars'`; `buyCard(s: ServerState, playerId: string, rng: () => number): BuyResult` — fechada → `'closed'`; já com `pendingCard` → `'again'` (não cobra); `points < CARD_PRICE` → `'noStars'`; senão debita `CARD_PRICE` de `points`, soma em `stats.spent`, sorteia e grava `pendingCard`, `'ok'`.
  - `pickCard(s: ServerState, playerId: string, cards: CardInfo[], addPts: (id: string, delta: number) => void, toast: (id: string | null, text: string) => void): CardInfo | null` — `null` se loja fechada ou sem `pendingCard`; senão aplica o efeito, limpa `pendingCard` e devolve a `CardInfo` da carta. Efeitos: `cafe` → `addMoral(s, CARD_MORAL_CAFE)`; `recarga` → `tokens = tokensMax` de quem comprou; `email` → remove a primeira entrada `kind === 'lecture'` de `s.summonPlan` (sem nenhuma: `addPts(id, CARD_PRICE)`, `stats.spent = Math.max(0, spent - CARD_PRICE)` e toast de estorno); `escopo` → `s.scopeFrozen++`; `brinde` → nada; `bonus` → `addPts(id, CARD_BONUS_PTS)`. Efeitos de time também dão `toast(null, ...)` curto para todos.
  - `topSpender(players: { id: string; stats: { spent: number } }[]): string | null` — maior `spent` > 0; empate: o primeiro do array.
- Produces (`missions.ts`): `tickMissions`: na demanda elegível que chegou à meta, **antes** de rolar a mudancinha e depois da espera por convocação: `if (s.scopeFrozen > 0) { s.scopeFrozen--; m.frozen = true; }` e segue direto para fechar a demanda (sem rolar). Não toca em demandas `negotiating`.

- [ ] **Step 1: Write the failing tests** em `tests/server/shop.test.ts` (estado montado com `createInitialState`/`joinPlayer`, `startSession`, fase `day`): 
  1. `'comprar sem saldo suficiente não cobra'` (19 ⭐ → `'noStars'`, `points` e `pendingCard` intactos) e `'com 20 ⭐ exatos compra'` (`points === 0`, `stats.spent === 20`, `pendingCard` definido).
  2. `'comprar de novo com carta pendente não cobra'` → `'again'`, `points` igual.
  3. `'loja fechada: lobby, daily, pausa e convocação ativa → closed'`.
  4. `'drawCard respeita os pesos'` (com `rng` fixo em 0, 0.249, 0.251, 0.999 cai nas cartas certas na ordem cafe, cafe, recarga, bonus).
  5. `'pickCard cafe: +5 Moral (respeita o teto)'`, `'recarga enche só os tokens de quem comprou'`, `'escopo soma 1 em scopeFrozen'`, `'brinde não muda nada'`, `'bonus devolve 30 ⭐ e o gasto continua 20'`.
  6. `'email remove a próxima palestra planejada e mantém o alinhamento'`; `'email sem palestra pendente estorna 20 ⭐ e desconta do gasto'`.
  7. `'pickCard sem carta pendente ou com a loja fechada devolve null e não aplica nada'`.
  8. `'topSpender: ninguém gastou → null; maior gasto; empate fica com o primeiro; ignora gasto 0'`.
  E em `tests/server/missions.test.ts`: `'escopo congelado: a próxima demanda na meta fecha sem rolar mudancinha (mesmo com sorte alta)'` (`scopeFrozen = 1`, `YES`: demanda `done`, `frozen === true`, `scopeFrozen === 0`, nenhum `mudancinha` emitido); `'escopo congelado não é gasto por demanda que ainda não chegou à meta nem por uma em negociação'`; `'duas demandas na meta com 1 escopo congelado: só a primeira é protegida'`.
- [ ] **Step 2: Run** `npx vitest run tests/server/shop.test.ts tests/server/missions.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement** `server/shop.ts` e o ramo `scopeFrozen` em `tickMissions`.
- [ ] **Step 4: Run** os dois arquivos e depois `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `loja: regras das cartas no servidor`.

---

### Task 3: Ligação no Game, protocolo e snapshot

**Files:**
- Modify: `server/game.ts`, `server/index.ts`, `shared/protocol.ts`, `shared/types.ts` (snapshot)
- Test: `tests/server/game.test.ts` (inclui ajustar o `emit` dos testes), `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: `shopOpen`, `buyCard`, `pickCard`, `topSpender` (Task 2); `content.cards`.
- Produces (protocolo): cliente→servidor `shopOpen(): void`, `shopBuy(): void`, `shopPick(slot: number): void`; servidor→cliente `shopDeal(): void` (mostre as 3 cartas viradas) e `shopReveal(r: { slot: number; card: CardInfo }): void`. `Emitter` ganha `shopDeal(playerId: string): void` e `shopReveal(playerId: string, r: { slot: number; card: CardInfo }): void` (implementados em `server/index.ts` como os outros eventos por jogador).
- Produces (Game): `shopOpen(socketId)` — se o jogador tem `pendingCard`, emite `shopDeal`; `shopBuy(socketId)` — valida jogador, `shopOpen(state)` e distância `<= INTERACT_RADIUS` de `MAP.shop`; `buyCard` → `'ok'`/`'again'` emitem `shopDeal`; `'noStars'` → toast "Faltam ⭐ para uma carta (20)"; `'closed'` → toast "A Diretoria está em reunião" ; `shopPick(socketId, slot: unknown)` — só inteiros `0..CARD_CHOICES-1`; `pickCard(...)` com `addPts` = `this.award` e emite `shopReveal` ao jogador. Fim do dia (`onDayEnd`) zera `scopeFrozen`. `snapshot().topSpenderId = topSpender([...players])`.

- [ ] **Step 1: Write the failing tests** em `tests/server/game.test.ts` (bloco com `join('A'); join('B'); begin();`, jogador A teleportado para `MAP.shop` com `points = 50`, `rng` conhecido): 
  1. `'comprar perto do balcão cobra 20 ⭐, emite shopDeal e o snapshot ainda não revela a carta'`.
  2. `'escolher a carta emite shopReveal com a carta sorteada e limpa a pendência'` (a carta de `shopReveal` é a de `pendingCard` antes de escolher).
  3. `'comprar longe do balcão é ignorado'`; `'comprar com pausa, em lobby/daily ou com convocação ativa é ignorado e avisa'`.
  4. `'escolher com a loja fechada mantém a carta pendente; ao reabrir o balcão (shopOpen) as 3 cartas voltam'`.
  5. `'comprar duas vezes seguidas só cobra uma'`.
  6. `'slot inválido (a, -1, 3, 1.5, null) é ignorado'`.
  7. `'🧊 vale até o fim do dia: skip-day zera scopeFrozen'`.
  8. `'snapshot.topSpenderId acompanha quem mais gastou'`.
  9. `'reset da sessão limpa pendingCard, spent e scopeFrozen'`.
  Em `tests/server/socket.test.ts`: acrescentar `'shopOpen', 'shopBuy', 'shopPick'` à lista de eventos do teste de lixo (servidor continua respondendo).
- [ ] **Step 2: Run** `npx vitest run tests/server/game.test.ts tests/server/socket.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement** a ligação (eventos, métodos do `Game`, snapshot, `onDayEnd`) e acrescentar `shopDeal`/`shopReveal` ao `emit` de teste (`vi.fn()`).
- [ ] **Step 4: Run** os dois arquivos e depois `npm test` → Expected: verde.
- [ ] **Step 5: Commit** `loja: ligação no Game, protocolo e snapshot`.

---

### Task 4: Cliente (painel, balcão, 💸, tutorial)

**Files:**
- Create: `client/ui/shop.ts`, `client/ui/shopView.ts` (HTML puro)
- Modify: `client/scenes/WorldScene.ts`, `client/ui/ranking.ts`, `client/ui/board.ts`, `client/ui/overlay.css`, `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `client/ui/help.ts`
- Test: `tests/client/shop.test.ts` (novo), `tests/client/tutorial.test.ts`

**Interfaces:**
- Produces (`shopView.ts`): `shopHtml(o: { stage: 'idle' | 'deal' | 'reveal'; balance: number; price: number; card?: CardInfo; slot?: number }): string` — `idle`: saldo, preço e botão `data-a="buy"` (desabilitado se `balance < price`, com a dica "Faltam N ⭐"); `deal`: 3 cartas viradas como botões `data-a="pick" data-i="0..2"` e a dica "Escolha uma (1, 2 ou 3)"; `reveal`: a carta escolhida virada para cima (`emoji`, `title`, `text`, textos escapados com `esc`) nas posições das outras duas só o verso, e o botão `data-a="again"` "Comprar outra (20 ⭐)" (desabilitado sem saldo).
- Produces (`shop.ts`): `initShop()`; `openShop()`, `closeShop()`, `shopOpen()`; abre com E no balcão (`WorldScene`), emite `shopOpen`; eventos `shopDeal`/`shopReveal` movem o painel entre os estágios; teclas 1–3 escolhem, Esc fecha; `uiState.modal` ligado enquanto aberto; fecha sozinho ao sair de `phase === 'day'`, com convocação ativa (`snapshot.summon`) ou se o jogador sair do alcance; o saldo é atualizado por `textContent` a cada snapshot (sem reescrever os botões); cliques por `pointerdown`/`click` em botões criados uma vez por estágio.
- Produces (ranking): 💸 ao lado do nome de `snapshot.topSpenderId`.
- Produces (board): selo "🧊 escopo congelado" na demanda com `frozen`.
- Produces (tutorial): `TutorialId` ganha `'loja'` (ordem logo após `'mudanca'`); regra: jogador a menos de `2 * INTERACT_RADIUS` de `MAP.shop`; cartão com a explicação (20 ⭐ por carta, escolha 1 de 3, gastar baixa o ranking, 💸 destaca o maior cliente); `ICON_LEGEND` ganha 🃏 e 💸.

- [ ] **Step 1: Write the failing tests:** `tests/client/shop.test.ts` — `shopHtml` em cada estágio (botão de comprar desabilitado com 19 ⭐ e habilitado com 20; três botões de pick em `deal`; em `reveal` o título da carta escapado e o botão "Comprar outra"; saldo insuficiente mostra "Faltam 1 ⭐"); `tests/client/tutorial.test.ts` — `dueTutorials` devolve `'loja'` perto do balcão e não longe; ranking: uma função pura `rankingRows(players, topSpenderId, myId)` (se for extraída) coloca 💸 só no top spender.
- [ ] **Step 2: Run** `npx vitest run tests/client` → Expected: FAIL.
- [ ] **Step 3: Implement** o painel, a interação no `WorldScene` (novo alvo `{ kind: 'shop' }` em `findTarget`, prompt `E: Orçamento da Diretoria`, E abre o painel; com o painel aberto o mundo não reage ao E, como na ajuda), 💸 no ranking, selo no quadro, tutorial/legenda/ajuda e o CSS das cartas (verso com `?`, frente com emoji grande).
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `loja: painel de cartas, 💸 no ranking e tutorial`.

---

### Task 5: Teste no navegador, README, textos com o usuário e publicação

**Files:**
- Modify: `README.md`, `content/cards.json`, `content/awards.json` (textos conforme a conversa)

- [ ] **Step 1: Teste no navegador** (`npm run dev`, 2 abas Playwright; para ter ⭐ rápido, definir localmente `CARD_PRICE = 1` em `shared/constants.ts` **só no computador, revertendo antes de commitar** e conferindo com `git diff`; teleportar com `window.__vale.socket.emit('move', {x, y, dir: 'down', moving: false})` até `MAP.shop`): E abre o painel; comprar; escolher com mouse e com as teclas 1–3; ver a carta revelada e o efeito (Moral, tokens, e-mail, escopo congelado no quadro); sem saldo; 💸 no ranking da outra aba; F5 com carta pendente e reabrir o balcão; abrir a loja durante uma convocação (deve fechar/avisar). Registrar o que foi visto.
- [ ] **Step 2: README:** seção "Orçamento da Diretoria" com a regra (preço, cartas e efeitos, 💸 e prêmio, gastar baixa o ranking).
- [ ] **Step 3: Textos com o usuário:** apresentar os 6 textos das cartas, o prêmio e o cartão de tutorial; manter o que o usuário pedir.
- [ ] **Step 4: `npm test` e `tsc` verdes; revisão independente do branch inteiro; corrigir Crítico/Importante com teste que falha antes.**
- [ ] **Step 5: Push** do branch e entregar ao usuário o link do pull request com os "Deferred items".
