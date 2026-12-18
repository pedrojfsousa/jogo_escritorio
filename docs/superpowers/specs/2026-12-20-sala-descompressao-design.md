# Sala de Descompressão

Spec de design. Projeto "Vale dos Dados". Escrito para quem vai planejar e construir; assume o código atual da `main` (com a negociação que gasta token já mergeada).

## Intenção

O jogo é para um "dia de descompressão" do time. Falta um lugar para isso dentro do próprio jogo: quem terminou o trabalho do dia (ou quem chegou cedo e espera o resto do time no lobby) não tem o que fazer além de andar. A Sala de Descompressão é esse lugar: jogos curtos para 1 a 5 pessoas, com a sátira do escritório "moderno" (mesa de ping-pong, pebolim, reestruturação).

A sala também cria uma escolha leve durante o expediente: ela fica aberta o dia todo, mas jogar antes de cumprir as demandas do dia não dá nada (e o jogo zoa quem faz isso).

## Metas, não-metas, anti-metas

- Metas:
  - Sala sempre aberta (lobby e expediente), com jogos de 1, 2, 3, 4 e 5 pessoas (entregues em duas partes, ver "Entrega").
  - **Pré-jogo** (lobby, antes de "Bora!"): dá para jogar; não dá Moral.
  - **Durante o expediente com demandas em grupo pendentes**: dá para jogar; não dá Moral; ao entrar na sala aparece um aviso em tom de piada ("Você tem demandas! Seja responsável.").
  - **Depois das demandas em grupo do dia cumpridas** ("pós-jogo"): os jogos dão **Moral para o time**.
- Não-metas: os jogos **não dão ⭐** nem mexem em tokens, ranking, tarefas individuais ou prêmios; nada de jogo durante a Daily nem na cerimônia; sem placar histórico entre dias.
- Anti-metas: a sala não pode virar a melhor forma de ganhar Moral (por isso só depois do trabalho e com limite por dia); um jogo não pode prender alguém quando chega uma convocação; ninguém pode ficar travado esperando parceiro que caiu.

## Decisões do usuário

- Recompensa: **só Moral para o time** (nada de ⭐).
- Sala **aberta o dia todo**, com aviso-piada para quem entra com demandas pendentes (o usuário deu "Você tem demandas! seja responsável" e pediu outras piadas).
- **Moral só depois das tarefas do dia** (leitura A): "tarefas do dia" = todas as demandas em grupo do dia concluídas.
- Pré-jogo no lobby, sem Moral.
- Atividades aprovadas: Fliperama "Zerar a caixa de entrada" (1), Ping-pong da copa (2), Batata quente do chamado (3 a 5), Pebolim 2×2 (4), "Reestruturação" (dança das cadeiras, 5).

## Abordagens consideradas (como os jogos rodam em rede)

O servidor manda o estado 10×/s (`SNAPSHOT_HZ`) e o jogo roda no Render, com ~100–200 ms de latência. Isso pesa nos jogos em tempo real (ping-pong, pebolim).

1. **Jogos de "timing" decididos pelo servidor (escolhida).** O servidor sorteia e marca os momentos (a bolinha sai do lado A em t0 e chega ao lado B em t0 + duração); o cliente só anima a partir desses momentos e manda "apertei E". O servidor julga com uma janela de tolerância generosa. Mesmo padrão das convocações e da negociação (toques de E validados no servidor). Funciona bem com latência e pouca banda.
2. Física em tempo real no servidor com eventos a 30 Hz e interpolação no cliente: fiel ao ping-pong de verdade, mas sofre com a latência do Render e é muito mais código (predição, correção).
3. Cada jogo roda só no cliente e manda o resultado: simples, mas não funciona para jogos em dupla/grupo (cada um veria uma partida diferente) e abre trapaça.

Escolhida a 1, pela latência e por ser o mesmo modelo do resto do jogo. O usuário delegou o "como" ("pode seguir").

## Mapa

- A zona fechada **"Data lake em obras"** (`t(27, 15, 12, 14)`, única área livre do mapa 40×30) é dividida em duas:
  - Metade de cima (~12×7 tiles): **Sala de Descompressão**, zona nova aberta, com entrada pela parede oeste (vinda do Escritório Central) e os "equipamentos" de cada jogo: fliperama, mesa de ping-pong, rodinha da batata quente, mesa de pebolim, 4 cadeiras da Reestruturação.
  - Metade de baixo: continua **"Data lake em obras"**, fechada, com a placa atual. Texto novo da placa (provisório): "🚧 Data lake em obras. A outra metade virou sala de descompressão. Previsão: até o final do ano."
- O layout exato (onde fica cada equipamento, a porta) fica com quem constrói, desde que: dá para andar da porta a todos os equipamentos; nenhum equipamento cai em parede; a placa continua alcançável.

## Regras gerais da sala

- **Quando dá para jogar:** fase `lobby` ou `day`, sem pausa. Na Daily e na cerimônia, não (jogo em andamento é cancelado sem efeito).
- **Convocação:** quem é convocado sai do jogo na hora (como no Laboratório: `leaveLab` para convocados). Jogo de grupo que fica sem gente suficiente acaba sem Moral, com aviso.
- **Queda/F5:** quem cai sai do jogo; jogo em dupla/grupo sem gente suficiente acaba sem Moral. Ninguém fica esperando parceiro que caiu.
- **Entrar num jogo:** aperta E no equipamento. Jogos de 1: começa na hora. Jogos de grupo: entra na **fila do equipamento**; quando a fila tem o mínimo, um aviso "Começar (E)" aparece para todos da fila; começa quando alguém da fila confirma ou quando a fila enche (máximo do jogo). Quem sai de perto do equipamento sai da fila. Um equipamento roda uma partida por vez; cada pessoa está em no máximo uma fila/partida.
- **Aviso-piada:** ao **entrar na zona** da sala durante o expediente com demandas em grupo pendentes, a pessoa recebe um toast pessoal sorteado de `content/descompressao.json` (piadas provisórias, revisadas com o usuário no fim). No máximo um aviso por entrada na zona. No lobby, sem aviso. Com as demandas cumpridas, um toast diferente na primeira entrada ("Daily cumprida. Pode descomprimir sem culpa.").
- **Quando dá Moral:** só na fase `day`, com **todas as demandas em grupo do dia concluídas** (status `done`; uma demanda falhada conta como não cumprida, então se alguma falhou o pós-jogo não dá Moral naquele dia). Ao fim de cada partida válida, `addMoral` com o valor do jogo, respeitando um **limite de Moral da sala por dia** (valor inicial: 10). **O que vale é o momento em que a partida começa** (decisão do projetista): uma partida que começou com demandas pendentes não dá Moral, mesmo que a última demanda seja entregue no meio dela. O servidor grava isso na partida ao começar, e o painel mostra desde o início se ela vale Moral ("💪 vale Moral" / "só diversão").
- **Abertura do pós-jogo:** quando a última demanda em grupo do dia é concluída, banner para todos: "🎉 Demandas do dia entregues! Os jogos da Sala de Descompressão agora dão Moral." (provisório).
- Tokens (decisão do projetista): andar até a sala gasta tokens como em qualquer lugar; jogar não gasta. **Durante uma partida da Reestruturação, andar dentro da sala é de graça** (`freeWalk`), para ninguém ser "desligado" por falta de saldo. O E dos jogos da sala não passa pela checagem de tokens (`canAct`). Quem está travado (0 tokens) pode jogar os jogos só de E (ping-pong), mas não entra na fila da Reestruturação (não consegue andar): toast "Sem tokens nem para correr atrás de cadeira" (provisório). Jogar não destrava ninguém.
- Snapshot: o estado público de cada equipamento (livre, fila com nomes, partida em andamento com o que o cliente precisa para animar) e se o pós-jogo está valendo (`relaxMoral: boolean` ou equivalente).

## Os jogos

Valores são iniciais, para ajustar jogando. Todos os textos são provisórios.

### Parte 1 (primeira entrega)

**🏓 Ping-pong da copa (2 pessoas) — v2, raquete retrô (decisão do usuário, 18/12).**
- Ao começar a partida, os dois jogadores veem o jogo em **tela cheia**, visual retrô preto e branco: faixas brancas em cima e embaixo, linha tracejada no meio, placar grande em blocos, uma raquete branca de cada lado, bola quadrada com rastro curto. Os nomes ficam sob o placar e o selo "💪 vale Moral"/"😌 só diversão" no rodapé.
- **Não tem E.** Cada um move a sua raquete para onde a bola vai (↑/↓, W/S ou mouse). A bola rebate sozinha quando encosta na raquete; no meio volta reta, na ponta volta inclinada. Quica no teto e no chão. A cada rebatida a travessia fica ~7% mais rápida (com piso).
- Errou: ponto para o outro; quem perdeu saca. Partida até 5 pontos. Esc sai.
- Moral, falas e regras gerais não mudam (+1 por partida completa, +1 com 10+ rebatidas seguidas).
- Rede (decisão do projetista): a cada rebatida o servidor fixa a trajetória inteira (lado de saída, altura de saída, inclinação, hora de saída, duração); as duas telas desenham a bola sozinhas a partir disso. O navegador de quem recebe detecta o contato com a própria raquete e avisa o servidor com a altura da raquete; o servidor aceita se o aviso chega na janela em torno da chegada e a altura alcança a bola (pequena folga). Sem aviso até o fim da janela: ponto para o outro. Custo aceito: um jogador poderia trapacear pelo console; entre colegas, vale pela bola lisa. A raquete do adversário aparece com um pequeno atraso (só visual).
- Valores iniciais (ajustar jogando): travessia 1,6 s, ×0,93 por rebatida, piso 0,65 s; raquete com 18% da altura; janela −300/+600 ms.

**🪑 Reestruturação (dança das cadeiras, 3 a 5 pessoas; pensada para 5).**
- Rodadas. Cadeiras = participantes − 1. A música toca por um tempo sorteado (5–12 s) e para; aí cada um corre e aperta E numa cadeira livre (o primeiro a sentar ocupa; quem ficou de pé é "desligado"). Na próxima rodada sai uma cadeira.
- Durante a música, apertar E numa cadeira não senta (sentar antes da hora não vale; opcional: quem tenta perde a vez de sentar naquela rodada — fica com quem constrói, sem punição forte).
- Termina quando sobra uma pessoa: "Sobreviveu à reestruturação" (o resultado não dá ⭐).
- Moral do time: +3 por partida completa.
- Sátira: o narrador é o RH ("Estamos otimizando a estrutura", "Não é pessoal, é planilha"). Andar até a cadeira usa o movimento normal do jogo (os jogadores andam pela sala de verdade).
- Durante a partida, os participantes só andam dentro da sala; sair da sala = sai da partida.

### Parte 2 (depois)

- **🕹️ Fliperama "Zerar a caixa de entrada" (1 pessoa):** e-mails caem; aperte E (ou clique) para apagar antes que a caixa encha; a cada 10 apagados chega um "Re: Re: Fwd:". Roda no cliente com resultado validado de forma simples no servidor (tempo mínimo, teto de pontuação), como a corrida do Laboratório. Moral +1 por partida que passa de um alvo.
- **🔥 Batata quente do chamado (3 a 5):** um "chamado" passa de mão em mão (E passa para o próximo da roda); tempo sorteado escondido; quem estiver com ele no fim "assume a demanda". Moral +2 por partida.
- **⚽ Pebolim 2×2 (4):** timing como o ping-pong, em duplas: cada dupla tem 2 "bonecos" (defesa e ataque), a bola passa por eles e cada um aperta E na sua vez. Moral +3 por partida.

## Entrega

- **Parte 1:** sala no mapa, regras gerais (fila, quando dá Moral, avisos, convocação, queda, lobby), Ping-pong e Reestruturação. Um pull request.
- **Parte 2:** Fliperama, Batata quente e Pebolim. Outro pull request, depois de jogar a Parte 1.
- Piadas e textos: escritos junto com o usuário no fim de cada parte, como nas outras zonas.

## O que fica com quem constrói

- Layout da sala e arte dos equipamentos (reaproveitando texturas existentes quando der: `table`, cadeiras da sala de reunião).
- Nomes de tipos/eventos de protocolo, estrutura do estado no servidor (ex.: `server/relax.ts` com lógica pura, no molde de `server/lab.ts`/`server/shop.ts`).
- Painel do cliente de cada jogo, seguindo a regra do projeto: nada de `onclick` em HTML reescrito por snapshot.
- Cartão de tutorial novo (ao entrar na sala) e entradas na legenda de ícones.
