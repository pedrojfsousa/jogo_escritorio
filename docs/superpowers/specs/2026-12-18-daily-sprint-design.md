# Daily e sprint configurável: design

Data: 2026-12-18 · Branch: `daily-sprint`

## 1. Intenção

Dar ao jogo um objetivo claro e configurável, e deixar a tela mais parecida com um jogo de computador de fazenda. O usuário quer:
- um **lobby** em que o admin define as regras da partida: tarefas em grupo por dia, tarefas individuais por pessoa por dia, quantas dailies tem a sprint e quanto dura um dia;
- **todo dia começar com a Daily**, com todos reunidos na Sala de Reunião e o objetivo do dia na tela;
- objetivo cumprido dá Moral, objetivo não cumprido tira; a partida acaba depois da última daily (1 sprint) com o ranking;
- uma explicação disso tudo no começo da partida;
- ajustes sutis de tela: o painel lateral vira uma **barra de inventário embaixo**; a zona "Ateliê de Design" vira **"Data lake em obras (até o final do ano fica pronto)"** (piada interna).

Por quê: dia de descompressão do time (5 pessoas, sessão marcada). Sátira sobre situações, nunca sobre pessoas reais.

## 2. Metas, não-metas e anti-metas

**Metas**
- Configuração no lobby pelo admin (decisão do usuário): tarefas em grupo por dia, tarefas individuais por pessoa por dia, número de dailies, duração do dia (padrão 10 min).
- Tarefas individuais **aleatórias e exclusivas por pessoa**; **só a própria pessoa vê as suas**; as tarefas em grupo todos veem (decisão do usuário).
- Tarefa em grupo vale **mais** Moral; tarefa individual vale **menos** (decisão do usuário).
- Daily no começo de cada dia, com todos na Sala de Reunião (decisão do usuário).
- Tela "Como funciona" antes da primeira Daily.
- Barra de inventário embaixo; zona do Design renomeada.

**Não-metas**
- A mecânica da palestra do Diretor e da Reunião de Alinhamento não muda (só a Moral, ver §4.4 e §4.9).
- O Ateliê de Design continua fechado (só muda o nome e a placa).
- Nada de editar a lista de tarefas à mão no lobby (o jogo sorteia).

**Anti-metas**
- Alguém ver as tarefas individuais de outra pessoa na tela.
- Tarefa individual impossível de cumprir (ex.: 2 apps no mesmo dia).
- A Daily travar o jogo porque alguém saiu ou não clicou.

## 3. Abordagens (Daily da manhã)

| Abordagem | Troca | Decisão |
|---|---|---|
| **Começar o dia já na Sala de Reunião** | Direto, ninguém perde tempo andando; combina com "todo dia começa na Daily" | **Escolhida pelo usuário** |
| Chamar para a sala como a convocação | Repete uma mecânica que já existe; a manhã vira castigo | Descartada |
| Só um painel, sem ir para a sala | Mais simples, perde a cena de todos reunidos | Descartada |

## 4. Como funciona

### 4.1 Lobby e configuração
- O formulário "⚙️ Regras da sprint" aparece no lobby junto do botão "Começar o expediente", para quem quiser preencher; quem aperta "Começar" primeiro envia as regras junto e vira o host/admin, como hoje (*escolha do assistente*: sem trava extra; o segundo clique é ignorado como hoje). 4 campos e valores padrão:

| Campo | Faixa | Padrão |
|---|---|---|
| Tarefas em grupo (áreas marcadas) | Plantação, Mina, Laboratório, Pântano, Reunião (pelo menos 1) | as 5 marcadas |
| Tarefas individuais por pessoa por dia | 0 a 3 | 2 |
| Dailies na sprint (dias) | 1 a 10 | 5 |
| Duração de um dia (minutos reais) | 3 a 20 | 10 |

- O servidor valida e limita os valores (valor inválido vira o padrão). As regras ficam fixas durante a sprint e voltam ao padrão no reset.
- Enquanto ninguém começa, todos veem o formulário com os padrões; o combinado é o admin do dia preencher e começar.

### 4.2 Tela "Como funciona" (antes da primeira Daily)
- Aparece para todos no começo da sprint, dentro do painel da primeira Daily (*escolha do assistente*: um passo a menos). Texto curto no tom do jogo, com as regras escolhidas pelo admin. Ex.: "Sprint de 5 dailies. Todo dia começa na Daily: o time recebe 3 tarefas em grupo (quadro de missões) e cada um recebe 2 tarefas individuais secretas. Tarefa em grupo cumprida: +10 de Moral; individual: +3. Não cumpriu: perde. No fim da sprint, ranking e prêmios."
- Quem entra no meio vê a mesma explicação na primeira Daily que pegar; também fica na Ajuda (H).

### 4.3 Daily da manhã
- **Todo dia começa na Daily** (inclusive o primeiro): fase `daily` antes do expediente. O relógio do dia fica parado em 9h.
- Todos os conectados aparecem **sentados na Sala de Reunião** (posições espalhadas dentro de `meetingRoom`), sem poder andar.
- Painel "☕ Daily — Dia N":
  - do dia 2 em diante: **resumo de ontem** (tarefas em grupo feitas/perdidas, suas tarefas individuais feitas/perdidas, variação de Moral) e a manchete (como a daily de hoje faz no fim do dia);
  - **tarefas do time** de hoje (o quadro de missões);
  - **suas tarefas individuais** de hoje (só você vê);
  - botão **"Bora!"**.
- A Daily termina quando **todos os conectados** clicaram em "Bora!" ou depois de `DAILY_MS` (30 s), o que vier primeiro. Quem cai não trava (só conta quem está conectado).
- O fim do dia não tem mais tela própria: o resumo vai para a Daily seguinte. Depois do **último** dia, a partida vai direto para a cerimônia (pódio e prêmios, como hoje).

### 4.4 Tarefas em grupo
- **Decisão do usuário (revisão):** o Pântano dos Processos e a Reunião de Alinhamento também são tarefas em grupo da Daily. O admin marca no lobby quais das 5 áreas entram; todo dia sai **uma tarefa por área marcada**.

| Área | Tarefa do dia | Cumprida quando | Perdida quando |
|---|---|---|---|
| 📊 Plantação | uma missão de dashboard do quadro (sorteada, como hoje) | meta até o prazo | prazo vence |
| 💎 Mina | uma missão de limpeza do quadro (como hoje) | meta até o prazo | prazo vence |
| 💻 Laboratório | uma missão de apps do quadro (como hoje) | meta até o prazo | prazo vence |
| 📝 Pântano | "Mapear o processo antes da auditoria" (*proposta*) | o processo do dia é mapeado | 18h sem mapear |
| 🧩 Reunião | "Sair alinhado da reunião de alinhamento" (*proposta*) | o time alinha na reunião do dia | a reunião termina sem alinhar, ou 18h sem alinhar |

- Todas valem igual: cumprida **+10 Moral** e **+1 entrega**; perdida **−10 Moral** (`MORAL_MISSION_DONE`/`FAILED`). Todos veem no quadro e no HUD. Pântano e Reunião não têm "mudancinha".
- Para não contar duas vezes: quando o Pântano ou a Reunião é tarefa do dia, a Moral própria deles (+10 do processo; +8/−5 e a entrega do alinhamento) dá lugar à da tarefa. Os pontos individuais (⭐ por post-it, ⭐ por peça) continuam.
- Área desmarcada: a atividade continua acontecendo com as recompensas de hoje.

### 4.5 Tarefas individuais
- No começo de cada dia, cada pessoa conectada recebe **N tarefas** (N = valor do admin), de **tipos diferentes**, sorteados entre:

| Tipo | Conta quando | Quantidade sorteada |
|---|---|---|
| 📊 Entregar dashboards | a pessoa colhe um dashboard | 1 a 3 |
| 💎 Acertar na Mina | a pessoa acerta o defeito na Estação de Limpeza | 1 a 2 (*escolha do assistente*: a estação atende uma pessoa por vez) |
| 💻 Entregar um app | a pessoa acerta o prompt no Laboratório | 1 (máximo do dia) |

  Ex.: "Acertar 3 na Mina" e "Entregar 1 dashboard" (2 tarefas).
- **Só a própria pessoa vê as suas** (no HUD e na Daily). (*escolha do assistente*: o servidor manda a lista de cada um só no snapshot dessa pessoa não é possível com o snapshot único de hoje; a tela mostra só as próprias, como as dicas do Pântano. Entre colegas, aceitável.)
- Quem entra no meio do dia recebe as suas na hora em que entra; quem cai e volta no mesmo dia mantém as suas (e o progresso).
- "Entregar um app": desistir no Laboratório (6 envios errados) conta como tarefa não cumprida; é falha de habilidade, não tarefa impossível (*escolha do assistente*).
- Moral (valem menos que as em grupo, decisão do usuário): cada tarefa individual concluída **+3** na hora (`MORAL_TASK_DONE`); cada uma não concluída no fim do dia **−2** (`MORAL_TASK_FAILED`), **só para quem está conectado no fim do dia** (*escolha do assistente*: quem caiu não pune o time). Concluir dá um toast "✅ Tarefa individual concluída".
- **Pontos para o ranking** (*escolha do assistente*: são tarefas individuais e o jogo termina com o ranking de pessoas): cada tarefa individual concluída também dá **+5 ⭐** à própria pessoa (`PTS_TASK_DONE`).
- Prêmio provisório: "Entrega Tudo Sozinho(a)" (mais tarefas individuais concluídas na sprint, estatística `tasksDone`).

### 4.6 Sprint e dias
- `DAYS` deixa de ser fixo: vem da regra "dailies na sprint". O nome do dia segue a semana (Seg a Sex) e recomeça depois de sexta ("Dia 6 · Seg").
- `DAY_REAL_MS` deixa de ser fixo: vem da regra "duração do dia". O planejamento das convocações e do alinhamento, que usa minutos do jogo, não muda.

### 4.7 Tela: barra de inventário e canto superior direito
```
 canto superior direito:  📅 Dia 1 · Seg  🕘 09:43   💪 Moral ▮▮▮▯ 50   📦 Entregas 0
                          (ranking logo abaixo, como hoje)

 ┌──────────────────────── barra inferior ─────────────────────────┐
 │ [📊 3] [📄][💎][⚠️] [📝 2] [🔎 1] [⭐ 45]   🪙 ▮▮▮▮▮▯ 80/100      │
 └──────────────────────────────────────────────────────────────────┘
 acima da barra, à esquerda: ✅/⬜ suas tarefas individuais de hoje
```
- A barra é uma fileira de "espaços" quadrados, como um inventário: dashboards, os 3 espaços da mochila (mostrando cada arquivo), post-its, dicas, pontos, e a barra de tokens à direita. Passar o mouse mostra a explicação de cada ícone (como hoje).
- O processo do dia do Pântano ("Atualizar a planilha oficial: 0/5 no quadro") vai para o canto superior direito, junto do dia e da Moral.
- A barra não cobre o aviso de interação ("E: …") nem o chat.

### 4.9 Palestra do Diretor (decisão do usuário: só Moral e pontos individuais)
- Não é tarefa em grupo. Pontos como hoje (+10 ⭐ a tempo, +5 ⭐ o primeiro, −5 ⭐ atrasado, ⭐ por E na palestra).
- Moral nova (*proposta aceita*): no fim da chamada, se todos os chamados conectados chegaram a tempo **+3 Moral**; senão **−2 Moral por atrasado** (`MORAL_LECTURE_ON_TIME`, `MORAL_LECTURE_LATE`).

### 4.8 Data lake em obras
- A zona `design` passa a se chamar **"Data lake em obras (até o final do ano fica pronto)"**. A placa continua; o texto da placa ganha uma piada no mesmo tom (*proposta*: "🚧 Data lake em obras. Previsão: até o final do ano. Qual ano? Não perguntaram.").

## 5. Constantes

| Nome | Valor |
|---|---|
| `GROUP_AREAS` (padrão: todas) | plantacao, mina, lab, pantano, reuniao |
| `INDIVIDUAL_TASKS_DEFAULT` / faixa | 2 / 0–3 |
| `SPRINT_DAYS_DEFAULT` / faixa | 5 / 1–10 |
| `DAY_MINUTES_DEFAULT` / faixa | 10 / 3–20 |
| `DAILY_MS` | 30000 (Daily da manhã) |
| `MORAL_TASK_DONE` | +3 |
| `MORAL_TASK_FAILED` | −2 |
| `PTS_TASK_DONE` | +5 ⭐ |
| `MORAL_LECTURE_ON_TIME` / `MORAL_LECTURE_LATE` | +3 / −2 por atrasado |
| quantidades | dashboards 1–3, Mina 1–2, app 1 |

## 6. O que fica com quem constrói
- Visual exato da barra inferior e do canto superior direito.
- Posições dos assentos na Sala de Reunião (até 5 pessoas sem sobrepor).
- Texto final da tela "Como funciona" e da placa (escrevemos juntos no fim, como sempre).
