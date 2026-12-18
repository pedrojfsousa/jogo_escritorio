# Reunião de Alinhamento: design

Data: 2026-12-18 · Branch: `reuniao-alinhamento`

## 1. Intenção

Hoje a "Reunião de Alinhamento" é uma missão do quadro em que 3 pessoas ficam paradas na Sala de Reunião segurando E por 5 s. É a mecânica mais sem graça do jogo. O usuário quer um **evento surpresa em grupo**: chamado a qualquer momento, todo mundo para o que está fazendo, vai até a Sala de Reunião e lá o time **alinha as peças**. Cada pessoa controla uma peça apertando E para mantê-la na altura certa (com margem). Com todas alinhadas, forma-se um desenho abstrato. É um momento de caos coordenado, ao vivo, no dia de descompressão.

## 2. Metas, não-metas e anti-metas

**Metas**
- Evento surpresa que chama todos os conectados para a Sala de Reunião (decisão do usuário).
- Minijogo em grupo: cada pessoa mantém a sua peça dentro de uma faixa-alvo com toques em E; todas dentro ao mesmo tempo enchem a barra de alinhamento.
- Desenho abstrato que se forma quando o time alinha.

**Não-metas**
- A palestra do Diretor (convocação surpresa atual) **não muda** (decisão do usuário).
- Nada de controle horizontal: a peça só sobe e desce.

**Anti-metas**
- Uma pessoa ausente ou caída travar o time para sempre.
- Dois eventos (palestra e alinhamento) ao mesmo tempo.
- Ficar sem tokens no meio do alinhamento e não conseguir jogar.

## 3. Abordagens

| Abordagem | Troca | Decisão |
|---|---|---|
| **Reaproveitar a convocação: dois tipos, `lecture` e `alignment`** | A chamada, a contagem de quem chegou, a punição de atraso, o assento e o reingresso já existem e são testados; só a fase dentro da sala muda | **Escolhida** (o assistente propôs, o usuário aprovou) |
| Sistema separado para o alinhamento | Duplica chamada, chegada e atraso; risco de dois eventos ao mesmo tempo | Descartada |

## 4. Como funciona

### 4.1 A chamada
- **1 alinhamento por dia** (*proposta aprovada*), num minuto sorteado dentro da janela atual das convocações (`SUMMON_WINDOW_MIN`), a pelo menos `SUMMON_MIN_GAP_MIN` (120 min) de qualquer palestra do mesmo dia. O plano do dia passa a ter entradas com tipo: `{ minute, kind: 'lecture' | 'alignment' }`, em ordem.
- Chama **todos os conectados** (nunca sorteio).
- Banner: "🔔 Reunião de Alinhamento!" com uma fala de chamada sorteada (ex.: "Entra nesse link!", "Tem 5 minutinhos?"). Textos em `content/events.json` como um novo bloco, ou arquivo próprio (escolha de quem constrói), provisórios.
- Fase de chamada igual à da palestra: `SUMMON_CALL_MS` (15 s) para chegar, andar de graça mesmo sem tokens, +⭐ por chegar e bônus para o primeiro, punição de atraso (`PTS_SUMMON_LATE`) para quem não chega.
- O que estiver em andamento é interrompido como já acontece na convocação: limpeza e entrevista fecham e devolvem os tokens.

### 4.2 Na sala: alinhar as peças
- Quando a chamada termina, todos ficam sentados (como na palestra) e abre o painel "🤝 Reunião de Alinhamento" para quem foi chamado.
- **Quem conta:** só quem **chegou a tempo** (`arrivedIds` antes do fim da chamada) e está conectado. Atrasados ficam sentados assistindo, sem peça (*proposta aprovada*: ninguém trava o time por estar ausente). Quem cai no meio sai da conta na hora.
- Cada pessoa que conta tem uma **peça** numa coluna, com cor e nome; todos veem todas as peças.
  - A peça tem altura `y` de 0 (chão) a 1 (topo). Começa em 0,2.
  - Cai sozinha a `ALIGN_FALL_PER_S` e cada toque em E dá um impulso para cima de `ALIGN_TAP_LIFT` (limitado a 1). Limite de toques por segundo igual ao da palestra (`LECTURE_MAX_TAPS_PER_S`).
  - Cada coluna tem uma **faixa-alvo** com centro sorteado entre 0,3 e 0,85, **diferente para cada pessoa**, e meia-largura `ALIGN_MARGIN`.
- **Barra de alinhamento:** enquanto **todas** as peças que contam estão dentro das suas faixas, a barra enche; se alguma sai, a barra **para** (não esvazia). Cheia ao somar `ALIGN_HOLD_MS` (4 s): alinhado.
- **Tempo:** `ALIGN_TIME_MS` (30 s). Apertar E aqui **não gasta tokens** (*escolha do assistente*: a peça precisa de toques contínuos; com custo, as pessoas travariam no meio. Difere da palestra, em que o toque custa 1 token).
- **Desenho abstrato:** cada peça é um pedaço de uma figura (formas e cores geométricas). Quando o time alinha, as peças se encaixam na figura completa por uns segundos, com a frase "Ficou alinhado que vamos marcar outra reunião". O desenho é visual (cliente), sorteado entre alguns modelos; detalhes ficam para quem constrói.
- Ninguém conta (todos atrasados ou caídos): o evento termina na hora como não alinhado, sem punição extra.

### 4.3 Resultado (*proposta aprovada*)
- **Alinhou:** cada pessoa que contava ganha `PTS_ALIGN` (10 ⭐); o time ganha `MORAL_ALIGN` (+8). Banner "🤝 Alinhados!" + frase.
- **Tempo acabou:** `MORAL_ALIGN_FAIL` (−5). Banner "Reunião terminou sem alinhamento. Nova reunião marcada".
- Estatística nova `alignments` (alinhamentos vencidos por pessoa) para um prêmio provisório "Alinhador(a) Oficial".

### 4.4 Quadro de missões
- As missões do tipo `meeting` ("Reunião de Alinhamento" e "Kickoff do projeto que já começou") **saem do quadro** (*proposta aprovada*). O quadro continua com 3 missões: 2 de Plantação (sem repetir modelo) e 1 da Mina.
- O código da reunião de segurar E (`setMeetingHold`, `meetingStatus`, prompt "Segure E: Reunião", contador no HUD) sai junto, se nada mais o usar. O tipo `meeting` deixa de ser aceito em `missions.json`.

### 4.5 Tutorial e ajuda
- O cartão `reuniao` passa a explicar o alinhamento (E sobe a peça, todas na faixa enchem a barra) e aparece quando a pessoa entra na fase de alinhamento pela primeira vez.
- Linha "Como fazer" da missão de reunião sai junto com a missão.

## 5. Constantes (valores iniciais, ajustáveis no teste)

| Nome | Valor |
|---|---|
| `ALIGN_TIME_MS` | 30000 |
| `ALIGN_HOLD_MS` | 4000 |
| `ALIGN_MARGIN` | 0,08 (meia-largura da faixa) |
| `ALIGN_FALL_PER_S` | 0,35 |
| `ALIGN_TAP_LIFT` | 0,07 |
| `PTS_ALIGN` | 10 |
| `MORAL_ALIGN` | 8 |
| `MORAL_ALIGN_FAIL` | −5 |

## 6. Decisões técnicas (escolhas do assistente)
- **O servidor é a autoridade:** simula as alturas no `tick`, recebe toques (`alignTap`) e decide o alinhamento. As alturas, as faixas e a barra vão no snapshot dentro de `summon` (nada aqui é segredo). O cliente suaviza a animação entre snapshots e pode prever a própria peça para o toque parecer instantâneo.
- `SummonPublic` ganha `kind: 'lecture' | 'alignment'`, a fase `'align'`, e um bloco `align: { pieces: { playerId, y, center }[]; heldMs; remainingMs; done: boolean }`.
- Pausa do host congela tudo (o `tick` já não anda).
- Reingresso no meio do alinhamento: senta e assiste, sem peça (a peça de quem caiu já saiu da conta).

## 7. O que fica para quem constrói
- Desenho exato do painel e dos modelos de figura abstrata, cores e animação de encaixe.
- Ajuste fino de queda, impulso e margem depois de jogar (os valores acima são ponto de partida).
- Textos de chamada e frases finais (provisórios; finais com o usuário).
