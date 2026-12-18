export const TILE = 32; // px de mundo por tile
export const MAP_W = 40, MAP_H = 30; // em tiles
export const MAX_PLAYERS = 5;
export const AVATAR_COUNT = 8;
export const NAME_MAX = 16;
export const DAYS = 5;
export const DAY_START_MIN = 9 * 60; // 9h
export const DAY_END_MIN = 18 * 60; // 18h
export const DAY_REAL_MS = 600_000; // 10 min reais por dia
export const DAILY_MS = 30_000;
// Regras da sprint (lobby)
export const INDIVIDUAL_TASKS_DEFAULT = 2, INDIVIDUAL_TASKS_MAX = 3;
export const SPRINT_DAYS_DEFAULT = 5, SPRINT_DAYS_MAX = 10;
export const DAY_MINUTES_DEFAULT = 10, DAY_MINUTES_MIN = 3, DAY_MINUTES_MAX = 20;
// Palestra do Diretor: Moral da chegada
export const MORAL_LECTURE_ON_TIME = 3, MORAL_LECTURE_LATE = -2;
// Tarefas individuais
export const MORAL_TASK_DONE = 3, MORAL_TASK_FAILED = -2, PTS_TASK_DONE = 5;
export const TASK_AMOUNTS: Record<'harvest' | 'clean' | 'vibe' | 'lake', [number, number]> = { harvest: [1, 3], clean: [1, 2], vibe: [1, 1], lake: [3, 5] };
export const SNAPSHOT_HZ = 10;
export const MOVE_SEND_HZ = 12;
export const INTERACT_RADIUS = 48;
export const HOLD_ACTION_MS = 1_000; // barra de progresso no cliente
export const GROW_MS = 90_000; // tempo molhado para ficar pronto
export const WATER_DURATION_MS = 30_000; // quanto dura uma regada
export const WITHER_DRY_MS = 60_000; // seco por isso → murcha
export const MUDANCINHA_CHANCE = 0.25;
export const MUDANCINHA_EXTRA = 2;
export const MORAL_START = 50, MORAL_MIN = 0, MORAL_MAX = 100;
export const MORAL_MISSION_DONE = 10, MORAL_MISSION_FAILED = -10, MORAL_WITHERED = -5;
export const MORAL_EMOTE = 1, EMOTE_MORAL_CAP_PER_DAY = 5;
export const EMOTES = ['👍', '😂', '🔥', '☕', '🙃'] as const;
export const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'] as const;

// Tokens do Claude
export const TOKENS_BASE = 100, TOKENS_CAP = 200;
export const TOKENS_UPGRADE_EVERY = 50, TOKENS_UPGRADE_STEP = 20;
export const TOKEN_PX_PER_TOKEN = 40;
export const TOKEN_ACTION_COST = 5;
export const TOKEN_TAP_COST = 1;
export const TOKEN_RECHARGE_PER_S = 3;
export const TOKEN_IDLE_MS = 1_000;
export const TELEPORT_PX = 160;
// Pontos
export const PTS_HARVEST = 10, PTS_SPEED_BONUS_MAX = 10;
export const SPEED_BONUS_FULL_FACTOR = 1.2, SPEED_BONUS_ZERO_FACTOR = 3;
export const PTS_WATER_OTHER = 3, PTS_CLEAR = 2;
export const PTS_SUMMON_ARRIVE = 10, PTS_SUMMON_FIRST = 5, PTS_SUMMON_LATE = -5;
export const LECTURE_TAPS_PER_POINT = 5;
// Convocação
export const SUMMON_WINDOW_MIN: [number, number] = [9 * 60 + 30, 17 * 60];
export const SUMMON_MIN_GAP_MIN = 120;
export const SUMMON_ALL_CHANCE = 0.5;
export const SUMMON_CALL_MS = 15_000;
export const LECTURE_MS = 20_000, LECTURE_MIN_MS = 5_000;
export const LECTURE_TAPS_PER_CUT = 30, LECTURE_CUT_MS = 2_000;
export const LECTURE_MAX_TAPS_PER_S = 12;

// Reunião de Alinhamento (evento surpresa em grupo)
/** Orçamento da Diretoria (loja de cartas). */
export const CARD_PRICE = 20, CARD_BONUS_PTS = 30, CARD_MORAL_CAFE = 5, CARD_CHOICES = 3;
export const CARD_WEIGHTS = { cafe: 25, recarga: 25, email: 20, escopo: 15, brinde: 10, bonus: 5 } as const;
/** Mudancinha na Diretoria: janela de negociação e metas do medidor (por pessoa que chegou). */
export const NEGOTIATE_MS = 20_000;
export const NEGOTIATE_TAPS_FULL = 60, NEGOTIATE_TAPS_HALF = 30;
/** Chance de o Diretor não ceder, mesmo com o medidor na metade ou cheio. */
export const NEGOTIATE_STUBBORN_CHANCE = 0.25;
export const PTS_CHANGE_ARRIVE = 5;
export const ALIGN_TIME_MS = 30_000;
/** Tempo somado com todas as peças na faixa para alinhar. */
export const ALIGN_HOLD_MS = 4_000;
/** Desenho formado na tela, todos ainda sentados. */
export const ALIGN_SHOW_MS = 3_000;
/** Meia-largura da faixa-alvo (altura vai de 0 a 1). */
export const ALIGN_MARGIN = 0.08;
export const ALIGN_FALL_PER_S = 0.35;
export const ALIGN_TAP_LIFT = 0.07;
export const ALIGN_START_Y = 0.2;
export const ALIGN_CENTER_MIN = 0.3;
export const ALIGN_CENTER_MAX = 0.85;
/** Distância mínima, em minutos do jogo, entre o alinhamento e uma palestra. */
export const ALIGN_GAP_MIN = 60;
export const PTS_ALIGN = 10;
export const MORAL_ALIGN = 8;
export const MORAL_ALIGN_FAIL = -5;

// Mina de Dados
export const MINE_BLOCKS = 12;
export const BLOCK_RESPAWN_MS = 60_000;
export const BAG_DATA_MAX = 3;
export const CLEAN_TIME_MS = 5_000;
export const CLEAN_RESULT_MS = 1_500; // só cliente
export const CLEAN_OPTIONS = 3;
export const PTS_MINE = 1, PTS_CLEAN_OK = 5, PTS_BOOST_HARVEST = 5, PTS_DUBIOUS_WATER = 5;
export const BOOST_GROWTH_MULT = 2;
export const MORAL_DUBIOUS_HARVEST = -3;
export const DUBIOUS_DASHBOARD_NAME = '📉 Dashboard com número errado';

// Pântano dos Processos
export const PROCESS_STEPS = 5, PROCESS_FAKES = 2;
export const NPC_COUNT = 4;
export const TOKENS_INTERVIEW = 5;
export const PTS_INTERVIEW = 1, PTS_DISCARD_FAKE = 2, PTS_PROCESS_PER_POSTIT = 5;
export const MORAL_PROCESS_DONE = 10;
export const MUDANCINHA_CHANCE_MAPPED = 0.10;
export const VALIDATE_COOLDOWN_MS = 5_000;
export const POSTIT_HOLD_OFFLINE_MS = 30_000;

// Pântano v2: entrevista em cobrinha e dicas de ordem
export const INTERVIEW_TIME_MS = 20_000;
export const INTERVIEW_GOAL = 3;
export const INTERVIEW_GRID_W = 16;
export const INTERVIEW_GRID_H = 10;
export const INTERVIEW_TICK_MS = 180;
/** Vitória mais rápida que o servidor aceita. */
export const INTERVIEW_MIN_MS = 2_000;
/** Folga depois do tempo do minijogo para o resultado chegar. */
export const INTERVIEW_GRACE_MS = 2_000;
export const HINTS_PER_PLAYER = 2;
export const BOARD_RADIUS = 80; // px; o quadro é maior que um canteiro
export const ASIDE_CHANCE = 0.3;
export const PROCESS_HEADLINE = 'Processo mapeado com sucesso: ninguém o segue';

// Laboratório de Vibecoding
export const LAB_RACE_COST = 10, LAB_RACE_MS = 30_000, LAB_BUG_PENALTY_MS = 3_000;
export const LAB_BOX_TOKENS = 15, LAB_BOX_POINTS = 3, LAB_BOX_TIME_MS = 5_000, LAB_ALL_REVEALED_PTS = 5;
export const LAB_SEND_COST = 5, LAB_MAX_SENDS = 6;
export const LAB_PTS_BY_TRY = [30, 25, 20, 15, 10, 5];
export const LAB_BOX_GAP_MS = 400, LAB_MAX_BOXES = 40, LAB_RACE_GRACE_MS = 2_000, LAB_TIME_BOX_MAX = 6;
export const LAB_BOX_WEIGHTS = { phrase: 55, tokens: 15, points: 15, time: 15 } as const;
export const LAB_SLOTS = 5, LAB_FAKES = 2, LAB_MIN_REQUESTS = 3;

// Sala de Descompressão
export const RELAX_MORAL_CAP_PER_DAY = 10;
export const RELAX_QUEUE_RADIUS = 2 * INTERACT_RADIUS;
export const PONG_FIRST_MS = 1600, PONG_SPEEDUP = 0.93, PONG_MIN_MS = 650, PONG_EARLY_MS = 300, PONG_LATE_MS = 600;
export const PONG_PADDLE_HALF = 0.09, PONG_BALL_HALF = 0.015, PONG_REACH_SLACK = 0.04, PONG_MAX_DY = 1.4, PONG_SERVE_DY = 0.6, PONG_PADDLE_SPEED = 1.6;
export const PONG_POINTS = 5, PONG_SERVE_MS = 1500, PONG_LONG_RALLY = 10, MORAL_PONG = 1, MORAL_PONG_RALLY = 1;
export const CHAIRS_MIN = 3, CHAIRS_MAX = 5, CHAIRS_MUSIC_MIN_MS = 5000, CHAIRS_MUSIC_MAX_MS = 12000, CHAIRS_GRAB_MS = 8000, MORAL_CHAIRS = 3;

// Sala de Descompressão, Parte 2a
export const ARCADE_MS = 60000, ARCADE_GRACE_MS = 3000, ARCADE_MIN_MS = 2000, ARCADE_TARGET = 25, ARCADE_INBOX_MAX = 10;
export const ARCADE_FIRST_GAP_MS = 1100, ARCADE_GAP_DECAY = 0.97, ARCADE_MIN_GAP_MS = 350, ARCADE_RE_EVERY = 10, ARCADE_RE_VALUE = 3, MORAL_ARCADE = 1;
export const POTATO_MIN = 3, POTATO_MAX = 5, POTATO_MIN_MS = 10000, POTATO_MAX_MS = 25000, POTATO_FLY_MS = 300, MORAL_POTATO = 2;

/** Head de Dados (Data lake em obras): custo por pergunta, intervalo entre perguntas e distância em que ele "aparece". */
export const LAKE_ASK_COST = 2, LAKE_COOLDOWN_MS = 3000, LAKE_APPEAR_TILES = 4;

/** Surpresas no escritório: algo engraçado acontece com o personagem de alguém. */
export const MISHAP_ANIMS = ['fly', 'faint', 'progress', 'grey', 'spin', 'vibrate', 'shrink', 'mute', 'look'] as const;
export type MishapAnim = typeof MISHAP_ANIMS[number];
/** Surpresas por dia (regra do lobby; 0 desliga) e o menor intervalo entre duas, em dias curtos com muitas. */
export const SURPRISES_DEFAULT = 8, SURPRISES_MAX = 12, MISHAP_MIN_GAP_MS = 10000;
export const MISHAP_MIN_MS = 2000, MISHAP_MAX_MS = 6000, MISHAP_RETRY_MS = 5000;
export const MISHAP_TOKENS_MIN = -15, MISHAP_TOKENS_MAX = 25, MISHAP_POINTS_MAX = 10, MISHAP_WEIGHT_MAX = 5;
