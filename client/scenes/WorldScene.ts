import Phaser from 'phaser';
import { GROW_MS, MAP_H, MAP_W, MOVE_SEND_HZ, TILE } from '../../shared/constants';
import { MAP, isInside, type Rect } from '../../shared/map';
import type { Dir, Plot, PlayerPublic, Snapshot } from '../../shared/types';
import { latestSnapshot, myId, onSnapshot, socket } from '../net';
import { inputBlocked } from '../ui/state';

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
  plotSprites: { base: Phaser.GameObjects.Image; thirsty: Phaser.GameObjects.Image }[] = [];
  keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  snap: Snapshot | null = null;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private dir: Dir = 'down';
  private lastSent = 0;
  private lastSentKey = '';
  private unsub?: () => void;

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
    }));

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }, false) as WorldScene['keys'];

    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    cam.setZoom(2);
    cam.setRoundPixels(true);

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
    for (const zone of MAP.zones) {
      if (zone.open) continue;
      this.tiles(zone.rect, 'tile-grass-dark', -7);
      const cx = zone.rect.x + zone.rect.w / 2, cy = zone.rect.y + zone.rect.h / 2;
      this.add.text(cx, cy, `🚧 ${zone.name}\nEm obras`, {
        fontFamily: 'monospace', fontSize: '12px', color: '#f2c94c', align: 'center', resolution: 4,
      }).setOrigin(0.5).setDepth(-6).setAlpha(0.9);
      if (zone.sign) this.add.image(zone.sign.x, zone.sign.y, 'sign-obras').setDepth(zone.sign.y);
    }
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
    this.add.text(MAP.board.x, MAP.board.y - 26, 'Quadro de Missões', {
      fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', stroke: '#2b2118', strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5).setDepth(5000);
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
  }

  private renderPlot(pl: Plot, i: number) {
    const sp = this.plotSprites[i];
    if (!sp) return;
    let key = `plot-${pl.state}`;
    if (pl.state === 'growing') key = `plot-growing-${Math.min(2, Math.floor((pl.growthMs / GROW_MS) * 3))}`;
    sp.base.setTexture(key);
    sp.thirsty.setVisible(pl.state === 'growing' && pl.wetMs <= 0);
  }

  myPublic(): PlayerPublic | undefined {
    return this.snap?.players.find((p) => p.id === myId());
  }

  canMove(): boolean {
    const p = this.myPublic();
    const phase = this.snap?.phase;
    return !!p && !p.frozen && phase !== 'daily' && phase !== 'ceremony' && !this.snap?.paused && !inputBlocked();
  }

  update(time: number) {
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
