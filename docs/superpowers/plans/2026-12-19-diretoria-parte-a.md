# Demandas do Jira + Sala da Diretoria + negociação da mudancinha (Parte A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renomear o quadro para "Demandas do Jira", criar a Sala da Diretoria no mapa e transformar a "mudancinha" numa convocação em que o time negocia o escopo apertando E.

**Architecture:** A mudancinha vira um terceiro tipo de convocação (`'change'`) dentro do motor que já existe em `server/summons.ts` (chamada → janela → resolução). A sala usada passa a ser parâmetro (`MAP.directorRoom` para `'change'`, `MAP.meetingRoom` para o resto). `tickMissions` só **dispara** a negociação (marca a demanda); `Game` inicia a convocação; o resultado (cancela / reduz / cheia) é aplicado em `summons.ts`.

**Tech Stack:** TypeScript, Node/Express/Socket.IO, Phaser + DOM, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-19-diretoria-jira-loja-design.md` (seção "Parte A" e "Decisões do projetista"). A Parte B (loja) é outro plano.

## Global Constraints

- Servidor autoritativo; entrada validada; todo handler novo dentro de `guard` (padrão de `server/index.ts`).
- Textos em português do Brasil, sátira de situações, nunca de pessoas. Os textos novos desta parte são **provisórios**; a Task 5 os revisa com o usuário.
- Negociar **não gasta tokens**; limite de `LECTURE_MAX_TAPS_PER_S` toques por segundo por pessoa (mesmo padrão do `alignTap`).
- Chances da mudancinha inalteradas: `MUDANCINHA_CHANCE = 0.25`, `MUDANCINHA_CHANCE_MAPPED = 0.10`; só uma vez por demanda; nunca em `process`/`align`; trava do `vibe` checada **no disparo**.
- Painéis com botões: nada de `onclick` em filhos de HTML reescrito a cada snapshot (cliques se perdem). Use `patchHtml` e/ou um `pointerdown` delegado no contêiner.
- Nunca commitar na `main`; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Duas demandas chegam à meta no mesmo instante: só uma negociação por vez; a outra espera (continua pronta) e rola depois. (Task 2)
2. O prazo da demanda vence durante a negociação: ela falha normalmente e o resultado da negociação não a ressuscita. (Task 2)
3. Todos os que chegaram caem durante a janela: a convocação resolve e não fica presa. (Task 2)
4. A hora de uma palestra/alinhamento planejado passa durante a negociação: ela começa depois, não em cima. (Task 2)
5. Demanda do Laboratório (`vibe`): extra cheio = 1, "reduzido" = 0; nunca passa do teto `vibeCap`. (Task 2)
6. F5 de quem estava negociando: volta sentado na Sala da Diretoria (não na de reunião) e continua contando. (Task 2)
7. Aperto de E em rajada não passa de `LECTURE_MAX_TAPS_PER_S` por segundo. (Task 2)

---

### Task 1: Renomear o quadro e criar a Sala da Diretoria

**Files:**
- Modify: `shared/map.ts`, `client/scenes/WorldScene.ts`, `client/ui/board.ts`, `client/ui/tutorialScenes.ts`, `client/tutorial/logic.ts`, `client/ui/help.ts`, `README.md`
- Test: `tests/shared/map.test.ts`

**Interfaces:**
- Produces: `MAP.directorRoom: Rect`; `ZoneId` ganha `'diretoria'`; `MAP.zones` ganha `{ id: 'diretoria', name: 'Sala da Diretoria', rect: MAP.directorRoom, open: true }`.

- [ ] **Step 1: Write the failing test** em `tests/shared/map.test.ts`: (a) `MAP.directorRoom` está dentro da zona `central`; (b) `collides(MAP.directorDoor.x, MAP.directorDoor.y, 10)` é `false` (porta passável); (c) o centro da sala não colide; (d) um ponto na parede ao lado da porta (`directorDoor.x - 2 * TILE`, `directorDoor.y`) colide; (e) há caminho livre em linha reta da porta ao centro da sala (amostrar pontos a cada 8 px entre `directorDoor` e o centro de `directorRoom`, nenhum colide com raio 10).
- [ ] **Step 2: Run** `npx vitest run tests/shared/map.test.ts` → Expected: FAIL (`directorRoom` indefinido).
- [ ] **Step 3: Implement em `shared/map.ts`:** `directorRoom = t(20, 21, 6, 8)`; paredes novas: topo em duas partes que deixam o tile x=22 aberto (`t(19, 20, 3, 1)` e `t(23, 20, 3, 1)`) e parede esquerda `t(19, 20, 1, 9)`; a borda direita/inferior do mapa já fecha o resto. Adicionar a zona. `directorDoor` fica como está (22,20).
- [ ] **Step 4: Run** o mesmo teste → Expected: PASS.
- [ ] **Step 5: Desenho e nome:** em `WorldScene.drawMap` pintar `tile-carpet` sob `directorRoom` (como a sala de reunião) e um rótulo "Sala da Diretoria" no topo da sala; o rótulo "Diretoria" da porta continua.
- [ ] **Step 6: Renomear** todo texto visível "Quadro de Missões" → "Demandas do Jira" (`WorldScene` rótulo do quadro e o prompt `E: Abrir o Quadro` → `E: Abrir as Demandas do Jira`; `board.ts` título `📌 Demandas do Jira`; `tutorialScenes.ts`; `ICON_LEGEND` 📦 "Demandas do Jira que o time concluiu"; ajuda e README). **Não** mexer em "Quadro do Processo". Verificar: `grep -rn "Quadro de Miss" client server shared README.md content` → Expected: nenhuma ocorrência.
- [ ] **Step 7: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: sem erros, tudo verde.
- [ ] **Step 8: Commit** `Demandas do Jira e Sala da Diretoria no mapa`.

---

### Task 2: Regras da negociação (servidor, lógica pura)

**Files:**
- Modify: `shared/constants.ts`, `shared/types.ts`, `server/missions.ts`, `server/summons.ts`
- Test: `tests/server/missions.test.ts` (atualizar os testes da mudancinha), `tests/server/summons.test.ts` (novos)

**Interfaces:**
- Produces (constants): `NEGOTIATE_MS = 20_000`, `NEGOTIATE_TAPS_FULL = 60`, `NEGOTIATE_TAPS_HALF = 30` (por pessoa que chegou), `PTS_CHANGE_ARRIVE = 5`.
- Produces (types): `SummonKind` ganha `'change'`; `SummonPublic.phase` ganha `'negotiate'`; `interface Negotiation { missionId: string; missionTitle: string; extra: number; meter: number; full: number; half: number }`; `SummonPublic.negotiation?: Negotiation | null`; `Mission.negotiating?: boolean`.
- Produces (missions): `export const vibeCap`; `tickMissions` com a mesma assinatura. Na rolagem bem-sucedida **não muda mais a meta**: faz `m.negotiating = true` e emite `{ kind: 'mudancinha', mission }`. Pula demandas com `negotiating`. Só rola se `!s.summon && connectedCount(s) > 0`.
- Produces (summons): `startChange(s: ServerState, mission: Mission, text: string, emit: SummonEmit): void`; `negotiateTap(s: ServerState, playerId: string): void`; `sit(s, p, room: Rect = MAP.meetingRoom)` (a sala vira parâmetro; `seat(i, room)` idem); `onRejoin` e a checagem de chegada em `tickSummons` usam `MAP.directorRoom` quando `sm.kind === 'change'`.
- Contrato de `startChange`: `extra` cheio = `mission.type === 'vibe' ? Math.min(vibeCap(s), mission.target + 1) - mission.target : MUDANCINHA_EXTRA`; cria `s.summon` com `kind: 'change'`, `phase: 'calling'`, todos os conectados chamados (`freeWalk: true`), `title: '🔁 Só uma mudancinha…'`, `callText = text`, `texts = [text]`, `negotiation = { missionId, missionTitle, extra, meter: 0, full: 0, half: 0 }`; banner de chamada com o efeito em números (`+${extra} em '${mission.title}'`).
- Contrato do `tickSummons` para `'change'`: na chamada, quem entra na `directorRoom` chega (`+PTS_CHANGE_ARRIVE` ⭐, senta na sala da Diretoria; sem bônus de "primeiro"); a chamada acaba quando todos chegaram ou em `SUMMON_CALL_MS`. **Sem penalidade nem assento forçado** para quem não chegou. Na virada: `sm.calledIds` passa a ser só quem chegou (os demais voltam ao normal: `freeWalk = false`), `full = NEGOTIATE_TAPS_FULL * arrived`, `half = NEGOTIATE_TAPS_HALF * arrived`, `phase = 'negotiate'`, `remainingMs = NEGOTIATE_MS`. Se ninguém chegou: resolve na hora com o extra cheio. Na janela: resolve quando `meter >= full` (cancelada), ao acabar o tempo, ou se ninguém dos que chegaram segue conectado.
- Contrato de resolução (`resolveChange`, interna): `applied = meter >= full ? 0 : meter >= half ? Math.floor(extra / 2) : extra`; procura a demanda por `missionId` e **só mexe nela se `status === 'active'`**: `negotiating = false; mudancinha = true; target += applied`; banner por desfecho (cancelada / reduzida / cheia / ninguém foi); `cancelSummon(s)`.
- `negotiateTap`: ignora se `phase !== 'negotiate'`, jogador desconectado ou fora de `arrivedIds`; limite por segundo igual ao `alignTap` (usa `p.tapTimes`); não gasta tokens; soma 1 ao `negotiation.meter` (não mexe nas estatísticas da palestra).

- [ ] **Step 1: Write the failing tests** em `tests/server/summons.test.ts` (descrever com helpers existentes `join`, `inRoom`, `away`, `tick`; uma `directorRoom` equivalente a `inRoom` para `MAP.directorRoom`). Cada um começa montando um `s` com uma demanda `{ negotiating: true }` e `startChange(...)`:
  1. `'startChange chama todos os conectados para a Sala da Diretoria'` — `s.summon.kind === 'change'`, `calledIds` = todos, `negotiation.extra === 2`.
  2. `'chegar à Diretoria dá 5 ⭐ e senta na sala certa'` — `emit.points` com `(id, PTS_CHANGE_ARRIVE)`; `isInside(MAP.directorRoom, p.x, p.y)`.
  3. `'quem não chegou fica de fora sem penalidade e volta a andar livre'` — nenhum `points` negativo; ao virar `phase === 'negotiate'`, `calledIds` só tem quem chegou e o ausente tem `frozen === false`.
  4. `'negociar enche o medidor e cheio cancela a mudança'` — 2 chegam; `negotiateTap` até `meter === full` (120) com `s.activeMs` avançando 1 s a cada 12 toques; depois `tick`: demanda com `target` igual ao original, `mudancinha === true`, `negotiating === false`, `s.summon === null`.
  5. `'metade reduz o extra para a metade'` — `meter` entre `half` e `full` ao fim dos 20 s: `target` original + 1.
  6. `'sem negociar o extra vem cheio'` — `target` original + 2.
  7. `'ninguém chegou: extra cheio e convocação encerra'`.
  8. `'demanda do Laboratório: extra cheio é +1 e reduzido é 0'` — com `vibeCap` ≥ `target + 1`.
  9. `'o prazo vencer durante a negociação mantém a demanda falhada'` — `status = 'failed'` antes da resolução; depois dela segue `'failed'` e a meta não muda.
  10. `'todos caem na janela: resolve e libera a convocação'`.
  11. `'rajada de toques respeita o limite por segundo'` — 40 toques no mesmo `activeMs` → `meter === LECTURE_MAX_TAPS_PER_S`.
  12. `'uma palestra planejada que vence durante a negociação começa depois'` — `summonPlan = [{ minute: 600, kind: 'lecture' }]` com a hora já passada: durante `negotiate` `s.summon.kind === 'change'`; após resolver e um `tick`, `s.summon.kind === 'lecture'`.
  13. `'F5 de quem negociava volta sentado na Sala da Diretoria'` — `onRejoin(s, p)` → `isInside(MAP.directorRoom, p.x, p.y)` e `p.frozen`.
  E em `tests/server/missions.test.ts`: reescrever os testes da mudancinha: com `rng = () => 0` ao chegar à meta a demanda fica `negotiating === true`, `status === 'active'`, **meta inalterada**, e `emit` recebe `kind: 'mudancinha'`; `'não rola mudancinha com outra convocação ativa'` (demanda segue pronta e nada é emitido); `'duas demandas na meta: só uma negocia por vez'`; `'não rola sem jogador conectado'`.
- [ ] **Step 2: Run** `npx vitest run tests/server/summons.test.ts tests/server/missions.test.ts` → Expected: FAIL (funções/tipos novos inexistentes; testes antigos de mudancinha também).
- [ ] **Step 3: Implement** constantes e tipos; `tickMissions` (trava `vibeCap`/`someoneCanVibe` como hoje, no disparo); `startChange`, `negotiateTap`, ramo `'change'` de `tickSummons`, `resolveChange`, e a sala como parâmetro em `seat`/`sit`/`onRejoin`.
- [ ] **Step 4: Run** os dois arquivos → Expected: PASS. Depois `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde (corrigir tipos nos testes que montam `ActiveSummon` à mão em `tests/server/game.test.ts`, se preciso; `negotiation` é opcional).
- [ ] **Step 5: Commit** `negociação da mudancinha: regras no servidor`.

---

### Task 3: Ligação no Game, protocolo e snapshot

**Files:**
- Modify: `server/game.ts`, `shared/protocol.ts`, `server/index.ts`
- Test: `tests/server/game.test.ts`, `tests/server/socket.test.ts`

**Interfaces:**
- Consumes: `startChange`, `negotiateTap` (Task 2).
- Produces: evento cliente→servidor `negotiateTap(): void` (em `shared/protocol.ts`); `Game.negotiateTap(socketId: string): void`; `snapshot().summon.negotiation` copiado do estado.

- [ ] **Step 1: Write the failing tests** em `tests/server/game.test.ts` (bloco com `join('A'); join('B'); begin();`):
  1. `'demanda na meta com sorte baixa abre a convocação da mudancinha'` — fixar `rng` baixo, `m.progress = m.target`, `g.tick(100)`: `g.state.summon.kind === 'change'` e `emit.banner` chamado com `'🔁'` no título; a demanda segue `active`.
  2. `'o snapshot expõe a negociação'` — `g.snapshot().summon.negotiation` com `missionTitle`, `extra`, `meter: 0`.
  3. `'negociar pelo Game enche o medidor e a demanda fecha'` — chegar na sala (mover A e B para `MAP.directorRoom`), `g.negotiateTap('A')` repetido respeitando o limite por segundo (`run(1000)` entre rajadas), até a demanda fechar com a meta original e `s.entregas` +1.
  4. `'negociar fora do expediente ou pausado é ignorado'`.
  Em `tests/server/socket.test.ts`: `'negotiateTap chega ao Game e não derruba o servidor com o jogo em lobby'` (emitir sem convocação ativa não lança).
- [ ] **Step 2: Run** `npx vitest run tests/server/game.test.ts tests/server/socket.test.ts` → Expected: FAIL.
- [ ] **Step 3: Implement:** em `missionEmit`, o ramo `'mudancinha'` chama `startChange(this.state, mission, t?.mudancinhaText ?? 'O cliente pediu só uma mudancinha.', this.summonEmit)` (substitui o banner direto); `Game.negotiateTap` no molde de `alignTap`; `snapshot()` copia `negotiation`; `server/index.ts` registra `socket.on('negotiateTap', guard('negotiateTap', ...))`; `shared/protocol.ts` ganha o evento.
- [ ] **Step 4: Run** os dois arquivos e depois `npm test` → Expected: tudo verde.
- [ ] **Step 5: Commit** `mudancinha vira convocação: ligação no Game e protocolo`.

---

### Task 4: Cliente (painel de negociação, E/clique, seta, selo, tutorial)

**Files:**
- Modify: `client/ui/banner.ts`, `client/scenes/WorldScene.ts`, `client/ui/board.ts`, `client/ui/overlay.css`, `client/tutorial/logic.ts`, `client/ui/tutorialScenes.ts`, `client/ui/help.ts`
- Create: `client/ui/negotiateView.ts` (HTML puro do painel)
- Test: `tests/client/negotiate.test.ts` (novo), `tests/client/tutorial.test.ts`

**Interfaces:**
- Produces: `negotiateHtml(o: { secs: number; negotiation: Negotiation; attendee: boolean; mine: boolean }): string` — função pura que devolve o HTML do painel; `TutorialId` ganha `'mudanca'` (ordem logo após `'convocacao'`); regra: `s.summon?.kind === 'change' && s.summon.calledIds.includes(myId)`.

- [ ] **Step 1: Write the failing tests:** em `tests/client/negotiate.test.ts`: `negotiateHtml` mostra o título da demanda e o extra (`+2`); a largura da barra é `meter/full` limitada a 100%; marca a posição da metade; com `attendee: true` inclui `data-a="negotiate"` e a dica "Aperte E (de graça)"; com `attendee: false` mostra "Você ficou de fora" e **não** inclui o botão; com `full: 0` (chamada ainda) não divide por zero. Em `tests/client/tutorial.test.ts`: `dueTutorials` devolve `'mudanca'` para chamado numa convocação `change` e não para outras.
- [ ] **Step 2: Run** `npx vitest run tests/client` → Expected: FAIL.
- [ ] **Step 3: Implement:**
  - `banner.ts`: na chamada de `'change'`, título "🔁 Mudancinha: Nº s para chegar à Diretoria" com a lista de chegados; na fase `'negotiate'` usar `negotiateHtml`; o botão "🗣️ Negociar!" funciona por **um `pointerdown` delegado no `summonBox`** (criado uma vez no `initBanner`) que emite `negotiateTap` se a fase for `negotiate`, a pessoa for chegada e o jogo não estiver pausado.
  - `WorldScene`: tecla E em `negotiate` (chegado) emite `negotiateTap`; `updateArrow` aponta para `MAP.directorRoom` quando `sm.kind === 'change'`; `updateInteraction` já bloqueia o resto com a convocação ativa (conferir que E não abre outro painel na Diretoria).
  - `board.ts`: demanda com `negotiating` mostra o selo "🗣️ em negociação" (sem esconder o 🔁 quando já negociada).
  - Tutorial: cartão `'mudanca'` ("Só uma mudancinha: corram para a Diretoria e apertem E para negociar o escopo; quem enche o medidor cancela a mudança") e a linha de ajuda/legenda do 🔁 atualizada ("O pedido mudou: o time negocia na Diretoria.").
- [ ] **Step 4: Run** `npx tsc -p tsconfig.json --noEmit && npx vitest run` → Expected: verde.
- [ ] **Step 5: Commit** `negociação da mudancinha: tela, controles e tutorial`.

---

### Task 5: Teste no navegador, README, textos com o usuário e publicação

**Files:**
- Modify: `README.md`, textos em `server/summons.ts` / `content/missions.json` (`mudancinhaText`) conforme a conversa com o usuário

- [ ] **Step 1: Teste no navegador** (`npm run dev`, 2 abas Playwright, dia curto via regras do lobby): forçar a mudancinha subindo `MUDANCINHA_CHANCE` para 1 em `shared/constants.ts` **só localmente, revertendo antes de commitar** (conferir com `git diff`), e conferir: banner + seta, ambos entram na Diretoria, medidor sobe com E e com o botão (cliques seguidos sem perder), resultado e banner final, a demanda fecha/cresce, e F5 de um negociador durante a janela. Registrar o que foi visto.
- [ ] **Step 2: README:** seção "Só uma mudancinha na Diretoria" com a regra (convocação, medidor, 3 desfechos, 5 ⭐) e a Sala da Diretoria.
- [ ] **Step 3: Textos com o usuário:** apresentar os banners (chamada, 3 desfechos, ninguém foi) e o cartão do tutorial; manter o que o usuário pedir.
- [ ] **Step 4: `npm test` e `tsc` verdes; revisão independente do branch inteiro; corrigir o que for Crítico/Importante com teste.**
- [ ] **Step 5: Push** do branch e entregar ao usuário o link do pull request com os "Deferred items".
