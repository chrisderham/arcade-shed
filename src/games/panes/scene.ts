// Draws Smashing Panes with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import type { Ball, Balloon, Drop, GameEvent, Pane, PowerKind, State } from './core';
import { BALL_RADIUS, BAT, batWidth, CEILING, NET_Y, POWER_FULL, STEP, step, WORLD } from './core';

const GLASS: Readonly<Record<string, number>> = {
  a: 0xe8505b,
  b: 0xf2a541,
  c: 0x3fb8af,
  d: 0x4f86e8,
  e: 0xa56de2,
  T: 0xbfe0ea,
  '#': 0x6d6a80,
  '*': 0xff5a1f,
};

const POWER_COLOUR: Readonly<Record<PowerKind, number>> = {
  wide: 0xf2a541,
  multi: 0xe8505b,
  slow: 0x4f86e8,
  life: 0x58b368,
  heavy: 0xff5a1f,
  gun: 0x8f4fd0,
  net: 0x1f9e8f,
};

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
/** The game holds still this long as something blows up, which makes it land harder. */
const BLAST_PAUSE = 0.045;
const TRAIL_LENGTH = 14;
const FLAMES = [0xffe28a, 0xffb03b, 0xff5a1f] as const;
const CONFETTI = [0xe8505b, 0xf2a541, 0x3fb8af, 0x4f86e8, 0xa56de2] as const;
/** Score pops share these text objects, so a big chain reaction doesn't make hundreds. */
const POP_COUNT = 16;

interface Blast {
  readonly x: number;
  readonly y: number;
  age: number;
}

interface Pop {
  readonly text: Phaser.GameObjects.Text;
  left: number;
}

interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  size: number;
  left: number;
  colour: number;
}

export interface SceneHooks {
  /** The game to draw. */
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

export class PanesScene extends Phaser.Scene {
  private wall!: Phaser.GameObjects.Graphics;
  private art!: Phaser.GameObjects.Graphics;
  private shards: Shard[] = [];
  private blasts: Blast[] = [];
  private pops: Pop[] = [];
  private nextPop = 0;
  private banner!: Phaser.GameObjects.Text;
  private bannerLeft = 0;
  private trails = new WeakMap<Ball, { x: number; y: number }[]>();
  private holdLeft = 0;
  private glowClock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('panes');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.wall = this.add.graphics();
    this.art = this.add.graphics();
    this.drawWall();
    const style = { fontFamily: 'Trebuchet MS, Avenir Next, sans-serif', fontStyle: 'bold', color: '#fff3df', stroke: '#17162b' };
    for (let i = 0; i < POP_COUNT; i++) {
      const text = this.add.text(0, 0, '', { ...style, fontSize: 17, strokeThickness: 4 });
      text.setResolution(this.pixels).setOrigin(0.5).setVisible(false);
      this.pops.push({ text, left: 0 });
    }
    this.banner = this.add.text(WORLD.width / 2, 470, '', { ...style, fontSize: 38, color: '#ffd35c', strokeThickness: 7 });
    this.banner.setResolution(this.pixels).setOrigin(0.5).setVisible(false);
  }

  /** Big words that jump out and fade. */
  shout(words: string): void {
    this.banner.setText(words).setVisible(true);
    this.bannerLeft = 1;
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.glowClock += seconds;
      this.holdLeft -= seconds;
      if (this.holdLeft <= 0) {
        this.owed += seconds;
      }
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), Math.random)) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      this.moveShards(seconds);
      this.moveWords(seconds);
      this.leaveTrails();
    }
    this.draw();
  }

  private react(event: GameEvent): void {
    if (event.type === 'smash') {
      this.shatter(event.pane, 9);
      if (event.combo > 1) {
        this.popUp(event.pane.x + event.pane.width / 2, event.pane.y, `+${event.points}`);
      }
    } else if (event.type === 'boom') {
      this.blasts.push({ x: event.x, y: event.y, age: 0 });
      this.burst(event.x, event.y, 16, FLAMES, 420);
      if (!this.calm) {
        this.holdLeft = BLAST_PAUSE;
        this.cameras.main.shake(220, 0.012);
      }
    } else if (event.type === 'pop') {
      this.burst(event.x, event.y, 14, CONFETTI, 260);
      this.popUp(event.x, event.y, '+100');
    } else if (event.type === 'cleared') {
      for (let i = 0; i < 6; i++) {
        this.burst(40 + i * 64, 180 + (i % 2) * 90, 16, CONFETTI, 380);
      }
      this.shout('Howzat!');
    } else if (event.type === 'crack') {
      this.shatter(event.pane, 3);
    } else if ((event.type === 'lost' || event.type === 'over') && !this.calm) {
      this.cameras.main.shake(180, 0.008);
    }
  }

  private shatter(pane: Pane, count: number): void {
    for (let i = 0; i < count; i++) {
      this.shards.push({
        x: pane.x + Math.random() * pane.width,
        y: pane.y + Math.random() * pane.height,
        vx: (Math.random() - 0.5) * 190,
        vy: -Math.random() * 130,
        turn: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        size: 3 + Math.random() * 5,
        left: 0.75,
        colour: GLASS[pane.glass],
      });
    }
  }

  private burst(x: number, y: number, count: number, colours: readonly number[], speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const push = speed * (0.35 + Math.random() * 0.65);
      this.shards.push({
        x,
        y,
        vx: Math.cos(angle) * push,
        vy: Math.sin(angle) * push - 60,
        turn: angle,
        spin: (Math.random() - 0.5) * 16,
        size: 4 + Math.random() * 6,
        left: 0.6 + Math.random() * 0.5,
        colour: colours[i % colours.length],
      });
    }
  }

  private popUp(x: number, y: number, words: string): void {
    const pop = this.pops[this.nextPop];
    this.nextPop = (this.nextPop + 1) % POP_COUNT;
    pop.left = 0.7;
    pop.text.setText(words).setPosition(Phaser.Math.Clamp(x, 26, WORLD.width - 26), y).setVisible(true);
  }

  private moveWords(seconds: number): void {
    for (const pop of this.pops) {
      if (pop.left > 0) {
        pop.left -= seconds;
        pop.text.y -= 46 * seconds;
        pop.text.setAlpha(Math.min(1, pop.left * 3)).setVisible(pop.left > 0);
      }
    }
    if (this.bannerLeft > 0) {
      this.bannerLeft -= seconds;
      const grow = Math.min(1, (1 - this.bannerLeft) * 9);
      this.banner.setScale(1.5 - grow * 0.5).setAlpha(Math.min(1, this.bannerLeft * 3)).setVisible(this.bannerLeft > 0);
    }
    for (const blast of this.blasts) {
      blast.age += seconds;
    }
    this.blasts = this.blasts.filter((blast) => blast.age < 0.35);
  }

  private leaveTrails(): void {
    for (const ball of this.hooks.state().balls) {
      const trail = this.trails.get(ball) ?? [];
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > TRAIL_LENGTH) {
        trail.shift();
      }
      this.trails.set(ball, trail);
    }
  }

  private moveShards(seconds: number): void {
    for (const shard of this.shards) {
      shard.vy += 620 * seconds;
      shard.x += shard.vx * seconds;
      shard.y += shard.vy * seconds;
      shard.turn += shard.spin * seconds;
      shard.left -= seconds;
    }
    this.shards = this.shards.filter((shard) => shard.left > 0);
  }

  /** A dusky brick wall, drawn once. */
  private drawWall(): void {
    const g = this.wall;
    g.fillStyle(0x201e3a).fillRect(0, CEILING, WORLD.width, WORLD.height - CEILING);
    g.fillStyle(0x252342);
    const width = 50;
    const height = 20;
    for (let row = 0; CEILING + row * height < WORLD.height; row++) {
      const shift = row % 2 === 0 ? 0 : -width / 2;
      for (let x = shift; x < WORLD.width; x += width) {
        g.fillRect(x + 1, CEILING + row * height + 1, width - 2, height - 2);
      }
    }
    g.fillStyle(0x5a567c).fillRect(0, CEILING - 3, WORLD.width, 3);
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    for (const pane of state.panes) {
      this.drawPane(g, pane);
    }
    this.drawBlasts(g);
    if (state.balloon) {
      this.drawBalloon(g, state.balloon);
    }
    if (state.net) {
      this.drawNet(g);
    }
    for (const shot of state.shots) {
      g.fillStyle(0xd9b8ff, 0.4).fillRect(shot.x - 2, shot.y, 4, 16);
      g.fillStyle(0xffffff).fillCircle(shot.x, shot.y, 4);
    }
    for (const drop of state.drops) {
      this.drawDrop(g, drop);
    }
    this.drawBat(g, state);
    for (const ball of state.balls) {
      this.drawTrail(g, ball, state.heavyLeft > 0);
      this.drawBall(g, ball.x, ball.y);
    }
    for (const shard of this.shards) {
      this.drawShard(g, shard);
    }
  }

  private drawPane(g: Phaser.GameObjects.Graphics, pane: Pane): void {
    const { x, y, width, height } = pane;
    g.fillStyle(GLASS[pane.glass]).fillRoundedRect(x, y, width, height, 3);
    if (pane.glass === '*') {
      this.drawFireworks(g, pane);
      return;
    }
    if (pane.glass === '#') {
      g.fillStyle(0x86839a).fillRect(x + 3, y + 2, width - 6, 3);
      g.fillStyle(0x4d4a60).fillRect(x + 3, y + height - 5, width - 6, 3);
      return;
    }
    // Light catching the glass.
    g.fillStyle(0xffffff, 0.3);
    g.fillTriangle(x + 8, y + 2, x + 16, y + 2, x + 9, y + height - 2);
    g.fillTriangle(x + 8, y + 2, x + 9, y + height - 2, x + 1, y + height - 2);
    if (pane.glass === 'T') {
      g.lineStyle(2, 0xffffff, 0.9).strokeRoundedRect(x + 1, y + 1, width - 2, height - 2, 3);
      if (pane.hits === 1) {
        this.drawCracks(g, pane);
      }
    }
  }

  /** A striped box with a star on it, glowing so it asks to be hit. */
  private drawFireworks(g: Phaser.GameObjects.Graphics, pane: Pane): void {
    const { x, y, width, height } = pane;
    const glow = 0.5 + 0.5 * Math.sin(this.glowClock * 6);
    g.fillStyle(0xffd35c).fillRect(x + 3, y, 5, height).fillRect(x + width - 8, y, 5, height);
    g.lineStyle(2, 0xffe28a, 0.35 + glow * 0.65).strokeRoundedRect(x, y, width, height, 3);
    const middleX = x + width / 2;
    const middleY = y + height / 2;
    g.lineStyle(2.2, 0xffffff);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 4;
      const reach = i % 2 === 0 ? 8 : 6;
      const dx = Math.cos(angle) * reach;
      const dy = Math.sin(angle) * reach;
      g.lineBetween(middleX - dx, middleY - dy, middleX + dx, middleY + dy);
    }
  }

  private drawBlasts(g: Phaser.GameObjects.Graphics): void {
    for (const blast of this.blasts) {
      const grown = blast.age / 0.35;
      g.fillStyle(0xffe28a, (1 - grown) * 0.55).fillCircle(blast.x, blast.y, 20 + grown * 50);
      g.lineStyle(7 * (1 - grown) + 1, 0xff8a2b, 1 - grown).strokeCircle(blast.x, blast.y, 16 + grown * 78);
    }
  }

  private drawBalloon(g: Phaser.GameObjects.Graphics, balloon: Balloon): void {
    const { x, y } = balloon;
    g.lineStyle(1.5, 0xf6efe2).lineBetween(x, y + 17, x, y + 34);
    g.fillStyle(0xff4f8b).fillEllipse(x, y, 30, 36).fillTriangle(x - 4, y + 21, x + 4, y + 21, x, y + 16);
    g.fillStyle(0xffffff, 0.45).fillEllipse(x - 6, y - 7, 7, 11);
    g.fillStyle(0xe9c48b).fillRect(x - 9, y + 34, 18, 14);
    g.fillStyle(0xe8505b).fillRect(x - 2, y + 34, 4, 14).fillRect(x - 9, y + 39, 18, 3);
  }

  private drawNet(g: Phaser.GameObjects.Graphics): void {
    g.lineStyle(3, 0x5fe0cf).lineBetween(0, NET_Y, WORLD.width, NET_Y);
    g.lineStyle(1.2, 0x5fe0cf, 0.6);
    for (let x = -10; x < WORLD.width; x += 14) {
      g.lineBetween(x, NET_Y, x + 14, NET_Y + 14).lineBetween(x + 14, NET_Y, x, NET_Y + 14);
    }
  }

  private drawTrail(g: Phaser.GameObjects.Graphics, ball: Ball, heavy: boolean): void {
    const trail = this.trails.get(ball) ?? [];
    trail.forEach((point, i) => {
      const age = (i + 1) / trail.length;
      if (heavy) {
        const flicker = Math.random() * 3;
        g.fillStyle(FLAMES[Math.floor((1 - age) * 2.99)], age * 0.75).fillCircle(point.x, point.y, BALL_RADIUS * (0.5 + age) + flicker);
      } else {
        g.fillStyle(0xff8a80, age * 0.22).fillCircle(point.x, point.y, BALL_RADIUS * age);
      }
    });
  }

  private drawCracks(g: Phaser.GameObjects.Graphics, pane: Pane): void {
    const { x, y, width, height } = pane;
    const middleX = x + width * 0.55;
    const middleY = y + height * 0.5;
    g.lineStyle(1.5, 0x2c4a5a, 1);
    for (const [endX, endY] of [[0.1, 0.1], [0.45, 0], [0.95, 0.2], [0.85, 1], [0.35, 1], [0.05, 0.75]]) {
      g.lineBetween(middleX, middleY, x + width * endX, y + height * endY);
    }
  }

  private drawBat(g: Phaser.GameObjects.Graphics, state: State): void {
    const width = batWidth(state);
    const left = state.batX - width / 2;
    g.fillStyle(0x000000, 0.3).fillRoundedRect(left + 2, BAT.y + 4, width, BAT.height, 8);
    g.fillStyle(0x4f86e8).fillRoundedRect(left, BAT.y, width, BAT.height, 8);
    g.fillStyle(0xe9c48b).fillRect(left + 13, BAT.y, width - 26, BAT.height);
    g.fillStyle(0xf8e2b8).fillRect(left + 13, BAT.y + 2, width - 26, 4);
    if (state.gunLeft > 0) {
      g.fillStyle(POWER_COLOUR.gun).fillRect(left + 4, BAT.y - 8, 8, 12).fillRect(left + width - 12, BAT.y - 8, 8, 12);
    }
    this.drawTimers(g, state);
  }

  /** Under the bat, a shrinking bar for each prize that is being used up. */
  private drawTimers(g: Phaser.GameObjects.Graphics, state: State): void {
    const timers = [
      { kind: 'heavy', left: state.heavyLeft },
      { kind: 'gun', left: state.gunLeft },
      { kind: 'wide', left: state.wideLeft },
      { kind: 'slow', left: state.slowLeft },
    ] as const;
    let y = BAT.y + BAT.height + 7;
    for (const { kind, left } of timers) {
      if (left > 0) {
        const width = (60 * left) / POWER_FULL[kind];
        g.fillStyle(POWER_COLOUR[kind]).fillRect(state.batX - width / 2, y, width, 4);
        y += 6;
      }
    }
  }

  private drawBall(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0xd42f38).fillCircle(x, y, BALL_RADIUS);
    g.lineStyle(1.6, 0xfff3df).lineBetween(x - 2, y - BALL_RADIUS + 1, x - 2, y + BALL_RADIUS - 1);
    g.lineBetween(x + 1.5, y - BALL_RADIUS + 1, x + 1.5, y + BALL_RADIUS - 1);
  }

  /** Each prize has its own picture as well as its own colour. */
  private drawDrop(g: Phaser.GameObjects.Graphics, drop: Drop): void {
    const { x, y } = drop;
    g.fillStyle(0xf6efe2).fillCircle(x, y, 14);
    g.fillStyle(POWER_COLOUR[drop.kind]).fillCircle(x, y, 12);
    g.fillStyle(0xffffff).lineStyle(2.4, 0xffffff);
    switch (drop.kind) {
      case 'wide':
        g.lineBetween(x - 7, y, x + 7, y);
        g.fillTriangle(x - 9, y, x - 4, y - 4, x - 4, y + 4);
        g.fillTriangle(x + 9, y, x + 4, y - 4, x + 4, y + 4);
        break;
      case 'multi':
        g.fillCircle(x, y - 4, 3).fillCircle(x - 4.5, y + 3.5, 3).fillCircle(x + 4.5, y + 3.5, 3);
        break;
      case 'slow':
        g.strokeCircle(x, y, 7);
        g.lineBetween(x, y, x, y - 5).lineBetween(x, y, x + 3.5, y);
        break;
      case 'heavy':
        g.fillTriangle(x - 6, y + 2, x + 6, y + 2, x + 1, y - 9).fillCircle(x, y + 2.5, 6);
        g.fillStyle(POWER_COLOUR.heavy).fillCircle(x, y + 4, 2.8);
        break;
      case 'gun':
        g.fillTriangle(x - 8, y - 1, x, y - 1, x - 4, y - 7).fillTriangle(x, y - 1, x + 8, y - 1, x + 4, y - 7);
        g.fillRect(x - 5.2, y - 1, 2.4, 7).fillRect(x + 2.8, y - 1, 2.4, 7);
        break;
      case 'net':
        g.lineBetween(x - 8, y - 3, x + 8, y - 3);
        for (const start of [-8, -2.7, 2.6]) {
          g.lineBetween(x + start, y - 3, x + start + 5.4, y + 5).lineBetween(x + start + 5.4, y - 3, x + start, y + 5);
        }
        break;
      case 'life':
        g.fillRect(x - 6, y - 1.8, 12, 3.6).fillRect(x - 1.8, y - 6, 3.6, 12);
        break;
    }
  }

  private drawShard(g: Phaser.GameObjects.Graphics, shard: Shard): void {
    const corner = (angle: number, size: number) => ({
      x: shard.x + Math.cos(shard.turn + angle) * size,
      y: shard.y + Math.sin(shard.turn + angle) * size,
    });
    const a = corner(0, shard.size);
    const b = corner(2.3, shard.size * 0.7);
    const c = corner(4.1, shard.size * 0.8);
    g.fillStyle(shard.colour, Math.min(1, shard.left * 2.5)).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
  }
}
