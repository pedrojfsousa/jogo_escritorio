# Vale dos Dados: documento de design

*Data: 17/12/2026 · Status: rascunho para aprovação*

## 1. Intenção e porquê

Um jogo online, aberto no navegador, para o **dia de descompressão do time**. São 5 pessoas jogando **juntas, ao mesmo tempo, numa sessão marcada**. O gênero é "vida no vale" em pixel art, visto de cima, como Stardew Valley e jogos parecidos. Em vez de uma fazenda, o mundo é uma **sátira do dia a dia do setor**: análise de dados, dashboards, levantamento de processos, desenvolvimento com vibecoding e design.

O objetivo é rir junto e cooperar, não produzir nada nem medir desempenho de ninguém. O tom é de sátira leve: a graça está nas situações do trabalho ("só uma mudancinha", "dashboard que ninguém abre"), nunca em pessoas.

O jogo é **original**: nome, mapa, personagens, arte e textos próprios. Do gênero ele herda só as mecânicas (andar pelo mapa, interagir, ciclo do dia, tarefas). Nenhum asset, personagem, música ou nome do Stardew Valley é usado.

## 2. Objetivos, não-objetivos e antiobjetivos

**Objetivos**
- 5 jogadores no mesmo mapa em tempo real: um vê o outro andando, conversa por balões de chat e faz tarefas junto.
- Uma sessão completa cabe em **cerca de 60 minutos**, com começo, meio e fim (cerimônia de premiação).
- Tarefas que **exigem cooperação** e outras individuais que somam para a meta do time.
- Humor satírico do setor em toda parte: textos de tarefas, eventos aleatórios, NPCs e prêmios.
- Fácil de entrar: link, nome e escolha do boneco, e pronto. Sem cadastro.
- Textos das tarefas, eventos e prêmios num arquivo de conteúdo editável, para o time colocar piadas internas sem mexer no código.

**Não-objetivos**
- Salvar progresso entre sessões. Cada sessão começa do zero.
- Celular ou tablet. É só desktop, com teclado.
- Mais de 5 jogadores ou várias salas ao mesmo tempo.
- Login e senha, ranking permanente e integração com ferramentas reais de trabalho.

**Antiobjetivos (seria um fracasso mesmo funcionando)**
- Parecer trabalho: minijogos longos, chatos ou que exigem habilidade técnica real.
- Expor ou ridicularizar uma pessoa real do time ou da empresa.
- Controles confusos: se alguém passa os primeiros 5 minutos sem entender o que fazer, falhou.
- Um jogador ficar parado esperando sem nada para fazer.
- Copiar a aparência ou os elementos de um jogo existente.

## 3. Restrições

- Acesso pelo navegador, via link público.
- Hospedagem: **Render (plano gratuito)**, num único Web Service. O código também precisa rodar localmente (`npm start`) e poder ser exposto por um túnel (Cloudflare Tunnel ou ngrok) como plano reserva no dia.
- O plano gratuito do Render "dorme" quando fica sem uso. Alguém abre o link uns minutos antes da sessão para acordar o servidor.
- O código fica num repositório GitHub, ligado ao Render para o deploy.
- Interface toda em português (PT-BR).

## 4. Abordagens consideradas

| Abordagem | Como é | Trade-off | Decisão |
|---|---|---|---|
| **A. Servidor Node na nuvem (Render)** | Phaser no navegador, mais um servidor Node com Socket.IO hospedado no Render | Link fixo, ninguém precisa deixar o PC ligado. Exige conta no Render e no GitHub, e o servidor dorme no plano grátis | **Escolhida** pelo usuário |
| B. Servidor no PC do usuário com túnel | Mesmo código, rodando localmente e exposto por túnel | Zero deploy, mas depende do PC e da rede da empresa | Mantida como **plano reserva** (o mesmo código roda assim) |
| C. Serviço de tempo real pronto (Supabase ou Firebase) | Site estático, sincronização pelo serviço | Sem servidor próprio, mas a lógica das tarefas cooperativas fica no cliente e os conflitos de estado ficam difíceis | Descartada |

## 5. O jogo como os jogadores vão vivê-lo

### 5.1 Entrada (lobby)
1. A pessoa abre o link e vê a tela de título "Vale dos Dados".
2. Digita o nome e escolhe um entre 5 a 8 bonecos prontos (variações de cor e cabelo).
3. Cai no **lobby**, que é o próprio mapa com o relógio parado. Dá para andar e conversar enquanto o resto chega.
4. Quando todos estão lá, qualquer um aperta **"Começar o expediente"** e confirma. A sessão começa para todos.
5. Se alguém cair e voltar com o mesmo nome durante a sessão, recupera o boneco e o inventário.

### 5.2 Estrutura da sessão
- Uma sessão é uma **"sprint" de 5 dias de jogo** (segunda a sexta).
- Cada dia de jogo vai das 9h às 18h no relógio do jogo e dura **cerca de 10 minutos reais**.
- Entre um dia e outro há uma tela curta de **"daily"** (cerca de 30 segundos): o resumo do dia, um evento satírico de manchete ("Diretoria descobre o Power BI") e as missões do dia seguinte.
- Na sexta às 18h acontece a **cerimônia de encerramento**, com o placar do time e os prêmios individuais.
- Tempo total: cerca de 55 a 60 minutos.

### 5.3 O mapa
Um mapa único, visto de cima, em pixel art com tiles de 16 px ampliados. Ele mostra um escritório com área externa e tem 5 zonas temáticas, mais a área central:

| Zona | Área satirizada | Minijogo (30 a 90 s, simples) |
|---|---|---|
| **Plantação de Dashboards** | Dashboards | Plantar uma semente de gráfico, regar com "dados" a cada X minutos e colher o dashboard. Se ninguém regar, ele vira um "Dashboard que ninguém abre" e murcha. Qualquer jogador pode regar a plantação de outro. |
| **Mina de Dados** | Análise de dados | Descer na mina e clicar rápido nas células corrompidas ("#N/D", "coluna mesclada", "CSV em Latin-1") antes que se espalhem. A recompensa é Dados Limpos. |
| **Pântano dos Processos** | Levantamento de processos | Conversar com 3 NPCs, que descrevem o mesmo processo de jeitos contraditórios. Depois, ordenar as etapas do fluxograma arrastando cartões. Recompensa: Fluxograma Aprovado. |
| **Laboratório de Vibecoding** | Desenvolvimento | Escolher um prompt entre opções engraçadas ("faz um sistema completo, sem bugs, por favor") e rolar um dado. Resultados: funcionou (Código Funcional), funcionou mas ninguém sabe por quê, bug, ou **"apagou o banco de produção"**, que dispara um incidente coletivo (ver 5.5). |
| **Ateliê de Design** | Design | O cliente pede "mais moderno, mas igual" e o jogador escolhe ajustes (cor, fonte, "aumenta a logo"). Um medidor de humor do cliente precisa chegar ao verde. Às vezes o cliente diz "volta para a versão 1". Recompensa: Layout Aprovado. |
| **Área central: Sala da Diretoria e Quadro de Missões** | — | É onde as missões são vistas e entregues. Também tem a Sala de Reunião. |

Controles: **WASD ou setas** para andar, **E** para interagir, **Enter** para o chat, **1 a 5** para emotes. Durante um minijogo, o boneco fica parado e mostra um balão "ocupado".

### 5.4 Missões (o coração cooperativo)
O **Quadro de Missões** mostra de 2 a 3 missões ativas por dia. Os tipos são:

- **Entrega combinada**: exige itens de zonas diferentes, entregues na Sala da Diretoria antes de um prazo do relógio do jogo. Exemplo: *"Dashboard da Diretoria"* = 2 Dados Limpos + 1 Layout Aprovado + 1 Código Funcional, até as 16h. Os itens podem ser passados entre jogadores (chegar perto e apertar E), o que força a divisão de tarefas.
- **Presença simultânea**: exige N jogadores no mesmo lugar ao mesmo tempo. Exemplo: *"Reunião de Alinhamento"* = 3 pessoas na Sala de Reunião segurando E por 5 segundos. Ao concluir, aparece o texto "Ficou alinhado que vamos marcar outra reunião".
- **Meta acumulada**: soma da contribuição individual de todos. Exemplo: *"Colher 8 dashboards hoje"*.

Ao entregar uma missão, há uma chance de o **Diretor pedir "só uma mudancinha"**. A missão reabre com um item a mais exigido.

Recompensa das missões: pontos de **Entregas do Time** e de **Moral do Time**.

### 5.5 Eventos aleatórios satíricos
Disparados pelo servidor, de 1 a 2 por dia, e anunciados com um banner para todos:
- **"Reunião que podia ser um e-mail"**: todos são teletransportados para a Sala de Reunião e ficam parados 20 segundos ouvindo um NPC.
- **"Incidente em produção"** (vindo do Vibecoding): focos de "fogo" aparecem pelo mapa, e é preciso 2 jogadores juntos em cada foco para apagar. Enquanto houver fogo, a Moral do Time cai.
- **"O Excel travou"**: a Mina de Dados fica fechada por 1 minuto.
- **"Café acabou"**: todos andam mais devagar até alguém "repor o café" na copa.

### 5.6 Placar e encerramento
- Os números do time são **Entregas** (missões concluídas) e **Moral** (sobe com missões e emotes, cai com incidentes e prazos perdidos). Eles aparecem num HUD fixo, junto com o relógio e o dia.
- Na **cerimônia de encerramento**, aparece o placar do time e um **prêmio satírico para cada jogador**, escolhido pelas estatísticas da sessão. Exemplos:
  - *"Engenheiro(a) de Prompt Destruidor(a) de Produção"*: quem causou mais incidentes.
  - *"Jardineiro(a) de KPI"*: quem colheu mais dashboards.
  - *"Mestre do Alinhamento"*: quem esteve em mais reuniões.
  - *"Sobrevivente do Latin-1"*: quem limpou mais dados.
  - *"Volta pra V1"*: quem mais sofreu com o cliente no Ateliê.
  Todo mundo ganha um prêmio, sem repetir.

### 5.7 Chat e social
- Uma mensagem digitada aparece como **balão acima do boneco** por alguns segundos e fica num log pequeno no canto.
- Emotes rápidos: 👍 😂 🔥 ☕ 🙃.
- O nome de cada jogador aparece acima do boneco.

## 6. Decisões técnicas (escolhas do assistente, aprovadas no nível da abordagem)

- **Cliente**: Phaser 3 + TypeScript, empacotado com Vite. As telas de interface (lobby, minijogos de cartões, cerimônia) são feitas no Phaser ou em HTML/CSS sobreposto, o que for mais simples para cada uma.
- **Servidor**: Node.js + TypeScript + Socket.IO. Um único processo serve os arquivos estáticos do cliente e o WebSocket na mesma porta (`process.env.PORT`), como o Render exige.
- **O servidor é a autoridade** sobre o relógio do jogo, as missões, os inventários, os eventos, a pontuação e o resultado dos minijogos (a rolagem do dado do Vibecoding acontece no servidor). O cliente manda intenções ("interagi com X", "terminei o minijogo Y com resultado Z") e o servidor valida o básico (está perto, o item existe).
- **Movimento**: o cliente move o próprio boneco localmente e manda a posição de 10 a 15 vezes por segundo. O servidor repassa, e os outros clientes interpolam. Não há antitrapaça além do básico, porque são 5 colegas.
- **Estado**: tudo em memória no servidor, numa sala única. Se o servidor reiniciar, a sessão se perde (aceitável).
- **Conteúdo**: missões, eventos, falas de NPCs, prompts do Vibecoding, pedidos do cliente e prêmios ficam em `content/*.json`, editáveis sem tocar no código.
- **Arte**: tilesets e sprites de pacotes **CC0/livres** (ex.: Kenney, ou pacotes de itch.io com licença que permite uso), complementados por sprites simples feitos para o projeto (ícones de dashboard, fogo, planilha). As licenças vão listadas num `CREDITS.md`. Sem música no início. Efeitos sonoros curtos CC0 são opcionais.
- **Mapa**: montado no Tiled (formato JSON), carregado pelo Phaser.
- **Deploy**: repositório no GitHub ligado a um Web Service do Render. Build: `npm install && npm run build`. Start: `npm start`.
- **Plano reserva**: `npm start` local mais `cloudflared tunnel --url http://localhost:PORT`, documentado no README.

## 6.1 Decisões complementares (escolhas do assistente após revisão)

- **De 2 a 5 jogadores**: o jogo funciona com quem estiver presente, e as regras se ajustam ao número de jogadores. A reunião exige `min(3, jogadores)`. Com 2 ou menos jogadores, cada foco de incêndio exige 1 pessoa. Os prêmios são um por jogador, sem repetir.
- **Entrada atrasada**: um nome novo pode entrar no meio da sessão, até o limite de 5, e começa com inventário vazio.
- **Facilitador**: quem aperta "Começar o expediente" vira **host** e também joga. O host tem um menu (tecla **P**) com **Pausar/Retomar**, **Pular para o próximo dia** e **Reiniciar sessão**. Se o host sair, o papel passa para o próximo jogador conectado.
- **Código da sala**: para entrar, além do nome, é preciso digitar um código combinado, definido na variável de ambiente `ROOM_CODE` do Render. Assim, quem só tem o link não entra.
- **Repositório privado** no GitHub. Editar as piadas significa mudar `content/*.json` e fazer commit, o que dispara um novo deploy no Render.

## 6.2 Entrega em fases (decidido pelo usuário)

Uma zona por vez, cada fase jogável e publicada no Render ao final.

- **Fase 1: base + Plantação de Dashboards.**
  - Lobby com nome, boneco e código da sala.
  - Mapa com a área central e a Plantação. As outras 4 zonas aparecem como "Em obras 🚧".
  - Multiplayer em tempo real, chat e emotes.
  - Relógio, os 5 dias e as telas de daily.
  - Menu do host.
  - Quadro de Missões com missões que usam só itens da Plantação: meta acumulada ("colher N dashboards") e presença simultânea ("Reunião de Alinhamento"). A entrega combinada entra quando houver itens de zonas diferentes.
  - Um evento aleatório que não depende de outra zona: "Reunião que podia ser um e-mail".
  - Cerimônia de encerramento com prêmios baseados nas estatísticas disponíveis.
  - Deploy no Render.
- **Fases seguintes:** uma zona por fase, na ordem que o usuário escolher, cada uma trazendo as missões e os eventos ligados a ela.
- **Piadas internas:** escritas junto com o usuário durante a construção de cada fase, em `content/*.json`. Não haverá página de edição.

## 7. Fica a cargo de quem constrói

- Valores de balanceamento: duração exata de cada minijogo, prazos, pontos, chance dos eventos e da "mudancinha". Tudo ajustável em config.
- Layout exato do mapa e posição das zonas.
- Quais pacotes de arte livres usar, desde que tenham licença compatível e não imitem um jogo existente.
- Detalhes visuais do HUD e das telas.
- Texto final das piadas, a partir dos exemplos deste documento. O time poderá editar depois.

## 8. Critério de sucesso

Num teste com 5 navegadores abertos (ou 5 pessoas), a sessão roda do lobby à cerimônia sem travar nem dessincronizar. Cada jogador entende o que fazer nos primeiros 2 minutos (há um cartaz "Como jogar" no lobby). Pelo menos uma missão de cada tipo e um evento aleatório acontecem numa sessão normal.
