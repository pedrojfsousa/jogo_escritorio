# Tutoriais na hora certa: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mostrar mini tutoriais animados na primeira vez que cada pessoa encontra cada assunto, mais uma Ajuda (H) com a legenda dos ícones, dicas no HUD, "Como fazer" nas missões e um lobby enxuto.

**Architecture:** Só cliente. Um módulo puro `client/tutorial/logic.ts` decide quais cartões estão devidos e guarda os textos de missão e da legenda (testado com Vitest). `client/ui/tutorial.ts` mostra os cartões (fila, localStorage, sem bloquear) e a Ajuda; `client/ui/tutorialScenes.ts` monta as mini cenas animadas em HTML/CSS com as texturas do jogo. A `WorldScene` chama a checagem a cada ~250 ms.

**Tech Stack:** O mesmo: TypeScript, Phaser 3 (texturas via `textures.getBase64`), DOM/CSS, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-tutoriais-design.md](../specs/2026-12-17-tutoriais-design.md)

## Global Constraints

- Branch de trabalho: `tutoriais`. A `main` está no ar no Render e não recebe commits diretos.
- Interface em PT-BR; identificadores em inglês. O servidor não muda.
- Cartões nunca setam `uiState.modal` e nunca bloqueiam movimento ou teclas do jogo. A Ajuda (painel central) seta `uiState.modal` enquanto aberta.
- Chave do localStorage: `vale-tutorials-seen` (lista de ids).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Convocação:** o cartão `convocacao` aparece sem travar a corrida (movimento, E e T seguem funcionando). *(Task 2)*
2. **Não repetir:** cartão já visto (inclusive depois de recarregar a página) não volta; dois devidos ao mesmo tempo entram em fila, sem sobrepor. *(Task 1 e Task 2)*
3. **Teclas:** H não abre a Ajuda com o chat aberto; Esc fecha o cartão aberto antes de fechar outro painel; H dentro da Ajuda fecha. *(Task 3)*
4. **Fora do dia:** nenhum cartão novo dispara no lobby, na daily, na cerimônia ou em pausa (exceto `inicio`, que dispara no começo do dia 1). *(Task 1)*
5. **Missões:** cada tipo mostra seu "Como fazer" e a unidade certa; tipo desconhecido não quebra o quadro. *(Task 1 e Task 3)*

---

### Task 1: Lógica pura dos tutoriais

**Files:**
- Create: `client/tutorial/logic.ts`
- Test: `tests/client/tutorial.test.ts`

**Interfaces:**
- Produces:
  - `export type TutorialId = 'inicio' | 'plantacao' | 'tokens' | 'reuniao' | 'convocacao' | 'mina' | 'pantano'`; `export const TUTORIAL_ORDER: TutorialId[]` (essa ordem).
  - `dueTutorials(s: Snapshot, me: { x: number; y: number } | null, myId: string | null, seen: ReadonlySet<TutorialId>): TutorialId[]` — ids devidos e não vistos, na ordem de `TUTORIAL_ORDER`. Regras: nada se `s.phase !== 'day'`, `s.paused`, `!me` ou `!myId`. `inicio`: sempre (no dia). `plantacao`: algum canteiro a ≤ `INTERACT_RADIUS`. `tokens`: jogador com `tokens < tokensMax`. `reuniao`: missão `meeting` ativa e `me` dentro de `MAP.meetingRoom`. `convocacao`: `s.summon` chama `myId`. `mina`/`pantano`: `me` dentro do `rect` da zona `mina`/`processos`.
  - `missionHowTo(type: string): { howTo: string; unit: string }` com os textos da spec (seção "Quadro de Missões"); tipo desconhecido → `{ howTo: '', unit: 'feitos' }`.
  - `ICON_LEGEND: { icon: string; label: string; desc: string }[]` com os 12 ícones da spec.

- [ ] **Step 1: Testes que falham** em `tests/client/tutorial.test.ts` (snapshot mínimo montado no teste):
  - `fora do dia, em pausa ou sem posição nada está devido`.
  - `no dia, inicio está devido; visto, some`.
  - `perto de um canteiro dispara plantacao; longe não`.
  - `tokens abaixo do máximo dispara tokens`.
  - `reunião ativa e dentro da sala dispara reuniao; sem missão ativa, não`.
  - `convocação que chama o jogador dispara convocacao; que chama outro, não`.
  - `dentro da Mina dispara mina; dentro do Pântano dispara pantano`.
  - `vários devidos saem na ordem de TUTORIAL_ORDER`.
  - `missionHowTo cobre os 4 tipos e tipo desconhecido não quebra`.
  - `ICON_LEGEND tem os 12 ícones sem repetir`.
- [ ] **Step 2:** `npx vitest run tests/client/tutorial.test.ts`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` e `npx tsc -p tsconfig.json`. Esperado: PASS.
- [ ] **Step 5:** Commit "tutoriais: lógica".

---

### Task 2: Cartões animados

**Files:**
- Create: `client/ui/tutorial.ts`, `client/ui/tutorialScenes.ts`
- Modify: `client/scenes/WorldScene.ts`, `client/ui/overlay.css`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `tutorialScenes.ts`: `initTutorialArt(src: (key: string) => string): void` (guarda as texturas em base64: `avatar-0-right`, `plot-empty`, `plot-growing-2`, `plot-ready`, `mine-block`, `station`, `npc-0`, `process-board`, `npc-speaker`); `renderTutorial(id: TutorialId): { title: string; html: string; lines: string[] }` com uma mini cena por id.
  - `tutorial.ts`: `initTutorials(): void`; `checkTutorials(me: { x: number; y: number } | null): void` (chama `dueTutorials`, põe os novos numa fila, marca como vistos no localStorage ao mostrar); `showTutorial(id: TutorialId, opts?: { inHelp?: boolean }): void`; `tutorialCardOpen(): boolean`; `closeTutorialCard(): void`.
- Cenas (CSS `@keyframes`, loop de ~2,5 s): `inicio` (teclas WASD acendendo + boneco andando + tecla E), `plantacao` (boneco ao lado do canteiro, tecla E "segurando" com barra enchendo, canteiro brotando até pronto), `tokens` (barra 🪙 descendo enquanto o boneco anda e subindo parado; ⭐ subindo), `reuniao` (3 bonecos na sala, E segurado, barra roxa), `convocacao` (seta pulsando para a porta, depois E piscando rápido), `mina` (bloco → 📄 → estação → 💎 → canteiro com brilho azul), `pantano` (personagem → post-it → tecla T passando para outro boneco → post-its entrando no quadro → ✅).
- Cartão: canto inferior direito, ~320 px, título, cena, 2–3 linhas, botão "Entendi" (Esc também fecha); ao fechar, mostra o próximo da fila. Com `inHelp`, o cartão abre por cima da Ajuda e não marca nada.

- [ ] **Step 1:** Implementar `tutorialScenes.ts` e `tutorial.ts` e o CSS.
- [ ] **Step 2:** Ligar na `WorldScene`: `initTutorialArt((k) => this.textures.getBase64(k))` e `initTutorials()` no `create`; `checkTutorials({ x: me.x, y: me.y })` no `update`, no máximo a cada 250 ms.
- [ ] **Step 3:** `npx tsc -p tsconfig.json`. Esperado: exit 0.
- [ ] **Step 4:** Verificar com `DEBUG_SPEED=3 npm run dev` (Playwright): começar o dia mostra `inicio`; chegar ao canteiro mostra `plantacao` depois de fechar o primeiro (fila); recarregar não repete; durante um cartão aberto o boneco anda e E interage; convocação mostra `convocacao` e o jogador corre até a sala com o cartão aberto. Screenshot de cada cartão.
- [ ] **Step 5:** Commit "tutoriais: cartões animados".

---

### Task 3: Ajuda (H), dicas do HUD, missões e lobby

**Files:**
- Create: `client/ui/help.ts`
- Modify: `client/ui/hud.ts`, `client/ui/board.ts`, `client/ui/lobby.ts`, `client/ui/chat.ts` (só a linha de atalhos), `client/scenes/WorldScene.ts`, `client/ui/overlay.css`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces: `openHelp(): void`, `closeHelp(): void`, `helpOpen(): boolean`, `initHelp(): void`.

- [ ] **Step 1: Ajuda.** Tecla H (ignorada com `uiState.typing` ou outro painel aberto) abre o painel central "❓ Ajuda": botões dos 7 cartões (clicar chama `showTutorial(id, { inHelp: true })`) e a tabela `ICON_LEGEND`. H ou Esc fecha (Esc fecha primeiro o cartão, se houver).
- [ ] **Step 2: HUD.** Cada linha ganha `title` com o `desc` da legenda do seu ícone.
- [ ] **Step 3: Quadro de Missões.** Cada missão mostra "👉 Como fazer: …" e o progresso com a unidade de `missionHowTo` (reunião continua com o texto atual).
- [ ] **Step 4: Lobby.** "Como jogar" vira 3 linhas (WASD/setas andam · E interage · H abre a ajuda a qualquer hora) + "Cada coisa nova se explica na hora em que você chegar nela." e o botão "❓ Ver tutorial" que abre a Ajuda. A linha de atalhos do chat ganha "· H: ajuda".
- [ ] **Step 5:** `npx tsc -p tsconfig.json` e `npm test`. Esperado: exit 0 / PASS.
- [ ] **Step 6:** Verificar no navegador: H abre e fecha; H com chat aberto não abre; clicar num cartão da Ajuda mostra a animação; dica do HUD aparece; quadro mostra "Como fazer"; lobby enxuto. Screenshots.
- [ ] **Step 7:** Commit "tutoriais: ajuda, dicas e missões".

---

### Task 4: Revisão e publicação

- [ ] **Step 1:** README: seção curta "Tutoriais e ajuda" (H, cartões na primeira vez, como zerar no navegador apagando `vale-tutorials-seen`).
- [ ] **Step 2:** Commit "tutoriais: docs".
- [ ] **Step 3: Deploy com o usuário.** `git push -u origin tutoriais`; o usuário abre o PR e faz o merge; verificar `/health`, o bundle novo e a entrada com código errado no Render.
