import Phaser from 'phaser';
import { BAG_DATA_MAX, BOARD_RADIUS, CHAIRS_MIN, GROW_MS, POTATO_MIN, HINTS_PER_PLAYER, HOLD_ACTION_MS, INTERACT_RADIUS, MAP_H, MAP_W, MOVE_SEND_HZ, TILE } from '../../shared/constants';
import { MAP, isInside, type Rect } from '../../shared/map';
import type { Dir, Plot, PlotState, PlayerPublic, Snapshot } from '../../shared/types';
import { latestSnapshot, myId, onSnapshot, socket } from '../net';
import { initBanner } from '../ui/banner';
import { boardOpen, closeBoard, initBoard, openBoard } from '../ui/board';
import { initCeremony } from '../ui/ceremony';
import { initDaily } from '../ui/daily';
import { hostMenuOpen, initHostMenu } from '../ui/hostMenu';
import { initPrefs } from '../ui/prefs';
import { initLobby } from '../ui/lobby';
import { initChat } from '../ui/chat';
import { currentPrompt, initHud, setPrompt, toast } from '../ui/hud';
import { initRanking } from '../ui/ranking';
import { cleanOpen, initClean } from '../ui/clean';
import { initInterview, interviewOpen } from '../ui/interview';
import { initAlign } from '../ui/align';
import { initLab, labOpen } from '../ui/lab';
import { closeProcess, initProcess, openProcess, processOpen } from '../ui/process';
import { checkTutorials, initTutorials } from '../ui/tutorial';
import { initTutorialArt } from '../ui/tutorialScenes';
import { helpOpen, initHelp } from '../ui/help';
import { initShop, openShop, shopPanelOpen } from '../ui/shop';
import { inRelax, initRelax } from '../ui/relax';
import { initPongScreen } from '../ui/pongScreen';
import { initArcadeScreen } from '../ui/arcadeScreen';
import { initPotatoScreen } from '../ui/potatoScreen';
import { initLakeBubble, lakeAsked } from '../ui/lakeBubble';
import { headAlpha, lakePrompt } from '../ui/lakeLogic';
import { ballAt } from '../../shared/pong';
import { inputBlocked, uiState } from '../ui/state';
import { mishapPose } from '../ui/mishapLogic';
import type { MishapAnim } from '../../shared/constants';

type Target =
  | { kind: 'plot'; id: number; state: PlotState }
  | { kind: 'block'; id: number }
  | { kind: 'station' }
  | { kind: 'board' }
  | { kind: 'npc'; id: number }
  | { kind: 'process' }
  | { kind: 'terminal'; id: number }
  | { kind: 'sign' }
  | { kind: 'head' }
  | { kind: 'shop' }
  | { kind: 'pong' }
  | { kind: 'radio' }
  | { kind: 'arcade' }
  | { kind: 'potato' }
  | null;

type RelaxKind = 'pong' | 'radio' | 'arcade' | 'potato';

const PLOT_VERB: Record<PlotState, string> = { empty: 'Plantar', growing: 'Regar', ready: 'Colher', withered: 'Limpar' };

const SPEED = 160;

interface Avatar {
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  target: { x: number; y: number };
  data: PlayerPublic;
}

export class WorldScene extends Phaser.Scene {
  me?: Phaser.Physics.Arcade.Image;
  meLabel?: Phaser.GameObjects.Text;
  avatars = new Map<string, Avatar>();
  plotSprites: { base: Phaser.GameObjects.Image; thirsty: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
  blockSprites: Phaser.GameObjects.Image[] = [];
  keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  snap: Snapshot | null = null;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dir: Dir = 'down';
  private lastSent = 0;
  private lastSentKey = '';
  private unsub?: () => void;
  private keyE!: Phaser.Input.Keyboard.Key;
  private ePressed = false; // toque no E (evento DOM, à prova de tecla "presa")
  private holdStart = 0;
  private holdTarget: string | null = null;
  private holdBar!: Phaser.GameObjects.Graphics;
  private bubbles = new Map<string, { text: Phaser.GameObjects.Text; until: number }>();
  /** Surpresas em cena: uma cópia do boneco faz a animação enquanto o de verdade fica escondido. */
  private actors = new Map<string, { img: Phaser.GameObjects.Image; bar: Phaser.GameObjects.Graphics | null; start: number; ms: number; anim: MishapAnim }>();
  private speaker!: Phaser.GameObjects.Image;
  private speakerText!: Phaser.GameObjects.Text;
  private arrow!: Phaser.GameObjects.Graphics;
  private npcLabels: Phaser.GameObjects.Text[] = [];
  private headSprite?: Phaser.GameObjects.Image;
  private headMark?: Phaser.GameObjects.Text;
  private chairImgs: Phaser.GameObjects.Image[] = [];
  private pongBall!: Phaser.GameObjects.Graphics;
  /** Quando chegou o último snapshot (para animar a bolinha entre um e outro). */
  private snapAt = 0;
  private lastTutorialCheck = 0;

  constructor() { super('World'); }

  create() {
    this.drawMap();
    this.walls = this.physics.add.staticGroup();
    for (const w of MAP.walls) {
      const z = this.add.zone(w.x + w.w / 2, w.y + w.h / 2, w.w, w.h);
      this.walls.add(z);
    }
    this.plotSprites = MAP.plots.map((p) => ({
      base: this.add.image(p.x, p.y, 'plot-empty').setDepth(p.y - 16),
      thirsty: this.add.image(p.x + 10, p.y - 16, 'icon-thirsty').setDepth(5000).setVisible(false),
      glow: this.add.image(p.x, p.y, 'glow-clean').setDepth(p.y - 15).setVisible(false),
    }));
    this.blockSprites = MAP.mineBlocks.map((b) => this.add.image(b.x, b.y, 'mine-block').setDepth(b.y - 16));
    for (const n of MAP.npcs) this.add.image(n.x, n.y, `npc-${n.id}`).setOrigin(0.5, 0.75).setDepth(n.y);
    this.npcLabels = MAP.npcs.map((n) => this.add.text(n.x, n.y - 24, '', {
      fontFamily: 'monospace', fontSize: '7px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
      align: 'center', wordWrap: { width: 110 },
    }).setOrigin(0.5, 1).setDepth(5000));

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keyE = kb.addKey(K.E, false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 't' && !e.repeat && !inputBlocked()) {
        if (this.passTarget()) socket.emit('passPostits');
        return;
      }
      if (e.key.toLowerCase() !== 'e' || e.repeat || uiState.typing) return;
      this.ePressed = true;
      const sm = this.snap?.summon;
      const id = myId();
      if (sm?.phase === 'lecture' && id && sm.arrivedIds.includes(id) && !this.snap?.paused) socket.emit('lectureTap');
      if (sm?.kind === 'change' && sm.phase === 'negotiate' && id && sm.arrivedIds.includes(id) && !this.snap?.paused) socket.emit('negotiateTap');
      if (sm?.phase === 'align' && id && sm.align?.pieces.some((x) => x.playerId === id) && !this.snap?.paused) socket.emit('alignTap');
      const rl = inRelax(this.snap, id);
      if (rl === 'chairs' && !this.snap?.paused && !inputBlocked()) socket.emit('relaxTap');
    };
    const onBlur = () => { kb.resetKeys(); this.holdTarget = null; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    });
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }, false) as WorldScene['keys'];

    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    cam.setZoom(2);
    cam.setRoundPixels(true);

    this.holdBar = this.add.graphics().setDepth(7000);
    this.arrow = this.add.graphics().setDepth(7500);
    this.pongBall = this.add.graphics();
    initHud();
    initRanking();
    initClean();
    initShop();
    initRelax();
    initPongScreen();
    initArcadeScreen();
    initPotatoScreen();
    initLakeBubble();
    initInterview();
    initAlign();
    initLab();
    initBoard();
    initProcess();
    initTutorialArt((k) => this.textures.getBase64(k));
    initPrefs();
    initTutorials();
    initHelp();
    initChat((id, text, ms, big) => this.showBubble(id, text, ms, big));
    socket.off('mishap');
    socket.on('mishap', (m) => this.playMishap(m));
    initLobby();
    initDaily();
    initBanner();
    initHostMenu();
    initCeremony((i) => this.textures.getBase64(`avatar-${i}-down`));

    const room = MAP.meetingRoom;
    this.speaker = this.add.image(room.x + room.w / 2, room.y + TILE * 0.2, 'npc-speaker').setVisible(false).setDepth(room.y + 1);
    this.speakerText = this.add.text(room.x + room.w / 2, room.y - 4, '', {
      fontFamily: 'monospace', fontSize: '9px', color: '#2b2118', backgroundColor: '#fdf6e3', padding: { x: 4, y: 2 },
      wordWrap: { width: 200 }, align: 'center', resolution: 4,
    }).setOrigin(0.5, 1).setDepth(8500).setVisible(false);

    this.unsub = onSnapshot((s) => this.applySnapshot(s));
    const s = latestSnapshot();
    if (s) this.applySnapshot(s);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.unsub?.());
    this.events.emit('world-ready');
  }

  private tiles(r: Rect, key: string, depth = 0) {
    for (let x = r.x; x < r.x + r.w; x += TILE) {
      for (let y = r.y; y < r.y + r.h; y += TILE) this.add.image(x + TILE / 2, y + TILE / 2, key).setDepth(depth);
    }
  }

  private drawMap() {
    this.tiles({ x: 0, y: 0, w: MAP_W * TILE, h: MAP_H * TILE }, 'tile-grass', -10);
    const central = MAP.zones.find((z) => z.id === 'central')!;
    this.tiles(central.rect, 'tile-floor', -9);
    this.tiles({ x: MAP.meetingRoom.x - TILE, y: MAP.meetingRoom.y - TILE, w: MAP.meetingRoom.w + 2 * TILE, h: MAP.meetingRoom.h + 2 * TILE }, 'tile-carpet', -8);
    this.tiles(MAP.directorRoom, 'tile-carpet', -8);
    for (const zone of MAP.zones) {
      if (zone.open) continue;
      this.tiles(zone.rect, 'tile-grass-dark', -7);
      const cx = zone.rect.x + zone.rect.w / 2, cy = zone.rect.y + zone.rect.h / 2;
      const label = /em obras/i.test(zone.name) ? zone.name.replace(' (', '\n(') : `${zone.name}\nEm obras`;
      this.add.text(cx, cy, `🚧 ${label}`, {
        fontFamily: 'monospace', fontSize: '12px', color: '#f2c94c', align: 'center', resolution: 4,
      }).setOrigin(0.5).setDepth(-6).setAlpha(0.9);
      if (zone.sign) this.add.image(zone.sign.x, zone.sign.y, 'sign-obras').setDepth(zone.sign.y);
    }
    const mina = MAP.zones.find((z) => z.id === 'mina')!;
    this.tiles(mina.rect, 'mine-floor', -7);
    this.tiles({ x: 13 * TILE, y: 6 * TILE, w: TILE, h: TILE }, 'mine-floor', -7);
    this.add.text(mina.rect.x + mina.rect.w / 2 - 40, mina.rect.y + 12, '⛏️ Mina de Dados', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.image(MAP.station.x, MAP.station.y - 4, 'station').setDepth(MAP.station.y);
    this.add.text(MAP.station.x, MAP.station.y - 28, 'Estação de Limpeza', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    const lab = MAP.zones.find((z) => z.id === 'vibecoding')!;
    this.tiles(lab.rect, 'lab-floor', -7);
    this.tiles({ x: 26 * TILE, y: 7 * TILE, w: TILE, h: TILE }, 'lab-floor', -7);
    this.add.text(lab.rect.x + lab.rect.w / 2, lab.rect.y + lab.rect.h - 14, '💻 Laboratório de Vibecoding', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    MAP.labTerminals.forEach((p, i) => {
      this.add.image(p.x, p.y - 6, 'lab-terminal').setDepth(p.y);
      this.add.text(p.x, p.y - 34, `Terminal ${i + 1}`, {
        fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
      }).setOrigin(0.5).setDepth(5000);
    });
    const relax = MAP.relax;
    this.tiles(relax.room, 'relax-floor', -7);
    this.tiles({ x: 26 * TILE, y: 18 * TILE, w: TILE, h: TILE }, 'relax-floor', -7);
    this.add.text(relax.room.x + relax.room.w / 2, relax.room.y + 12, '🛋️ Sala de Descompressão', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.image(relax.pong.x, relax.pong.y, 'pong-table').setDepth(relax.pong.y);
    this.add.text(relax.pong.x, relax.pong.y - 30, '🏓 Ping-pong da copa', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.add.image(relax.radio.x, relax.radio.y, 'radio').setDepth(relax.radio.y);
    this.add.text(relax.radio.x, relax.radio.y - 24, '🪑 Reestruturação', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.add.image(relax.arcade.x, relax.arcade.y - 4, 'arcade').setDepth(relax.arcade.y);
    this.add.text(relax.arcade.x, relax.arcade.y - 30, '🕹️ Fliperama', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.add.image(relax.potato.x, relax.potato.y, 'potato-rug').setDepth(relax.potato.y - 20);
    this.add.text(relax.potato.x, relax.potato.y - 22, '🔥 Batata quente', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.chairImgs = relax.chairs.map((ch) => this.add.image(ch.x, ch.y, 'chair').setDepth(ch.y - 1));
    const pantano = MAP.zones.find((z) => z.id === 'processos')!;
    this.tiles(pantano.rect, 'swamp-floor', -7);
    this.tiles({ x: 13 * TILE, y: 23 * TILE, w: TILE, h: TILE }, 'swamp-floor', -7);
    this.add.text(pantano.rect.x + pantano.rect.w / 2, pantano.rect.y + pantano.rect.h - 10, '🗂️ Pântano dos Processos', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.image(MAP.processBoard.x, MAP.processBoard.y - 8, 'process-board').setDepth(MAP.processBoard.y);
    this.add.text(MAP.processBoard.x, MAP.processBoard.y - 36, 'Quadro do Processo', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    for (const w of MAP.walls) this.tiles(w, 'tile-wall', -5);
    const dash = MAP.zones.find((z) => z.id === 'dashboards')!;
    this.add.text(dash.rect.x + dash.rect.w / 2, dash.rect.y + 40, '🌱 Plantação de Dashboards', {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.text(MAP.meetingRoom.x + MAP.meetingRoom.w / 2, MAP.meetingRoom.y - 10, 'Sala de Reunião', {
      fontFamily: 'monospace', fontSize: '9px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.image(MAP.meetingRoom.x + MAP.meetingRoom.w / 2, MAP.meetingRoom.y + TILE * 0.9, 'table').setDepth(MAP.meetingRoom.y);
    this.add.image(MAP.board.x, MAP.board.y, 'board').setDepth(MAP.board.y);
    this.add.text(MAP.board.x, MAP.board.y - 26, 'Demandas do Jira', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.add.text(MAP.directorRoom.x + MAP.directorRoom.w / 2, MAP.directorRoom.y + 10, 'Sala da Diretoria', {
      fontFamily: 'monospace', fontSize: '9px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(-4);
    this.add.image(MAP.shop.x, MAP.shop.y, 'table').setDepth(MAP.shop.y);
    this.add.text(MAP.shop.x, MAP.shop.y - 26, '🃏 Orçamento da Diretoria', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    // Data lake em obras: porta trancada no corredor leste e o Head de Dados na frente (só "aparece" de perto)
    this.add.image(MAP.lake.door.x, MAP.lake.door.y, 'lake-door').setDepth(MAP.lake.door.y);
    this.add.text(MAP.lake.door.x, MAP.lake.door.y - 22, '🚧 Data lake', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
    this.headSprite = this.add.image(MAP.lake.head.x, MAP.lake.head.y, 'head-dados').setOrigin(0.5, 0.75).setDepth(MAP.lake.head.y).setAlpha(0);
    this.headMark = this.add.text(MAP.lake.head.x, MAP.lake.head.y - 30, '❗ Head de Dados', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000).setAlpha(0);
    this.add.image(MAP.directorDoor.x, MAP.directorDoor.y, 'door').setDepth(MAP.directorDoor.y);
    this.add.text(MAP.directorDoor.x, MAP.directorDoor.y - 22, 'Diretoria', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
  }

  private labelFor(name: string, host: boolean) {
    return this.add.text(0, -30, host ? `👑 ${name}` : name, {
      fontFamily: 'monospace', fontSize: '9px', color: '#ffffff', stroke: '#000000', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5, 1);
  }

  private ensureMe(p: PlayerPublic) {
    if (this.me) return;
    this.me = this.physics.add.image(p.x, p.y, `avatar-${p.avatar}-down`).setOrigin(0.5, 0.75);
    (this.me.body as Phaser.Physics.Arcade.Body).setCircle(8, 8, 16);
    this.me.setCollideWorldBounds(true);
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    this.physics.add.collider(this.me, this.walls);
    this.meLabel = this.labelFor(p.name, p.isHost).setDepth(6000);
    this.cameras.main.startFollow(this.me, true, 0.15, 0.15);
  }

  applySnapshot(s: Snapshot) {
    this.snap = s;
    this.snapAt = performance.now();
    this.updateChairs(s);
    const id = myId();
    const seen = new Set<string>();
    for (const p of s.players) {
      if (p.id === id) {
        this.ensureMe(p);
        const me = this.me!;
        // Servidor manda em teleporte (evento, reset) e congelamento.
        if (p.frozen || Phaser.Math.Distance.Between(me.x, me.y, p.x, p.y) > 160) me.setPosition(p.x, p.y);
        if (p.frozen) this.dir = p.dir;
        this.meLabel!.setText(p.isHost ? `👑 ${p.name}` : p.name);
        continue;
      }
      if (!p.connected) continue;
      seen.add(p.id);
      let a = this.avatars.get(p.id);
      if (!a) {
        const sprite = this.add.image(0, 0, `avatar-${p.avatar}-${p.dir}`).setOrigin(0.5, 0.75);
        const label = this.labelFor(p.name, p.isHost);
        const container = this.add.container(p.x, p.y, [sprite, label]);
        a = { container, sprite, label, target: { x: p.x, y: p.y }, data: p };
        this.avatars.set(p.id, a);
      }
      a.data = p;
      a.target = { x: p.x, y: p.y };
      a.sprite.setTexture(`avatar-${p.avatar}-${p.dir}`);
      a.label.setText(p.isHost ? `👑 ${p.name}` : p.name);
    }
    for (const [pid, a] of this.avatars) {
      if (!seen.has(pid)) { a.container.destroy(); this.avatars.delete(pid); }
    }
    s.plots.forEach((pl, i) => this.renderPlot(pl, i));
    s.blocks.forEach((b, i) => this.blockSprites[i]?.setTexture(b.ready ? 'mine-block' : 'mine-block-broken'));
    s.process?.npcs.forEach((n, i) => {
      const txt = n.left > 0 ? `${n.name}\n📝 ${n.left}` : n.name;
      if (this.npcLabels[i] && this.npcLabels[i].text !== txt) this.npcLabels[i].setText(txt);
    });
    const lecture = s.summon?.phase === 'lecture' ? s.summon : null;
    this.speaker.setVisible(!!lecture);
    this.speakerText.setVisible(!!lecture);
    if (lecture && this.speakerText.text !== `Palestrante: ${lecture.text}`) this.speakerText.setText(`Palestrante: ${lecture.text}`);
  }

  private renderPlot(pl: Plot, i: number) {
    const sp = this.plotSprites[i];
    if (!sp) return;
    let key = `plot-${pl.state}`;
    if (pl.state === 'growing') key = `plot-growing-${Math.min(2, Math.floor((pl.growthMs / GROW_MS) * 3))}`;
    sp.base.setTexture(key);
    sp.thirsty.setVisible(pl.state === 'growing' && pl.wetMs <= 0);
    sp.glow.setVisible(!!pl.boost && (pl.state === 'growing' || pl.state === 'ready'));
    if (pl.boost) sp.glow.setTexture(pl.boost === 'clean' ? 'glow-clean' : 'glow-dubious');
  }

  myPublic(): PlayerPublic | undefined {
    return this.snap?.players.find((p) => p.id === myId());
  }

  canMove(): boolean {
    const p = this.myPublic();
    const phase = this.snap?.phase;
    return !!p && !p.frozen && !p.locked && this.snap?.station.busyBy !== p.id && phase !== 'daily' && phase !== 'ceremony' && !this.snap?.paused && !inputBlocked();
  }

  showBubble(playerId: string, text: string, ms: number, big = false) {
    this.bubbles.get(playerId)?.text.destroy();
    const t = this.add.text(0, 0, text, {
      fontFamily: big ? 'sans-serif' : 'monospace', fontSize: big ? '18px' : '9px', color: '#2b2118',
      backgroundColor: big ? undefined : '#fdf6e3', padding: big ? undefined : { x: 4, y: 2 },
      wordWrap: { width: 140 }, align: 'center', resolution: 4,
    }).setOrigin(0.5, 1).setDepth(8000);
    this.bubbles.set(playerId, { text: t, until: this.time.now + ms });
  }

  /** O boneco de verdade (o meu ou o de um colega) e como escondê-lo/mostrá-lo. */
  private setBodyShown(id: string, shown: boolean) {
    const a = shown ? 1 : 0;
    if (id === myId()) { this.me?.setAlpha(a); this.meLabel?.setAlpha(a); return; }
    this.avatars.get(id)?.container.setAlpha(a);
  }

  private endMishap(id: string) {
    const a = this.actors.get(id);
    if (!a) return;
    a.img.destroy(); a.bar?.destroy();
    this.actors.delete(id);
    this.setBodyShown(id, true);
  }

  /** Surpresa: copia o boneco, esconde o de verdade e solta o emoji grande em cima. */
  playMishap(m: { playerId: string; anim: MishapAnim; emoji: string; ms: number }) {
    this.endMishap(m.playerId);
    const pos = this.positionOf(m.playerId);
    const src = m.playerId === myId() ? this.me : this.avatars.get(m.playerId)?.sprite;
    if (!pos || !src) return;
    const img = this.add.image(pos.x, pos.y, src.texture.key).setOrigin(0.5, 0.75).setDepth(pos.y);
    const bar = m.anim === 'progress' ? this.add.graphics().setDepth(7000) : null;
    this.setBodyShown(m.playerId, false);
    this.actors.set(m.playerId, { img, bar, start: this.time.now, ms: m.ms, anim: m.anim });
    this.showBubble(m.playerId, m.emoji, m.ms, true);
  }

  private updateMishaps(time: number) {
    for (const [id, a] of this.actors) {
      const pos = this.positionOf(id);
      const t = (time - a.start) / a.ms;
      if (!pos || t >= 1) { this.endMishap(id); continue; }
      const p = mishapPose(a.anim, t);
      a.img.setPosition(pos.x + p.dx, pos.y + p.dy).setRotation(p.rot).setScale(p.sx, p.sy).setAlpha(p.alpha).setDepth(pos.y + 1);
      if (p.gray) a.img.setTint(0x8a8a8a); else a.img.clearTint();
      if (a.bar) {
        a.bar.clear().fillStyle(0x2b2118, 1).fillRect(pos.x - 15, pos.y - 44, 30, 6).fillStyle(0x5ec26a, 1).fillRect(pos.x - 14, pos.y - 43, 28 * Math.min(1, t), 4);
      }
    }
  }

  private positionOf(id: string): { x: number; y: number } | null {
    if (id === myId() && this.me) return { x: this.me.x, y: this.me.y };
    const a = this.avatars.get(id);
    return a ? { x: a.container.x, y: a.container.y } : null;
  }

  private updateBubbles(time: number) {
    for (const [id, b] of this.bubbles) {
      const pos = this.positionOf(id);
      if (!pos || time > b.until) { b.text.destroy(); this.bubbles.delete(id); continue; }
      b.text.setPosition(pos.x, pos.y - 34);
    }
  }

  /** O que está ao alcance do jogador agora. */
  private findTarget(): Target {
    const me = this.me;
    const s = this.snap;
    if (!me || !s) return null;
    if (s.phase === 'lobby') return this.relaxTarget(me);
    if (s.phase !== 'day') return null;
    let best: Target = null;
    let bestD = INTERACT_RADIUS;
    s.plots.forEach((pl) => {
      const d = Phaser.Math.Distance.Between(me.x, me.y, pl.x, pl.y);
      if (d <= bestD) { bestD = d; best = { kind: 'plot', id: pl.id, state: pl.state }; }
    });
    if (best) return best;
    bestD = INTERACT_RADIUS;
    s.blocks.forEach((b) => {
      const d = Phaser.Math.Distance.Between(me.x, me.y, b.x, b.y);
      if (b.ready && d <= bestD) { bestD = d; best = { kind: 'block', id: b.id }; }
    });
    if (best) return best;
    if (Phaser.Math.Distance.Between(me.x, me.y, MAP.station.x, MAP.station.y) <= INTERACT_RADIUS) return { kind: 'station' };
    if (Phaser.Math.Distance.Between(me.x, me.y, MAP.board.x, MAP.board.y + 12) <= INTERACT_RADIUS) return { kind: 'board' };
    bestD = INTERACT_RADIUS;
    MAP.labTerminals.forEach((p, id) => {
      const d = Phaser.Math.Distance.Between(me.x, me.y, p.x, p.y);
      if (d <= bestD) { bestD = d; best = { kind: 'terminal', id }; }
    });
    if (best) return best;
    if (s.process) {
      bestD = INTERACT_RADIUS;
      MAP.npcs.forEach((n) => {
        const d = Phaser.Math.Distance.Between(me.x, me.y, n.x, n.y);
        if (d <= bestD) { bestD = d; best = { kind: 'npc', id: n.id }; }
      });
      if (best) return best;
      if (Phaser.Math.Distance.Between(me.x, me.y, MAP.processBoard.x, MAP.processBoard.y) <= BOARD_RADIUS) return { kind: 'process' };
    }
    if (Phaser.Math.Distance.Between(me.x, me.y, MAP.shop.x, MAP.shop.y) <= INTERACT_RADIUS) return { kind: 'shop' };
    const relax = this.relaxTarget(me);
    if (relax) return relax;
    if (Phaser.Math.Distance.Between(me.x, me.y, MAP.lake.head.x, MAP.lake.head.y) <= INTERACT_RADIUS) return { kind: 'head' };
    for (const z of MAP.zones) {
      if (z.sign && Phaser.Math.Distance.Between(me.x, me.y, z.sign.x, z.sign.y) <= INTERACT_RADIUS) return { kind: 'sign' };
    }
    return null;
  }

  private updateInteraction(time: number) {
    this.holdBar.clear();
    const blocked = uiState.typing || !this.canInteract();
    const target = blocked ? null : this.findTarget();
    const eDown = this.keyE.isDown && !uiState.typing;
    const eJust = this.ePressed;
    this.ePressed = false;

    if (cleanOpen() || interviewOpen() || labOpen()) { setPrompt(null); return; }

    // Ajuda aberta: o mundo não reage ao E.
    if (helpOpen() || hostMenuOpen() || shopPanelOpen()) { setPrompt(null); this.holdTarget = null; return; }

    // Quadro do Processo aberto: E fecha; sair de perto fecha.
    if (processOpen()) {
      const far = !this.me || Phaser.Math.Distance.Between(this.me.x, this.me.y, MAP.processBoard.x, MAP.processBoard.y) > BOARD_RADIUS;
      if (eJust || far) closeProcess();
      setPrompt(null);
      return;
    }

    // Quadro aberto: E fecha.
    if (boardOpen()) {
      if (eJust) closeBoard();
      setPrompt(null);
      return;
    }

    if (target?.kind === 'plot') {
      const bag = this.myPublic()?.bag ?? [];
      const plot = this.snap?.plots[target.id];
      const data = bag.find((f) => f.kind === 'clean') ?? bag.find((f) => f.kind === 'dubious');
      setPrompt(target.state === 'growing' && plot && !plot.boost && data
        ? `Segure E: Regar com dados ${data.kind === 'clean' ? 'limpos 💎' : 'duvidosos ⚠️'}`
        : `Segure E: ${PLOT_VERB[target.state]}`);
    } else if (target?.kind === 'block') {
      const full = (this.myPublic()?.bag.length ?? 0) >= BAG_DATA_MAX;
      setPrompt(full ? '🎒 Mochila cheia: limpe ou use seus dados' : 'Segure E: Minerar');
    } else if (target?.kind === 'station') {
      const bag = this.myPublic()?.bag ?? [];
      const f = bag.find((x) => x.kind === 'raw') ?? bag.find((x) => x.kind === 'dubious');
      const busy = this.snap?.station.busyBy;
      setPrompt(busy && busy !== myId() ? '🧹 Estação ocupada' : f ? `E: Limpar ${f.name}` : 'Nada para limpar: minere dados primeiro');
    } else if (target?.kind === 'board') {
      setPrompt('E: Ver missões');
    } else if (target?.kind === 'npc') {
      const n = this.snap?.process?.npcs[target.id];
      const pr = this.snap?.process;
      const hints = this.myPublic()?.hints.length ?? 0;
      const worth = !!pr && !pr.mapped && ((n?.left ?? 0) > 0 || hints < HINTS_PER_PLAYER);
      setPrompt(worth ? `E: Entrevistar ${n?.name ?? 'personagem'} (5 🪙)` : `E: Conversar com ${n?.name ?? 'personagem'}`);
    } else if (target?.kind === 'terminal') {
      const busy = this.snap?.labTerminals[target.id];
      const lab = this.myPublic()?.lab;
      setPrompt(busy && busy !== myId() ? '💻 Terminal ocupado, pegue outro'
        : lab?.stage === 'done' ? '💻 Você já vibecodou hoje. Volte amanhã.'
        : lab?.stage === 'build' ? 'E: Voltar ao seu prompt'
        : 'E: Terminal de Vibecoding (10 🪙)');
    } else if (target?.kind === 'process') {
      setPrompt('E: Abrir as Demandas do Jira');
    } else if (target?.kind === 'shop') {
      setPrompt('E: Orçamento da Diretoria');
    } else if (target?.kind === 'pong' || target?.kind === 'radio' || target?.kind === 'arcade' || target?.kind === 'potato') {
      setPrompt(this.relaxPrompt(target.kind));
    } else if (target?.kind === 'head') {
      setPrompt(lakePrompt(lakeAsked()));
    } else if (target?.kind === 'sign') {
      setPrompt('E: Ler placa');
    } else {
      setPrompt(null);
    }
    const pass = blocked ? null : this.passTarget();
    if (pass) {
      const cur = currentPrompt();
      setPrompt(cur ? `${cur}  ·  T: Passar post-its para ${pass}` : `T: Passar post-its para ${pass}`);
    }

    // Canteiro: segurar E enche a barra; ao completar, envia a intenção.
    const key = target?.kind === 'plot' ? `${target.id}:${target.state}` : target?.kind === 'block' ? `b${target.id}` : null;
    if (key && eDown) {
      if (this.holdTarget !== key) { this.holdTarget = key; this.holdStart = time; }
      const frac = (time - this.holdStart) / HOLD_ACTION_MS;
      const pos = target!.kind === 'plot' ? MAP.plots[target!.id] : MAP.mineBlocks[(target as { id: number }).id];
      this.drawBar(pos.x, pos.y - 22, frac, target!.kind === 'plot' ? 0x2bb673 : 0x9aa0a6);
      if (frac >= 1) {
        if (target!.kind === 'plot') socket.emit('interact', { kind: 'plot', id: target!.id, expect: target!.state });
        else socket.emit('interact', { kind: 'block', id: (target as { id: number }).id });
        this.holdTarget = `${key}:sent`;
      }
    } else if (!eDown) {
      this.holdTarget = null;
    }

    if (eJust && target?.kind === 'board') openBoard();
    if (eJust && target?.kind === 'process') openProcess();
    if (eJust && target?.kind === 'npc') socket.emit('interact', { kind: 'npc', id: target.id });
    if (eJust && target?.kind === 'station') socket.emit('interact', { kind: 'station' });
    if (eJust && target?.kind === 'terminal') socket.emit('interact', { kind: 'terminal', id: target.id });
    if (eJust && target?.kind === 'shop') openShop();
    if (eJust && (target?.kind === 'pong' || target?.kind === 'radio' || target?.kind === 'arcade' || target?.kind === 'potato')) this.relaxAction(target.kind);
    if (eJust && target?.kind === 'head') socket.emit('lakeAsk');
    if (eJust && target?.kind === 'sign') toast('🚧 Data lake em obras. A outra metade virou sala de descompressão. Previsão: até o final do ano. Qual ano? Não perguntaram.');
  }

  private drawBar(x: number, y: number, frac: number, color: number) {
    const w = 28;
    this.holdBar.fillStyle(0x2b2118, 1).fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    this.holdBar.fillStyle(color, 1).fillRect(x - w / 2, y, w * Math.min(1, Math.max(0, frac)), 4);
  }

  /** Nome do colega conectado mais próximo (para passar post-its), se a mão não está vazia. */
  passTarget(): string | null {
    const me = this.me;
    const hand = this.myPublic()?.hand ?? [];
    if (!me || hand.length === 0 || this.snap?.phase !== 'day') return null;
    let best: string | null = null;
    let bestD = INTERACT_RADIUS;
    for (const a of this.avatars.values()) {
      const d = Phaser.Math.Distance.Between(me.x, me.y, a.container.x, a.container.y);
      if (a.data.connected && d <= bestD) { bestD = d; best = a.data.name; }
    }
    return best;
  }

  canInteract(): boolean {
    const p = this.myPublic();
    const phase = this.snap?.phase;
    return !!p && !p.frozen && (phase === 'day' || phase === 'lobby') && !this.snap?.paused;
  }

  private relaxPrompt(kind: RelaxKind): string | null {
    const s = this.snap!;
    const id = myId();
    const where = inRelax(s, id);
    if (where && where !== 'queue') return null;
    if (kind === 'arcade') {
      const a = s.relax.arcade;
      if (a.player) return `🕹️ Ocupado: ${s.players.find((p) => p.id === a.player)?.name ?? 'alguém'} está zerando a caixa`;
      return `E: Jogar fliperama${a.record ? ` · Recorde do dia: ${a.record.name} ${a.record.score}` : ''}`;
    }
    if (kind === 'potato') {
      if (s.relax.potato.match) return '🔥 Batata quente em andamento';
      const q = s.relax.potato.queue;
      if (q.includes(id ?? '')) return q.length >= POTATO_MIN ? 'E: Começar a batata quente' : `🔥 Na roda (${q.length}/${POTATO_MIN})`;
      return 'E: Entrar na roda da batata quente';
    }
    if (kind === 'pong') {
      if (s.relax.pong.match) return '🏓 Partida em andamento';
      return s.relax.pong.queue.includes(id ?? '') ? '🏓 Esperando um parceiro…' : 'E: Jogar ping-pong';
    }
    if (s.relax.chairs.match) return '🪑 Reestruturação em andamento';
    const q = s.relax.chairs.queue;
    if (q.includes(id ?? '')) return q.length >= CHAIRS_MIN ? 'E: Começar a Reestruturação' : `🪑 Na fila (${q.length}/${CHAIRS_MIN})`;
    return 'E: Entrar na Reestruturação';
  }

  private relaxAction(kind: RelaxKind): void {
    const s = this.snap;
    const id = myId();
    const where = inRelax(s, id);
    if (!s || !id || (where && where !== 'queue')) return;
    if (kind === 'arcade') { if (!s.relax.arcade.player) socket.emit('relaxJoin', 'arcade'); return; }
    if (kind === 'potato') {
      if (s.relax.potato.queue.includes(id)) { if (s.relax.potato.queue.length >= POTATO_MIN) socket.emit('relaxStart'); }
      else socket.emit('relaxJoin', 'potato');
      return;
    }
    if (kind === 'pong') { if (!s.relax.pong.queue.includes(id)) socket.emit('relaxJoin', 'pong'); return; }
    if (s.relax.chairs.queue.includes(id)) { if (s.relax.chairs.queue.length >= CHAIRS_MIN) socket.emit('relaxStart'); }
    else socket.emit('relaxJoin', 'chairs');
  }

  /** Mesa de ping-pong ou caixinha de som da Reestruturação ao alcance (lobby ou expediente). */
  private relaxTarget(me: { x: number; y: number }): Target {
    const R = MAP.relax;
    if (Phaser.Math.Distance.Between(me.x, me.y, R.pong.x, R.pong.y) <= INTERACT_RADIUS * 1.5) return { kind: 'pong' };
    if (Phaser.Math.Distance.Between(me.x, me.y, R.radio.x, R.radio.y) <= INTERACT_RADIUS) return { kind: 'radio' };
    if (Phaser.Math.Distance.Between(me.x, me.y, R.arcade.x, R.arcade.y) <= INTERACT_RADIUS) return { kind: 'arcade' };
    if (Phaser.Math.Distance.Between(me.x, me.y, R.potato.x, R.potato.y) <= INTERACT_RADIUS) return { kind: 'potato' };
    return null;
  }

  /** Cadeiras da Reestruturação: só as que valem na rodada ficam acesas. */
  private updateChairs(s: Snapshot): void {
    const m = s.relax.chairs.match;
    this.chairImgs.forEach((img, i) => {
      img.setAlpha(!m || i < m.chairs ? 1 : 0.3);
      if (m && m.phase === 'grab' && i < m.chairs && !m.seated[i]) img.setTint(0xfff3a0); else img.clearTint();
    });
  }

  /** Bolinha do ping-pong: anima a partir do último snapshot (o servidor manda quanto do voo já passou). */
  private drawPongBall(): void {
    const g = this.pongBall;
    g.clear();
    const f = this.snap?.relax.pong.match?.flight;
    if (!f) return;
    // Mesma trajetória da tela cheia, encolhida na mesa do mapa (para quem está assistindo).
    const ball = ballAt(f, f.elapsedMs + (this.snap?.paused ? 0 : performance.now() - this.snapAt));
    const [a, b] = MAP.relax.pongSides;
    const x = a.x + (b.x - a.x) * ball.x;
    const y = a.y - 6 + (ball.y - 0.5) * 18;
    g.setDepth(MAP.relax.pong.y + 20);
    g.fillStyle(0x000000, 0.25).fillEllipse(x, a.y + 8, 8, 3);
    g.fillStyle(0xffffff, 1).fillCircle(x, y, 3.5);
  }

  /** Seta pulsante para a sala, só para quem foi convocado e ainda não chegou. */
  private updateArrow(time: number) {
    this.arrow.clear();
    const sm = this.snap?.summon;
    const id = myId();
    const me = this.me;
    if (!me || !id || this.snap?.phase !== 'day' || sm?.phase !== 'calling' || !sm.calledIds.includes(id) || sm.arrivedIds.includes(id)) return;
    const r = sm.kind === 'change' ? MAP.directorRoom : MAP.meetingRoom;
    const ang = Phaser.Math.Angle.Between(me.x, me.y, r.x + r.w / 2, r.y + r.h / 2);
    const dist = 28 + Math.sin(time / 120) * 4;
    const cx = me.x + Math.cos(ang) * dist, cy = me.y - 8 + Math.sin(ang) * dist;
    const pt = (a: number, d: number) => ({ x: cx + Math.cos(ang + a) * d, y: cy + Math.sin(ang + a) * d });
    const tip = pt(0, 9), l = pt(2.5, 8), rr = pt(-2.5, 8);
    this.arrow.fillStyle(0xe0566b, 1).lineStyle(2, 0x2b2118, 1);
    this.arrow.fillTriangle(tip.x, tip.y, l.x, l.y, rr.x, rr.y).strokeTriangle(tip.x, tip.y, l.x, l.y, rr.x, rr.y);
  }

  update(time: number) {
    this.updateInteraction(time);
    if (this.headSprite && this.headMark && this.me) {
      const al = headAlpha(Phaser.Math.Distance.Between(this.me.x, this.me.y, MAP.lake.head.x, MAP.lake.head.y));
      this.headSprite.setAlpha(al); this.headMark.setAlpha(al);
    }
    this.drawPongBall();
    if (time - this.lastTutorialCheck >= 250) {
      this.lastTutorialCheck = time;
      checkTutorials(this.me ? { x: this.me.x, y: this.me.y } : null);
    }
    this.updateMishaps(time);
    this.updateBubbles(time);
    this.updateArrow(time);
    const me = this.me;
    if (me) {
      const body = me.body as Phaser.Physics.Arcade.Body;
      let vx = 0, vy = 0;
      if (this.canMove()) {
        const k = this.keys;
        if (k.left.isDown || k.a.isDown) vx -= 1;
        if (k.right.isDown || k.d.isDown) vx += 1;
        if (k.up.isDown || k.w.isDown) vy -= 1;
        if (k.down.isDown || k.s.isDown) vy += 1;
      }
      const len = Math.hypot(vx, vy) || 1;
      body.setVelocity((vx / len) * SPEED, (vy / len) * SPEED);
      if (vx !== 0 || vy !== 0) this.dir = Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down';
      const moving = vx !== 0 || vy !== 0;
      const p = this.myPublic();
      if (p) me.setTexture(`avatar-${p.avatar}-${this.dir}`);
      me.setDepth(me.y);
      // pequeno "passinho" enquanto anda
      me.setScale(1, moving ? 1 + Math.sin(time / 60) * 0.04 : 1);
      this.meLabel!.setPosition(me.x, me.y - 22);

      const key = `${Math.round(me.x)},${Math.round(me.y)},${this.dir},${moving}`;
      if (time - this.lastSent >= 1000 / MOVE_SEND_HZ && key !== this.lastSentKey) {
        socket.emit('move', { x: me.x, y: me.y, dir: this.dir, moving });
        this.lastSent = time;
        this.lastSentKey = key;
      }
    }
    for (const a of this.avatars.values()) {
      const c = a.container;
      c.x = Phaser.Math.Linear(c.x, a.target.x, 0.2);
      c.y = Phaser.Math.Linear(c.y, a.target.y, 0.2);
      c.setDepth(c.y);
      a.sprite.setScale(1, a.data.moving ? 1 + Math.sin(time / 60) * 0.04 : 1);
    }
  }

  inMeetingRoom(): boolean {
    return !!this.me && isInside(MAP.meetingRoom, this.me.x, this.me.y);
  }
}
