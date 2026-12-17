# Mina de Dados: design

Complementa [2026-12-17-vale-dos-dados-design.md](2026-12-17-vale-dos-dados-design.md) e [2026-12-17-pontos-tokens-convocacao-design.md](2026-12-17-pontos-tokens-convocacao-design.md).

## 1. Intenção

Segunda zona do Vale dos Dados. A Mina cria uma **cadeia de produção** que imita o trabalho real do time: alguém extrai dados, alguém limpa e alguém transforma em dashboard. A satira principal está no minijogo de limpeza, com os defeitos clássicos de dados sujos.

O objetivo é dar papéis diferentes ao time durante a sessão de descompressão, sem tornar a Plantação dependente da Mina.

## 2. Metas, não-metas e anti-metas

**Metas**
- Abrir a zona "Mina de Dados" no mapa, com blocos para minerar e uma Estação de Limpeza.
- Fazer os dados limpos acelerarem a Plantação e darem pontos.
- Adicionar missões e prêmios que valorizem a cadeia.

**Não-metas (ficam para depois)**
- Eventos especiais na mina ("a API caiu", "desmoronamento de planilhas").
- Inimigos, combate ou quebra-cabeças longos.
- Abrir outras zonas.

**Anti-metas (se acontecer, falhou)**
- A Plantação ficar inútil sem a Mina. Sem dados limpos ela funciona exatamente como hoje.
- O minijogo de limpeza ficar longo ou difícil a ponto de travar a pessoa fora do jogo. Ele dura no máximo 5 s.
- Piadas que miram pessoas. Os defeitos e nomes de arquivo satirizam situações e sistemas, nunca colegas.

## 3. Abordagens consideradas

| Abordagem | Troca | Decisão |
|---|---|---|
| **Cadeia: Mina abastece a Plantação** | O time se divide em papéis; quem só planta sente falta dos dados limpos, mas não fica parado | **Escolhida pelo usuário** |
| Zona independente com missões próprias | Mais simples; cada zona funciona sozinha, mas não cria interdependência | Descartada |
| Mina com "monstros" (bugs de CSV andando) | Exige combate e IA de inimigos; destoa do clima tranquilo | Descartada |
| Quebra-cabeça solo (juntar colunas) | Isola cada pessoa na própria tela | Descartada |

## 4. Como funciona

### 4.1 Mapa
- A zona `mina` (tiles 1–12 × 1–6) passa a `open: true`. A placa "Em obras" e o texto somem.
- **Uma entrada só, a "boca da mina"**: hoje a coluna 13 (linhas 1 a 6) não tem parede, e dá para entrar pela lateral inteira vindo do Escritório Central. Entra uma parede na coluna 13, linhas 1 a 5, deixando aberta só a linha 6. A boca fica na coluna 13, linha 6, ligando a Mina ao corredor entre o Escritório e a Plantação. *(Escolha do assistente: assim a Estação fica num lugar óbvio, logo depois da boca.)*
- **12 blocos de dados brutos** em posições fixas dentro da zona, definidos em `shared/map.ts`, como os canteiros.
- **Estação de Limpeza**: uma mesa com computador perto da entrada, dentro da zona, com o texto "Estação de Limpeza" em cima.
- Arte gerada por código, no mesmo estilo do resto (rocha escura com "planilhas" incrustadas).

### 4.2 Minerar
- Perto de um bloco, **segurar E por 1 s** (o mesmo `HOLD_ACTION_MS` do canteiro) quebra o bloco. Custa **5 tokens**, como qualquer ação.
- O bloco solta **1 arquivo bruto** 📄, com nome sorteado de `content/files.json` (ex.: `vendas_2023_FINAL_v3.csv`, `relatorio_escaneado.pdf`) e um **defeito escondido** sorteado de `content/defects.json`.
- Minerar dá **+1 ⭐**.
- O bloco quebrado reaparece depois de **60 s de tempo ativo**.
- **Mochila**: cada pessoa carrega no máximo **3 arquivos de dados** (brutos, limpos ou duvidosos, somados). Com a mochila cheia, o bloco não quebra e aparece o aviso "🎒 Mochila cheia: limpe ou use seus dados". Os dashboards colhidos não contam nesse limite.

### 4.3 Limpar (minijogo)
- Perto da Estação, com algum arquivo bruto ou duvidoso na mochila, **apertar E** abre o minijogo para o primeiro arquivo da fila (brutos antes dos duvidosos). Custa **5 tokens**.
- O servidor escolhe o caso e manda para aquele jogador:
  - nome do arquivo e uma **tabelinha de exemplo** (3 a 4 linhas) que mostra o defeito;
  - **3 opções**: o defeito certo e 2 outros sorteados, em ordem aleatória.
- O jogador tem **5 s** para clicar ou apertar 1, 2 ou 3.
  - **Acertou**: o arquivo vira 💎 **dados limpos**, **+5 ⭐**.
  - **Errou ou o tempo acabou**: vira ⚠️ **dados duvidosos**. Pode ser levado de novo à Estação.
- A estação atende **uma pessoa por vez**. Se estiver ocupada: "🧹 Estação ocupada: alguém está limpando".
- Durante o minijogo a pessoa fica parada (não anda, não gasta nem recarrega por andar).
- O servidor é a fonte da verdade: a resposta certa nunca vai para o cliente antes de ele responder.

### 4.4 Defeitos (conteúdo, `content/defects.json`)
Cada defeito tem `id`, `label` (o texto da opção) e um `sample` (cabeçalho e linhas da tabelinha). Lista inicial, para reescrever com o usuário:
1. Encoding quebrado (`JoÃ£o`, `SÃ£o Paulo`)
2. Datas em 3 formatos (`03/04/2023`, `2023-04-03`, `abr/23`)
3. Coluna mesclada (`Nome + CPF + Telefone` numa célula só)
4. Linhas duplicadas
5. Nulos de mil jeitos (`N/A`, `-`, `0`, `null`, vazio)
6. Separador errado (tudo numa coluna só, com `;`)
7. Número como texto (`R$ 1.200,00` com espaço e ponto)
8. Cabeçalho na linha 7 (6 linhas de "logo da empresa" antes da tabela)

### 4.5 Usar na Plantação
- Com dados limpos ou duvidosos na mochila, regar um canteiro `growing` **sem marca** passa a ser **"Regar com dados limpos"** (ou "com dados duvidosos"). Consome 1 arquivo (limpos têm prioridade) e marca o canteiro (`boost: 'clean' | 'dubious'`).
- **Canteiro já marcado não é remarcado**: regar de novo é rega comum e não gasta arquivo. Assim, dados duvidosos nunca estragam um canteiro limpo, e o +5 ⭐ dos duvidosos sai uma vez só por canteiro. *(Escolha do assistente.)*
- O uso é automático: quem tem dados na mochila e rega um canteiro sem marca usa os dados. Regar o canteiro de um colega com dados duvidosos "estraga" o dashboard dele, e isso faz parte da piada. *(Escolha do assistente: um botão para escolher deixaria a ação mais lenta.)*
- Um canteiro marcado cresce **2× mais rápido** enquanto molhado, até a colheita.
- **Colheita de canteiro com dados limpos**: **+5 ⭐** extra e conta para a missão "Dashboard da Diretoria".
- **Dados duvidosos**: quem rega com eles ganha **+5 ⭐ na hora** (a tentação). Na colheita, o dashboard recebe o nome "📉 Dashboard com número errado", não dá o bônus de dados limpos e a **Moral do time cai 3**.
- Sem dados na mochila, regar funciona exatamente como hoje.
- Plantar não consome dados. *(Escolha do assistente: assim a ordem é "plantar → regar com dados", que mostra o efeito.)*

### 4.6 Missões novas (`content/missions.json`)
- `type: 'clean'`: "Entregar N dados limpos" (cada limpeza certa soma 1). Ex.: "Base pra ontem".
- `type: 'clean-harvest'`: "Dashboard da Diretoria" (colher N dashboards feitos com dados limpos). Aparece a partir do dia 2.
- Ambas seguem as regras atuais de prazo e alvo por número de jogadores (`perPlayer`). Na **"mudancinha"**, as duas se comportam como a colheita: o alvo sobe 2 e o progresso não zera.
- **Distribuição no quadro** *(escolha do assistente)*: o quadro passa a ter **3 missões por dia**: 1 de colheita, 1 de reunião e 1 da Mina. A da Mina é `clean` no dia 1 e, a partir do dia 2, sorteada entre `clean` e `clean-harvest`. A segunda missão de colheita que hoje entra a partir do dia 3 sai, para o quadro não passar de 3. A validação do conteúdo passa a exigir pelo menos uma missão `clean` disponível no dia 1.

### 4.7 Prêmios novos (`content/awards.json`)
- "Minerador(a) de CSV" (`blocksMined`)
- "Faxineiro(a) de Dados" (`cleansOk`)
- "Confiou nos Dados Duvidosos" (`dubiousUsed`)

### 4.8 Interação com o que já existe
- **Minijogo cancelado** (convocação, desconexão, fim do dia, reset): o arquivo volta ao estado de antes (bruto continua bruto, duvidoso continua duvidoso), os **5 tokens são devolvidos** e a estação fica livre. *(Escolha do assistente: a convocação é de propósito e frequente, então não pode punir quem estava limpando.)*
- **Desconectar**: a mochila fica guardada.
- **Fim do dia**: mochila e blocos continuam; minijogo aberto é cancelado.
- **Reset para o lobby**: blocos voltam ao estado inicial e as mochilas esvaziam.
- **Pausa**: o relógio do minijogo e o renascimento dos blocos param.
- **Tokens travados**: não minera nem limpa (como qualquer ação).

## 5. Interface
- **HUD**: a linha da mochila mostra `🎒 📄 1 · 💎 1 · ⚠️ 0 (2/3)` e `📊 N dashboards`.
- **Prompt**: "Segure E: Minerar", "E: Limpar `arquivo.csv`", "Segure E: Regar com dados limpos 💎".
- **Minijogo**: painel central com nome do arquivo, tabela, 3 botões numerados e barra de tempo de 5 s. Ao responder, mostra "✅ Era: Encoding quebrado" ou "❌ Era: Datas em 3 formatos" por 1,5 s.
- **Canteiro com dados**: um brilho azul (limpos) ou amarelo (duvidosos) no sprite.
- **Lobby**: uma linha nova no "como jogar" explicando a cadeia.

## 6. Constantes (em `shared/constants.ts`)
| Nome | Valor |
|---|---|
| `MINE_BLOCKS` | 12 |
| `BLOCK_RESPAWN_MS` | 60 000 |
| `BAG_DATA_MAX` | 3 |
| `CLEAN_TIME_MS` | 5 000 |
| `CLEAN_RESULT_MS` | 1 500 |
| `PTS_MINE` | 1 |
| `PTS_CLEAN_OK` | 5 |
| `PTS_BOOST_HARVEST` | 5 |
| `BOOST_GROWTH_MULT` | 2 |
| `MORAL_DUBIOUS_HARVEST` | -3 |
| `TOKEN_ACTION_COST` (já existe) | 5 para minerar e para limpar |

## 7. Decisões técnicas (escolhas do assistente)
- Novo módulo puro `server/mine.ts` (blocos, minerar, minijogo de limpeza), ticado por `Game.tick` como os outros.
- `Item.kind` passa a `'dashboard' | 'raw' | 'clean' | 'dubious'`. Itens de dados guardam o `defectId` só no servidor (o snapshot não expõe o defeito).
- O minijogo usa um evento novo `cleanAnswer(choice: number)` do cliente e um evento `cleanCase` do servidor só para o jogador; o resultado volta por `cleanResult`.
- `Plot` ganha `boost: 'clean' | 'dubious' | null`.
- Conteúdo novo validado por `loadContent` (`defects.json` com pelo menos 3 defeitos e `sample` com cabeçalho e linhas; `files.json` com nomes).
- O cliente desenha a Mina e a Estação em `WorldScene`; o minijogo é DOM em `client/ui/clean.ts`.

## 8. O que fica para quem constrói
- Desligar os emojis das teclas 1 a 5 (hoje em `client/ui/chat.ts`) enquanto o minijogo está aberto.
- Como o estado dos blocos e da estação entra no snapshot, e o formato do `cleanCase`.
- Posições exatas dos 12 blocos e da Estação dentro da zona, desde que alcançáveis e sem bloquear a passagem.
- Visual dos blocos, da estação e do brilho dos canteiros.
- Textos provisórios de defeitos, nomes de arquivo, missões e prêmios (reescritos com o usuário no fim).
