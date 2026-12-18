import type { TutorialId } from '../tutorial/logic';

const KEYS = [
  'avatar-0-right', 'avatar-1-down', 'avatar-2-down', 'avatar-3-down', 'plot-empty', 'plot-growing-1', 'plot-ready',
  'mine-block', 'station', 'npc-0', 'process-board', 'table', 'board', 'glow-clean', 'lab-terminal',
] as const;
type ArtKey = (typeof KEYS)[number];
const art = new Map<ArtKey, string>();

/** Guarda as texturas do jogo em base64 para usar nas cenas em HTML. */
export function initTutorialArt(src: (key: string) => string): void {
  for (const k of KEYS) if (!art.has(k)) art.set(k, src(k));
}

const img = (k: ArtKey, cls = '', style = '') => `<img class="tpx ${cls}" style="${style}" src="${art.get(k) ?? ''}" alt="">`;
const key = (k: string, cls = '', style = '') => `<span class="tkey ${cls}" style="${style}">${k}</span>`;
const bar = (cls: string, style = '') => `<span class="tbar ${cls}" style="${style}"><span></span></span>`;
/** Passos em sequência: cada um acende na sua vez (--i). */
const seq = (items: string[]) =>
  `<div class="tseq" style="--n:${items.length}">${items.map((h, i) => `<span class="tstep" style="--i:${i}">${h}</span>`).join('<span class="tarrow">→</span>')}</div>`;

export interface TutorialCard { title: string; html: string; lines: string[] }

export function renderTutorial(id: TutorialId): TutorialCard {
  switch (id) {
    case 'inicio':
      return {
        title: '👋 Bem-vindo ao expediente',
        html: `<div class="tstage">
          <div class="twasd">${key('W', 'k-w')}<br>${key('A', 'k-a')}${key('S', 'k-s')}${key('D', 'k-d')}</div>
          ${img('avatar-0-right', 'walk', 'left:110px;top:34px')}
          ${img('board', '', 'left:210px;top:30px')}
          ${key('E', 'press', 'left:178px;top:70px')}
        </div>`,
        lines: ['<b>WASD</b> ou setas para andar. <b>E</b> para interagir com o que estiver perto.',
          'Comece pelo <b>📌 Demandas do Jira</b>, no meio do escritório.',
          'Perdido? Aperte <b>H</b> a qualquer hora para ver a ajuda.'],
      };
    case 'plantacao':
      return {
        title: '🌱 Plantação de Dashboards',
        html: `<div class="tstage">
          ${img('avatar-0-right', '', 'left:70px;top:34px')}
          <span class="tgrow" style="left:120px;top:34px">${img('plot-empty', 'g0')}${img('plot-growing-1', 'g1')}${img('plot-ready', 'g2')}</span>
          ${key('E', 'hold', 'left:170px;top:30px')}
          ${bar('fill', 'left:110px;top:78px')}
        </div>`,
        lines: ['<b>Segure E</b> no canteiro: planta, rega e, quando estiver pronto, colhe.',
          'Sem água ele murcha 🥀. Regar o canteiro dos colegas dá ⭐.'],
      };
    case 'tokens':
      return {
        title: '🪙 Tokens e ⭐ pontos',
        html: `<div class="tstage">
          ${img('avatar-0-right', 'walk', 'left:40px;top:30px')}
          <span class="tlabel" style="left:40px;top:80px">🪙</span>${bar('drain', 'left:62px;top:84px')}
          <span class="tstar" style="left:200px;top:40px">⭐ +10</span>
        </div>`,
        lines: ['Andar e agir gastam <b>tokens</b>. Parado, eles recarregam (mais rápido com a Moral alta).',
          'Zerou? <b>⛔ Limite de uso atingido</b>: espere o plano encher.',
          'A cada 50 ⭐ seu plano cresce. 🚀'],
      };
    case 'reuniao':
      return {
        title: '🤝 Reunião de Alinhamento',
        html: `<div class="tstage">
          <div class="talign">
            <span class="tcol"><span class="tband" style="bottom:52%"></span><span class="tpiece p0"></span></span>
            <span class="tcol"><span class="tband" style="bottom:30%"></span><span class="tpiece p1"></span></span>
            <span class="tcol"><span class="tband" style="bottom:66%"></span><span class="tpiece p2"></span></span>
          </div>
          ${key('E', 'press', 'left:200px;top:30px')}
          ${bar('fill purple', 'left:30px;top:96px')}
        </div>`,
        lines: ['🔔 Chamou, todo mundo corre para a <b>Sala de Reunião</b>.',
          'Aperte <b>E</b> para segurar a sua peça na faixa. Com todas na faixa, a barra enche e o desenho se forma. Não gasta tokens!'],
      };
    case 'convocacao':
      return {
        title: '📣 O Diretor te chamou!',
        html: `<div class="tstage">
          ${img('avatar-0-right', 'run', 'left:20px;top:34px')}
          <span class="tpoint" style="left:150px;top:40px">➜</span>
          ${img('table', '', 'left:180px;top:40px')}
          ${key('E', 'mash', 'left:200px;top:4px')}
        </div>`,
        lines: ['Corra até a <b>Sala de Reunião</b> (siga a seta): chegar a tempo dá ⭐, atrasar tira.',
          'Na palestra, <b>aperte E</b> várias vezes: dá ⭐ e encurta a palestra. Andar até lá é de graça.'],
      };
    case 'mudanca':
      return {
        title: '🔁 Só uma mudancinha!',
        html: `<div class="tstage">
          ${img('avatar-0-right', 'run', 'left:20px;top:34px')}
          <span class="tpoint" style="left:150px;top:40px">➜</span>
          <span class="temoji" style="left:190px;top:34px">🏢</span>
          ${key('E', 'mash', 'left:200px;top:4px')}
        </div>`,
        lines: ['O cliente mudou o pedido! Corram para a <b>Sala da Diretoria</b> (siga a seta): chegar dá ⭐.',
          '<b>Aperte E</b> (ou clique em Negociar) para encher o medidor: cheio cancela a mudança, pela metade ela cai. Cada toque gasta 1 🪙 (chegue com tokens!) e há 25% de chance de o Diretor ser irredutível.'],
      };
    case 'loja':
      return {
        title: '🃏 Orçamento da Diretoria',
        html: `<div class="tstage">
          ${img('avatar-0-right', '', 'left:60px;top:34px')}
          ${img('table', '', 'left:130px;top:34px')}
          <span class="temoji" style="left:190px;top:30px">🃏</span>
          ${key('E', 'press', 'left:150px;top:70px')}
        </div>`,
        lines: ['No balcão da <b>Sala da Diretoria</b>, aperte <b>E</b>: <b>20 ⭐</b> compram uma carta surpresa. Escolha 1 de 3 (teclas 1–3).',
          'Tem de tudo: Moral, tokens, e-mail no lugar de palestra, escopo congelado… Gastar baixa o seu ranking, e quem mais gasta ganha o 💸.'],
      };
    case 'mina':
      return {
        title: '⛏️ Mina de Dados',
        html: `<div class="tstage">${seq([img('mine-block'), '<span class="temoji">📄</span>', img('station'), '<span class="temoji">💎</span>', `<span class="tglow">${img('plot-growing-1')}${img('glow-clean', 'over')}</span>`])}</div>`,
        lines: ['<b>Segure E</b> num bloco para minerar um arquivo 📄. Leve à <b>Estação de Limpeza</b> e aperte E.',
          'Acerte o defeito (teclas 1–3) e ganhe 💎 dados limpos.',
          'Regar com 💎 faz o dashboard crescer 2× mais rápido.'],
      };
    case 'pantano':
      return {
        title: '🗂️ Pântano dos Processos',
        html: `<div class="tstage">${seq([img('npc-0'), key('E'), '<span class="temoji">🐍💡</span>', '<span class="temoji">🔎</span>', img('process-board'), '<span class="temoji">✅</span>'])}</div>`,
        lines: ['<b>E</b> nos personagens abre a entrevista: guie a cobrinha até 3 💡 e fuja da enrolação. Vale post-it 📝 e uma dica 🔎 (até 2 por pessoa).',
          'Cada um vê só as próprias dicas: <b>conversem</b>! Arraste os post-its no Quadro e validem. <b>T</b> passa seus post-its.'],
      };
    case 'laboratorio':
      return {
        title: '💻 Laboratório de Vibecoding',
        html: `<div class="tstage">${seq([img('lab-terminal'), key('E'), '<span class="temoji">🚗🐛🎁</span>', '<span class="temoji">📜</span>', '<span class="temoji">🟩🟨⬛</span>', '<span class="temoji">🚀</span>'])}</div>`,
        lines: ['<b>E</b> num terminal abre a corrida (10 🪙): <b>← →</b> trocam de faixa. Desvie dos 🐛 e pegue as 🎁, que revelam as frases do prompt.',
          'Depois arraste as frases na ordem <b>Persona → Pedido → Detalhe → Exigência → Reclamação final</b> e envie (5 🪙). 🟩 certo, 🟨 lugar errado, ⬛ intrusa. Uma vez por dia!'],
      };
    case 'datalake':
      return {
        title: '🧑‍💼 Data lake em obras',
        html: `<div class="tstage">
          <span class="temoji" style="left:30px;top:30px">🧑‍💼</span>
          ${key('E', 'press', 'left:90px;top:34px')}
          <span class="temoji" style="left:160px;top:30px">💬</span>
          <span class="temoji" style="left:230px;top:30px">🚧🚪</span>
        </div>`,
        lines: ['No corredor, na porta do Data lake, está o <b>Head de Dados</b>. <b>E</b> para perguntar sobre o Data lake: cada pergunta custa <b>2 🪙</b> e ele precisa de uns 3 segundos entre uma e outra.',
          'Pode cair como <b>tarefa individual</b> do dia ("Arrancar uma previsão do Head de Dados"). A previsão é sempre a mesma, mas ele diz de jeitos diferentes. 😉'],
      };
    case 'descompressao':
      return {
        title: '🛋️ Sala de Descompressão',
        html: `<div class="tstage">
          <span class="temoji" style="left:40px;top:30px">🏓</span>
          ${key('E', 'press', 'left:100px;top:34px')}
          <span class="temoji" style="left:170px;top:30px">🎵🪑</span>
          <span class="temoji" style="left:260px;top:30px">🕹️🔥</span>
        </div>`,
        lines: ['Jogos para descomprimir: <b>🏓 Ping-pong</b> (2, em tela cheia: mexa a raquete com ↑/↓, W/S ou o mouse) <b>🪑 Reestruturação</b> (3 a 5: quando a música para, corra e E numa cadeira), <b>🕹️ Fliperama</b> (1: apague os e-mails com a lixeira) e <b>🔥 Batata quente</b> (3 a 5: passe o chamado com E ou ←/→ antes que estoure).',
          'Só dão <b>Moral</b> para o time quando a partida começa com as demandas do dia entregues. Antes disso, é só diversão (e o Jira está olhando).'],
      };
  }
}
