# Pântano dos Processos: design

Complementa [2026-12-17-vale-dos-dados-design.md](2026-12-17-vale-dos-dados-design.md), [2026-12-17-pontos-tokens-convocacao-design.md](2026-12-17-pontos-tokens-convocacao-design.md) e [2026-12-17-mina-de-dados-design.md](2026-12-17-mina-de-dados-design.md).

## 1. Intenção

Terceira zona do Vale dos Dados. O Pântano satiriza o **levantamento de processo**: cada pessoa descreve o mesmo processo de um jeito diferente, metade das etapas que contam não existe e ninguém segue o que foi documentado. O time entrevista personagens, junta post-its e monta o fluxograma **em grupo** no Quadro do Processo.

O objetivo é criar um momento de todo mundo reunido discutindo na frente do quadro, durante a sessão de descompressão, sem travar quem está ocupado em outra zona.

## 2. Metas, não-metas e anti-metas

**Metas**
- Abrir a zona "Pântano dos Processos", com 4 personagens e o Quadro do Processo.
- Um processo por dia para mapear em grupo, com etapas falsas no meio.
- Recompensa que se conecta ao resto do jogo: pontos, Moral e menos "só uma mudancinha".

**Não-metas (ficam para depois)**
- Personagens que andam, diálogos com escolhas, fluxogramas com desvios (só sequência linear).
- Abrir outras zonas.

**Anti-metas (se acontecer, falhou)**
- Personagens que imitam colegas reais. São cargos genéricos.
- O processo depender de uma pessoa específica: post-its podem ser passados adiante.
- Punir quem não foi ao Pântano. Processo não mapeado some sem penalidade.

## 3. Abordagens consideradas

| Abordagem | Troca | Decisão |
|---|---|---|
| **Levantamento como quebra-cabeça em grupo** | Cria o momento coletivo no quadro; depende de o time se juntar | **Escolhida pelo usuário** |
| Montagem por qualquer pessoa sozinha | Mais simples, mas some a discussão em grupo | Descartada |
| Pântano de burocracia que atola (labirinto lento) | Vira só um labirinto, sem a piada do levantamento | Descartada |
| Quiz de processo em grupo | Repete o formato do minijogo da Mina | Descartada |

Dentro da escolhida, o usuário decidiu: **em grupo, com a opção de passar o post-it**.

## 4. Como funciona

### 4.1 Mapa
- A zona `processos` (tiles 1–12 × 23–28) passa a `open: true`; a placa "Em obras" some.
- **Uma entrada só**, como a Mina. A parede de cima (linha 22) continua separando da Plantação. A posição exata da boca fica com quem constrói (*escolha do assistente: lateral voltada para o Escritório*).
- Dentro: 4 personagens parados (`MAP.npcs`) e o Quadro do Processo (`MAP.processBoard`), com espaço para 5 pessoas em volta.

### 4.2 Processo do dia
- No início de cada dia (`beginDay`) sorteia-se um processo de `content/processes.json` sem repetir na sessão enquanto houver inéditos.
- Cada processo tem **nome**, **5 etapas verdadeiras em ordem** e **2 etapas falsas**.
- Os 7 post-its são distribuídos aleatoriamente entre os 4 personagens (2, 2, 2, 1).
- No fim do dia, post-its nas mãos, nos personagens e no quadro somem. Sem penalidade.

### 4.3 Entrevistar
- Tocar E perto de um personagem (raio de interação normal) que ainda tem post-its: custa **5 tokens**, dá **+1 ⭐** e entrega **1 post-it** dele para a mão da pessoa. Aparece um balão com a fala do personagem e, às vezes, uma fala de brinde ("Na verdade a gente pula essa etapa").
- Personagem sem post-its: só a fala, sem custo e sem ponto.
- O post-it mostra apenas o texto. O jogo não envia ao cliente se ele é falso enquanto ele está na mão ou no quadro; isso só aparece ao descartar ou validar.
- A mão de post-its não tem limite e é separada da mochila de dados.

### 4.4 Passar post-its
- Perto de um colega (raio de interação), apertar **T** passa **todos** os post-its da mão para o colega mais próximo. Toast para os dois.
- Bloqueado durante a limpeza, convocação pendente da própria pessoa e pausa.

### 4.5 O Quadro
- Tocar E perto do quadro abre o painel (sem custo de token). Mostra o nome do processo, 5 espaços, a mão da pessoa, a Lixeira e o botão Validar.
- **Colocar:** a pessoa só coloca post-its da **própria mão**, num espaço vazio. Cada espaço guarda quem colocou.
- **Reorganizar:** qualquer pessoa no quadro pode trocar dois espaços de lugar ou devolver um post-it do quadro para a mão de quem o colocou. Se quem colocou está desconectado, o post-it vai para a mão de quem clicou (que passa a ser o dono).
- **Lixeira:** a pessoa joga um post-it da própria mão. Etapa falsa: **+2 ⭐** e toast "👻 Etapa fantasma descartada!". Etapa verdadeira: volta para um personagem aleatório (alguém precisa entrevistar de novo) e toast "😬 Essa era de verdade, voltou para alguém". (*escolha do assistente: o resultado é revelado na hora, porque os pontos já o revelariam.*)
- **Validar:** só com os 5 espaços cheios. Resultado para todos: "N de 5 certas". Errar não pune; há espera de **5 s** entre validações (do time).
- O painel atualiza ao vivo para todos que estão com ele aberto. Ações no quadro exigem estar perto dele (checado no servidor).

### 4.6 Processo mapeado
- Validação com 5 de 5: cada pessoa ganha **+5 ⭐ por post-it dela no quadro**, o time ganha **+10 de Moral**, a chance de "só uma mudancinha" cai de **25% para 10%** pelo resto do dia, e a daily desse dia usa a manchete fixa *"Processo mapeado com sucesso: ninguém o segue"*.
- Depois de mapeado, o quadro fica travado mostrando o fluxo completo até o fim do dia; personagens não dão mais post-its.

### 4.7 Conteúdo
- `content/processes.json`: pelo menos 5 processos; cada um com `name`, `steps` (exatamente 5, textos únicos) e `fakes` (exatamente 2, diferentes das etapas).
- `content/npcs.json`: exatamente 4 personagens, cada um com `name` (cargo genérico), `lines` (falas ao entregar) e `asides` (falas de brinde, podem ser vazias).
- Validação estrita no `loadContent`, como os outros arquivos.

### 4.8 Prêmios novos (`content/awards.json`)
- "Entrevistador(a) Implacável": mais entrevistas.
- "Caçador(a) de Etapa Fantasma": mais etapas falsas descartadas.
- "Sempre Foi Assim": mais etapas verdadeiras jogadas na lixeira.

### 4.9 Interação com o que já existe
- Convocação, fim do dia e reset do host fecham o painel; os post-its ficam onde estavam (no reset, tudo some).
- Pausa bloqueia entrevistar, passar e mexer no quadro.
- Quem cai continua dono dos post-its no quadro, e os pontos de um processo mapeado vão para quem colocou, mesmo desconectado.
- A mão de quem cai é guardada por **30 s** (`POSTIT_HOLD_OFFLINE_MS`): reconectando nesse prazo, recupera tudo. Depois disso, os post-its da mão voltam para personagens aleatórios, para o processo não depender de quem saiu. (*escolha do assistente, pela anti-meta "não depender de uma pessoa".*) O prazo só corre com o jogo em andamento (não corre em pausa).
- Durante a limpeza da Mina, a pessoa não entrevista nem mexe no quadro.

## 5. Interface
- **Painel do Quadro** (DOM, como o minijogo da Mina): 5 espaços clicáveis, mão embaixo, Lixeira e Validar; Esc fecha. Teclado não é obrigatório.
- **HUD:** linha `🗂️ <processo>: N/5 no quadro` (ou `✅ mapeado`) e `📝 n post-its`.
- **Mundo:** sprites dos 4 personagens com nome em cima, o quadro, chão de pântano; prompt "E: Entrevistar <cargo>", "E: Abrir o Quadro", "T: Passar post-its para <nome>".
- Lobby: uma linha explicando o Pântano.

## 6. Constantes (em `shared/constants.ts`)
| Nome | Valor |
|---|---|
| `PROCESS_STEPS` | 5 |
| `PROCESS_FAKES` | 2 |
| `TOKENS_INTERVIEW` | 5 |
| `PTS_INTERVIEW` | 1 |
| `PTS_DISCARD_FAKE` | 2 |
| `PTS_PROCESS_PER_POSTIT` | 5 |
| `MORAL_PROCESS_DONE` | 10 |
| `MUDANCINHA_CHANCE_MAPPED` | 0.10 |
| `VALIDATE_COOLDOWN_MS` | 5000 |
| `POSTIT_HOLD_OFFLINE_MS` | 30000 |
| `PROCESS_HEADLINE` | "Processo mapeado com sucesso: ninguém o segue" |

## 7. Decisões técnicas (escolhas do assistente)
- Estado do processo em um módulo puro novo `server/process.ts`, no padrão de `mine.ts`, chamado por `Game`.
- O snapshot leva o quadro público (textos, quem colocou, estado, espera) e a mão de cada jogador (id e texto). O texto de um post-it não é segredo; segredo é só se ele é verdadeiro e em que posição entra, e isso nunca sai do servidor (ids sorteados a cada dia, sem relação com a ordem).
- Etapas identificadas no servidor por id; o cliente só recebe id e texto.
- Ordem certa: espaço *i* contém a etapa verdadeira *i*. Etapa falsa no quadro conta como errada.

## 8. O que fica para quem constrói
- Coordenadas exatas da entrada, dos personagens e do quadro.
- Arte (pixel art em código, como o resto).
- Textos provisórios de processos e personagens; os finais são escritos com o usuário.
