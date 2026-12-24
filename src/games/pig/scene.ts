// Draws Pig in a Hurry with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { Critter, GameEvent, State } from './core';
import { cartAt, critterAt, CRUMBLE, isPlankUp, ROWS, STEP, step, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const SQUARE = 30;
/** The top of the squares. Above is sky; below them the earth carries on down behind the buttons. */
const TOP = 130;
const BOTTOM = TOP + ROWS * SQUARE;
const INK = 0x17162b;
const PINK = 0xf5a3b5;

/** The sky from the top down, the hills far and near, the earth and its grass. */
const LOOKS = [
  { sky: 0x8fd0ee, low: 0xd8f0f4, far: 0x9fcfae, near: 0x74b27a, earth: 0x8a5a34, deep: 0x6d4426, grass: 0x57a845 },
  { sky: 0xf6b87a, low: 0xfde6b8, far: 0xd9a08a, near: 0xb27a6a, earth: 0x7a4a34, deep: 0x5d3626, grass: 0x8fa03c },
  { sky: 0x6f7fc8, low: 0xf2b8c6, far: 0x8a7ab8, near: 0x66589a, earth: 0x5d4458, deep: 0x453044, grass: 0x4f9a78 },
] as const;

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class PigScene extends Phaser.Scene {
  private sky!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private drawn = -1;
  /** The left edge of the view, in squares. */
  private view = 0;
  private squash = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('pig');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.sky = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 230);
  }

  private xOf(column: number): number {
    return (column - this.view) * SQUARE;
  }

  private yOf(row: number): number {
    return TOP + row * SQUARE;
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      this.owed += seconds;
      this.squash = Math.max(0, this.squash - seconds * 6);
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state())) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      this.effects.move(seconds);
      this.follow(seconds);
    }
    this.draw();
  }

  /** Keeps the pig a third of the way across, with more to see the way it is going. */
  private follow(seconds: number): void {
    const { pig, ground } = this.hooks.state();
    const across = WORLD.width / SQUARE;
    const wanted = pig.x - across * 0.36 + pig.vx * 0.12;
    const most = ground.columns - across;
    const target = Math.max(0, Math.min(most, wanted));
    this.view += (target - this.view) * Math.min(1, seconds * 7);
  }

  private react(event: GameEvent): void {
    const { pig } = this.hooks.state();
    const x = this.xOf(pig.x);
    const y = this.yOf(pig.y);
    switch (event.type) {
      case 'land':
        this.squash = 1;
        this.effects.burst(x, y, 4, [0xe8d8b8, 0xffffff], 70);
        break;
      case 'spring':
        this.effects.burst(x, y, 10, [0xffffff, 0x8fd0ee], 180);
        break;
      case 'apple':
        this.effects.burst(this.xOf(event.column + 0.5), this.yOf(event.row + 0.5), 6, [0xe8505b, 0xffe08a], 130);
        break;
      case 'crumble':
        this.effects.burst(this.xOf(event.column + 0.5), this.yOf(event.row + 0.3), 4, [0x9a7a50, 0x6d5230], 70);
        break;
      case 'trough':
        this.effects.popUp(x, y - 50, 'You’ll come back here');
        break;
      case 'life':
        this.effects.popUp(x, y - 50, 'Extra life!');
        break;
      case 'hurt':
        this.effects.burst(x, Math.min(y, BOTTOM - 20), 16, [PINK, 0xffffff], 220);
        this.effects.shout('Oink!');
        if (!this.calm) {
          this.cameras.main.shake(160, 0.007);
        }
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.burst(x, y - 20, 16, CONFETTI, 220);
        break;
    }
  }

  private look() {
    return LOOKS[this.hooks.state().level % LOOKS.length];
  }

  private drawSky(state: State): void {
    const g = this.sky;
    const look = this.look();
    g.clear();
    g.fillGradientStyle(look.sky, look.sky, look.low, look.low, 1).fillRect(0, 56, WORLD.width, BOTTOM - 56);
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, 56);
    g.fillStyle(0xfff3c4, 0.4).fillCircle(330, 120, 38);
    g.fillStyle(0xfff3c4).fillCircle(330, 120, 26);
    this.drawn = state.level;
  }

  private draw(): void {
    const state = this.hooks.state();
    if (this.drawn !== state.level) {
      this.drawSky(state);
      this.view = 0;
    }
    const g = this.art;
    g.clear();
    this.drawDistance(g);
    this.drawGround(g, state);
    for (const cart of state.ground.level.carts) {
      const [x, y] = cartAt(cart, state.clock);
      this.drawCart(g, this.xOf(x), this.yOf(y), cart.width * SQUARE, x);
    }
    for (const critter of state.ground.critters) {
      const [column, row, facing] = critterAt(state, critter);
      const x = this.xOf(column);
      if (x > -30 && x < WORLD.width + 30) {
        this.drawCritter(g, critter, x, this.yOf(row), facing);
      }
    }
    if (state.phase !== 'over') {
      this.drawPig(g, state);
    }
    this.effects.draw(g);
    // The strip behind the score stays clear.
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, 56);
  }

  /** Clouds, hills and a fence, each sliding by at its own speed. */
  private drawDistance(g: Pen): void {
    const look = this.look();
    const slide = this.view * SQUARE;
    for (let i = 0; i < 4; i++) {
      const x = ((i * 170 - slide * 0.12) % 680 + 680) % 680 - 100;
      const y = 95 + (i % 3) * 42;
      g.fillStyle(0xffffff, 0.75).fillEllipse(x, y, 62, 18).fillCircle(x - 10, y - 8, 13).fillCircle(x + 10, y - 6, 10);
    }
    for (const [colour, speed, height, width] of [
      [look.far, 0.2, 170, 330],
      [look.near, 0.38, 105, 250],
    ] as const) {
      g.fillStyle(colour);
      const from = Math.floor((slide * speed) / width) - 1;
      for (let i = from; i < from + 5; i++) {
        const x = i * width - slide * speed;
        const lift = height + ((i * 37) % 5) * 9;
        g.fillEllipse(x + width / 2, BOTTOM - 20, width * 1.5, lift * 2);
        if (speed > 0.3) {
          g.fillRect(x + width * 0.4, BOTTOM - lift - 42, 5, 26);
          g.fillCircle(x + width * 0.4 + 2, BOTTOM - lift - 46, 14);
        }
      }
    }
  }

  private drawGround(g: Pen, state: State): void {
    const { squares, columns } = state.ground;
    const from = Math.max(0, Math.floor(this.view));
    const to = Math.min(columns - 1, Math.ceil(this.view + WORLD.width / SQUARE));
    // Down in the ditches.
    g.fillStyle(0x2d5570).fillRect(0, BOTTOM - 14, WORLD.width, WORLD.height - BOTTOM + 14);
    g.fillStyle(0x23425a).fillRect(0, BOTTOM + 14, WORLD.width, WORLD.height - BOTTOM);
    for (let column = from; column <= to; column++) {
      const x = this.xOf(column);
      for (let row = 0; row < ROWS; row++) {
        const letter = squares[row][column];
        const y = this.yOf(row);
        const isTop = row === 0 || (squares[row - 1][column] !== '#' && squares[row - 1][column] !== '~');
        if (letter === '#' || letter === '~') {
          if (isTop) {
            this.drawEarth(g, x, y, letter === '~', column);
          }
        } else if (letter === 'B') {
          if (row === ROWS - 1) {
            g.fillStyle(this.look().deep).fillRect(x, y, SQUARE + 0.7, WORLD.height - y);
          }
          g.fillStyle(0xc99a3c).fillRect(x, y, SQUARE + 0.5, SQUARE + 0.5);
          g.fillStyle(0xe8c05c).fillRect(x + 2, y + 2, SQUARE - 4, SQUARE - 6);
          g.lineStyle(1.5, 0xb07f28).lineBetween(x + 5, y + 9, x + 14, y + 7).lineBetween(x + 15, y + 18, x + 25, y + 16);
          g.lineStyle(2, 0x9a5a34).lineBetween(x + 9, y + 1, x + 9, y + SQUARE - 2).lineBetween(x + 21, y + 1, x + 21, y + SQUARE - 2);
        } else if (letter === '=') {
          g.fillStyle(0x7a4f28).fillRect(x, y + 7, SQUARE + 0.5, 4);
          g.fillStyle(0xb98048).fillRect(x, y, SQUARE - 1, 8);
          g.fillStyle(0x5d3b1e).fillCircle(x + 5, y + 4, 1.3).fillCircle(x + 24, y + 4, 1.3);
        } else if (letter === '%') {
          this.drawRotten(g, state, column, row, x, y);
        }
      }
    }
    // Then what stands on it, a little way off the edges too, as the oak is wide.
    for (let column = Math.max(0, from - 2); column <= Math.min(columns - 1, to + 2); column++) {
      for (let row = 0; row < ROWS; row++) {
        this.drawThing(g, state, squares[row][column], column, row, this.xOf(column), this.yOf(row));
      }
    }
  }

  private drawEarth(g: Pen, x: number, y: number, muddy: boolean, column: number): void {
    const look = this.look();
    g.fillStyle(look.earth).fillRect(x, y, SQUARE + 0.7, 64);
    g.fillStyle(look.deep).fillRect(x, y + 64, SQUARE + 0.7, WORLD.height - y - 64);
    const spot = (column * 53) % 19;
    g.fillStyle(look.deep).fillEllipse(x + 7 + (spot % 13), y + 32 + spot, 8, 5);
    if (muddy) {
      const ripple = Math.sin(this.clock * 3 + column) * 1.5;
      g.fillStyle(0x4a2f1e).fillRect(x, y, SQUARE + 0.7, 12);
      g.fillStyle(0x7a5236).fillEllipse(x + 15, y + 4 + ripple * 0.4, 18, 3.5);
      return;
    }
    g.fillStyle(look.grass).fillRect(x, y, SQUARE + 0.7, 8);
    for (const dx of [4, 14, 24]) {
      g.fillTriangle(x + dx - 4, y + 7, x + dx + 4, y + 7, x + dx, y + 13);
    }
  }

  private drawRotten(g: Pen, state: State, column: number, row: number, x: number, y: number): void {
    const since = state.trodden.get(row * 1000 + column);
    const passed = since === undefined ? 99 : state.clock - since;
    if (!isPlankUp(state, column, row)) {
      const fallen = (passed - CRUMBLE.falls) * 300;
      if (fallen < 200) {
        g.fillStyle(0x8f7550, 1 - fallen / 200).fillRect(x + 2, y + fallen, SQUARE - 4, 7);
      }
      return;
    }
    const shiver = passed < CRUMBLE.falls ? Math.sin(this.clock * 60) * 1.8 : 0;
    g.fillStyle(0xa58a5c).fillRect(x + 1 + shiver, y, SQUARE - 2, 7);
    g.lineStyle(1.5, 0x5d4a2c).lineBetween(x + 8 + shiver, y, x + 12 + shiver, y + 7).lineBetween(x + 20 + shiver, y, x + 17 + shiver, y + 5);
    g.fillStyle(0x6d9a4a).fillEllipse(x + 25 + shiver, y + 1, 7, 3);
  }

  private drawThing(g: Pen, state: State, letter: string, column: number, row: number, x: number, y: number): void {
    const middle = x + SQUARE / 2;
    const floor = y + SQUARE;
    if (letter === 'a' && state.apples.has(row * 1000 + column)) {
      const bob = Math.sin(this.clock * 4 + column) * 2;
      g.fillStyle(0xd93a45).fillCircle(middle - 3, y + 15 + bob, 6.5).fillCircle(middle + 3, y + 15 + bob, 6.5);
      g.fillStyle(0xffffff, 0.6).fillCircle(middle - 4, y + 12 + bob, 1.8);
      g.fillStyle(0x5fa03c).fillEllipse(middle + 4, y + 6 + bob, 8, 4);
    } else if (letter === '^') {
      g.lineStyle(3, 0x4a2f4a);
      g.lineBetween(x + 1, floor, x + 10, floor - 17).lineBetween(x + 10, floor - 17, x + 19, floor - 3).lineBetween(x + 12, floor, x + 21, floor - 19).lineBetween(x + 21, floor - 19, x + 29, floor);
      g.fillStyle(0x7a4a7a);
      for (const [dx, dy] of [[5, 9], [10, 17], [16, 8], [21, 19], [26, 9]] as const) {
        g.fillTriangle(x + dx - 4, floor - dy + 3, x + dx + 4, floor - dy + 3, x + dx, floor - dy - 6);
      }
    } else if (letter === 'S') {
      const { pig } = state;
      const pressed = Math.abs(pig.x - column - 0.5) < 1 && pig.vy < -14 && pig.y > row - 2 ? 7 : 0;
      g.lineStyle(2, 0x5d6b80);
      for (const dx of [7, 15, 23]) {
        g.lineBetween(x + dx - 3, floor, x + dx + 3, floor - 5).lineBetween(x + dx + 3, floor - 5, x + dx - 3, floor - 9);
      }
      g.fillStyle(0xf6efe2).fillRoundedRect(x, y + 13 - pressed, SQUARE, 9, 4);
      g.fillStyle(0x5f8fc8).fillRect(x + 5, y + 13 - pressed, 4, 9).fillRect(x + 13, y + 13 - pressed, 4, 9).fillRect(x + 21, y + 13 - pressed, 4, 9);
    } else if (letter === 'C') {
      const full = state.ground.troughs.findIndex(([at]) => at === column + 0.5) < state.troughs;
      g.fillStyle(0x6d6a78).fillRect(x + 2, floor - 5, 4, 5).fillRect(x + 24, floor - 5, 4, 5);
      g.fillStyle(0x9a97a8).fillRoundedRect(x - 3, floor - 15, 36, 12, 3);
      g.fillStyle(full ? 0x6fd0f0 : 0x4a4758).fillEllipse(middle, floor - 14, 29, 5);
      g.fillStyle(0x7d5426).fillRect(x + 28, floor - 38, 3, 26);
      g.fillStyle(full ? 0xffd447 : 0x8a87a0).fillTriangle(x + 28, floor - 38, x + 28, floor - 24, x + 12, floor - 31);
    } else if (letter === 'T') {
      const glow = 0.25 + Math.sin(this.clock * 4) * 0.12;
      g.fillStyle(0xfff0a8, glow).fillCircle(middle, floor - 16, 42);
      // An oak, with truffles at its foot.
      g.fillStyle(0x5d3b1e).fillRect(middle + 2, floor - 74, 14, 74);
      g.fillStyle(0x3f7a3c).fillCircle(middle - 12, floor - 82, 25).fillCircle(middle + 28, floor - 84, 25).fillCircle(middle + 8, floor - 102, 29);
      g.fillStyle(0x2f2430).fillCircle(middle - 14, floor - 5, 8).fillCircle(middle - 2, floor - 6, 9).fillCircle(middle - 8, floor - 15, 8);
      g.fillStyle(0x6b5568).fillCircle(middle - 16, floor - 7, 2).fillCircle(middle - 4, floor - 9, 2.5).fillCircle(middle - 9, floor - 17, 2);
    }
  }

  private drawCart(g: Pen, x: number, y: number, width: number, column: number): void {
    g.lineStyle(1.5, 0x3b2a1a, 0.5).lineBetween(x + 10, y, x + 10, 56).lineBetween(x + width - 10, y, x + width - 10, 56);
    g.fillStyle(0xe8c05c).fillRoundedRect(x + 2, y, width - 4, 12, 5);
    g.fillStyle(0x9a4a34).fillRect(x, y + 7, width, 9);
    g.fillStyle(0xc9694a).fillRect(x, y + 7, width, 3);
    for (const at of [x + 14, x + width - 14]) {
      const turn = column * 1.6;
      g.fillStyle(0x3b2a1a).fillCircle(at, y + 20, 8);
      g.fillStyle(0xd9b58a).fillCircle(at, y + 20, 5);
      g.lineStyle(2, 0x3b2a1a).lineBetween(at - Math.cos(turn) * 5, y + 20 - Math.sin(turn) * 5, at + Math.cos(turn) * 5, y + 20 + Math.sin(turn) * 5);
    }
  }

  private drawCritter(g: Pen, critter: Critter, x: number, y: number, facing: 1 | -1): void {
    if (critter.kind === 'wasp') {
      const beat = Math.sin(this.clock * 60) * 4;
      g.fillStyle(0xffffff, 0.65).fillEllipse(x - 3, y - 10 + beat, 9, 13).fillEllipse(x + 4, y - 10 - beat, 9, 13);
      g.fillStyle(0xffd22e).fillEllipse(x, y, 22, 14);
      g.fillStyle(INK).fillRect(x - 5, y - 6, 3, 12).fillRect(x + 1, y - 7, 3, 14);
      g.fillTriangle(x - facing * 10, y - 2, x - facing * 10, y + 2, x - facing * 17, y);
      g.fillCircle(x + facing * 9, y, 5);
      g.fillStyle(0xffffff).fillCircle(x + facing * 10, y - 2, 2);
      return;
    }
    const waddle = Math.sin(this.clock * 11);
    g.lineStyle(2.5, 0xf28c28).lineBetween(x - 4, y - 6, x - 4 + waddle * 3, y).lineBetween(x + 3, y - 6, x + 3 - waddle * 3, y);
    g.fillStyle(0xffffff).fillEllipse(x - facing * 2, y - 12, 25, 16);
    g.fillTriangle(x - facing * 10, y - 16, x - facing * 10, y - 9, x - facing * 18, y - 18);
    g.lineStyle(6, 0xffffff).lineBetween(x + facing * 7, y - 14, x + facing * 10, y - 27);
    g.fillStyle(0xffffff).fillCircle(x + facing * 11, y - 28, 5);
    g.fillStyle(0xf28c28).fillTriangle(x + facing * 14, y - 31, x + facing * 14, y - 25, x + facing * 22, y - 27 + waddle);
    g.fillStyle(INK).fillCircle(x + facing * 12, y - 29, 1.5);
    g.fillStyle(0xd8dce8).fillEllipse(x - facing * 3, y - 13 + waddle, 14, 8);
  }

  private drawPig(g: Pen, state: State): void {
    const { pig } = state;
    if (state.safe > 0 && Math.sin(this.clock * 26) > 0.3) {
      return;
    }
    const x = this.xOf(pig.x);
    const floor = this.yOf(pig.y);
    const face = pig.facing;
    const quick = Math.abs(pig.vx);
    const stretch = pig.grounded ? -this.squash * 3 : Math.min(3, Math.abs(pig.vy) * 0.2);
    const width = 28 - stretch;
    const height = 20 + stretch;
    const y = floor - 5 - height / 2;
    const stride = pig.grounded && quick > 0.5 ? Math.sin(this.clock * (14 + quick * 2)) * 5 : 0;
    const lift = pig.grounded ? 0 : 4;
    g.lineStyle(4.5, 0xd97f95);
    for (const [at, swing] of [[-8, stride], [-3, -stride], [4, -stride], [9, stride]] as const) {
      g.lineBetween(x + at, floor - 7, x + at + swing + lift * Math.sign(at), floor - 1);
    }
    // A curly tail, streaming out behind.
    g.lineStyle(2.5, 0xd97f95).strokeCircle(x - face * (width / 2 + 2), y - 2 + Math.sin(this.clock * 12) * 1.5, 3.5);
    g.fillStyle(PINK).fillEllipse(x, y, width, height);
    if (quick > 7) {
      g.fillStyle(0x6d4426).fillEllipse(x - 2, floor - 8, 18, 6);
    }
    const headX = x + face * 11;
    const headY = y - 4 + Math.min(3, Math.max(-3, pig.vy * 0.2));
    g.fillStyle(PINK).fillCircle(headX, headY, 9);
    g.fillStyle(0xe88aa0).fillTriangle(headX - face * 7, headY - 5, headX - face, headY - 8, headX - face * 6, headY - 15);
    g.fillEllipse(headX + face * 8, headY + 2, 6, 9);
    g.fillStyle(0x9a4a62).fillCircle(headX + face * 8.5, headY, 1.2).fillCircle(headX + face * 8.5, headY + 4, 1.2);
    g.fillStyle(0xffffff).fillCircle(headX + face * 2, headY - 2, 3);
    g.fillStyle(INK).fillCircle(headX + face * 3, headY - 2, 1.6);
    // A red neckerchief, because it is going somewhere.
    g.fillStyle(0xd93a45).fillTriangle(x + face * 3, y - 7, x + face * 7, y + 8, x - face * 2, y + 3);
    if (quick > 5 && pig.grounded) {
      g.fillStyle(0xe8d8b8, 0.5).fillCircle(x - face * 20, floor - 3, 3 + Math.abs(stride) * 0.4).fillCircle(x - face * 27, floor - 5, 2);
    }
  }
}
