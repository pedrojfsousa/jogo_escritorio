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
export const SNAPSHOT_HZ = 10;
export const MOVE_SEND_HZ = 12;
export const INTERACT_RADIUS = 48;
export const HOLD_ACTION_MS = 1_000; // barra de progresso no cliente
export const GROW_MS = 90_000; // tempo molhado para ficar pronto
export const WATER_DURATION_MS = 30_000; // quanto dura uma regada
export const WITHER_DRY_MS = 60_000; // seco por isso → murcha
export const MEETING_HOLD_MS = 5_000;
export const MUDANCINHA_CHANCE = 0.25;
export const MUDANCINHA_EXTRA = 2;
export const MORAL_START = 50, MORAL_MIN = 0, MORAL_MAX = 100;
export const MORAL_MISSION_DONE = 10, MORAL_MISSION_FAILED = -10, MORAL_WITHERED = -5;
export const MORAL_EMOTE = 1, EMOTE_MORAL_CAP_PER_DAY = 5;
export const EVENT_FREEZE_MS = 20_000;
export const EVENT_WINDOW_MIN: [number, number] = [10 * 60, 16 * 60];
export const EMOTES = ['👍', '😂', '🔥', '☕', '🙃'] as const;
export const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'] as const;
