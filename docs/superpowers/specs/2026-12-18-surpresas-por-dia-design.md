# Surpresas por dia (regra do lobby): design e plano

Pedido do usuário: "o admin pode escolher se ele quer surpresa e quantas por dia?". Hoje só existe ligar/desligar no Menu do host; a frequência é fixa (45 a 90 s). Aprovado em conversa: número nas **regras da sprint do lobby**, de 0 a 12, padrão 8, onde 0 desliga.

## Regras
- `SprintRules.surprises`: inteiro de 0 a `SURPRISES_MAX` (12); inválido vira `SURPRISES_DEFAULT` (8), como as outras regras.
- É um **teto do dia**: "até N". Surpresa sem ninguém elegível é adiada (tenta de novo em 5 s), não perdida; mas se o dia acabar antes, o total fica abaixo de N.
- Espaçamento: `média = (dayMinutes × 60 s) / (N + 1)`. Primeiro disparo do dia em 0,5 a 1,0 × média; depois, 0,7 a 1,3 × média, nunca menos que `MISHAP_MIN_GAP_MS` (10 s). Para quando `firedToday` chega em N. Com N = 0 nunca dispara.
- O botão 🎲 do Menu do host continua como interruptor rápido durante a sessão (sem mudar o número).
- A Daily do dia 1 e a ajuda explicam: "🎲 Até N surpresas por dia no escritório…" (só se N > 0).
- Substitui `MISHAP_GAP_MIN/MAX_MS` e `MISHAP_FIRST_MIN/MAX_MS` (fixos) pela fórmula acima.

## Tarefas
1. **Servidor:** constantes, `SprintRules.surprises`, `sanitizeRules`, `MishapState.firedToday`, `armMishaps`/gap/teto em `server/mishap.ts`; testes em `tests/server/mishap.test.ts`, `rules.test.ts`, `game.test.ts`.
2. **Cliente e docs:** campo "🎲 Surpresas por dia" em `client/ui/lobby.ts`, linha em `howItWorks`, README, teste de `howItWorks`.
