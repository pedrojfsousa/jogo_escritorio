import { INTERACT_RADIUS } from '../../shared/constants';
import { MAP, isInside } from '../../shared/map';
import type { Snapshot } from '../../shared/types';

export type TutorialId = 'inicio' | 'plantacao' | 'tokens' | 'reuniao' | 'convocacao' | 'mudanca' | 'loja' | 'mina' | 'pantano' | 'laboratorio' | 'descompressao' | 'datalake';
export const TUTORIAL_ORDER: TutorialId[] = ['inicio', 'plantacao', 'tokens', 'reuniao', 'convocacao', 'mudanca', 'loja', 'mina', 'pantano', 'laboratorio', 'descompressao', 'datalake'];

const zoneRect = (id: string) => MAP.zones.find((z) => z.id === id)!.rect;

/** Cartões devidos agora (ainda não vistos), na ordem de TUTORIAL_ORDER. */
export function dueTutorials(
  s: Snapshot, me: { x: number; y: number } | null, myId: string | null, seen: ReadonlySet<TutorialId>,
): TutorialId[] {
  if (s.phase !== 'day' || s.paused || !me || !myId) return [];
  const p = s.players.find((x) => x.id === myId);
  const rules: Record<TutorialId, () => boolean> = {
    inicio: () => true,
    plantacao: () => s.plots.some((pl) => Math.hypot(pl.x - me.x, pl.y - me.y) <= INTERACT_RADIUS),
    tokens: () => !!p && p.tokens < p.tokensMax,
    reuniao: () => s.summon?.kind === 'alignment' && s.summon.calledIds.includes(myId),
    convocacao: () => s.summon?.kind === 'lecture' && s.summon.calledIds.includes(myId),
    mudanca: () => s.summon?.kind === 'change' && s.summon.calledIds.includes(myId),
    loja: () => Math.hypot(me.x - MAP.shop.x, me.y - MAP.shop.y) <= 2 * INTERACT_RADIUS,
    mina: () => isInside(zoneRect('mina'), me.x, me.y),
    pantano: () => isInside(zoneRect('processos'), me.x, me.y),
    laboratorio: () => isInside(zoneRect('vibecoding'), me.x, me.y),
    descompressao: () => isInside(zoneRect('descompressao'), me.x, me.y),
    datalake: () => Math.hypot(me.x - MAP.lake.head.x, me.y - MAP.lake.head.y) <= 2 * INTERACT_RADIUS,
  };
  return TUTORIAL_ORDER.filter((id) => !seen.has(id) && rules[id]());
}

const HOWTO: Record<string, { howTo: string; unit: string }> = {
  harvest: { howTo: 'Plante, regue e colha na Plantação (segure E nos canteiros)', unit: 'dashboards colhidos' },
  clean: { howTo: 'Minere na Mina e acerte o defeito na Estação de Limpeza', unit: 'dados limpos' },
  'clean-harvest': { howTo: 'Regue um canteiro com dados limpos 💎 e colha', unit: 'dashboards com dados limpos' },
  process: { howTo: 'No Pântano, entreviste os personagens, junte os post-its e monte o fluxo no Quadro', unit: 'processo mapeado' },
  align: { howTo: 'Quando chamarem a Reunião de Alinhamento, corram para a sala e segurem as peças na faixa', unit: 'reunião alinhada' },
  vibe: { howTo: 'No Laboratório, corra num terminal para revelar as frases e monte o prompt certo (1 por pessoa por dia)', unit: 'apps entregues' },
};

export function missionHowTo(type: string): { howTo: string; unit: string } {
  return HOWTO[type] ?? { howTo: '', unit: 'feitos' };
}

export const ICON_LEGEND: { icon: string; label: string; desc: string }[] = [
  { icon: '📦', label: 'Entregas', desc: 'Demandas do Jira que o time concluiu.' },
  { icon: '💪', label: 'Moral', desc: 'Humor do time. Alta, os tokens de todos recarregam mais rápido.' },
  { icon: '📊', label: 'Dashboards', desc: 'Dashboards que você colheu.' },
  { icon: '🎒', label: 'Mochila', desc: 'Arquivos de dados que você carrega (até 3).' },
  { icon: '📄', label: 'Dado bruto', desc: 'Saiu da Mina. Leve à Estação de Limpeza.' },
  { icon: '💎', label: 'Dado limpo', desc: 'Regar com ele faz o dashboard crescer 2× e dá bônus.' },
  { icon: '⚠️', label: 'Dado duvidoso', desc: 'Limpeza errada. Dá para limpar de novo (ou arriscar…).' },
  { icon: '🗂️', label: 'Processo do dia', desc: 'O fluxo a mapear no Pântano e quantas etapas já estão no quadro.' },
  { icon: '📝', label: 'Post-its', desc: 'Etapas que você coletou entrevistando. Algumas são falsas!' },
  { icon: '🔎', label: 'Dicas', desc: 'Suas dicas de ordem: só você vê. Conte para o time!' },
  { icon: '🐛', label: 'Bug', desc: 'Na corrida do Laboratório: bater tira 3 s.' },
  { icon: '🎁', label: 'Caixa surpresa', desc: 'Na corrida: frase do prompt, tokens, pontos ou mais tempo.' },
  { icon: '🟩', label: 'Lugar certo', desc: 'Na montagem do prompt: a frase está no lugar certo.' },
  { icon: '🟨', label: 'Lugar errado', desc: 'A frase é do prompt, mas vai em outro lugar.' },
  { icon: '⬛', label: 'Intrusa', desc: 'A frase não pertence a este prompt.' },
  { icon: '⭐', label: 'Pontos', desc: 'Seus pontos. A cada 50, seu plano de tokens cresce.' },
  { icon: '🪙', label: 'Tokens', desc: 'Energia para andar e agir. Parado, recarrega. Zerou? Espere encher.' },
  { icon: '🔁', label: 'Só uma mudancinha', desc: 'O pedido mudou: o time vai à Diretoria negociar o escopo.' },
  { icon: '🃏', label: 'Orçamento da Diretoria', desc: 'Balcão da Sala da Diretoria: 20 ⭐ por uma carta surpresa. Escolha 1 de 3.' },
  { icon: '🏓', label: 'Ping-pong da copa', desc: 'Sala de Descompressão, 2 pessoas: tela cheia, mexa a raquete (↑/↓, W/S ou mouse) até onde a bola vai.' },
  { icon: '🪑', label: 'Reestruturação', desc: 'Sala de Descompressão, 3 a 5 pessoas: quando a música para, E numa cadeira.' },
  { icon: '🕹️', label: 'Fliperama da caixa de entrada', desc: 'Sala de Descompressão, 1 pessoa: tela cheia, mexa a lixeira (←/→, A/D ou mouse) e apague os e-mails antes que a caixa encha.' },
  { icon: '🔥', label: 'Batata quente do chamado', desc: 'Sala de Descompressão, 3 a 5 pessoas: passe o chamado com E ou ←/→. Quem estiver com ele quando estourar assume a demanda.' },
  { icon: '🧑‍💼', label: 'Head de Dados', desc: 'No corredor, na porta do Data lake: E para perguntar. Custa 2 🪙 e ele sempre diz "final do ano". Pode ser tarefa individual do dia.' },
  { icon: '💸', label: 'Maior cliente', desc: 'Quem mais gastou ⭐ no Orçamento da Diretoria.' },
];
