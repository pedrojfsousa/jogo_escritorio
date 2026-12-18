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
- **1 alinhamento por dia** (*proposta aprovada*), além das 1 ou 2 palestras de sempre. As palestras são planejadas como hoje; depois o alinhamento é sorteado dentro da janela (`SUMMON_WINDOW_MIN`) entre os minutos que ficam a pelo menos `ALIGN_GAP_MIN` (60 min) de qualquer palestra do dia (*escolha do assistente*: com palestras a ≥ 120 min uma da outra, sempre sobra pelo menos um minuto válido). O plano do dia passa a ter entradas com tipo: `{ minute, kind: 'lecture' | 'alignment' }`, em ordem.
- Chama **todos os conectados** (nunca sorteio).
- Banner: "🔔 Reunião de Alinhamento! Todo mundo na sala" com uma fala de chamada sorteada (ex.: "Entra nesse link!", "Tem 5 minutinhos?"). Textos em `content/events.json` como um novo bloco, ou arquivo próprio (escolha de quem constrói), provisórios.
- Fase de chamada igual à da palestra (inclusive as estatísticas `summonsFirst`/`summonsLate`, que medem chegar à sala, *escolha do assistente*): `SUMMON_CALL_MS` (15 s) para chegar, andar de graça mesmo sem tokens, +⭐ por chegar e bônus para o primeiro, punição de atraso (`PTS_SUMMON_LATE`) para quem não chega.
- O que estiver em andamento é interrompido como já acontece na convocação: limpeza e entrevista fecham e devolvem os tokens.

### 4.2 Na sala: alinhar as peças
- Quando a chamada termina, todos ficam sentados (como na palestra) e abre o painel "🤝 Reunião de Alinhamento" para quem foi chamado.
- **Quem conta:** só quem **chegou a tempo**, guardado numa lista própria (`onTimeIds`), porque `arrivedIds` também recebe os atrasados quando a chamada acaba e está conectado. Atrasados ficam sentados assistindo, sem peça (*proposta aprovada*: ninguém trava o time por estar ausente). Quem cai no meio sai da conta na hora.
- Cada pessoa que conta tem uma **peça** numa coluna, com cor e nome; todos veem todas as peças.
  - A peça tem altura `y` de 0 (chão) a 1 (topo). Começa em 0,2.
  - Cai sozinha a `ALIGN_FALL_PER_S` e cada toque em E dá um impulso para cima de `ALIGN_TAP_LIFT` (limitado a 1). Limite de toques por segundo igual ao da palestra (`LECTURE_MAX_TAPS_PER_S`).
  - Cada coluna tem uma **faixa-alvo** com centro sorteado entre 0,3 e 0,85, **diferente para cada pessoa**, e meia-largura `ALIGN_MARGIN`.
- **Barra de alinhamento:** enquanto **todas** as peças que contam estão dentro das suas faixas, a barra enche; se alguma sai, a barra **para** (não esvazia). Cheia ao somar `ALIGN_HOLD_MS` (4 s): alinhado.
- **Tempo:** `ALIGN_TIME_MS` (30 s). Apertar E aqui **não gasta tokens** (*escolha do assistente*: a peça precisa de toques contínuos; com custo, as pessoas travariam no meio. Difere da palestra, em que o toque custa 1 token).
- **Desenho abstrato:** cada peça é um pedaço de uma figura (formas e cores geométricas). Quando o time alinha, as peças se encaixam na figura completa por uns segundos, com a frase "Ficou alinhado que vamos marcar outra reunião". O desenho é visual (cliente), sorteado entre alguns modelos; detalhes ficam para quem constrói.
- Ninguém conta (todos atrasados ou caídos): o evento termina na hora como não alinhado, sem punição extra.
- **Depois de alinhar** (*escolha do assistente*): o evento fica numa fase curta `aligned` de `ALIGN_SHOW_MS` (3 s), todos ainda sentados, para o desenho se formar na tela; depois todos são liberados. **Tempo acabado:** o evento termina na hora com o banner.

### 4.3 Resultado (*proposta aprovada*)
- **Alinhou:** cada pessoa que contava ganha `PTS_ALIGN` (10 ⭐); o time ganha `MORAL_ALIGN` (+8) e **+1 entrega** (*escolha do assistente*: substitui a entrega que a missão de reunião dava). Banner "🤝 Alinhados!" + frase.
- **Tempo acabou:** `MORAL_ALIGN_FAIL` (−5). Banner "Reunião terminou sem alinhamento. Nova reunião marcada".
- Estatística nova `alignments` (alinhamentos vencidos por pessoa) para um prêmio provisório "Alinhador(a) Oficial".

### 4.4 Quadro de missões
- As missões do tipo `meeting` ("Reunião de Alinhamento" e "Kickoff do projeto que já começou") **saem do quadro** (*proposta aprovada*). O quadro passa a ter **2 missões**: 1 de Plantação e 1 da Mina (*escolha do assistente*: duas missões de Plantação andariam juntas, porque cada colheita conta para todas as missões de colheita ativas). O alinhamento faz o papel da terceira, como evento.
- O código da reunião de segurar E (`setMeetingHold`, `meetingStatus`, prompt "Segure E: Reunião", contador no HUD) sai junto, se nada mais o usar. O tipo `meeting` deixa de ser aceito em `missions.json`.

### 4.5 Tutorial e ajuda
- O cartão `reuniao` passa a explicar o alinhamento (E sobe a peça, todas na faixa enchem a barra) e aparece quando a pessoa é chamada para um alinhamento pela primeira vez. O cartão `convocacao` (palestra do Diretor) passa a aparecer só quando o evento é uma palestra.
- Linha "Como fazer" da missão de reunião sai junto com a missão.

## 5. Constantes (valores iniciais, ajustáveis no teste)

| Nome | Valor |
|---|---|
| `ALIGN_TIME_MS` | 30000 |
| `ALIGN_SHOW_MS` | 3000 (desenho formado, todos sentados) |
| `ALIGN_GAP_MIN` | 60 (minutos de distância de uma palestra) |
| `ALIGN_HOLD_MS` | 4000 |
| `ALIGN_MARGIN` | 0,08 (meia-largura da faixa) |
| `ALIGN_FALL_PER_S` | 0,35 |
| `ALIGN_TAP_LIFT` | 0,07 |
| `PTS_ALIGN` | 10 |
| `MORAL_ALIGN` | 8 |
| `MORAL_ALIGN_FAIL` | −5 |

## 6. Decisões técnicas (escolhas do assistente)
- **O servidor é a autoridade:** simula as alturas no `tick`, recebe toques (`alignTap`) e decide o alinhamento. As alturas, as faixas e a barra vão no snapshot dentro de `summon` (nada aqui é segredo). O cliente suaviza a animação entre snapshots e pode prever a própria peça para o toque parecer instantâneo.
- `SummonPublic` ganha `kind: 'lecture' | 'alignment'`, as fases `'align'` e `'aligned'`, e um bloco `align: { pieces: { playerId, y, center }[]; heldMs; remainingMs; done: boolean }`.
- Pausa do host congela tudo (o `tick` já não anda).
- Reingresso no meio do alinhamento: senta e assiste, sem peça (a peça de quem caiu já saiu da conta).

## 7. O que fica para quem constrói
- Desenho exato do painel e dos modelos de figura abstrata, cores e animação de encaixe.
- Ajuste fino de queda, impulso e margem depois de jogar (os valores acima são ponto de partida).
- Textos de chamada e frases finais (provisórios; finais com o usuário).
