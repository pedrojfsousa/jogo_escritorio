# Tutoriais na hora certa: design curto

Complementa os specs anteriores do Vale dos Dados.

## Intenção
O time joga uma vez só, ao vivo, no dia de descompressão. Ninguém pode perder os primeiros minutos tentando entender o jogo. Cada coisa nova é explicada **no momento em que a pessoa a encontra**, com um mini tutorial animado, e a ajuda continua disponível o tempo todo.

## Metas, não-metas e anti-metas
- **Metas:** cartões animados por assunto, mostrados na primeira vez; ajuda com a tecla H, com todos os cartões e a legenda dos ícones; dicas nos ícones do HUD; "Como fazer" em cada missão; lobby enxuto.
- **Não-metas:** tutorial jogável com passos obrigatórios; vídeos; tutoriais das zonas ainda fechadas.
- **Anti-metas:** um cartão travar o jogo de alguém, por exemplo durante a corrida de uma convocação; o mesmo cartão aparecer de novo para quem já viu; texto longo.

## Abordagens
| Abordagem | Troca | Decisão |
|---|---|---|
| **Na hora certa, durante o jogo** | Cada assunto aparece quando importa; o lobby fica curto | **Escolhida pelo usuário** |
| Tour guiado no lobby | Tudo de uma vez antes de começar; difícil de lembrar depois | Descartada |

## Como funciona
- **Cartões** (todos com animação curta em loop, 2 a 3 frases e botão "Entendi"):
  | id | Assunto | Aparece na primeira vez que… |
  |---|---|---|
  | `inicio` | Andar (WASD), interagir (E), Quadro de Missões, ajuda (H) | o primeiro dia começa |
  | `plantacao` | Plantar, regar e colher segurando E | a pessoa chega perto de um canteiro |
  | `tokens` | Tokens e ⭐ pontos, trava e upgrade de plano | os tokens da pessoa ficam abaixo do máximo |
  | `reuniao` | Reunião do quadro: todos na sala segurando E | uma missão de reunião está ativa e a pessoa entra na sala |
  | `convocacao` | Convocação: correr para a sala e apertar E na palestra | começa uma convocação que chama a pessoa |
  | `mina` | Minerar, limpar e regar com dados | a pessoa entra na Mina |
  | `pantano` | Entrevistar, passar (T), montar e validar | a pessoa entra no Pântano |
- **Não bloqueiam:** o cartão fica no canto inferior, não trava movimento nem teclas; fecha com "Entendi" ou Esc. Se outro ficar devido enquanto um está aberto, entra na fila. (*escolha do assistente, pela anti-meta da convocação.*)
- **Cada pessoa vê cada cartão uma vez**, lembrado no navegador (localStorage). Recarregar a página não repete.
- **Animações:** mini cenas em HTML/CSS usando os próprios desenhos do jogo (boneco, canteiro, bloco, post-it), tecla com animação de "apertar/segurar" e barra enchendo. Sem vídeo, sem arquivo novo de imagem.
- **Ajuda (H):** painel com a lista dos cartões (clicar mostra o cartão com a animação) e a **legenda dos ícones**: 📦 Entregas, 💪 Moral, 📊 dashboards, 🎒 mochila, 📄 bruto, 💎 limpo, ⚠️ duvidoso, 🗂️ processo do dia, 📝 post-its, ⭐ pontos, 🪙 tokens, 🔁 só uma mudancinha. Esc ou H fecha. Não abre com o chat aberto.
- **HUD:** cada linha ganha uma dica ao passar o mouse, com o mesmo texto da legenda.
- **Quadro de Missões:** cada missão ganha "Como fazer" e o progresso certo por tipo (hoje a missão de dados limpos diz "dashboards colhidos"):
  - colheita: "Plante, regue e colha na Plantação" · "N/M dashboards colhidos"
  - reunião: como hoje
  - dados limpos: "Minere na Mina e acerte o defeito na Estação de Limpeza" · "N/M dados limpos"
  - dashboard da diretoria: "Regue com dados limpos 💎 e colha" · "N/M dashboards com dados limpos"
- **Lobby:** "Como jogar" vira 3 linhas (andar, E, H para ajuda) e um botão "Ver tutorial" que abre a Ajuda.

## Decisões técnicas (escolhas do assistente)
- Só cliente; o servidor não muda.
- A decisão de "qual cartão está devido" fica numa função pura testada (`dueTutorials`), e os textos de "Como fazer" e da legenda num módulo puro testado. O resto é DOM, verificado no navegador.

## O que fica para quem constrói
- O desenho exato de cada animação e o texto final dos cartões (curto, no tom satírico do jogo).
