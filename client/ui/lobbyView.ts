// HTML do painel do pré-jogo. Com as dicas ligadas é o painel completo ("Como jogar" + tutorial);
// com as dicas desligadas vira uma barra compacta no topo, no centro, para não cobrir a Sala de Descompressão.
export interface LobbyViewOpts { confirming: boolean; compact: boolean; rules: string }

export function lobbyHtml({ confirming, compact, rules }: LobbyViewOpts): string {
  const action = confirming
    ? `<p><b>Todo mundo chegou?</b></p><button class="btn" data-a="go">Sim, começar!</button>
       <button class="btn secondary" data-a="no">Ainda não</button>`
    : '<button class="btn" data-a="start">☕ Começar o expediente</button>';
  const online = '<h3 class="online-title"></h3>\n    <ul class="online"></ul>';
  if (compact) return `<div class="lobby-action">${action}</div>\n    ${online}\n    ${rules}`;
  return `
    <h2>📋 Como jogar</h2>
    <ul class="howto">
      <li><b>WASD / setas</b>: andar · <b>E</b>: interagir com o que estiver perto</li>
      <li><b>H</b>: abre a ajuda a qualquer hora (com a legenda dos ícones)</li>
      <li>Cada coisa nova se explica na hora em que você chegar nela. 😉</li>
      <li>Atrapalhando a vista? Desligue <b>💡 Dicas</b> (canto de baixo à esquerda) para recolher este painel.</li>
    </ul>
    <button class="btn secondary" data-a="help">❓ Ver tutorial</button>
    ${rules}
    ${online}
    ${action}`;
}
