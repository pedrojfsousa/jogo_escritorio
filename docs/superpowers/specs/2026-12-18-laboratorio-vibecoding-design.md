# Laboratório de Vibecoding: design

Data: 2026-12-18 · Branch: `laboratorio-vibecoding`

## 1. Intenção

O Laboratório de Vibecoding é a quarta zona e hoje está fechada no mapa. O usuário quer um desafio **individual** que satirize como as pessoas escrevem prompts. A pessoa **revela as frases** do prompt numa corrida de carrinho (gênero de minigame de bolso: desviar de obstáculos) e depois **monta o prompt perfeito**, descobrindo a ordem certa. As frases são clichês de prompt ("Não ficou bom, faz de novo", "Quero um sistema completo para poder controlar o controle") e a IA responde com frases absurdas ("Você tem razão... devemos seguir por outro caminho").

Por quê: dia de descompressão do time; a sátira é sobre situações e papéis genéricos, nunca sobre pessoas reais.

## 2. Metas, não-metas e anti-metas

**Metas**
- Corrida curta em 3 faixas: desviar de 🐛 bugs e pegar 🎁 caixas surpresa (frase, tokens, pontos, tempo). Decisão do usuário.
- Montagem do prompt com frases arrastáveis e retorno no estilo Wordle (🟩 lugar certo, 🟨 lugar errado, ⬛ intrusa). Decisão do usuário (aprovada).
- A ordem certa **tem lógica** que dá para deduzir. Decisão do usuário.
- Laboratório abre com **3 terminais**. Decisão do usuário.
- **Cada pessoa joga uma vez por dia.** Decisão do usuário.

**Não-metas**
- Nada coletivo: não há troca de frases entre pessoas (isso é o Pântano).
- Nada de Tetris ou jogo da memória (considerados e trocados pela corrida).

**Anti-metas**
- Frases ilegíveis por estarem em movimento: a frase só é lida **depois** de pegar a caixa, parada na lateral.
- A pessoa ficar sem poder terminar o desafio do dia porque não revelou todas as frases.
- Ordem arbitrária que só se descobre na tentativa e erro.

## 3. Abordagens

| Abordagem | Troca | Decisão |
|---|---|---|
| **Corrida "Deploy na Sexta" para revelar + montagem estilo Wordle** | Lê bem as frases (paradas na lateral), é diferente dos outros minigames (cobrinha, defeito, apertar E), combina com "pra ontem" | **Escolhida pelo usuário** |
| Mini-Tetris (cada linha revela uma frase) | Combina com "montar", mas tabuleiro e peças dão mais trabalho e a pressa atrapalha ler | Trocada pela corrida |
| Jogo da memória | Calmo e simples, pouco emocionante | Descartada |
| Ordem arbitrária só pelas cores | Mais simples de escrever, vira tentativa e erro | Descartada pelo usuário |

## 4. Como funciona

### 4.1 Mapa
- O Laboratório (`vibecoding`, hoje `open: false`) abre: passagem na parede da coluna 26, perto da placa (linha 7).
- **3 terminais** dentro do Laboratório. Um terminal ocupado por alguém não abre para outra pessoa ("Terminal ocupado, pegue outro").
- Aproximar de um terminal livre e apertar E abre o desafio do dia da pessoa.

### 4.2 O desafio do dia (uma vez por pessoa por dia)
- Na primeira vez no dia, a pessoa recebe um **pedido** sorteado de `content/prompts.json`, sem repetir pedidos já sorteados para outra pessoa naquele dia enquanto houver outros (*escolha do assistente*).
- **"Uma vez por dia"** (*interpretação do assistente da decisão do usuário*): cada pessoa tem **1 corrida e 1 montagem** por **dia do jogo** (confirmado pelo usuário: vale para cada um dos 5 dias da sessão, não para a sessão inteira). Depois de entregar o app ou a IA desistir, o terminal mostra "Você já vibecodou hoje. Volte amanhã." Se a pessoa sair no meio da montagem (fechar o painel, cair, convocação), o progresso fica guardado e ela retoma em qualquer terminal livre.

### 4.3 Corrida "Deploy na Sexta"
- Custa `LAB_RACE_COST` tokens (10). Painel com tela verde de LCD antigo, pista de 3 faixas, carrinho embaixo; ← → (ou A/D) trocam de faixa.
- Dura `LAB_RACE_MS` (30 s); a pista acelera com o tempo.
- **🐛 Bug:** bater não encerra; aparece "Erro 500!", perde `LAB_BUG_PENALTY_MS` (3 s) e o carrinho pisca 1 s (invencível nesse tempo).
- **🎁 Caixa surpresa:** sorteia o conteúdo ao pegar:
  - 📜 frase do prompt (mais comum, ~55%): revela a próxima frase ainda não revelada, numa ordem embaralhada que mistura as verdadeiras e as intrusas; a frase aparece na lateral, parada, para ler.
  - 🪙 +`LAB_BOX_TOKENS` (15) tokens.
  - ⭐ +`LAB_BOX_POINTS` (3) pontos.
  - ⏱ +`LAB_BOX_TIME_MS` (5 s) de corrida.
  - Quando todas as frases já foram reveladas, caixas de frase viram ⭐.
- **Fim antecipado:** se todas as frases forem reveladas, a corrida termina na hora com bônus de `LAB_ALL_REVEALED_PTS` (5 ⭐).
- **Frases não reveladas** (*escolha do assistente*, para cumprir a anti-meta): cada frase **verdadeira** não revelada entra na montagem como cartão "🔒 ████ (frase corrompida)". Ela vale como a frase certa, só que o texto fica escondido; a pessoa ainda deduz o lugar dela pelas cores. Intrusas não reveladas simplesmente não aparecem. Os cartões corrompidos são iguais entre si; quando um deles recebe 🟩 num envio, **o texto dele é revelado** e ele passa a ser uma frase comum (*escolha do assistente*: evita adivinhação pura sem entregar o lugar de graça).
- A corrida roda no navegador (como a cobrinha); o servidor abre a corrida, cobra os tokens e recebe o resultado (quantas caixas de cada tipo, quantas batidas), limitando os valores ao possível no tempo máximo. Queda, convocação, alinhamento, fim do dia ou reinício no meio da corrida: a corrida é encerrada com o que já tiver sido revelado (*escolha do assistente*: não devolve tokens, porque não dá para correr de novo no dia; o resultado parcial vale).

### 4.4 Montagem do prompt
- Painel "💻 Terminal de Vibecoding": 5 espaços na ordem lógica do prompt, com rótulos discretos que ensinam a estrutura: **1 Persona** ("Você é…") → **2 Pedido** ("Quero…") → **3 Detalhe** → **4 Exigência** → **5 Reclamação final**. Os rótulos tornam a ordem dedutível (decisão do usuário: com lógica).
- Gaveta com as frases reveladas (verdadeiras, intrusas e corrompidas). Arrastar e soltar como no Quadro do Pântano: gaveta → espaço, espaço → espaço (troca), espaço → gaveta.
- **Enviar prompt** (com os 5 espaços cheios) custa `LAB_SEND_COST` tokens (5) e mostra as cores em cada espaço: 🟩 lugar certo, 🟨 frase verdadeira no lugar errado, ⬛ intrusa.
- A IA responde com uma frase sorteada conforme o número de 🟩: 0–1, 2–3, 4 (ex.: "Você tem razão... devemos seguir por outro caminho", "Fiz um app de receitas em COBOL").
- **Acertou (5 🟩):** "Deploy feito! Funciona na minha máquina." Ganha ⭐ conforme o número de envios: 30, 25, 20, 15, 10, 5 (`LAB_PTS_BY_TRY`). +1 na missão do Laboratório e na estatística `apps`.
- **Fim do dia com a montagem pela metade** (*escolha do assistente*): a montagem é descartada, sem pontos e sem `chamados` (para não render prêmio abandonando). Aviso: "O expediente acabou e o prompt ficou no rascunho."
- **6 envios sem acertar:** "A IA desistiu de você e abriu um chamado para TI." Sem pontos; o desafio do dia termina (*escolha do assistente*, seguindo o "uma vez por dia"). Ganha estatística `chamados` para um prêmio.

### 4.5 Quadro de missões
- O quadro volta a ter **3 missões**: Plantação, Mina e uma nova do Laboratório, tipo `vibe`: "Entregar N apps vibecodados" (*escolha do assistente*). Como cada pessoa entrega no máximo 1 app por dia, o alvo é `perPlayer` × pessoas conectadas no início do dia, limitado ao número de pessoas (ex.: `perPlayer: 0.6` → 3 de 5). Concluir dá +1 entrega como as outras missões.
- A "mudancinha" da missão do Laboratório soma +1 ao alvo, limitado ao número de pessoas.

### 4.6 Prêmios, tutorial e ajuda
- Prêmios provisórios: "Prompt Engineer Sênior" (mais `apps`) e "Abriu Chamado pra IA" (mais `chamados`). Os nomes definitivos ficam para a rodada de piadas.
- Cartão novo de tutorial `laboratorio` na primeira entrada no Laboratório: corrida (← →, desviar 🐛, pegar 🎁) e montagem (cores). Linha "Como fazer" da missão nova. Legenda de ícones da Ajuda ganha 🐛, 🎁 e as cores.
- Quem é convocado (palestra ou alinhamento) durante a montagem tem o painel fechado; o progresso fica guardado.

## 5. Conteúdo: `content/prompts.json`

```json
{
  "requests": [
    {
      "id": "controle-do-controle",
      "title": "Sistema de controle do controle",
      "phrases": [
        "Você é um dev sênior com 30 anos de experiência em React",
        "Quero um sistema completo para poder controlar o controle",
        "Com login, dashboard, IA e modo escuro",
        "Sem bugs, por favor",
        "Não ficou bom, faz de novo"
      ],
      "fakes": ["Usa blockchain, é mais seguro", "Faz igual ao do concorrente, mas diferente"]
    }
  ],
  "replies": {
    "low": ["Fiz um app de receitas em COBOL. Precisa de mais algo?"],
    "mid": ["Você tem razão... devemos seguir por outro caminho."],
    "high": ["Quase! Só apaguei o banco de produção sem querer."],
    "win": ["Deploy feito! Funciona na minha máquina."],
    "giveUp": ["A IA desistiu de você e abriu um chamado para TI."]
  }
}
```
- Cada pedido: exatamente 5 `phrases` na ordem certa (Persona, Pedido, Detalhe, Exigência, Reclamação final) e exatamente 2 `fakes`; frases não vazias e sem repetir dentro do pedido. Pelo menos 3 pedidos (para 3 terminais; a ideia é escrever 8 a 10 para a semana não repetir muito) e pelo menos 1 frase em cada lista de `replies`. Conteúdo inválido impede o servidor de subir, como nos outros arquivos.
- Textos finais escritos com o usuário no fim; já entram "Não ficou bom, faz de novo", "Quero um sistema completo para poder controlar o controle" e "Você tem razão... devemos seguir por outro caminho".

## 6. Constantes (valores iniciais, ajustáveis no teste)

| Nome | Valor |
|---|---|
| `LAB_RACE_COST` | 10 tokens |
| `LAB_RACE_MS` | 30000 |
| `LAB_BUG_PENALTY_MS` | 3000 |
| `LAB_BOX_TOKENS` | 15 |
| `LAB_BOX_POINTS` | 3 |
| `LAB_BOX_TIME_MS` | 5000 |
| `LAB_ALL_REVEALED_PTS` | 5 |
| `LAB_SEND_COST` | 5 tokens |
| `LAB_MAX_SENDS` | 6 |
| `LAB_PTS_BY_TRY` | 30, 25, 20, 15, 10, 5 |

## 7. O que fica com quem constrói
- Desenho do painel da corrida (pixels do carrinho, bugs e caixas no estilo LCD) e da montagem.
- Posição exata dos 3 terminais e da passagem.
- Geração de obstáculos e caixas na pista (sempre com uma faixa livre por linha), curva de aceleração e limites de validação do resultado da corrida.
- Como guardar o progresso do dia por pessoa (pelo nome, como os pontos, para sobreviver a F5).
