/** HTML do Menu do host: depende só do estado do menu, para não redesenhar a cada atualização. */
export function hostMenuHtml(o: { paused: boolean; ceremony: boolean; confirmReset: boolean; surprises: boolean }): string {
  if (o.confirmReset) {
    return `<h2>👑 Menu do host</h2>
    <p><b>Reiniciar a sessão?</b> Todo o progresso some (pontos, Moral, entregas, tarefas) e todos voltam ao lobby para começar do zero.</p>
    <div class="host-actions">
      <button class="btn danger" data-a="reset-yes">Sim, reiniciar do zero</button>
      <button class="btn secondary" data-a="reset-no">Cancelar</button>
    </div>`;
  }
  return `<h2>👑 Menu do host</h2>
    <div class="host-actions">
      ${o.ceremony ? '' : `<button class="btn" data-a="${o.paused ? 'resume' : 'pause'}">${o.paused ? '▶ Retomar' : '⏸ Pausar'}</button>
      <button class="btn secondary" data-a="skip-day">⏭ Pular para o próximo dia</button>`}
      ${o.ceremony ? '' : `<button class="btn secondary" data-a="toggle-surprises">🎲 Surpresas: ${o.surprises ? 'ligadas' : 'desligadas'}</button>`}
      <button class="btn danger" data-a="reset">🔄 Reiniciar sessão</button>
      <button class="btn secondary" data-a="close">Fechar</button>
    </div>
    <p class="hint">P ou Esc para fechar</p>`;
}
