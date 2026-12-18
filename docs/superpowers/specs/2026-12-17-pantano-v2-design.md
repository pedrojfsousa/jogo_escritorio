# Pântano dos Processos v2: design

Revisa [2026-12-17-pantano-dos-processos-design.md](2026-12-17-pantano-dos-processos-design.md). O que não é citado aqui continua como lá.

## 1. Intenção

O usuário jogou o Pântano e achou que não ficou bom: selecionar post-its exige cliques demais, os processos têm pouca cara de sátira e o quadro pode ser montado por uma pessoa só. A v2 torna o levantamento **coletivo de verdade**: cada entrevista é um minijogo curto, e quem vence ganha uma **dica de ordem** que só ela vê. O time precisa conversar ("eu sei que X vem antes de Y!") para montar o fluxo.

Exemplo do usuário: Ana entrevista, colhe post-its e passa para o Carlos; Carlos entrevista e recebe 1 dica; chama outra pessoa para entrevistar e receber mais 1 dica… quanto mais entrevistas, mais dicas.

## 2. Metas, não-metas e anti-metas

**Metas**
- Arrastar e soltar no Quadro (mão → espaço, espaço → espaço, espaço → mão, mão → lixeira).
- Entrevista = minijogo de cobrinha de ~20 s com balões de frases satíricas.
- Dicas de ordem pessoais, uma por entrevista vencida, no máximo **2 por pessoa por dia** (decisão do usuário): ninguém monta o fluxo sozinho.
- 8 processos bem satíricos; 5 sorteados por sessão (um por dia, sem repetir).
- Tutorial do Pântano atualizado.

**Não-metas**
- Tetris e Pac-Man (só a cobrinha nesta versão).
- Mudar a Reunião de Alinhamento (projeto seguinte, separado).
- Passar dicas pelo jogo (quem sabe, conta: é a graça).

**Anti-metas**
- Uma pessoa montar o fluxo inteiro sozinha sem precisar de ninguém.
- O minijogo ficar difícil a ponto de frustrar (é para rir, não para treinar reflexo).
- Personagens ou frases que imitem colegas reais.

## 3. Abordagens

| Abordagem | Troca | Decisão |
|---|---|---|
| **Dicas pessoais (só quem entrevistou vê)** | Obriga o time a conversar; mais coletivo | **Escolhida pelo usuário** |
| Dicas no Quadro para todos | Mais simples; uma pessoa monta sozinha | Descartada |
| Minijogo de cobrinha | Entendido em segundos, uma mão só | **Escolhida** (proposta do assistente, aprovada) |
| Tetris ou Pac-Man | Mais aprendizado; mais tempo para fazer | Descartados nesta versão |

## 4. Como funciona

### 4.1 Entrevistar (minijogo)
- E perto de um personagem: custa **5 tokens** e abre o minijogo **"Entrevista"** (painel central). A pessoa não anda enquanto joga (como na Estação de Limpeza).
- **Cobrinha** num grid de 16 × 10, ~20 s (`INTERVIEW_TIME_MS`). Setas/WASD mudam a direção. A cobrinha começa com 3 segmentos e anda sozinha (velocidade fixa, tranquila).
- No campo há sempre **1 balão 💡 útil** e **2 balões de enrolação** com frases satíricas (de `content/interview.json`). Comer um balão faz nascer outro do mesmo tipo em outro lugar.
  - 💡 útil: +1 no placar e a cobrinha cresce.
  - Enrolação: a frase aparece grande por 1 s ("Tem uma planilha que agrupa as outras 100 planilhas…") e o placar perde 1 (mínimo 0).
  - Bater na parede ou em si mesma não mata: a cobrinha atravessa as bordas e encolher não existe (*escolha do assistente, pela anti-meta da frustração*). Bater em si mesma só tira 1 do placar.
- **Vence** quem chega a **3 💡** (`INTERVIEW_GOAL`) antes de o tempo acabar; ao vencer, o jogo termina na hora. Tempo acabado sem a meta: "Entrevista inconclusiva: 'a regra é não ter regra'".
- Vitória: **+1 ⭐**, 1 post-it do personagem (se ele ainda tiver) e **1 dica de ordem** nova para quem jogou. Derrota: nada (os tokens já foram gastos).
- Interrompido (convocação, queda, fim do dia, reset): o minijogo fecha e os 5 tokens voltam, como na limpeza.

### 4.2 Dicas de ordem
- Cada processo tem um conjunto de dicas: as **4 relações entre etapas vizinhas** ("📌 'A' vem antes de 'B'") e **1 por etapa falsa** ("👻 Ninguém aqui faz 'X' de verdade"). Total: 6.
- **Limite de 2 dicas por pessoa por dia** (`HINTS_PER_PLAYER`, decisão do usuário). Com 6 dicas, o time precisa juntar as de 3 pessoas para ter o quadro completo.
- Cada vitória dá uma dica **que aquela pessoa ainda não tem**, sorteada, dando preferência às que **ninguém do time recebeu ainda** (*escolha do assistente: espalha as dicas*). Quem já tem 2 dicas ainda ganha ⭐ e post-it ao vencer, mas a dica vira só uma fala ("Isso você já sabe. Sempre foi assim.").
- As dicas são **da pessoa**: aparecem no painel do Quadro, na lista "🔎 Minhas dicas", e no HUD como contagem ("🔎 2 dicas"). Não podem ser passadas; dia novo zera.
- Personagem sem post-its continua dando dica (ele ainda tem o que contar).
- **Quando a entrevista é de graça** (*escolha do assistente*): se o fluxo do dia já foi validado, ou se o personagem não tem post-it e a pessoa já tem 2 dicas, E mostra só a fala do personagem, sem cobrinha e sem gastar tokens (como na v1).

### 4.3 Quadro com arrastar e soltar
- Arrastar um post-it **da mão para um espaço vazio** = colocar. Para um espaço ocupado = colocar e devolver o que estava lá para a mão de **quem o colocou**; se essa pessoa estiver desconectada, vai para quem está arrastando (*escolha do assistente: mesma regra do ↩ da v1, e cada post-it continua rendendo pontos para quem o colocou*).
- Arrastar **de um espaço para outro** = trocar. **De um espaço para a área da mão** = devolver (vai para quem colocou, como hoje).
- Arrastar **da mão para a lixeira** = descartar.
- Regras de dono, distância, espera de validação e recompensa continuam iguais à v1.
- Funciona com mouse; com toque é desejável, não obrigatório.

### 4.4 Processos
- `content/processes.json` passa a ter **8 processos** com tom satírico; cada sessão sorteia um por dia sem repetir (lógica atual), então vê 5 dos 8.
- Textos provisórios escritos pelo assistente; finais com o usuário.

### 4.5 Frases da entrevista
- `content/interview.json`: lista de frases de enrolação (pelo menos 8), começando pelas do usuário: "Qual a sua dor?", "Sempre faço assim e dá certo", "A regra é não ter regra", "Eu preencho aqui, ali, volta aqui, coloco o arquivo ali, gero a tabela…", "Tem uma planilha que agrupa as outras 100 planilhas…".

### 4.6 Tutorial
- O cartão `pantano` passa a mostrar: E no personagem → cobrinha comendo 💡 → 🔎 dica → arrastar post-it para o Quadro. Texto: entreviste para ganhar post-its e dicas; cada um vê só as próprias dicas, então conversem.

## 5. Constantes

| Nome | Valor |
|---|---|
| `INTERVIEW_TIME_MS` | 20000 |
| `INTERVIEW_GOAL` | 3 |
| `INTERVIEW_GRID` | 16 × 10 |
| `INTERVIEW_TICK_MS` | 180 (passo da cobrinha) |
| `INTERVIEW_MIN_MS` | 2000 (vitória mais rápida aceita pelo servidor) |
| `HINTS_PER_PLAYER` | 2 (dicas por pessoa por dia) |

`TOKENS_INTERVIEW` (5) e `PTS_INTERVIEW` (1) continuam.

## 6. Decisões técnicas (escolhas do assistente)
- **O minijogo roda no cliente**; o servidor abre uma sessão de entrevista (`interviewing: { playerId, npcId, elapsedMs }`), cobra os tokens e aceita um resultado `interviewResult(won)` só de quem está entrevistando, entre `INTERVIEW_MIN_MS` e `INTERVIEW_TIME_MS` + 2 s de folga; depois disso, encerra como derrota. Não há defesa contra trapaça no cliente: é um jogo entre colegas.
- Várias pessoas podem entrevistar ao mesmo tempo (inclusive o mesmo personagem); a sessão é por jogador.
- Dicas ficam no servidor por jogador e vão no snapshot só como `hints: string[]` daquele jogador (outros clientes não exibem). O conteúdo de uma dica é parte da resposta, mas entre colegas isso é aceitável; a ordem completa e quais etapas são falsas continuam só no servidor.
- Arrastar e soltar com Pointer Events (não a API de drag do HTML5), para funcionar igual em mouse e toque.

## 7. O que fica para quem constrói
- Desenho do minijogo (cores, balões, fonte), velocidade fina e posicionamento dos balões.
- Textos das dicas e falas exatas.
