# Surpresas no escritório Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** De vez em quando, sem aviso, algo engraçado acontece com o personagem de alguém (voa, desmaia, "instala atualização"…), com uma frase na tela de todos; algumas surpresas têm um efeito leve em tokens ou ⭐.

**Architecture:** O servidor sorteia quem, o quê e o efeito (`server/mishap.ts`, regras puras, relógio próprio dentro do expediente) a partir de `content/surpresas.json`, segura a pessoa por alguns segundos e manda o evento `mishap`. O cliente só desenha: uma função pura `mishapPose(anim, t)` dá a pose e a cena anima um "ator" (cópia do sprite). O host liga e desliga pelo Menu do host.

**Tech Stack:** TypeScript, Express 5, Socket.IO 4.8 (eventos tipados), Phaser 3.90 + DOM, Vitest (ambiente node).

**Spec:** `docs/superpowers/specs/2026-12-18-surpresas-design.md`

## Global Constraints

- Um commit por tarefa, em branch (nunca na main). Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Textos em português, em `content/surpresas.json`, com `{nome}`, **sem gênero** (nada de "lançado/lançada") e **sem ano** (nenhum número de 4 dígitos). Piadas provisórias até a revisão final com o usuário.
- Constantes em `shared/constants.ts`: `MISHAP_ANIMS = ['fly','faint','progress','grey','spin','vibrate','shrink','mute','look'] as const`, `MISHAP_GAP_MIN_MS = 45000`, `MISHAP_GAP_MAX_MS = 90000`, `MISHAP_FIRST_MIN_MS = 30000`, `MISHAP_FIRST_MAX_MS = 60000`, `MISHAP_MIN_MS = 2000`, `MISHAP_MAX_MS = 6000`, `MISHAP_TOKENS_MIN = -15`, `MISHAP_TOKENS_MAX = 25`, `MISHAP_POINTS_MAX = 10`, `MISHAP_WEIGHT_MAX = 5`.
- Nenhuma surpresa mexe em Moral, entrega ou demanda; `points` só soma; `tokens` nunca deixa a pessoa abaixo de 1 e nunca a trava.
- Só em `phase === 'day'`, sem `paused` nem `autoPaused`.
- Servidor autoritativo; o cliente não envia nada novo exceto a ação de host `toggle-surprises` (só o host, e a ação passa pela lista de ações válidas existente).
- Suíte inteira (`npx vitest run`) e `npx tsc --noEmit -p tsconfig.json` verdes ao fim de cada tarefa.

## Review Focus

1. Quem nunca é sorteado: desconectado, parado (`frozen`), em limpeza, entrevista, terminal do laboratório, jogo ou fila da Sala de Descompressão, convocação (`calledIds`), ou com surpresa em andamento; Daily, cerimônia, lobby, pausa e autopausa.
2. Soltar com segurança: no fim da surpresa a pessoa só volta a andar se nada mais a segura (convocação sentada, jogo da sala); fim do dia, Reiniciar do host e desconexão encerram e soltam; ninguém fica preso.
3. Efeitos: `tokens` nunca deixa abaixo de 1 token e nunca ativa o travamento por falta de tokens; `points` só soma e dá o aviso de upgrade de plano normal; Moral nunca muda.
4. Relógio: pausa e desligar param a contagem; desligar no meio deixa a surpresa atual terminar; ligar de novo não dispara na hora; o primeiro disparo do dia vem entre 30 e 60 s.
5. Cliente: toda pose começa e termina neutra (boneco volta inteiro, nome visível); a animação do próprio jogador não "pula" por causa do reenvio de posição do servidor; duas surpresas ao mesmo tempo em pessoas diferentes funcionam; quem sai ou cai no meio não deixa ator perdido.

---

### Task 1: Tipos, constantes e conteúdo `surpresas.json`

**Files:**
- Modify: `shared/constants.ts`, `server/content.ts`, `tests/server/clock.test.ts`
- Create: `content/surpresas.json`

**Interfaces:**
- Produces: `MishapAnim` (`typeof MISHAP_ANIMS[number]`) exportado de `shared/constants.ts`; em `server/content.ts`: `interface MishapTemplate { id: string; anim: MishapAnim; emoji: string; ms: number; weight: number; texts: string[]; effect?: { tokens?: number; points?: number } }` e `Content.mishaps: MishapTemplate[]`.

- [ ] **Step 1: Testes (RED)** em `tests/server/clock.test.ts` (`'surpresas.json'` entra na lista de cópia de `withBroken`): o conteúdo real carrega com `mishaps.length >= 10`, ids únicos, todas as `anim` na lista, `ms` em 2000–6000, `weight` em 1–5, cada texto contém `{nome}`, nenhum texto tem `/\d{4}/` (ano), nenhum texto vazio; **todas as 9 animações aparecem**; pelo menos 3 e no máximo 5 surpresas têm `effect`. Arquivos quebrados falham citando `surpresas.json` e o campo: `anim` desconhecida, `ms` fora da faixa, `texts` vazio, texto sem `{nome}`, texto com ano, `effect.tokens` fora de −15..25, `effect.points` fora de 0..10 ou não inteiro, `effect` vazio `{}`.
- [ ] **Step 2: Rodar. Expected: FAIL** (`mishaps` não existe).
- [ ] **Step 3: Escrever `content/surpresas.json`** com 10 surpresas (primeira leva): `fly 🚀` (cadeira giratória decolou), `faint 😵` (escopo mudou pela quarta vez), `progress 🪟` (atualização 1 de 247, `effect.tokens = -8`), `grey 📶` (sem internet), `spin 🍌` (banana da TI), `mute 🔇` (falou no mudo), `vibrate ☕` (sétimo café, `effect.tokens = +20`), `shrink 📏` (virou um KPI), `look 💰` (achou ⭐ debaixo da mesa, `effect.points = 5`, `weight 1`), `faint 😴` (soneca, `effect.tokens = +15`). Cada uma com 2 a 3 frases neutras de gênero e sem ano.
- [ ] **Step 4: Implementar o carregamento** `mishapsFile(data)` em `server/content.ts` no padrão de `lakeFile`/`relaxFile`, com as validações do Step 1 (mensagens citam `surpresas.json`, o índice e o campo); `Content.mishaps` e a leitura em `loadContent`.
- [ ] **Step 5: Suíte e `tsc` verdes. Commit** `"surpresas: textos e carregamento"`.

### Task 2: Servidor: sorteio, relógio, efeitos e botão do host

**Files:**
- Create: `server/mishap.ts`
- Modify: `shared/types.ts` (`HostAction` ganha `'toggle-surprises'`; `Snapshot` ganha `surprises: boolean`), `shared/protocol.ts` (`mishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }): void` em `ServerToClient`), `server/state.ts` (`mishap: MishapState` em `ServerState`), `server/clock.ts` (`resetToLobby` recria `mishap`), `server/game.ts` (`HOST_ACTIONS`, `host()`, `tick()`, `onDayStart`, `snapshot()`, emit `mishap`), `server/index.ts` (emit para todos)
- Test: `tests/server/mishap.test.ts` (novo), `tests/server/game.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: `MishapTemplate`, `MISHAP_*`.
- Produces:
  - `interface MishapState { enabled: boolean; nextMs: number; active: { id: string; leftMs: number }[]; lastPlayer: string | null; lastKind: string | null }` e `emptyMishap(): MishapState` (`enabled: true`, `nextMs: 0`); `nextMs` é sorteado entre `MISHAP_FIRST_MIN_MS` e `MISHAP_FIRST_MAX_MS` no começo de cada dia (função `armMishaps(s, rng)`, chamada em `onDayStart`).
  - `interface MishapHooks { mishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }): void; toast(playerId: string | null, text: string): void; points(playerId: string, pts: number): void }`
  - `isEligible(s: ServerState, p: ServerPlayer): boolean`
  - `tickMishap(s: ServerState, dtMs: number, templates: MishapTemplate[], rng: () => number, hooks: MishapHooks): void` (conta `active` e solta quem acabou; conta `nextMs` só com `enabled`; ao zerar sorteia pessoa elegível (evita repetir `lastPlayer` se houver outra) e surpresa por `weight` (evita repetir `lastKind` se houver outra), congela a pessoa, dispara `mishap`, o toast para todos com `{nome}` trocado pelo nome, aplica o efeito e reinicia `nextMs` entre `MISHAP_GAP_MIN_MS` e `MISHAP_GAP_MAX_MS`; sem ninguém elegível, tenta de novo em 5 s)
  - `clearMishaps(s: ServerState): void` (solta quem estava preso por surpresa, com a mesma regra de soltar com segurança, e esvazia `active`)
  - `Game.host(…, 'toggle-surprises')` alterna `s.mishap.enabled` (só host, só fora do lobby, como as outras ações).

- [ ] **Step 1: Testes de `tests/server/mishap.test.ts` (RED):** `isEligible` falso para cada condição do Review Focus 1 (monte o estado com os helpers dos outros testes: `createInitialState`, `joinPlayer`, `startSession`, `s.phase='day'`); `tickMishap` não faz nada no lobby, na Daily, pausado, autopausado ou com `enabled=false` (nem consome o relógio); com `nextMs` zerado e uma pessoa elegível: dispara `mishap` uma vez, congela a pessoa, manda o toast com o nome dela, e solta depois de `ms`; `lastPlayer`/`lastKind` não repetem quando há alternativa (rodar 50 sorteios com `rng` fixo); sem elegíveis tenta de novo em 5 s; `weight` muda a frequência (peso 5 sai bem mais que peso 1 em 500 sorteios com `Math.random`); efeito de tokens soma e **nunca deixa abaixo de 1** e nunca liga `locked` (teste com 3 tokens e efeito −15); efeito de pontos chama `hooks.points`; `clearMishaps` solta quem estava preso; soltar com segurança: se a pessoa entrou numa convocação sentada ou num jogo da sala durante a surpresa, **continua parada** ao terminar; primeiro disparo do dia fica entre 30 e 60 s.
- [ ] **Step 2: Testes de `Game` (RED):** `snapshot().surprises` começa `true`; `host(…, 'toggle-surprises')` alterna e só o host consegue; desligar no meio deixa a atual terminar; `onDayStart` rearma o relógio; Reiniciar do host (`resetToLobby`) volta para `enabled: true` e solta todos; desconectar no meio não deixa estado preso; `mishap` emitido para todos; lixo no socket (`'toggle-surprises'` com argumentos estranhos) não derruba.
- [ ] **Step 3: Rodar. Expected: FAIL.**
- [ ] **Step 4: Implementar** `server/mishap.ts` e as ligações listadas. Em `Game.tick`, chamar `tickMishap` dentro do bloco `phase === 'day'`, depois de `tickSummons` e antes de `tickRelax` ficar com a vez, para que convocação e jogos da sala já tenham sido resolvidos; `hooks.points` usa o `award` do `Game` (o mesmo caminho que dá o aviso de upgrade). Para soltar com segurança, soltar `frozen` só se a pessoa não estiver em `s.summon?.calledIds` com a convocação já fora da fase `'calling'` e não estiver ocupada por jogo/fila da sala (ver as funções de ocupação em `server/relax.ts` e o `sit()` de `server/summons.ts`).
- [ ] **Step 5: Suíte e `tsc` verdes. Commit** `"surpresas: sorteio, efeitos e botão do host no servidor"`.

### Task 3: Cliente: poses, ator animado e botão no Menu do host

**Files:**
- Create: `client/ui/mishapLogic.ts`
- Modify: `client/scenes/WorldScene.ts`, `client/ui/hostMenuView.ts`, `client/ui/hostMenu.ts`, `client/ui/overlay.css` (barra de atualização, se precisar de DOM; caso contrário só Phaser)
- Test: `tests/client/mishapLogic.test.ts` (novo), `tests/client/hostMenuView.test.ts` (novo)

**Interfaces:**
- Consumes: `MishapAnim`, evento `mishap`, `Snapshot.surprises`.
- Produces:
  - `interface Pose { dx: number; dy: number; rot: number; sx: number; sy: number; alpha: number; gray: boolean }`
  - `mishapPose(anim: MishapAnim, t: number): Pose` (t de 0 a 1, preso nesse intervalo; devolve a pose neutra `{0,0,0,1,1,1,false}` em `t = 0` e `t = 1` para **todas** as animações) e `NEUTRAL: Pose`
  - `hostMenuHtml(o: { paused; ceremony; confirmReset; surprises: boolean })` ganha o botão `data-a="toggle-surprises"` com o texto "🎲 Surpresas: ligadas" / "🎲 Surpresas: desligadas" (fora da tela de confirmar reinício e fora da cerimônia)

- [ ] **Step 1: Testes (RED):** `mishapPose` — para as 9 animações: `t=0` e `t=1` são neutras; `t` fora de 0..1 é preso; `fly`: `dy` desce (sobe na tela) de forma monótona até o pico e `alpha` fica 0 perto do pico; `faint`: `rot` chega perto de 90° no meio e volta; `shrink`: `sx` e `sy` ficam abaixo de 0,6 no meio; `grey`: `gray` verdadeiro no meio; `vibrate`: `dx` oscila de sinal; nenhuma animação produz `NaN`. `hostMenuHtml`: mostra o botão com o texto de cada estado, e não mostra na confirmação de reinício nem na cerimônia.
- [ ] **Step 2: Rodar. Expected: FAIL.**
- [ ] **Step 3: Implementar** `mishapLogic.ts` (poses por animação; `progress` e `look` usam leve balanço; `mute` bobbing curto). Em `WorldScene`: ouvir `socket.on('mishap')`; `playMishap(m)` cria um **ator** (`Image` com a textura atual do personagem, no ponto do sprite), esconde o sprite real e o nome (alpha 0) e desfaz tudo ao terminar, ao receber outra surpresa da mesma pessoa, ou quando a pessoa some do snapshot; o ator segue a posição **atual** do personagem (de `positionOf`) mais a pose; mostra o emoji como balão grande em cima por `ms`; `progress` desenha uma barrinha de progresso sobre a cabeça (retângulo que cresce com `t`); `grey` aplica `setTint` cinza. `update()` avança os atores com o relógio do Phaser. Em `hostMenu.ts`, passar `surprises: last?.surprises ?? true` e o botão emite `toggle-surprises` como as outras ações (sem fechar o menu).
- [ ] **Step 4: Suíte e `tsc` verdes. Commit** `"surpresas: animações do personagem e botão no Menu do host"`.

### Task 4: Documentação, teste no navegador e textos

**Files:**
- Modify: `README.md`, `client/ui/help.ts` (frase sobre o botão do host), `content/surpresas.json` (ajustes de texto na revisão)

- [ ] **Step 1: README:** seção "Surpresas no escritório" (como funcionam, quais não atrapalham, efeitos leves, botão do host, `content/surpresas.json` na tabela de arquivos de texto, constantes `MISHAP_*`); `help.ts` cita o botão "🎲 Surpresas" do Menu do host.
- [ ] **Step 2: Suíte e `tsc` verdes.**
- [ ] **Step 3: Teste no navegador (2 abas):** forçar o relógio (`window.__vale.socket` não envia nada; usar a página do servidor em dev com `MISHAP_FIRST_*` baixo via variável temporária no teste ou chamar `game.state.mishap.nextMs = 0` pelo console do servidor em dev) e ver: o ator voa e volta inteiro; a frase aparece nas duas abas; o efeito de tokens aparece só para quem foi sorteado; quem está em jogo da sala não é sorteado; desligar pelo Menu do host para o relógio; a pessoa solta no fim (anda de novo).
- [ ] **Step 4: Revisar os textos com o usuário** e commitar `"surpresas: documentação e textos"`.
