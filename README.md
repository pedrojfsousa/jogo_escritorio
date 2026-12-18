# 🌾 Vale dos Dados

Jogo multiplayer no navegador para o dia de descompressão do time: de 2 a 5 pessoas
plantam dashboards, fazem reuniões que podiam ser um e-mail e sobrevivem a uma sprint de 5 dias (cerca de 1 hora).

## Rodar no seu computador

Precisa do Node 20 ou mais novo.

```bash
npm install
npm run dev          # abre em http://localhost:5173 (código da sala padrão: vale)
npm test             # testes automáticos do servidor
```

Para testar mais rápido, acelere o tempo do jogo (60 = a sessão inteira em ~1 minuto):

```bash
DEBUG_SPEED=60 npm run dev
```

## Daily e regras da sprint

- ⚙️ No lobby, em **Regras da sprint**, quem vai começar escolhe: quais áreas viram tarefas do time (📊 Plantação, 💎 Mina, 💻 Laboratório, 📝 Pântano, 🧩 Reunião), quantas tarefas individuais cada pessoa recebe por dia (0 a 3), quantas dailies tem a sprint (1 a 10) e quanto dura um dia (3 a 20 min) e quantas 🎲 surpresas por dia (0 a 12; 0 desliga). Padrão: as 5 áreas, 2 tarefas, 5 dailies, 10 min, 8 surpresas.
- ☕ Todo dia começa na **Daily**, com o time sentado na Sala de Reunião: na primeira, o "Como funciona"; nas outras, o resumo de ontem. O expediente começa quando todos clicam **Bora!** (ou em 30 s).
- 👥 **Tarefas do time**: uma por área marcada. Cumprida: +10 de Moral e +1 entrega. Perdida: −10. No Pântano é mapear o processo do dia; na Reunião, sair alinhado da reunião de alinhamento.
- 🤫 **Tarefas individuais**: sorteadas para cada pessoa (entregar dashboards, acertar na Mina, entregar um app, arrancar uma previsão do Head de Dados) e só ela vê, acima da barra de baixo. Cumprida: +3 de Moral e +5 ⭐. Esquecida no fim do dia: −2 de Moral.
- 📣 **Palestra do Diretor**: todo mundo a tempo dá +3 de Moral; cada atrasado tira 2.
- 🏆 Depois do último dia, a cerimônia com o pódio e os prêmios.

## Só uma mudancinha na Diretoria

- 🔁 Quando o time está prestes a fechar uma demanda do Jira, há uma chance (25%, ou 10% com o Pântano mapeado) de o cliente mudar o pedido. Acontece no máximo uma vez por demanda, e nunca nas demandas do Pântano e da Reunião.
- 📣 A mudança vira uma **convocação para a Sala da Diretoria** (a porta no sul do Escritório Central, no centro do corredor): um banner mostra o que mudou e quanto cresce ("+2"). Quem chega em 15 s ganha +5 ⭐; quem não vai não é punido e continua trabalhando.
- 🗣️ Na sala, o time tem 20 s para **negociar o escopo**: **E** (ou o botão **Negociar!**) enche um medidor compartilhado e **cada toque gasta 1 token** (máx. 12 toques por segundo por pessoa; quem zera trava até recarregar). Meta: 60 toques por pessoa que chegou, então chegar com poucos tokens deixa pouca margem.
- Resultado: medidor **cheio** cancela a mudança; **na marca da metade** o extra cai pela metade (+1); **abaixo**, a mudança vem inteira (+2; no Laboratório o extra é +1, então a metade já cancela). Ninguém na sala: a mudança vem inteira.
- 🧱 **Diretor irredutível:** quando a negociação teria adiantado (medidor na metade ou cheio), há **25% de chance** de o Diretor não ceder: o extra vem inteiro mesmo assim. O sorteio é no fim, e a carta 🧊 Escopo congelado evita a mudancinha toda.
- Durante a negociação a demanda aparece como "🗣️ em negociação" no quadro e as outras convocações esperam.


## Orçamento da Diretoria (loja de cartas)

- 🃏 No balcão da **Sala da Diretoria**, aperte **E**: **20 ⭐** compram uma carta surpresa. Aparecem 3 cartas viradas; escolha uma com o mouse ou com as teclas **1–3** e o servidor revela o que saiu. Só funciona durante o expediente, sem pausa e sem convocação ativa.
- As cartas (peso do sorteio): ☕ Café pra todos 25 (+5 de Moral) · 🔋 Recarga de tokens 25 · 📧 Reunião que poderia ser e-mail 20 (cancela a próxima palestra; sem palestra pendente, devolve os 20 ⭐) · 🧊 Escopo congelado 15 (a próxima demanda fecha sem mudancinha, até o fim do dia) · 🎁 Brinde corporativo 10 (nada) · 💰 Bônus de produtividade 5 (devolve 30 ⭐).
- Gastar ⭐ baixa o seu ranking. Quem mais gastou fica com o 💸 ao lado do nome e leva o prêmio **Maior Cliente da Diretoria** na cerimônia (empate: o primeiro da lista).
- A carta paga fica guardada no servidor: se você fechar o painel ou der F5, ao abrir o balcão de novo as 3 cartas voltam.
- Os textos ficam em `content/cards.json`; preço, pesos e valores em `shared/constants.ts`.

## Mina de Dados

- ⛏️ **Minerar**: segure E num bloco da Mina (5 tokens, +1 ⭐) para ganhar um arquivo bruto 📄. A mochila leva até 3 arquivos.
- 🧹 **Limpar**: na Estação de Limpeza, aperte E e descubra o defeito em 5 s (teclas 1–3). Acertou: 💎 dados limpos e +5 ⭐. Errou: ⚠️ dados duvidosos (dá para tentar de novo).
- 💧 **Regar com dados**: regar um canteiro com dados limpos faz o dashboard crescer 2× e dá +5 ⭐ na colheita. Com dados duvidosos: +5 ⭐ na hora, mas sai um "Dashboard com número errado" e a Moral cai 3.
- 📋 As **Demandas do Jira** (o quadro no meio do escritório) trazem as tarefas do time de cada dia, uma por área marcada nas regras (colheita, Mina, Laboratório, Pântano, Reunião).

## Pântano dos Processos

- 🗣️ **Entrevistar**: aperte E num dos 4 personagens (5 tokens) para abrir a entrevista: uma cobrinha (setas ou WASD) que precisa comer 3 💡 em 20 s e fugir das frases de enrolação. Vencer dá +1 ⭐, um post-it com uma etapa do processo do dia (5 verdadeiras e 2 falsas por dia) e uma dica de ordem.
- 🔎 **Dicas**: cada pessoa recebe no máximo 2 dicas por dia e só ela as vê ("'A' vem antes de 'B'" ou "Ninguém aqui faz 'X' de verdade"). O time precisa conversar para juntar as dicas. Com o fluxo mapeado, ou nada a ganhar, E vira só conversa, de graça.
- 📝 **Passar**: perto de um colega, aperte T para passar todos os seus post-its para ele.
- 🗂️ **Montar**: no Quadro do Processo, arraste os próprios post-its da mão para os espaços; arraste entre espaços para trocar e de volta para a mão para devolver. Soltar em cima de outro devolve o anterior para quem o colocou. A lixeira dá +2 ⭐ por etapa falsa (uma verdadeira volta para um personagem).
- ✅ **Validar**: com os 5 espaços cheios, o quadro diz quantas estão certas (espera de 5 s entre tentativas). Acertou tudo: +5 ⭐ por post-it colocado, +10 de Moral, "só uma mudancinha" cai para 10% no resto do dia e a daily ganha a manchete do processo.
- Quem cai tem 30 s para voltar com a mão cheia; depois os post-its voltam para os personagens.

## Reunião de Alinhamento

- 🔔 Uma vez por dia, a qualquer hora (sempre a pelo menos 1 h de uma palestra), todo mundo é chamado para a Sala de Reunião. Limpeza e entrevista em andamento fecham e devolvem os tokens.
- 15 s para chegar, como na convocação: quem chega a tempo ganha uma peça; quem atrasa perde pontos e fica de fora.
- 🧩 Cada peça cai sozinha; cada E a faz subir (não gasta tokens). Com todas as peças nas suas faixas, a barra enche; uma fora, ela para.
- ✅ Barra cheia (4 s somados) em até 30 s: +10 ⭐ para cada peça, +8 de Moral, +1 entrega e o desenho se forma. ❌ Acabou o tempo: −5 de Moral e "nova reunião marcada".
- Quando a Reunião é tarefa do time, a Moral e a entrega vêm da tarefa (+10 / −10) em vez do +8 / −5.

## Laboratório de Vibecoding

- 💻 3 terminais. Cada pessoa faz o desafio **uma vez por dia do jogo**: 1 corrida e 1 montagem. Terminal ocupado não abre para outra pessoa.
- 🏁 **Corrida "Deploy na Sexta"** (10 tokens, 30 s): ← → trocam de faixa. 🐛 tira 3 s; 🎁 traz uma frase do prompt (verdadeira ou intrusa), +15 tokens, +3 ⭐ ou +5 s. Revelou tudo: a corrida acaba e dá +5 ⭐.
- 🧩 **Montagem**: arraste as frases para os 5 espaços (Persona → Pedido → Detalhe → Exigência → Reclamação final) e envie (5 tokens). 🟩 lugar certo, 🟨 lugar errado, ⬛ intrusa. Frase verdadeira não revelada entra como 🔒 corrompida e mostra o texto quando fica 🟩.
- 🚀 Acertou: 30/25/20/15/10/5 ⭐ conforme o número de envios, e conta para a missão "apps vibecodados". 6 envios sem acertar: "A IA desistiu de você e abriu um chamado para TI." Sair no meio guarda o prompt; o fim do expediente descarta.

## Sala de Descompressão

- 🛋️ Metade de cima do Data lake, com porta vinda do Escritório Central. Aberta **no lobby** (pré-jogo, sem Moral) e **o dia todo** no expediente.
- Entrar com demandas pendentes mostra um aviso ("Você tem demandas! Seja responsável."…). Quando a última demanda do dia é entregue, aparece o banner e os jogos passam a **dar Moral ao time** (limite de 10 por dia).
- Vale o momento em que a partida **começa**: o painel mostra "💪 vale Moral" ou "😌 só diversão". Os jogos não gastam tokens.
- 🏓 **Ping-pong da copa** (2 pessoas, E na mesa para entrar na fila): abre em **tela cheia retrô**; mexa a sua raquete com ↑/↓, W/S ou o mouse até onde a bola vai. No meio da raquete ela volta reta, na ponta volta inclinada; acelera a cada rebatida; vai até 5 pontos. +1 Moral, +1 se houver 10 rebatidas seguidas. Valores em `shared/constants.ts` (`PONG_*`).
- 🪑 **Reestruturação** (3 a 5 pessoas, E no rádio): dança das cadeiras com uma cadeira a menos. Música parou → E numa cadeira. Quem fica de pé é desligado(a). Andar é de graça durante a partida; com 0 tokens não dá para entrar. Sobrevivente: +3 Moral.
- 🕹️ **Fliperama "Zerar a caixa de entrada"** (1 pessoa, E no fliperama): tela cheia retrô; os e-mails caem e você mexe a lixeira com ←/→, A/D ou o mouse. E-mail no chão enche a caixa (10 = fim). A cada 10 apagados chega um "Re: Re: Fwd:" em zigue-zague que vale 3. Dura 60 s; 25+ apagados dá +1 Moral. O recorde do dia aparece no fliperama e zera a cada dia. O servidor recusa pontuações impossíveis para o tempo jogado. Valores em `shared/constants.ts` (`ARCADE_*`).
- 🔥 **Batata quente do chamado** (3 a 5 pessoas, E na roda para entrar, E de novo para começar com 3+; com 5 começa sozinha): tela cheia com a roda. Quem está com o chamado passa com E (para o vizinho da direita) ou ←/→. Não dá para devolver para quem acabou de passar (com 3+ na roda). O tempo é secreto (10 a 25 s) e as faíscas aceleram perto do fim. Quem estiver com o chamado no estouro assume a demanda; a partida dá +2 Moral. Valores em `shared/constants.ts` (`POTATO_*`).
- Sair (Esc), cair ou ser convocado encerra a sua parte sem prender ninguém. Textos em `content/relax.json`.

## Data lake em obras (Head de Dados)

- 🚧 A zona do Data lake continua em obras: a **porta trancada** fica na parede leste do corredor do Escritório Central (dá para ver a faixa de obra) e nunca abre. A Sala da Diretoria fica centralizada, com corredor de cada lado.
- 🧑‍💼 O **Head de Dados** fica na frente da porta e só "aparece" (fade-in) quando você chega perto. **E** pergunta sobre o Data lake: ele responde um "final do ano" diferente a cada vez, **nunca com o ano**. Cada pergunta custa **2 🪙** e tem **intervalo de 3 s** por pessoa; só atende no expediente.
- 🤫 Pode ser sorteado como **tarefa individual** ("Arrancar uma previsão do Head de Dados", 3 a 5 perguntas). Cumprida: +3 de Moral e +5 ⭐, como as outras. Perguntar depois continua custando tokens.
- Os textos ficam em `content/lake.json` (o carregamento recusa qualquer texto com número de 4 dígitos). Valores em `shared/constants.ts` (`LAKE_*`).

## Surpresas no escritório

- 🎲 No expediente, **até N vezes por dia** (N é uma regra do lobby, "🎲 Surpresas por dia": de 0 a 12, padrão 8; **0 desliga**) algo engraçado acontece com o personagem de **uma pessoa sorteada**: sai voando na cadeira, desmaia, "instala atualização 1 de 247", fica sem internet, escorrega na banana… O boneco faz a animação na tela de todo mundo, um emoji grande aparece em cima dele e a frase vai para o time inteiro. A pessoa fica parada de 2 a 6 s e volta a andar.
- 🙅 **Nunca sorteia** quem está em jogo ou fila da Sala de Descompressão, no laboratório, em entrevista, em limpeza ou numa convocação; também não rola na Daily, no lobby nem com o jogo pausado.
- 🎁 A maioria é **só diversão**. Algumas têm efeito leve: ☕ café (+20 🪙), 😴 soneca (+15 🪙), 🪟 atualização (−8 🪙, nunca abaixo de 1 e nunca trava) e 💰 ⭐ debaixo da mesa (+5 ⭐). A Moral nunca muda. Quem recebe o efeito vê um aviso só para si.
- ⏱️ As N surpresas se espalham pelo dia (dia de 10 min com 8: uma a cada ~65 s, com sorteio; nunca menos de 10 s entre duas). Se na hora ninguém pode receber, a surpresa é adiada; se o dia acabar antes, o total fica abaixo de N.
- 👑 O host também liga e desliga no **Menu do host** (P), no botão **🎲 Surpresas** (ligado por padrão), sem mudar o número. Desligar no meio deixa a surpresa atual terminar.
- Os textos ficam em `content/surpresas.json` (o carregamento exige `{nome}` em cada frase, recusa número de 4 dígitos e valida os efeitos). Tempos e limites em `shared/constants.ts` (`MISHAP_*`, `SURPRISES_*`).

## Tutoriais e ajuda

- Cada assunto (começo do dia, Plantação, Tokens, Reunião de Alinhamento, Convocação, Mina, Pântano, Laboratório) mostra um mini tutorial animado **na primeira vez** que a pessoa o encontra. O cartão fica no canto e não trava o jogo.
- **H** abre a Ajuda a qualquer hora: todos os tutoriais e a legenda dos ícones. Passar o mouse sobre o HUD também explica cada ícone.
- Cada pessoa vê cada tutorial uma vez (fica guardado no navegador). Para ver tudo de novo, apague `vale-tutorials-seen` do localStorage ou use outra janela anônima.

## Pontos e Tokens

- ⭐ **Pontos individuais**: colher dá 10 (+ até 10 de bônus se for rápido), regar o canteiro de outra pessoa dá 3, limpar dá 2, alinhar a reunião dá 10 para cada peça.
- 🪙 **Tokens do Claude**: andar e agir gastam tokens; parado por 1 s, eles recarregam devagar (3 tokens por segundo com Moral 50; mais rápido com a Moral do time alta). Zerou? Fica travado até encher de novo.
- 🚀 **Upgrade de plano**: a cada 50 ⭐ a barra máxima cresce 20 tokens (de 100 até 200). Os tokens renovam toda manhã.
- 📣 **Convocação surpresa**: 1 ou 2 vezes por dia o Diretor chama todos ou 2 a 3 sorteados. 15 s para chegar à sala: +10, o primeiro ganha +5, quem atrasa perde 5. Convocado anda de graça até chegar.
- 🎤 **Palestra**: apertar E (1 token cada) dá 1 ⭐ a cada 5 apertos, e a cada 30 apertos do time a palestra encurta 2 s.
- 🏆 **Cerimônia**: pódio com o top 3 em ⭐, mais os prêmios satíricos.

## Editar as piadas

Todos os textos ficam em `content/`:

| Arquivo | O que tem |
|---|---|
| `missions.json` | demandas do Jira (colheita, Mina e Laboratório) e o texto da "mudancinha" |
| `cards.json` | as 6 cartas da loja do Orçamento da Diretoria (emoji, título e texto de cada uma) |
| `surpresas.json` | Surpresas no escritório: animação, emoji, duração, peso, frases com `{nome}` e o efeito leve (tokens ou ⭐) de cada uma |
| `lake.json` | Data lake em obras: perguntas do jogador, respostas do Head de Dados e os avisos de "ocupado" e "horário comercial" |
| `relax.json` | Sala de Descompressão: avisos para quem entra com demandas pendentes, boas-vindas do pós-jogo, falas do ping-pong, do RH na Reestruturação e de quem assume a demanda na batata quente |
| `prompts.json` | Laboratório: pedidos (5 frases na ordem certa + 2 intrusas) e respostas da IA |
| `alignment.json` | Reunião de Alinhamento: falas da chamada (`callTexts`) e frases de quando alinha (`doneTexts`) |
| `events.json` | convocação surpresa: falas do Diretor ao chamar (`callTexts`) e do palestrante (`texts`) |
| `defects.json` | defeitos de dados sujos do minijogo (nome da opção + tabelinha de exemplo) |
| `files.json` | nomes dos arquivos que saem da Mina |
| `processes.json` | processos do Pântano: nome, 5 etapas na ordem certa e 2 etapas falsas |
| `interview.json` | frases de enrolação da entrevista (pelo menos 8) |
| `npcs.json` | os 4 personagens do Pântano: cargo, falas e falas de brinde |
| `headlines.json` | manchetes da daily |
| `dashboards.json` | nomes dos dashboards colhidos |
| `awards.json` | prêmios da cerimônia (cada um ligado a uma estatística) e prêmios de consolação |

Depois de editar, rode `npm test` (ele confere se os arquivos estão válidos) e faça commit.
O Render publica a nova versão sozinho.

## Publicar no Render

1. Crie um repositório **privado** no GitHub e envie este projeto.
2. No Render: **New → Blueprint** e escolha o repositório (ele lê o `render.yaml`).
3. Defina a variável `ROOM_CODE` com o código que o time vai digitar para entrar.
4. Quando terminar, o Render dá o link (`https://vale-dos-dados.onrender.com` ou parecido).

O plano gratuito "dorme" quando ninguém usa. **Abra o link uns 5 minutos antes da sessão** para acordar o servidor.

### Plano reserva (se o Render falhar no dia)

```bash
npm install && npm run build
ROOM_CODE=seu-codigo npm start                    # sobe em http://localhost:3000
cloudflared tunnel --url http://localhost:3000    # gera um link público temporário
```

## Durante a sessão

- Quem clicar em **Começar o expediente** vira host (👑) e continua jogando normalmente.
- O host aperta **P** para pausar, pular o dia ou reiniciar.
- Se alguém cair, é só abrir o link de novo com o mesmo nome: volta com o mesmo boneco e inventário.
