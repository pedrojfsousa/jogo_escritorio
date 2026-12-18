import Phaser from 'phaser';
import { AVATAR_COUNT } from '../shared/constants';

/** Paletas dos bonecos: [cabelo, camisa, calça, pele]. */
export const AVATARS: [number, number, number, number][] = [
  [0x3b2417, 0x3f7fd9, 0x2f3542, 0xf1c27d],
  [0xd9a441, 0xe0566b, 0x3d3d6b, 0xffdbac],
  [0x111111, 0x2bb673, 0x4a3b2a, 0x8d5524],
  [0xa83232, 0xf2c94c, 0x2f3542, 0xf1c27d],
  [0x6b4f2a, 0x9b59b6, 0x22313f, 0xc68642],
  [0xe8e8e8, 0x16a085, 0x5b4636, 0xffdbac],
  [0x2c1a0e, 0xff8c42, 0x1f2a44, 0xe0ac69],
  [0x7d3cff, 0x34495e, 0x6b6b6b, 0xf1c27d],
];

type G = Phaser.GameObjects.Graphics;
const px = (g: G, color: number, x: number, y: number, w: number, h: number, alpha = 1) => {
  g.fillStyle(color, alpha);
  g.fillRect(x, y, w, h);
};

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void) {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** Ruído determinístico para salpicar pixels. */
function specks(g: G, color: number, seed: number, n: number, size = 32) {
  let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    const x = Math.floor((s / 233280) * size);
    s = (s * 9301 + 49297) % 233280;
    const y = Math.floor((s / 233280) * size);
    px(g, color, x, y, 2, 2);
  }
}

function drawAvatar(g: G, i: number, dir: 'down' | 'up' | 'left' | 'right') {
  const [hair, shirt, pants, skin] = AVATARS[i];
  px(g, 0x000000, 8, 28, 16, 3, 0.25); // sombra
  px(g, pants, 11, 23, 4, 6); px(g, pants, 17, 23, 4, 6);
  px(g, 0x222222, 11, 28, 4, 2); px(g, 0x222222, 17, 28, 4, 2);
  px(g, shirt, 9, 14, 14, 10);
  px(g, skin, 7, 15, 2, 7); px(g, skin, 23, 15, 2, 7);
  px(g, skin, 10, 3, 12, 11);
  px(g, hair, 9, 1, 14, 5);
  if (dir === 'up') {
    px(g, hair, 9, 1, 14, 12);
  } else if (dir === 'down') {
    px(g, hair, 9, 3, 2, 6); px(g, hair, 21, 3, 2, 6);
    px(g, 0x1b1b1b, 13, 8, 2, 2); px(g, 0x1b1b1b, 17, 8, 2, 2);
    px(g, 0xc0392b, 15, 11, 2, 1);
  } else if (dir === 'left') {
    px(g, hair, 17, 3, 6, 8);
    px(g, 0x1b1b1b, 11, 8, 2, 2);
  } else {
    px(g, hair, 9, 3, 6, 8);
    px(g, 0x1b1b1b, 19, 8, 2, 2);
  }
}

/** Gráfico de barras crescendo do canteiro. */
function bars(g: G, heights: number[], colors: number[]) {
  heights.forEach((h, k) => px(g, colors[k % colors.length], 7 + k * 5, 22 - h, 4, h));
}

export function generateTextures(scene: Phaser.Scene): void {
  make(scene, 'tile-grass', 32, 32, (g) => { px(g, 0x5a9e4b, 0, 0, 32, 32); specks(g, 0x4c8a3f, 7, 10); specks(g, 0x6fb35c, 13, 6); });
  make(scene, 'tile-grass-dark', 32, 32, (g) => { px(g, 0x3f6e35, 0, 0, 32, 32); specks(g, 0x355d2d, 7, 10); });
  make(scene, 'tile-floor', 32, 32, (g) => {
    px(g, 0xc9a46b, 0, 0, 32, 32);
    [0, 8, 16, 24].forEach((y) => px(g, 0xb08d58, 0, y, 32, 1));
    px(g, 0xb08d58, 12, 0, 1, 8); px(g, 0xb08d58, 26, 8, 1, 8); px(g, 0xb08d58, 6, 16, 1, 8); px(g, 0xb08d58, 20, 24, 1, 8);
  });
  make(scene, 'tile-carpet', 32, 32, (g) => { px(g, 0x6c4a8f, 0, 0, 32, 32); specks(g, 0x7b58a0, 3, 8); });
  make(scene, 'tile-wall', 32, 32, (g) => {
    px(g, 0x4b4f63, 0, 0, 32, 32);
    [0, 8, 16, 24].forEach((y, r) => {
      px(g, 0x3a3d4d, 0, y, 32, 1);
      for (let x = r % 2 ? 0 : 8; x < 32; x += 16) px(g, 0x3a3d4d, x, y, 1, 8);
    });
    px(g, 0x5c6178, 0, 0, 32, 2);
  });
  make(scene, 'plot-empty', 32, 32, (g) => {
    px(g, 0x6b4423, 2, 4, 28, 24);
    [9, 15, 21].forEach((y) => px(g, 0x553519, 4, y, 24, 2));
  });
  const soil = (g: G) => { px(g, 0x6b4423, 2, 4, 28, 24); px(g, 0x553519, 4, 22, 24, 2); };
  make(scene, 'plot-growing-0', 32, 32, (g) => { soil(g); [9, 16, 23].forEach((x) => { px(g, 0x7ed957, x, 17, 2, 5); px(g, 0x7ed957, x - 2, 16, 2, 2); }); });
  make(scene, 'plot-growing-1', 32, 32, (g) => { soil(g); bars(g, [4, 7, 5, 8], [0x7ed957, 0x5ab3e8]); });
  make(scene, 'plot-growing-2', 32, 32, (g) => { soil(g); bars(g, [8, 12, 9, 14], [0x7ed957, 0x5ab3e8]); });
  make(scene, 'plot-ready', 32, 32, (g) => {
    soil(g);
    px(g, 0xffffff, 5, 5, 1, 18); px(g, 0xffffff, 5, 22, 23, 1);
    bars(g, [9, 15, 11, 17], [0x3f7fd9, 0xf2c94c, 0xe0566b, 0x2bb673]);
    px(g, 0xfff6a8, 26, 3, 2, 2); px(g, 0xfff6a8, 3, 2, 2, 2); px(g, 0xffffff, 28, 9, 1, 1);
  });
  make(scene, 'plot-withered', 32, 32, (g) => {
    soil(g);
    px(g, 0x8a8a7a, 8, 16, 4, 6); px(g, 0x8a8a7a, 10, 14, 4, 3);
    px(g, 0x8a8a7a, 16, 18, 4, 4); px(g, 0x8a8a7a, 23, 15, 4, 7); px(g, 0x8a8a7a, 25, 13, 4, 3);
    px(g, 0xdddddd, 3, 5, 1, 6, 0.6); px(g, 0xdddddd, 3, 5, 6, 1, 0.6);
  });
  make(scene, 'icon-thirsty', 12, 14, (g) => {
    px(g, 0x5ab3e8, 5, 0, 2, 2); px(g, 0x5ab3e8, 4, 2, 4, 3); px(g, 0x5ab3e8, 2, 5, 8, 6); px(g, 0x5ab3e8, 3, 11, 6, 2);
    px(g, 0xffffff, 4, 6, 2, 2);
  });
  make(scene, 'board', 32, 40, (g) => {
    px(g, 0x5b3a1e, 4, 24, 3, 16); px(g, 0x5b3a1e, 25, 24, 3, 16);
    px(g, 0x8b5a2b, 0, 2, 32, 24); px(g, 0x6e4522, 0, 2, 32, 2);
    px(g, 0xfaf3dd, 4, 6, 8, 10); px(g, 0xfff3a3, 14, 5, 7, 8); px(g, 0xd6f0ff, 23, 7, 6, 9); px(g, 0xffd6e0, 13, 15, 9, 7);
    px(g, 0xe74c3c, 7, 6, 2, 2); px(g, 0xe74c3c, 17, 5, 2, 2); px(g, 0xe74c3c, 25, 7, 2, 2);
  });
  make(scene, 'sign-obras', 32, 32, (g) => {
    px(g, 0x5b3a1e, 14, 18, 4, 14);
    px(g, 0xf39c12, 2, 4, 28, 14);
    for (let x = 2; x < 30; x += 8) px(g, 0x222222, x, 4, 4, 14);
    px(g, 0x222222, 2, 4, 28, 1); px(g, 0x222222, 2, 17, 28, 1);
  });
  make(scene, 'door', 32, 32, (g) => {
    px(g, 0x3b2a1a, 4, 0, 24, 32); px(g, 0x5b3a1e, 6, 2, 20, 30);
    px(g, 0xf2c94c, 21, 16, 3, 3); px(g, 0xd4af37, 9, 5, 14, 5);
  });
  make(scene, 'lake-door', 32, 32, (g) => {
    px(g, 0x3b2a1a, 4, 0, 24, 32); px(g, 0x5b3a1e, 6, 2, 20, 30);
    px(g, 0xf2c94c, 21, 16, 3, 3); px(g, 0xd4af37, 9, 5, 14, 5);
    // fita de obra cruzando a porta
    px(g, 0xf39c12, 2, 12, 28, 5); for (let x = 2; x < 30; x += 8) px(g, 0x222222, x, 12, 4, 5);
    px(g, 0xf39c12, 2, 21, 28, 5); for (let x = 6; x < 30; x += 8) px(g, 0x222222, x, 21, 4, 5);
  });
  make(scene, 'head-dados', 32, 32, (g) => {
    px(g, 0x000000, 8, 28, 16, 3, 0.25);
    px(g, 0x1f2a36, 11, 23, 4, 6); px(g, 0x1f2a36, 17, 23, 4, 6);
    px(g, 0x1f2a36, 9, 14, 14, 10); px(g, 0xffffff, 14, 14, 4, 6); px(g, 0x2c7be5, 15, 15, 2, 8); // terno, camisa e gravata azul
    px(g, 0xf1c27d, 7, 15, 2, 7); px(g, 0xf1c27d, 23, 15, 2, 7);
    px(g, 0xf1c27d, 10, 3, 12, 11); px(g, 0x7f8c8d, 9, 1, 14, 5);
    px(g, 0x1b1b1b, 11, 7, 4, 3); px(g, 0x1b1b1b, 17, 7, 4, 3); px(g, 0xbfe3ff, 12, 8, 2, 1); px(g, 0xbfe3ff, 18, 8, 2, 1); // óculos
    px(g, 0xffffff, 20, 17, 5, 7); px(g, 0x2b2118, 21, 19, 3, 1); px(g, 0x2b2118, 21, 21, 3, 1); // prancheta
  });
  make(scene, 'table', 96, 40, (g) => {
    px(g, 0x000000, 4, 34, 88, 5, 0.2);
    px(g, 0x7a4a24, 0, 6, 96, 26); px(g, 0x93602f, 0, 6, 96, 4);
    px(g, 0xffffff, 14, 14, 10, 7); px(g, 0xffffff, 60, 16, 10, 7); px(g, 0x6b4423, 40, 12, 6, 6);
  });
  make(scene, 'relax-floor', 32, 32, (g) => { px(g, 0x8fb8a8, 0, 0, 32, 32); px(g, 0x9cc5b5, 0, 0, 16, 16); px(g, 0x9cc5b5, 16, 16, 16, 16); });
  make(scene, 'pong-table', 96, 44, (g) => {
    px(g, 0x000000, 6, 38, 84, 5, 0.2);
    px(g, 0x1f6f4a, 0, 6, 96, 30); px(g, 0xffffff, 0, 6, 96, 2); px(g, 0xffffff, 0, 34, 96, 2);
    px(g, 0xffffff, 47, 2, 2, 36); px(g, 0x333333, 46, 0, 4, 4); px(g, 0x333333, 46, 36, 4, 4);
  });
  make(scene, 'radio', 32, 32, (g) => {
    px(g, 0x000000, 6, 28, 20, 3, 0.25);
    px(g, 0x2b2b2b, 4, 8, 24, 20); px(g, 0x555555, 6, 10, 9, 9); px(g, 0x555555, 17, 10, 9, 9);
    px(g, 0x999999, 8, 12, 5, 5); px(g, 0x999999, 19, 12, 5, 5); px(g, 0xe0566b, 13, 22, 6, 3); px(g, 0x888888, 6, 4, 20, 3);
  });
  make(scene, 'arcade', 32, 40, (g) => {
    px(g, 0x000000, 4, 36, 24, 3, 0.25);
    px(g, 0x2a1a3a, 4, 2, 24, 34); px(g, 0xc2337a, 4, 2, 24, 4); px(g, 0x111111, 7, 8, 18, 12);
    px(g, 0xff4fa3, 10, 11, 3, 3); px(g, 0x3d8bff, 17, 15, 5, 2); px(g, 0x3a2a4a, 6, 22, 20, 6);
    px(g, 0xffd23d, 9, 24, 3, 3); px(g, 0x3ddc84, 19, 24, 3, 3); px(g, 0xff8a3d, 23, 24, 2, 2);
  });
  make(scene, 'potato-rug', 48, 32, (g) => {
    px(g, 0x7a2e2e, 4, 6, 40, 20); px(g, 0xa84444, 6, 8, 36, 16); px(g, 0xd8a24a, 10, 12, 28, 8);
    px(g, 0x2b2b2b, 20, 12, 8, 8); px(g, 0xff8a3d, 26, 9, 3, 3); px(g, 0xffd23d, 28, 7, 2, 2);
  });
  make(scene, 'chair', 32, 32, (g) => {
    px(g, 0x000000, 8, 28, 16, 3, 0.25);
    px(g, 0x3a5f8f, 8, 4, 16, 12); px(g, 0x4a72a8, 8, 16, 16, 6); px(g, 0x222222, 9, 22, 2, 7); px(g, 0x222222, 21, 22, 2, 7);
  });
  make(scene, 'npc-speaker', 32, 32, (g) => {
    px(g, 0x000000, 8, 28, 16, 3, 0.25);
    px(g, 0x222831, 11, 23, 4, 6); px(g, 0x222831, 17, 23, 4, 6);
    px(g, 0x2c3e50, 9, 14, 14, 10); px(g, 0xffffff, 14, 14, 4, 5); px(g, 0xc0392b, 15, 15, 2, 6);
    px(g, 0xf1c27d, 10, 3, 12, 11); px(g, 0x7f8c8d, 9, 1, 14, 4);
    px(g, 0x1b1b1b, 13, 8, 2, 2); px(g, 0x1b1b1b, 17, 8, 2, 2);
  });
  // Mina de Dados
  make(scene, 'mine-floor', 32, 32, (g) => { px(g, 0x4a4038, 0, 0, 32, 32); specks(g, 0x3b322b, 5, 12); specks(g, 0x5c5047, 11, 8); });
  make(scene, 'mine-block', 32, 32, (g) => {
    px(g, 0x000000, 3, 27, 26, 4, 0.25);
    px(g, 0x6d6a75, 2, 6, 28, 22); px(g, 0x85818f, 4, 4, 22, 6); px(g, 0x55525c, 2, 22, 28, 6);
    // planilha incrustada
    px(g, 0xeaf7ea, 9, 10, 14, 10); px(g, 0x2bb673, 9, 10, 14, 2);
    for (let y = 14; y < 20; y += 3) px(g, 0x9fc9a5, 9, y, 14, 1);
    px(g, 0x9fc9a5, 15, 12, 1, 8);
  });
  make(scene, 'mine-block-broken', 32, 32, (g) => {
    px(g, 0x6d6a75, 4, 20, 8, 6); px(g, 0x6d6a75, 17, 22, 10, 5); px(g, 0x55525c, 12, 25, 6, 3);
  });
  make(scene, 'station', 48, 40, (g) => {
    px(g, 0x000000, 2, 35, 44, 4, 0.2);
    px(g, 0x7a4a24, 0, 20, 48, 14); px(g, 0x93602f, 0, 20, 48, 3);
    px(g, 0x2f3542, 12, 2, 24, 16); px(g, 0x5ab3e8, 14, 4, 20, 12); px(g, 0xffffff, 16, 6, 10, 1); px(g, 0xffffff, 16, 9, 14, 1);
    px(g, 0x2f3542, 22, 18, 4, 3);
    px(g, 0xf2c94c, 36, 12, 6, 8); px(g, 0x8b5a2b, 38, 4, 2, 9); // vassoura
  });
  make(scene, 'glow-clean', 32, 32, (g) => { g.lineStyle(2, 0x5ab3e8, 0.9); g.strokeRoundedRect(1, 1, 30, 30, 6); px(g, 0x5ab3e8, 26, 2, 4, 4); });
  make(scene, 'glow-dubious', 32, 32, (g) => { g.lineStyle(2, 0xf2c94c, 0.9); g.strokeRoundedRect(1, 1, 30, 30, 6); px(g, 0xf2c94c, 26, 2, 4, 4); });
  // Laboratório de Vibecoding
  make(scene, 'lab-floor', 32, 32, (g) => { px(g, 0x2a2f3a, 0, 0, 32, 32); px(g, 0x323846, 0, 0, 16, 16); px(g, 0x323846, 16, 16, 16, 16); px(g, 0x3fd28b, 0, 31, 32, 1, 0.25); });
  make(scene, 'lab-terminal', 40, 44, (g) => {
    px(g, 0x000000, 4, 40, 32, 4, 0.25);
    px(g, 0x4a4f5c, 6, 28, 28, 12); px(g, 0x5d6372, 6, 28, 28, 2);
    px(g, 0x1e2129, 2, 2, 36, 26); px(g, 0x0e3b24, 5, 5, 30, 20);
    px(g, 0x3fd28b, 8, 8, 14, 2); px(g, 0x3fd28b, 8, 12, 20, 2); px(g, 0x3fd28b, 8, 16, 10, 2); px(g, 0xf2c94c, 20, 16, 4, 2);
    px(g, 0x8a90a0, 12, 32, 16, 3);
  });
  // Pântano dos Processos
  make(scene, 'swamp-floor', 32, 32, (g) => { px(g, 0x3d5a3a, 0, 0, 32, 32); specks(g, 0x2f4a2d, 7, 14); specks(g, 0x557a4f, 13, 8); px(g, 0x4b6f6a, 6, 20, 10, 3, 0.6); });
  make(scene, 'process-board', 64, 48, (g) => {
    px(g, 0x000000, 6, 43, 52, 4, 0.2);
    px(g, 0x5b3a1e, 8, 30, 3, 16); px(g, 0x5b3a1e, 53, 30, 3, 16);
    px(g, 0x5b3a1e, 2, 2, 60, 32); px(g, 0xf4f1e8, 4, 4, 56, 28);
    const colors = [0xf2c94c, 0xf5a3c7, 0x9fd5f0, 0xb6e3a1, 0xf2c94c];
    colors.forEach((c, i) => { px(g, c, 7 + i * 11, 12, 8, 8); if (i < 4) px(g, 0x2b2118, 15 + i * 11, 15, 3, 1); });
  });
  const NPCS: [number, number, number, (g: G) => void][] = [
    [0x2c3e50, 0x34495e, 0x1b1b1b, (g) => { px(g, 0xffffff, 18, 16, 4, 5); px(g, 0x2b2118, 19, 17, 2, 1); }], // financeiro: calculadora
    [0x7f8c8d, 0x8e44ad, 0x2c3e50, (g) => { px(g, 0xc0392b, 15, 15, 2, 7); }], // gerente: gravata
    [0x6b4423, 0x27ae60, 0x2c3e50, (g) => { px(g, 0x3f7fd9, 10, 15, 3, 9); }], // estagiário: mochila
    [0xbdc3c7, 0xd35400, 0x5b3a1e, (g) => { px(g, 0xffffff, 19, 16, 4, 4); px(g, 0x6b4423, 20, 17, 2, 2); }], // sempre foi assim: caneca
  ];
  NPCS.forEach(([hair, shirt, pants, extra], i) => make(scene, `npc-${i}`, 32, 32, (g) => {
    px(g, 0x000000, 8, 28, 16, 3, 0.25);
    px(g, pants, 11, 23, 4, 6); px(g, pants, 17, 23, 4, 6);
    px(g, shirt, 9, 14, 14, 10);
    px(g, 0xf1c27d, 7, 15, 2, 7); px(g, 0xf1c27d, 23, 15, 2, 7);
    px(g, 0xf1c27d, 10, 3, 12, 11); px(g, hair, 9, 1, 14, 5);
    px(g, 0x1b1b1b, 13, 8, 2, 2); px(g, 0x1b1b1b, 17, 8, 2, 2);
    extra(g);
  }));
  for (let i = 0; i < AVATAR_COUNT; i++) {
    for (const dir of ['down', 'up', 'left', 'right'] as const) {
      make(scene, `avatar-${i}-${dir}`, 32, 32, (g) => drawAvatar(g, i, dir));
    }
  }
}
