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

## Editar as piadas

Todos os textos ficam em `content/`:

| Arquivo | O que tem |
|---|---|
| `missions.json` | missões do quadro (colheita e reunião) e o texto da "mudancinha" |
| `events.json` | falas do palestrante da "Reunião que podia ser um e-mail" |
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
