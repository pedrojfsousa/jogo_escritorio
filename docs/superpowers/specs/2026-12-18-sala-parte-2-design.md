# Sala de Descompressão, Parte 2: Fliperama, Batata quente e Pebolim em tela cheia retrô

## Intenção

A Parte 1 entregou a sala, as regras gerais, o Ping-pong e a Reestruturação. Jogando, o usuário trocou o ping-pong de "apertar E na hora certa" por controle de verdade em tela cheia, e pediu que **todos os jogos novos sigam esse modelo**, no visual retrô neon "em bits" da imagem de referência: fundo preto, faixa magenta no topo com o placar dos dois lados e uma aba central (ex.: "TEMPO 140"), raquetes coloridas por jogador (azul, laranja), bola rosa, linha fina no meio.

Os três jogos completam o que foi aprovado no design da sala (`2026-12-20-sala-descompressao-design.md`): Fliperama (1 pessoa), Batata quente (3 a 5), Pebolim 2×2 (4).

## Metas, não-metas, anti-metas

- Metas: cada tamanho de grupo tem um jogo; todos com a mesma cara retrô e controles simples (setas/WASD/mouse, E); jogáveis com o atraso do Render (~100–200 ms).
- Não-metas: som; espectadores vendo a tela cheia; placar histórico entre sessões.
- Anti-metas: jogo que trava ou "pula" por causa da rede; jogo que vira a melhor forma de ganhar Moral (continua valendo só depois das demandas do dia, com o limite diário de 10).

## Decisões do usuário

- Tudo em tela cheia, no estilo do ping-pong, com o visual retrô neon da imagem (18/12).
- Regras gerais da Parte 1 continuam: só Moral para o time; aberta no lobby (sem Moral) e no expediente; Moral só para partidas que começam depois das demandas do dia.

## Abordagens consideradas

1. **Tela cheia com controle de verdade (escolhida pelo usuário).** Pebolim reaproveita a técnica do ping-pong (servidor fixa a trajetória, cada tela desenha, o navegador de quem controla a barra avisa o contato). Fliperama roda só no navegador, como a corrida do Laboratório. Batata quente é por eventos (passar), sem física.
2. Apertar E na hora certa no painel lateral (o design original da Parte 2): mais rápido de construir, mas é o que o usuário achou fraco no ping-pong.

## Visual comum ("kit retrô")

- Uma base de desenho compartilhada para as telas cheias: fundo preto; faixa magenta no topo com placar à esquerda e à direita e uma aba central trapezoidal com rótulo pequeno + valor (ex.: "TEMPO" / "140"); linha vertical fina no meio quando fizer sentido; números e letras em blocos ("em bits": dígitos de 7 segmentos e texto monoespaçado com `image-rendering: pixelated`); rodapé com o selo "💪 vale Moral"/"😌 só diversão" e os controles.
- Cor por jogador, fixa na partida, numa paleta neon: azul, laranja, verde, amarelo, roxo. Bola/objeto do jogo em rosa.
- **O Ping-pong da Parte 1 passa a usar o mesmo kit** (decisão do projetista, para os quatro jogos terem a mesma cara): raquetes azul e laranja, bola rosa, placar na faixa magenta, aba central "REBATIDAS" com a sequência atual. A mecânica não muda.
- A tela cheia aparece só para quem está na partida; avisos descem para o rodapé; cartões de tutorial e painel lateral somem durante a partida; ajuda, chat e menu do host abrem por cima (como já é no ping-pong).

## Os jogos

### 🕹️ Fliperama "Zerar a caixa de entrada" (1 pessoa)

- E no fliperama começa na hora (se estiver livre; ocupado: "Fliperama ocupado: Fulano está zerando a caixa"). Uma pessoa por vez; quem está jogando fica parado no mapa.
- Tela cheia: e-mails (envelopes em bits) caem do topo; você move a **lixeira** na base com ←/→, A/D ou o mouse; e-mail que encosta na lixeira é apagado (+1). E-mail que chega ao chão entra na **caixa de entrada** (barra que enche no topo).
- A cada 10 apagados chega um **"Re: Re: Fwd:"**: maior, cai em zigue-zague, vale 3 e, se cair, enche 3 da caixa.
- A queda acelera com o tempo. Fim: **caixa cheia (10)** ou **tempo esgotado (60 s)**, o que vier primeiro. Aba central: "TEMPO" com a contagem; placar à esquerda: apagados; à direita: caixa (ex.: "7/10").
- Resultado: o navegador manda a pontuação no fim; o servidor aceita só se o tempo desde o início bate (mínimo plausível, máximo de 60 s + folga) e a pontuação não passa de um teto calculado para o tempo jogado (como a corrida do Laboratório). Esc desiste sem resultado.
- **Moral +1** se a pontuação passa de um alvo (valor inicial: 25), com as regras de "vale Moral" e limite diário.
- O fliperama mostra no mapa o **recorde do dia** ("Recorde: Ana 42"), zerado a cada dia do jogo.

### 🔥 Batata quente do chamado (3 a 5)

- Fila no equipamento (a "rodinha"), como a Reestruturação: começa com 3+ quando alguém confirma, ou sozinha com 5.
- Tela cheia: os jogadores em **roda** (bonecos em bits, cada um na sua cor, com nome), e o **chamado** (📞 em bits, com um pavio que solta faíscas) na mão de alguém.
- Quem está com o chamado passa com **E** (para o próximo da roda no sentido horário) ou **←/→** (para o vizinho da esquerda/direita). O chamado leva ~0,3 s "no ar" até o outro; nesse meio tempo ninguém o tem. **Não dá para devolver para quem acabou de te passar** ("Devolver pro remetente não vale", toast provisório); com 3 pessoas isso força o chamado a girar.
- Tempo **sorteado e escondido** (valor inicial: 10 a 25 s). A aba central mostra "TIC TAC" e as faíscas ficam mais rápidas perto do fim, sem revelar o tempo exato. Quando estoura, **quem está com o chamado "assume a demanda"** (se estiver no ar, conta para quem ia receber).
- Uma rodada por partida (curta, dá para jogar de novo na hora). Tela final: "🔥 Fulano assumiu a demanda" com uma fala provisória. **Moral +2** por partida (regras de vale Moral e limite).
- Servidor manda tudo (quem tem, para quem foi, quando estoura); só eventos, então o atraso não atrapalha.

### ⚽ Pebolim 2×2 (exatamente 4)

- Fila na mesa de pebolim; começa quando 4 estão na fila (sozinho). Times pela ordem da fila: 1º e 3º = time esquerdo (azul), 2º e 4º = time direito (laranja). Cada pessoa controla **duas barras que andam juntas**: a 1ª de cada time pega goleiro + defesa, a 2ª pega meio + ataque.
- Tela cheia vista de cima, no kit retrô: campo preto com as linhas do campo em bits, gols nas pontas, 8 barras na ordem do pebolim (goleiro E, defesa E, ataque D, meio E, meio D, ataque E, defesa D, goleiro D); bonecos em bits na cor do time (goleiro 1, defesa 2, meio 3, ataque 3). Controle: ↑/↓, W/S ou mouse movem as suas duas barras (dentro do curso de cada barra).
- Bola rosa. Como no ping-pong, o servidor fixa a trajetória (reta, quicando nas laterais); cada tela a desenha sozinha. Quando a bola cruza a linha de uma barra, o navegador de **quem controla aquela barra** confere se um boneco alcança a bola e avisa o servidor; o servidor confere janela de tempo e alcance (mesma folga do ping-pong). Chute aceito: a bola sai daquela linha **na direção do gol adversário daquele time**, com inclinação pelo ponto do boneco onde bateu. Sem chute, a bola segue reta até a próxima barra.
- Bola chegando ao fundo: dentro da boca do gol = **gol** (depois da janela da última barra); fora dela, quica no fundo e volta. Depois do gol, saque do meio para o time que sofreu.
- Placar na faixa magenta (azul × laranja), aba central "ATÉ 5". Partida até 5 gols. **Moral +3** por partida (regras de vale Moral e limite).
- Usa a mesma linha do tempo da bola do ping-pong (previsão de quem chuta, suavização dos snapshots, bola nova que chega atrasada sai do boneco e alcança a hora certa), para não pular nem tremer.

## Regras gerais (iguais às da Parte 1)

- Abertos no lobby (sem Moral) e no expediente; fechados na Daily e na cerimônia (partida em andamento cancelada sem efeito).
- Convocação, queda/F5, Esc ou sair da sala tiram a pessoa da partida na hora. Pebolim que perde alguém acaba sem Moral; Batata quente que fica com menos de 2 acaba sem Moral (com 2 continua); Fliperama acaba sem resultado.
- Uma pessoa numa fila/partida por vez; quem se afasta do equipamento sai da fila; durante a partida a pessoa fica parada no mapa (a sala reafirma isso a cada tick, como no ping-pong).
- Moral: grava na partida, ao começar, se ela vale; limite de Moral da sala por dia (10) compartilhado entre todos os jogos.

## Mapa

- Três equipamentos novos dentro da Sala de Descompressão (fliperama, rodinha da batata quente, mesa de pebolim), em espaços livres da sala (`MAP.relax.room`, 12×7 tiles), alcançáveis a partir da porta, sem cair em parede e sem bloquear a mesa de ping-pong, o rádio e as cadeiras. Desenho em bits no estilo do mapa, com rótulo como os outros ("🕹️ Fliperama", "🔥 Batata quente", "⚽ Pebolim").

## Entrega

- **Parte 2a:** kit retrô (e o ping-pong repaginado com ele), Fliperama e Batata quente. Um pull request.
- **Parte 2b:** Pebolim. Outro pull request, depois de jogar a 2a.
- Textos e piadas (falas da batata quente, gol, fliperama, avisos de ocupado) provisórios, revisados com o usuário no fim de cada parte.

## Decisões do projetista (depois da verificação)

- **Batata quente, E com o remetente ao lado:** E vai para o próximo no sentido horário; se ele for quem acabou de passar, vai para o outro vizinho (E nunca falha). O aviso "Devolver pro remetente não vale" aparece só quando a pessoa tenta ←/→ para o remetente.
- **Batata quente com 2:** a regra de não devolver deixa de valer (só existe o outro). A partida continua e dá Moral normalmente.
- **Batata quente, alguém sai:** se quem sai está com o chamado (ou o chamado voava para ele), o chamado vai para o próximo da roda. O snapshot só traz um nível de faísca (calma/agitada/desesperada), nunca o tempo restante.
- **Fliperama, teto do servidor:** a cadência de e-mails é uma função fixa do tempo (compartilhada entre cliente e servidor); só a coluna onde cada um cai é sorteada no navegador. O servidor sabe quantos pontos podem ter caído até o tempo jogado e recusa pontuação acima disso.
- **Fliperama, recorde do dia:** qualquer partida conta (também no lobby e "só diversão"); o recorde zera quando cada dia do jogo começa.
- **Pebolim, quem chuta:** só as barras do time que **defende o gol para onde a bola vai** podem tocar a bola; as do outro time a deixam passar. Isso deixa no máximo 4 linhas por trajetória, bem espaçadas. Vence o primeiro aviso de chute válido que chega ao servidor; os seguintes daquela trajetória são ignorados.
- **Pebolim, janela por barra:** a janela de cada barra é a do ping-pong, mas o atraso aceito é limitado para não passar da linha da próxima barra do mesmo time (os números exatos ficam para o plano da Parte 2b, testados com atraso simulado).
- **Pebolim, duas barras num só controle:** o jogador manda um valor de 0 a 1, e cada barra o converte para o seu próprio curso.

## O que fica com quem constrói

- Posição exata dos equipamentos e o desenho em bits de cada um.
- Valores iniciais (velocidades, tamanhos, alvo do fliperama, faixa do tempo escondido, curso das barras) em `shared/constants.ts`, para ajustar jogando.
- Paleta exata do neon, desde que fique perto da imagem (magenta no topo, azul e laranja nos jogadores, rosa na bola).
