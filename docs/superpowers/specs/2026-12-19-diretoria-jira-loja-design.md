# Demandas do Jira, "Só uma mudancinha" na Diretoria e Orçamento da Diretoria (loja de cartas)

Spec de design. Projeto "Vale dos Dados". Escrito para quem vai planejar e construir; assume o código atual da `main`.

## Intenção

Dar função à **porta da Diretoria**, que hoje é só enfeite, e transformar duas partes mornas do jogo em momentos de equipe:

1. A "mudancinha" hoje é só um banner sem ação para o jogador (25% de chance de a meta crescer +2 quando o time está prestes a fechar uma demanda). Vira uma **convocação**: o time vai à Sala da Diretoria e **negocia o escopo apertando E**.
2. As ⭐ hoje só servem para o ranking. Ganham uso: uma **loja de cartas** na própria Sala da Diretoria, com um **destaque para quem mais gastou**.

Além disso, o "Quadro de Missões" passa a se chamar **"Demandas do Jira"**.

## Metas, não-metas

- Metas: a mudança de escopo é clara na tela e dá o que fazer; a loja cria uma escolha ("ranking ou ajudar o time?"); tudo cabe numa sessão de ~1 h com 5 pessoas.
- Não-metas: sem etiquetas de ticket ("DEMANDA-482"), sem novas tarefas individuais, sem mudar a regra de quando a mudança acontece (25% / 10% com processo mapeado, só uma vez por demanda), sem loja fora do expediente.
- Anti-meta: a negociação não pode ser obrigatória nem punir quem não vai; a loja não pode deixar alguém sem nada para fazer por falta de ⭐.

## Abordagens consideradas (mudança de escopo)

1. **Convocação reaproveitando o motor de convocações (escolhida).** Pouco código novo, já tem chamada, chegada, E e reentrada após F5.
2. Mecânica própria fora das convocações: mais liberdade, mas duplica regras de chegada, pausa, queda e reconexão.
3. Mudança que desfaz progresso: mais cruel, risco de frustrar; descartada.

Escolha do usuário: convocação para a sala, com aviso na tela, "apertando E ou clicando várias vezes na sala da diretoria para negociar".

## Parte A: Demandas do Jira + Sala da Diretoria + negociação

**A1. Renomear.** "Quadro de Missões" vira "Demandas do Jira" em todo texto visível (quadro, prompt de interação, tutorial, ajuda, README). Sem mudar regras.

**A2. Sala da Diretoria (mapa).** Sala fechada no Escritório Central, ~6×6 tiles, com a porta existente (`MAP.directorDoor`, tile 22,20) como entrada. Zona nova no mapa, com nome "Diretoria". Contém: a área de negociação (chão livre onde a chamada leva o time) e, na Parte B, o balcão da loja. O resto do mapa não muda.

**A3. Convocação "mudancinha" (`SummonKind` novo `'change'`).**
- Gatilho: o mesmo de hoje (demanda com `progress >= target`, sem `mudancinha`, tipo ≠ process/align, chance 25% / 10% com processo mapeado, caso especial do Laboratório mantido). Em vez de mudar a meta na hora, a demanda fica **em negociação**: não fecha nem muda enquanto a convocação roda.
- Só pode começar quando **não há outra convocação ativa**. Se houver, a demanda espera (continua pronta para fechar) e a chance é rolada depois que a convocação acabar.
- Chamados: **todos os conectados**. Chamada de 15 s para chegar à Sala da Diretoria (`SUMMON_CALL_MS`); depois, janela de negociação de ~20 s.
- Aviso na tela para todos (banner) com o texto da mudança (`mudancinhaText` da demanda) e o efeito em números ("+2 em 'Dashboard pra ontem'"). A mesma informação no painel da negociação.
- **Negociar:** dentro da sala, cada E (ou clique no botão "Negociar") soma ao **medidor compartilhado** de negociação, limitado a `LECTURE_MAX_TAPS_PER_S` por pessoa e com a mesma regra de tokens que os toques da palestra. Meta do medidor proporcional a quem chegou (valores iniciais: cheio = 60 toques por pessoa que chegou, metade = 30; ajustar jogando).
- **Resultado** ao fim da janela (ou quando alguém cancela o dia/reset/queda geral): medidor cheio → **mudança cancelada** (meta intacta, demanda fecha); ≥ metade → **extra reduzido** (+1, ou +1 no Laboratório); abaixo → **extra cheio** (+2, ou +1 no Laboratório, como hoje). Em todos os casos a demanda ganha o selo 🔁 e não rola mudança de novo.
- Quem chegou a tempo ganha `PTS_CHANGE_ARRIVE = 5` ⭐. Quem não chegou: sem penalidade. Sem efeito direto na Moral (a Moral muda pela demanda fechar ou falhar, como hoje).
- Fim do dia durante a negociação: resolve com o medidor atual.
- F5/queda e volta: o painel reabre no estado certo (mesmo padrão das outras convocações).
- Convocações planejadas (palestra, alinhamento) não começam enquanto a mudancinha roda; a que cair nesse intervalo começa assim que ela terminar, se ainda couber no dia.

**A4. Tela.** Painel da negociação (medidor, tempo, "Aperte E!"), banner de aviso, texto de ajuda/tutorial do novo momento (cartão automático na primeira vez, como os outros).

## Parte B: Orçamento da Diretoria (loja de cartas)

- **Onde/quando:** balcão dentro da Sala da Diretoria; só durante o expediente (`phase === 'day'`), fora de convocação ativa; mesma regra de distância e "E" das outras interações.
- **Compra:** preço fixo `CARD_PRICE = 20` ⭐, debitado dos `points` do jogador. Sem saldo, o painel avisa. O servidor sorteia **a carta** na hora do pagamento; o painel mostra 3 cartas viradas, o jogador escolhe uma (tecla 1–3 ou clique), o servidor revela a sorteada (a escolha é só teatro) e aplica o efeito imediatamente. Pode comprar de novo.
- **Cartas** (pesos de sorteio, ajustáveis):
  - ☕ Café pra todos: +5 de Moral (25)
  - 🔋 Recarga de tokens: enche os tokens de quem comprou (25)
  - 📧 Reunião que poderia ser e-mail: cancela a próxima convocação **planejada** do dia (20)
  - 🧊 Escopo congelado: a próxima mudancinha não acontece (a demanda fecha normal) (15)
  - 🎁 Brinde corporativo: nada acontece (piada: caneca) (10)
  - 💰 Bônus de produtividade: devolve 30 ⭐ (5)
  Efeitos de time (e-mail, escopo congelado) valem para o time inteiro, acumulam como contadores e **zeram no fim do dia** se não forem usados (decisão minha).
- **Destaque:** o servidor soma `spent` (⭐ gastas) por jogador. O jogador com **mais** `spent` (≥ 1 compra; empate fica com quem gastou primeiro) ganha 💸 ao lado do nome no ranking durante o jogo e o prêmio "Maior Cliente da Diretoria" na cerimônia (usa o mecanismo de prêmios por estatística: stat nova `spent`).
- **Ranking:** gastar reduz os `points`, e portanto o ranking. É o trade-off. O ranking mostra também ⭐ gastas de cada um só no 💸 (sem coluna extra).
- Reset da sessão zera `spent` e os contadores de efeito.

## Restrições

- O servidor é autoritativo: pagamento, sorteio, efeitos e medidor são decididos lá; o cliente só envia "comprar", "escolher carta N" e "negociar".
- Validar entrada como o resto (formas, limites, taxa). Handler novo dentro de `guard`.
- Textos em português do Brasil, sátira de situações, nunca de pessoas reais. Piadas das cartas, do banner e do painel serão escritas com o usuário.
- Testes automáticos para cada regra (servidor em Vitest; DOM por funções puras).
- Fluxo de trabalho: branch por parte, PR aberto pelo usuário; Parte A primeiro, Parte B depois.

## Fica com quem constrói

Layout exato da Sala da Diretoria dentro das paredes existentes; tamanho e posição do balcão; valores finais dos medidores e pesos das cartas; nomes das chaves de protocolo; visual das cartas viradas.

## Decisões do projetista (resolvidas depois da leitura do revisor; o usuário pode corrigir)

- **O time não para.** Só **aquela demanda** fica congelada na negociação (já está com `progress >= target`; novos progressos nela são ignorados até resolver). As outras demandas, as tarefas individuais e quem não foi à sala seguem normais. Quem **chega** à sala fica parado nela durante a janela, como na palestra (mesmo mecanismo de `frozen`).
- **Chegada e reentrada: copiar a palestra.** A chamada termina antes se todos os conectados chegaram; quem chega depois da chamada não conta nem toca nem ganha ⭐; a meta do medidor é fixada ao fim da chamada pelo número de quem chegou; quem cai e volta durante a janela é sentado na Sala da Diretoria (não na reunião) e continua contando como chegado.
- **Negociar é de graça (sem tokens),** como o alinhamento, só com o limite de toques por segundo. Assim ficar sem tokens nunca pune a equipe.
- **Demanda de Laboratório (`vibe`)**: as travas de hoje (meta já no teto ou ninguém pode vibecodar) são checadas **na hora do gatilho**. O extra "cheio" é +2 (+1 no Laboratório); o "reduzido" é a metade para baixo (1, ou 0 no Laboratório). O texto do banner usa o número do tipo.
- **Escopo congelado:** consumido na **próxima demanda elegível que chega ao gatilho** (antes de rolar os 25%), mesmo que a rolagem desse "não". Não interrompe uma negociação em andamento.
- **Reunião que poderia ser e-mail:** cancela a próxima **palestra** planejada; **nunca** o alinhamento (existe demanda que depende dele). Se não houver palestra pendente, a carta "estorna" os 20 ⭐ com uma piada.
- **Cartas:** ☕ respeita o teto de Moral; 🔋 enche só quem comprou, até o máximo dele; 💰 devolve 30 ⭐ e **não** reduz o gasto (o 💸 conta o bruto). "Fim do dia" = o mesmo gancho que já liquida as tarefas.
