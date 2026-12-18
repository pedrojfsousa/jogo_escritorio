import { CHAIRS_MIN, POTATO_MAX, POTATO_MIN } from '../../shared/constants';
import type { RelaxPublic } from '../../shared/types';
import { esc } from './dom';

const badge = (worth: boolean) => (worth
  ? '<span class="badge" title="As demandas do dia estavam entregues quando a partida começou.">💪 vale Moral</span>'
  : '<span class="badge" title="Só vale Moral partida que começa com as demandas do dia entregues.">😌 só diversão</span>');
const leave = '<button class="btn secondary" data-a="leave">Sair (Esc)</button>';

/** Painel da Sala de Descompressão (função pura, testável sem DOM). Vazio se o jogador não está em fila nem partida. */
export function relaxHtml(o: { relax: RelaxPublic; myId: string; names: Record<string, string> }): string {
  const { relax: r, myId } = o;
  const n = (id: string) => esc(o.names[id] ?? '?');
  const pm = r.pong.match;
  if (pm && pm.players.includes(myId)) {
    const [a, b] = pm.players;
    return `<div class="summon-title">🏓 Ping-pong da copa ${badge(pm.worth)}</div>
      <div class="relax-score">${n(a)} ${pm.score[0]} × ${pm.score[1]} ${n(b)}</div>
      <div class="hint">Rebatidas seguidas: ${pm.rally}. Mexa a raquete até a 📎 demanda.</div>${leave}`;
  }
  const cm = r.chairs.match;
  if (cm && cm.players.includes(myId)) {
    const out = cm.out.includes(myId);
    const phase = cm.phase === 'grab'
      ? '<div class="relax-grab">🪑 SENTA! <b>E</b> numa cadeira livre</div>'
      : '<div class="hint">🎵 A música está tocando… fique perto das cadeiras.</div>';
    const fired = cm.out.length ? `<div class="hint">Desligados: ${cm.out.map(n).join(', ')}</div>` : '';
    return `<div class="summon-title">🪑 Reestruturação · rodada ${cm.round} ${badge(cm.worth)}</div>
      ${out ? '<div class="hint">📦 Você foi desligado(a). Assista de longe.</div>' : phase}
      <div class="hint">${cm.chairs} cadeira(s) para ${cm.players.length - cm.out.length} pessoa(s).</div>${fired}${out ? '' : leave}`;
  }
  if (r.pong.queue.includes(myId)) {
    return `<div class="summon-title">🏓 Ping-pong da copa</div><div class="hint">Esperando um parceiro na mesa…</div>${leave}`;
  }
  if (r.chairs.queue.includes(myId)) {
    const q = r.chairs.queue;
    const ready = q.length >= CHAIRS_MIN;
    return `<div class="summon-title">🪑 Reestruturação</div>
      <div class="hint">Na fila (${q.length}/5): ${q.map(n).join(', ')}</div>
      ${ready ? '<button class="btn" data-a="start">Começar (E: começar)</button>' : `<div class="hint">Faltam ${CHAIRS_MIN - q.length} para começar.</div>`}${leave}`;
  }
  if (r.potato.queue.includes(myId)) {
    const q = r.potato.queue;
    const ready = q.length >= POTATO_MIN;
    return `<div class="summon-title">🔥 Batata quente do chamado</div>
      <div class="hint">Na fila (${q.length}/${POTATO_MAX}): ${q.map(n).join(', ')}</div>
      ${ready ? '<button class="btn" data-a="start">Começar (E: começar)</button>' : `<div class="hint">Faltam ${POTATO_MIN - q.length} para começar.</div>`}${leave}`;
  }
  return '';
}
