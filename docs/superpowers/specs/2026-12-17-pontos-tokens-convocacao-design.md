# Vale dos Dados: pontos, Tokens do Claude e convocação surpresa

*Data: 17/12/2026 · Status: rascunho para aprovação · Complementa [2026-12-17-vale-dos-dados-design.md](2026-12-17-vale-dos-dados-design.md) (Fase 1, já publicada no Render)*

## 1. Intenção e porquê

Na Fase 1 o jogo é cooperativo e um pouco passivo: plantar, esperar crescer, colher. O usuário quer mais **desafio e disputa com objetivos claros**, sem perder o espírito de time:

- **Pontos individuais (⭐)** ganhos em "minijogos" dentro do próprio mundo.
- **Tokens do Claude**: uma estamina individual que obriga a dosar as ações. É uma sátira dos limites de uso de IA.
- **Convocação surpresa**: o Diretor chama todos ou só alguns para a sala a qualquer momento. Lá começa uma palestra em que apertar E dá pontos e encurta o sofrimento.

O placar do time continua: **Entregas e Moral são do time; ⭐ e Tokens são de cada um**.

## 2. Objetivos, não-objetivos e antiobjetivos

**Objetivos**
- Cada jogador tem ⭐ e uma barra de Tokens visíveis o tempo todo. Um ranking ao vivo mostra os ⭐ de todos.
- Os Tokens crescem com os ⭐ (upgrade de plano).
- A Moral do time influencia a recarga dos Tokens de todos.
- A convocação surpresa substitui o evento fixo "Reunião que podia ser um e-mail" da Fase 1.
- A cerimônia ganha um pódio (top 3 em ⭐) e mantém um prêmio satírico para cada um.
- Todos os números ficam em constantes ajustáveis.

**Não-objetivos**
- Minijogos em telas separadas do mapa.
- Ranking que persiste entre sessões.
- Antitrapaça além do básico, porque são colegas. A posição continua sendo informada pelo cliente.

**Antiobjetivos (seria um fracasso mesmo funcionando)**
- Os Tokens travarem tanto que o jogo fique chato. Uma pessoa não deve passar mais de ~20% do tempo travada se jogar com um mínimo de cuidado.
- A competição matar a cooperação, com ninguém mais regando o canteiro dos outros ou indo à reunião do quadro.
- Convocações tão frequentes que ninguém consegue cuidar da plantação.
- Apertar E virar trabalho braçal. O teto de apertos por segundo e o custo em tokens existem para evitar isso.

## 3. Restrições

- Mesma base da Fase 1: servidor Node/Socket.IO autoritativo com `tick(dtMs)` em tempo ativo (nada corre com o jogo pausado), cliente Phaser com HUD em DOM, conteúdo em `content/*.json` validado pelo `npm test`.
- O jogo já está no ar no Render (branch `main`). A mudança chega com um novo deploy.
- Os 94 testes atuais continuam passando, ajustados onde o comportamento mudou de propósito (evento fixo → convocação).

## 4. Abordagens consideradas

| Abordagem | Trade-off | Decisão |
|---|---|---|
| **A. Estender o servidor autoritativo** (novos módulos `tokens`, `scoring`, `summons`) | Consistente para todos, sobrevive à reconexão, testável como o resto | **Escolhida** (o único caminho sensato) |
| B. Tokens e pontos calculados no navegador | Os números divergem entre os jogadores e se perdem ao reconectar | Descartada |
| C. Minijogos em telas separadas | Não é o que o usuário descreveu: tudo acontece no mundo | Descartada |

## 5. Como os jogadores vão viver isso

### 5.1 Pontos (⭐)
Os ⭐ nunca ficam negativos.

| Ação | ⭐ |
|---|---|
| Colher um dashboard | **10 + bônus de velocidade** (0 a 10) |
| Regar o canteiro de **outra pessoa** | **3** |
| Limpar um dashboard murcho | **2** |
| Participar da conclusão da "Reunião de Alinhamento" (missão do quadro) | **5** cada presente |
| Chegar a tempo numa convocação | **10** (+**5** para o primeiro a chegar) |
| Não chegar a tempo numa convocação | **−5** |
| Palestra: a cada **5** apertos de E | **1** |

**Bônus de velocidade**:
- O tempo é medido entre plantar e colher (em tempo ativo).
- Até `1,2 × GROW_MS` o bônus é 10. Ele cai linearmente até 0 em `3 × GROW_MS`.
- O bônus vai para quem colhe. Quem plantou não ganha nada extra (simplicidade).

**Ranking ao vivo**: no canto direito da tela, os nomes ordenados por ⭐, com o jogador em destaque.

### 5.2 Tokens do Claude (estamina individual)
- Barra individual. Todos começam com **100 de máximo** e a barra cheia.
- **Gastos**:
  - **Andar**: 1 token a cada 40 px percorridos (≈ 4/s andando sem parar, ≈ 32 para atravessar o mapa).
  - **Ação na plantação** (plantar, regar, colher, limpar): **5**.
  - **Apertar E na palestra**: **1** por aperto.
  - Segurar E na reunião do quadro, chat e emotes: **grátis**.
- **Recarga**: depois de **1 s parado** (sem andar e sem ação), recarrega **6 tokens/s × fator da Moral**. O fator é `0,5 + Moral/100`: Moral 0 dá 0,5×, Moral 50 dá 1×, Moral 100 dá 1,5×.
- **Limite atingido**:
  - Ao chegar a 0, o jogador fica **travado**: não anda e não age.
  - A barra recarrega no ritmo normal, sem precisar esperar 1 s parado, até **encher por completo**. Só então ele é liberado.
  - Aparece o aviso satírico *"⛔ Limite de uso atingido. Seu plano renova em Ns…"*.
- **Upgrade de plano**: a cada **50 ⭐** acumulados, o máximo sobe **+20**, até o teto de **200**. O aviso é *"🚀 Upgrade de plano! Agora você tem 120 tokens"*.
  - Perder ⭐ não rebaixa o plano. O máximo só sobe.
  - O upgrade também soma os 20 ao saldo atual.
- Ser **convocado e chegar à sala** não custa nada além da caminhada. Ser **teleportado por atraso** também não custa.
- O servidor calcula o gasto de caminhada pela distância entre as posições recebidas, ignorando saltos maiores que 160 px (teleporte). Com o jogador travado, o servidor ignora `move`.

### 5.3 Convocação surpresa (substitui o evento fixo)
- **Quando**: de 1 a 2 por dia, em minutos sorteados entre 9h30 e 17h00. Há sempre pelo menos 2 horas de jogo entre duas convocações.
- **Quem**: 50% das vezes **todos**. Nas outras, **2 ou 3 sorteados**, limitado ao número de conectados. Com só 1 conectado, é sempre ele.
- **Chamado** (fase `calling`, **15 s** de tempo ativo):
  - Os convocados recebem um banner grande com o nome deles: *"📣 O Diretor convocou: Ana, Beto. Corram para a Sala de Reunião!"*, mais uma fala sorteada de `content/events.json`.
  - Cada convocado vê uma seta apontando para a sala. Os outros veem quem foi chamado e continuam jogando.
  - Ao entrar na sala, o convocado é sentado e congelado na ordem de chegada. O primeiro recebe o bônus.
  - A fase termina quando todos os convocados chegam ou quando o tempo acaba. No segundo caso, quem não chegou leva −5 ⭐ e é **teleportado** para a sala ("arrastado pelo Diretor").
- **Palestra** (fase `lecture`, **20 s** de tempo ativo):
  - O palestrante aparece com falas trocando a cada 5 s (as falas da Fase 1, começando numa sorteada).
  - Convocados apertam E: cada aperto custa 1 token, e cada 5 apertos de um jogador rendem 1 ⭐ a ele.
  - Uma barra coletiva de "paciência do palestrante" enche com os apertos de todos. A cada **30** apertos do time, a palestra encurta **2 s**, com mínimo de **5 s** de palestra.
  - O servidor aceita no máximo **12 apertos/s por jogador**. O excedente é ignorado sem custar token.
  - Quem estiver travado (sem tokens) não pontua com E até recarregar.
- **Fim**: todos os convocados são descongelados. Aparece um resumo *"Palestra encerrada: Ana 7⭐ · Beto 4⭐"*.
- **Situações de borda**:
  - Pausa congela os timers.
  - O fim do dia ou um `skip-day` cancela a convocação e descongela todos.
  - Um convocado que desconecta deixa de contar. Se reconectar durante a palestra, volta sentado. Se reconectar durante o chamado, continua convocado.
  - Um jogador novo que entra durante a convocação não é convocado.

### 5.4 Moral do time
Funciona como na Fase 1: as missões sobem a Moral, os prazos perdidos e os dashboards murchos derrubam, e os emotes dão um bônus pequeno. **Novo**: a Moral passa a definir o fator de recarga dos Tokens de todos (5.2).

### 5.5 Cerimônia
- **Pódio** com o top 3 em ⭐: 🥇🥈🥉 com o boneco e os pontos de cada um. Com menos de 3 jogadores, mostra quantos houver. Empates são decididos pela ordem de entrada.
- Depois, os prêmios satíricos (um para cada um, como hoje). Entram novas estatísticas e prêmios:

| Estatística | Prêmio sugerido |
|---|---|
| `lectureTaps` | "Apertador(a) Compulsivo(a) de E" |
| `lockouts` (vezes que zerou os tokens) | "Estourou o Limite de Uso" |
| `summonsFirst` | "Primeiro(a) a Chegar na Reunião" |
| `summonsLate` | "Atrasado(a) Profissional" |

### 5.6 HUD
- Embaixo da área de status: **⭐ pontos** e a **barra de Tokens** (`87/120`), que fica vermelha abaixo de 20%.
- **Travado**: overlay leve no centro com *"⛔ Limite de uso atingido. Seu plano renova em Ns…"*.
- **Ranking** no canto superior direito. O painel de lobby continua no mesmo lugar e some quando o jogo começa.
- **Convocação**: banner, seta para a sala (só para os convocados), contagem regressiva e, na palestra, a barra de paciência do palestrante mais um contador "seus apertos: 23".

## 6. Decisões técnicas (escolhas do assistente)
- **Novos módulos do servidor**:
  - `server/tokens.ts`: gasto, recarga, trava e upgrade.
  - `server/scoring.ts`: `addPoints` com upgrade, bônus de velocidade e ranking.
  - `server/summons.ts`: substitui `server/events.ts`.

  Cada um é puro e testado com `tick`, como os outros.
- **Estado**:
  - `ServerPlayer` ganha `points`, `tokens`, `tokensMax`, `locked`, `idleMs`, `lastMoveAt`, `summonTaps` e `tapWindow` (controle do teto de apertos).
  - `Plot` ganha `plantedAtMs`, medido no relógio ativo da sessão.
  - `ServerState` ganha `activeMs` (relógio ativo total) e `summon` (no lugar de `event`).
- **Protocolo**:
  - Novo evento do cliente: `lectureTap()`.
  - O `Snapshot` passa a expor `points`, `tokens`, `tokensMax` e `locked` em cada jogador, além de `summon: { phase: 'calling' | 'lecture'; calledIds; arrivedIds; remainingMs; text; teamTaps; tapsPerCut }`, no lugar de `event`.
- **Conteúdo**: `content/events.json` ganha `callTexts` (as falas do Diretor ao convocar) e mantém `texts` (as falas da palestra). A validação passa a cobrir os dois. `content/awards.json` aceita as novas estatísticas.
- Todos os números das seções 5.1 a 5.3 viram constantes em `shared/constants.ts`.
- O cliente bloqueia o input quando `locked` está ativo. A fonte da verdade continua sendo o servidor.

## 6.1 Decisões complementares (após revisão)

- **"O Diretor não quer saber se seu plano acabou"** *(decidido pelo usuário)*: durante a fase `calling`, os convocados andam **sem gastar tokens**, e um convocado travado é **destravado na hora**, mantendo o saldo atual. Essa liberação vale só até ele chegar à sala ou até o chamado acabar. Na palestra, as regras normais voltam. A punição por atraso (−5 ⭐) fica só para quem não chegou mesmo podendo.
- **Apertar E na palestra conta como ação**: não há recarga enquanto o jogador aperta. Quem está sentado sem apertar (no chamado ou na palestra) recarrega normalmente depois de 1 s. *(Escolha do assistente, baseada no pedido do usuário de que "apertar muito rápido" esgote os tokens.)*
- **Ação com menos tokens que o custo**: é permitida enquanto houver pelo menos 1 token. Desconta o que houver e, se zerar, o jogador fica travado.
- **Os tokens renovam a cada manhã**: no início de cada dia de jogo, a barra de todos volta ao máximo, e quem estava travado é liberado ("o plano renova de manhã").
- **Mudancinha na Reunião de Alinhamento**: os 5 ⭐ vão só para a conclusão final.
- **`activeMs` só avança na fase `day`** e com o jogo despausado.
- **Repetição automática do teclado** (segurar E) não conta como aperto na palestra. Só vale um novo pressionar.

## 7. Fica a cargo de quem constrói
- Visual exato da seta, das barras, do pódio e do overlay de trava.
- O texto final das falas do Diretor (`callTexts`), escrito junto com o usuário.
- Ajuste fino dos números depois de jogar, via constantes.

## 8. Critério de sucesso
Numa sessão de teste com 2 abas e `DEBUG_SPEED`:
- os ⭐ sobem pelas ações da tabela;
- os Tokens gastam, travam ao zerar e liberam ao encher;
- um upgrade acontece aos 50 ⭐;
- uma convocação parcial chama só os sorteados, pune o atrasado e a palestra encurta com os apertos;
- a cerimônia mostra o pódio e os prêmios.

Todos os testes passam.
