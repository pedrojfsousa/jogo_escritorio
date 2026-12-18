# Surpresas no escritório: o personagem apronta (design)

## Intenção
Deixar o dia de descompressão mais engraçado: de vez em quando, **sem aviso**, algo acontece com o personagem de alguém do time (sai voando, desmaia, aparece uma barra de "instalando atualização"…) e uma **mensagem engraçada** aparece na tela de todo mundo. É a sátira do escritório "com vida própria": ninguém controla, todo mundo ri.

## Objetivos
- Acontece sozinho, durante o expediente, com uma pessoa sorteada por vez.
- **Todas as surpresas têm uma reação visual engraçada do personagem** (animação) e uma frase na tela. **Algumas** (uma ou outra) têm um efeito leve no jogo: ganhar ou perder poucos tokens, ou achar uns ⭐.
- O time inteiro vê a animação e a frase; quem foi sorteado ainda recebe o aviso do efeito, se houver.
- O host pode **ligar e desligar** as surpresas no Menu do host (ligadas por padrão).

## Não-objetivos
- Nada tira Moral, nem pontos ⭐ (efeitos de pontos só somam), nem perde entrega ou demanda. Nada atrapalha uma partida em andamento.
- Sem surpresas no lobby, na Daily, na cerimônia ou com o jogo pausado.
- Sem minigame novo e sem escolha do jogador.

## Abordagens consideradas
1. **Só texto** (frase na tela, sem animação): trivial, mas perde a graça de ver o boneco voar.
2. **Animação por quadros no cliente + sorteio no servidor (escolhida):** o servidor decide quem, o quê e o efeito; o cliente só desenha uma "pose" que vai de 0 a 1. Sem arte nova pesada e simples de testar.
3. Sprites novos por surpresa (boneco deitado, boneco encolhido…): bonito, mas muito trabalho de arte pixel para um efeito de 3 segundos.

## Decisões
- **Quando.** Em `phase === 'day'`, sem pausa. Um relógio de surpresas (`mishap.nextMs`) conta durante o expediente; ao zerar sorteia, aplica e reinicia entre **45 e 90 s** (`MISHAP_GAP_MIN_MS`, `MISHAP_GAP_MAX_MS`). Cada dia recomeça o relógio com 30 a 60 s de folga. Um dia de 10 min tem umas 8 a 10 surpresas.
- **Quem.** Entre quem está **elegível**: conectado, não parado (`frozen`), sem tarefa travando a tela (limpeza, entrevista, terminal do laboratório), fora de qualquer jogo da Sala de Descompressão, fora da lista de chamados de uma convocação e fora de uma surpresa em andamento. O sorteio evita repetir a mesma pessoa duas vezes seguidas quando há outra elegível, e evita repetir o mesmo tipo duas vezes seguidas.
- **O quê.** `content/surpresas.json`: lista de surpresas `{ id, anim, emoji, ms, weight, texts[], effect? }`. `anim` é uma destas animações fixas do cliente: `fly`, `faint`, `progress`, `grey`, `spin`, `vibrate`, `shrink`, `mute`, `look`. Várias surpresas podem usar a mesma animação com textos diferentes. `weight` (1 a 5, padrão 1) controla a chance. `ms` (2000 a 6000) é a duração. `texts` usam `{nome}` e **não usam gênero** (sem "lançado/lançada"). O carregamento recusa o arquivo se algo estiver fora do formato.
- **Efeito leve (opcional).** `effect: { tokens?: number; points?: number }`. `tokens` de −15 a +25 (nunca deixa a pessoa abaixo de 1 token e nunca a trava); `points` de 0 a 10 (só soma, por `addPoints`, e pode dar upgrade de plano como qualquer ⭐). Sem efeito em Moral. Quem recebe vê um aviso extra ("☕ +20 🪙").
- **Durante a surpresa** o personagem fica parado (`frozen`) pela duração, sem poder andar nem interagir. No fim, ele só volta a andar se **nada mais o estiver segurando** (convocação sentada, jogo da sala); o Fim do dia, o Reiniciar do host e a desconexão também encerram e soltam a pessoa.
- **O que a rede leva.** Evento novo `mishap` para todos: `{ playerId, anim, emoji, ms }`. A frase vai por aviso (toast) para todos, como as outras (`emit.toast(null, …)`), e o efeito, se houver, por um aviso só para a pessoa.
- **O cliente desenha.** Função pura `mishapPose(anim, t)` devolve a pose (`dx, dy, rot, sx, sy, alpha, gray`) para `t` de 0 a 1; **toda animação começa e termina na pose neutra** (sem sobrar boneco torto). A cena cria um "ator" (cópia do sprite do personagem) que segue a pose, esconde o sprite real e o nome enquanto dura, e mostra o emoji em balão grande em cima. Para o **próprio jogador** o ator evita brigar com a posição que o servidor reenvia a cada snapshot. `progress` desenha também uma barrinha de atualização sobre a cabeça.
- **Host.** Ação nova `toggle-surprises`; o estado `surprises: boolean` (ligado por padrão) vai no snapshot; o Menu do host ganha o botão "🎲 Surpresas: ligadas/desligadas". Desligar no meio de uma surpresa deixa a atual terminar.
- **Ajuda.** O README ganha a seção "Surpresas no escritório" e o texto da ajuda cita o botão do host; sem cartão de tutorial novo (a graça é ser surpresa).

## Fica para quem construir
Quantidade final de surpresas e frases (primeira leva: 10 surpresas com 1 a 3 frases cada, nenhuma com ano nem gênero), valores finos das poses, desenho da barra de atualização e da cor do "sem internet".
