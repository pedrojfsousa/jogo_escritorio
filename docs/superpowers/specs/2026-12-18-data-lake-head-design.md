# Data lake em obras: porta trancada e Head de Dados (design)

## Intenção
A última sátira do Vale dos Dados: o Data lake nunca fica pronto ("até o final do ano"). Uma **porta trancada** no corredor do Escritório Central e um **Head de Dados** que, quando você pergunta, responde sempre um "final do ano" diferente, **sem nunca dizer o ano**. Vira uma **tarefa individual secreta** do dia, ao lado de dashboard, mina e vibecoding. É a piada interna que fecha o jogo, para o time rir junto.

## Objetivos
- Porta do Data lake visível no corredor, **fora** da Sala de Descompressão, e que nunca abre.
- NPC "Head de Dados" que "aparece" (só na tela de quem chega perto) e responde perguntas.
- Conversa que pode continuar: cada E é uma nova pergunta e uma nova resposta, sem repetir a anterior.
- Tarefa individual nova "Arrancar uma previsão do Head de Dados" (3 a 5 perguntas, sorteado), com as mesmas recompensas e punição das outras tarefas individuais.

## Não-objetivos
- O Data lake **não** vira zona jogável; a porta é só cenário e piada.
- Sem minigame novo. O desafio é dosar tokens e esperar o intervalo entre perguntas.
- Sem tarefa em grupo (é individual, como pedido).

## Abordagens consideradas
1. **Só uma placa e um NPC que fala** (sem tarefa): simples, mas não entra nos desafios do dia.
2. **NPC + tarefa individual com custo em tokens e intervalo (escolhida):** reaproveita o sistema de tarefas e a mecânica de energia (tokens), sem código de minigame.
3. Minigame (ex.: "caçar a data" num labirinto de reuniões): mais divertido, bem mais trabalho, e o usuário pediu a mecânica de conversa.

## Decisões
- **Mapa.** A Sala da Diretoria sai da parede da direita e **fica centralizada** no Escritório Central: sala em x 17–22, y 21–28 (paredes em x=16 e x=23; porta em cima no tile (19,20), alinhada com a sala de reunião e o spawn). Sobram corredores de 2 tiles dos dois lados. Na parede leste (x=26), no tile (26,25), fica a **porta do Data lake** (parede continua sólida: é uma porta trancada, não uma passagem). O Head fica em (25,25), na frente dela; a placa de obras (texto atual da placa) vai para (25,23).
- **O Head "aparece".** Só no cliente: o sprite fica invisível e faz fade-in quando você chega a até 4 tiles, com um "!" em cima. Nenhum estado no servidor.
- **Pergunta.** E perto do Head (raio de interação). Só no expediente (`day`), sem pausa, e fora de jogo/entrevista/laboratório/limpeza/Daily. Fora do expediente: aviso "só atende em horário comercial".
- **Custo e ritmo.** Cada pergunta custa **2 tokens** (`LAKE_ASK_COST`) e tem **intervalo de 3 s** por pessoa (`LAKE_COOLDOWN_MS`). Sem tokens: o aviso padrão de limite. No intervalo: aviso do Head ocupado, **sem gastar token nem contar na tarefa**.
- **Resposta.** O servidor escolhe uma pergunta sua e uma resposta dele de `content/lake.json`, **sem repetir** a última e sem repetir enquanto houver frase nova na rodada (zera quando acabam). Manda só para quem perguntou. Nenhuma resposta pode ter número de 4 dígitos (o ano nunca aparece); o carregamento do conteúdo recusa o arquivo se aparecer.
- **Tarefa.** Novo tipo `lake` em `TaskType`; 3 a 5 perguntas (`TASK_AMOUNTS.lake`). Entra no sorteio ao lado de harvest/clean/vibe (4 tipos, máximo 3 por pessoa por dia, como hoje). Cada pergunta bem-sucedida conta; ao completar: toast "✅ Tarefa individual concluída: Arrancar uma previsão do Head de Dados", +Moral e +⭐ como as demais. Perguntar além do alvo continua permitido (e custando tokens).
- **Textos.** `content/lake.json`: `questions` (falas suas), `answers` (falas dele), `busy` (intervalo), `closed` (fora do expediente). Primeira leva minha; refinamos as piadas juntos no fim (provisórias até lá).
- **Interface.** Balão de conversa embaixo, no centro, com "Você: …" e "Head de Dados: …", que some em 6 s ou na próxima pergunta, e o prompt "E: Perguntar sobre o data lake" (mostra "Perguntar de novo" depois da primeira).
- **Ajuda.** Tutorial "na hora certa" ao chegar no Head, legenda de ícones (+1), Daily/ajuda e README atualizados.

## Fica para quem construir
Arte do Head (pixel simples: terno, gravata, óculos), arte da porta (reusar a textura de porta com faixa de obra), valores finos de fade e do balão, primeira leva de 12+ perguntas e 24+ respostas.
