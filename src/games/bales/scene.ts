// Draws Bale Out with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { Bale, GameEvent, Item, ItemKind, State } from './core';
import { BALE_RADIUS, barnFor, floorEnds, floorY, GOAT_X, STEP, step, TOP_FLOOR, WIND_UP, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const STRAW = [0xf6d76b, 0xe0b545, 0xc9973a] as const;

const ITEM_WORDS: Readonly<Record<ItemKind, string>> = {
  egg: '',
  fork: 'Pitchfork!',
  turnip: 'Turnip for the goat!',
  pie: 'Extra life!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class BalesScene extends Phaser.Scene {
  private barn!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private drawnLevel = -1;
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('bales');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.barn = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 330);
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame();
      this.clock += seconds;
      this.owed += seconds;
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), Math.random)) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      this.effects.move(seconds);
    }
    this.draw();
  }

  private react(event: GameEvent): void {
    const farmer = this.hooks.state().farmer;
    switch (event.type) {
      case 'over-bale':
        this.effects.popUp(event.x, event.y, `+${event.points}`);
        if (event.count > 1) {
          this.effects.shout('Double!');
        }
        break;
      case 'burst':
        this.effects.burst(event.x, event.y, 18, STRAW, 330);
        this.effects.popUp(event.x, event.y - 24, `+${event.points}`);
        this.shake(0.006);
        break;
      case 'item':
        this.effects.burst(event.item.x, floorY(event.item.floor) - 16, 8, CONFETTI, 170);
        this.effects.popUp(event.item.x, floorY(event.item.floor) - 34, `+${event.points}`);
        if (event.item.kind !== 'egg') {
          this.effects.shout(ITEM_WORDS[event.item.kind]);
        }
        break;
      case 'land':
        this.effects.burst(farmer.x, farmer.y, 3, STRAW, 70);
        break;
      case 'hit':
        this.effects.burst(farmer.x, farmer.y - 18, 22, STRAW, 340);
        this.shake(0.012);
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('Got your goat!');
        break;
    }
  }

  private shake(strength: number): void {
    if (!this.calm) {
      this.cameras.main.shake(200, strength);
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    if (state.level !== this.drawnLevel) {
      this.drawnLevel = state.level;
      this.drawBarn(state);
    }
    const g = this.art;
    g.clear();
    for (const item of state.items) {
      this.drawItem(g, item);
    }
    this.drawGoat(g, state);
    for (const bale of state.bales) {
      this.drawBale(g, bale);
    }
    this.drawFarmer(g, state);
    this.effects.draw(g);
  }

  /** The inside of the barn: drawn once for each level. */
  private drawBarn(state: State): void {
    const g = this.barn;
    const { ladders, hatches } = barnFor(state.level);
    g.clear();
    g.fillStyle(0x4a2323).fillRect(0, 56, WORLD.width, WORLD.height - 56);
    for (let x = 0; x < WORLD.width; x += 25) {
      g.fillStyle(x % 50 === 0 ? 0x512727 : 0x462020).fillRect(x, 56, 24, WORLD.height - 56);
    }
    // Moonlight through the hayloft window.
    g.fillStyle(0x1d2b53).fillRect(196, 78, 62, 54);
    g.fillStyle(0xf6efc8).fillCircle(240, 97, 9);
    g.fillStyle(0x7a3b2e).fillRect(192, 74, 70, 5).fillRect(192, 131, 70, 5).fillRect(192, 74, 5, 62).fillRect(257, 74, 5, 62).fillRect(225, 74, 4, 62);
    g.fillStyle(0x9db4ff, 0.07).fillTriangle(196, 132, 258, 132, 380, 660).fillTriangle(196, 132, 380, 660, 210, 660);
    // Posts and braces.
    g.fillStyle(0x331616).fillRect(0, 56, 7, 608).fillRect(393, 56, 7, 608);

    for (let floor = 0; floor <= TOP_FLOOR; floor++) {
      const { left, right } = floorEnds(floor);
      const y = floorY(floor);
      if (floor === 0) {
        g.fillStyle(0x5d4426).fillRect(0, y, WORLD.width, WORLD.height - y);
        g.fillStyle(0xd9ae4c);
        for (let x = 4; x < WORLD.width; x += 11) {
          g.fillTriangle(x, y + 5, x + 4, y - 2 - (x % 3), x + 7, y + 5);
        }
        continue;
      }
      g.fillStyle(0x2a1111, 0.55).fillRect(left, y + 13, right - left, 6);
      g.fillStyle(0xb87a3d).fillRect(left, y, right - left, 13);
      g.fillStyle(0xd89a55).fillRect(left, y, right - left, 3);
      g.fillStyle(0x8a5527);
      for (let x = left + 40; x < right; x += 52) {
        g.fillRect(x, y + 3, 2, 10);
      }
    }
    ladders.forEach((places, floor) => {
      for (const x of places) {
        this.drawLadder(g, x, floorY(floor), floorY(floor + 1));
      }
    });
    for (const { floor, x } of hatches) {
      const y = floorY(floor);
      g.fillStyle(0x1d0b0b).fillRect(x - 19, y, 38, 13);
      g.fillStyle(0xf2a541);
      for (let stripe = 0; stripe < 4; stripe++) {
        g.fillRect(x - 18 + stripe * 10, y, 5, 4);
      }
    }
  }

  private drawLadder(g: Pen, x: number, bottom: number, top: number): void {
    g.fillStyle(0x6fc3d8).fillRect(x - 12, top - 4, 4, bottom - top + 4).fillRect(x + 8, top - 4, 4, bottom - top + 4);
    g.fillStyle(0x9fe0ef);
    for (let y = bottom - 9; y > top; y -= 13) {
      g.fillRect(x - 9, y, 18, 3);
    }
  }

  private drawBale(g: Pen, bale: Bale): void {
    const { x, y } = bale;
    const turn = x / BALE_RADIUS;
    // The bouncing sort is wrapped in pink so you can tell it a floor away.
    const colour = bale.bouncy ? 0xff7fa8 : 0xe9bd4f;
    const line = bale.bouncy ? 0xb83a68 : 0x9a6a20;
    g.fillStyle(line).fillCircle(x, y, BALE_RADIUS);
    g.fillStyle(colour).fillCircle(x, y, BALE_RADIUS - 2);
    g.lineStyle(2, line).strokeCircle(x, y, 7);
    for (let i = 0; i < 3; i++) {
      const angle = turn + (i * Math.PI * 2) / 3;
      g.lineBetween(x + Math.cos(angle) * 4, y + Math.sin(angle) * 4, x + Math.cos(angle + 0.5) * 11, y + Math.sin(angle + 0.5) * 11);
    }
  }

  private drawItem(g: Pen, item: Item): void {
    const x = item.x;
    const y = floorY(item.floor) - 14 + Math.sin(this.clock * 4 + x) * 2;
    switch (item.kind) {
      case 'egg':
        g.fillStyle(0xfff6e4).fillEllipse(x, y + 5, 11, 14);
        g.fillStyle(0xffffff).fillEllipse(x - 2, y + 2, 3, 5);
        break;
      case 'fork':
        this.drawGlow(g, x, y);
        this.drawFork(g, x, y + 14, 0);
        break;
      case 'turnip':
        this.drawGlow(g, x, y);
        this.drawTurnip(g, x, y);
        break;
      case 'pie':
        this.drawGlow(g, x, y);
        g.fillStyle(0xd9d3c4).fillRect(x - 12, y + 6, 24, 4);
        g.fillStyle(0xc98138).fillEllipse(x, y + 2, 24, 13);
        g.lineStyle(2, 0x8d4f1c).lineBetween(x - 4, y - 1, x - 4, y + 3).lineBetween(x + 4, y - 1, x + 4, y + 3);
        break;
    }
  }

  private drawGlow(g: Pen, x: number, y: number): void {
    g.fillStyle(0xffe9a8, 0.14 + 0.07 * Math.sin(this.clock * 5)).fillCircle(x, y, 20);
  }

  private drawTurnip(g: Pen, x: number, y: number): void {
    g.lineStyle(3, 0x58b368).lineBetween(x, y - 4, x - 5, y - 13).lineBetween(x, y - 4, x, y - 14).lineBetween(x, y - 4, x + 5, y - 13);
    g.fillStyle(0xf6efe2).fillCircle(x, y + 3, 8).fillTriangle(x - 4, y + 9, x + 4, y + 9, x, y + 15);
    g.fillStyle(0xa95fb5).fillEllipse(x, y - 1, 15, 8);
  }

  /** Stands on its handle at x, y and leans by `lean`. */
  private drawFork(g: Pen, x: number, y: number, lean: number): void {
    const tipX = x + Math.sin(lean) * 30;
    const tipY = y - Math.cos(lean) * 30;
    const acrossX = Math.cos(lean);
    const acrossY = Math.sin(lean);
    g.lineStyle(3, 0x9a6a3a).lineBetween(x, y, tipX, tipY);
    g.lineStyle(2, 0xdfe6ee).lineBetween(tipX - acrossX * 6, tipY - acrossY * 6, tipX + acrossX * 6, tipY + acrossY * 6);
    for (const side of [-6, 0, 6]) {
      const fromX = tipX + acrossX * side;
      const fromY = tipY + acrossY * side;
      g.lineBetween(fromX, fromY, fromX + Math.sin(lean) * 9, fromY - Math.cos(lean) * 9);
    }
  }

  /** A white billy goat with a red neckerchief and the farmer's lunch. He rears up before each kick. */
  private drawGoat(g: Pen, state: State): void {
    const eating = state.goatBusy > 0;
    const beaten = state.phase === 'cleared';
    const rearing = state.phase === 'play' && !eating && state.nextBale < WIND_UP;
    const lift = rearing ? 12 : 0;
    const chew = eating ? Math.sin(this.clock * 18) * 2 : 0;
    const x = GOAT_X - 14;
    const y = floorY(TOP_FLOOR);

    // The lunch, hanging on its nail until he gets it back.
    if (!beaten) {
      g.lineStyle(2, 0x331616).lineBetween(20, y - 74, 20, y - 62);
      g.fillStyle(0xe8505b).fillCircle(20, y - 50, 12).fillTriangle(12, y - 58, 28, y - 58, 20, y - 68);
      g.fillStyle(0xffffff).fillCircle(15, y - 52, 2).fillCircle(23, y - 46, 2).fillCircle(24, y - 55, 2);
    }

    g.fillStyle(0xd8d3c8);
    g.fillRect(x - 14, y - 16, 5, 16).fillRect(x - 6, y - 16, 5, 16);
    if (rearing) {
      g.lineStyle(5, 0xd8d3c8).lineBetween(x + 10, y - 26, x + 22, y - 24).lineBetween(x + 12, y - 30, x + 25, y - 32);
    } else {
      g.fillRect(x + 6, y - 16, 5, 16).fillRect(x + 13, y - 16, 5, 16);
    }
    g.fillStyle(0xf6f2ea).fillEllipse(x + 1, y - 22 - lift / 3, 40, 24);
    g.fillTriangle(x - 17, y - 28, x - 27, y - 36, x - 14, y - 34);
    const headX = x + 21;
    const headY = y - 39 - lift + chew;
    g.fillStyle(0xf6f2ea).fillTriangle(x + 6, y - 30, x + 20, y - 18, headX, headY);
    g.fillStyle(0xe8505b).fillTriangle(headX - 11, headY + 8, headX + 5, headY + 11, headX - 5, headY + 21);
    g.fillStyle(0xf6f2ea).fillEllipse(headX + 3, headY, 24, 17);
    g.fillStyle(0xe6b9a8).fillEllipse(headX + 12, headY + 3, 8, 8);
    g.fillStyle(0xd8d3c8).fillTriangle(headX + 2, headY + 7, headX + 11, headY + 7, headX + 7, headY + 20);
    g.lineStyle(4, 0x8d7b62).lineBetween(headX - 3, headY - 6, headX - 9, headY - 18).lineBetween(headX + 3, headY - 7, headX, headY - 20);
    g.fillStyle(0x17162b).fillCircle(headX + 5, headY - 2, 2.2);
    if (beaten) {
      g.lineStyle(2, 0x17162b).lineBetween(headX + 1, headY - 4, headX + 8, headY - 7);
    } else {
      g.lineStyle(2.4, 0x17162b).lineBetween(headX, headY - 8, headX + 9, headY - 4);
    }
    if (eating) {
      this.drawTurnip(g, headX + 22, headY + 6);
    }
  }

  private drawFarmer(g: Pen, state: State): void {
    const farmer = state.farmer;
    if (farmer.safe > 0.3 && Math.floor(this.clock * 12) % 2 === 0) {
      return;
    }
    const { x, y } = farmer;
    if (state.phase === 'hit') {
      this.drawTumble(g, x, y);
      return;
    }
    const side = farmer.facing;
    const moving = state.phase === 'play';
    let stride = 0;
    if (moving && farmer.mode === 'run') {
      stride = Math.sin(this.clock * 17) * 7;
    } else if (farmer.mode === 'air') {
      stride = 8;
    }
    const bob = Math.abs(stride) * 0.2;

    if (farmer.mode === 'ladder') {
      const reach = Math.sin(y / 5) * 5;
      g.lineStyle(5, 0x3a5fa8).lineBetween(x - 4, y - 13, x - 5, y - 2 - Math.max(0, reach)).lineBetween(x + 4, y - 13, x + 5, y - 2 + Math.min(0, reach));
      g.lineStyle(4, 0xd4474f).lineBetween(x - 6, y - 24, x - 9, y - 33 - reach).lineBetween(x + 6, y - 24, x + 9, y - 33 + reach);
      g.fillStyle(0x4775c8).fillRoundedRect(x - 8, y - 27, 16, 17, 4);
      this.drawHat(g, x, y - 36, 0);
      return;
    }

    // Legs and wellies.
    g.lineStyle(5, 0x3a5fa8).lineBetween(x, y - 13, x + stride, y - 4).lineBetween(x, y - 13, x - stride, y - 4);
    g.fillStyle(0x2f7d4f).fillRoundedRect(x + stride - 4 + side, y - 6, 9, 6, 2).fillRoundedRect(x - stride - 4 + side, y - 6, 9, 6, 2);
    // Shirt, dungarees and arms.
    g.fillStyle(0xd4474f).fillRoundedRect(x - 8, y - 28 - bob, 16, 12, 4);
    g.fillStyle(0x4775c8).fillRoundedRect(x - 7, y - 24 - bob, 14, 14, 3);
    if (state.fork > 0) {
      this.drawFork(g, x + side * 4, y - 14, side * 1.25);
      g.lineStyle(4, 0xd4474f).lineBetween(x, y - 24 - bob, x + side * 11, y - 18);
      g.fillStyle(0xfff3df);
      for (let i = 0; i < state.fork; i++) {
        g.fillCircle(x - 7 + i * 7, y - 54, 2.4);
      }
    } else {
      g.lineStyle(4, 0xd4474f).lineBetween(x, y - 24 - bob, x - stride, y - 15 - bob);
    }
    // Head, with a big moustache.
    g.fillStyle(0xf3bf97).fillCircle(x + side, y - 33 - bob, 7).fillCircle(x + side * 8, y - 32 - bob, 2.6);
    g.fillStyle(0x7a4a26).fillEllipse(x + side * 5, y - 29 - bob, 9, 4);
    g.fillStyle(0x17162b).fillCircle(x + side * 4, y - 34.5 - bob, 1.4);
    this.drawHat(g, x, y - 38 - bob, side);

    if (farmer.wantsUp) {
      // Above the pitchfork's three dots.
      const arrowY = y - 62 + Math.sin(this.clock * 8) * 2;
      g.fillStyle(0x9fe0ef).fillTriangle(x - 7, arrowY, x + 7, arrowY, x, arrowY - 8);
    }
  }

  private drawHat(g: Pen, x: number, y: number, side: number): void {
    g.fillStyle(0xe9c46a).fillEllipse(x + side, y, 25, 6).fillRoundedRect(x - 6 + side, y - 8, 12, 9, 3);
    g.fillStyle(0xb5483a).fillRect(x - 6 + side, y - 3, 12, 2.5);
  }

  /** Flat on his back with his hat in the air. */
  private drawTumble(g: Pen, x: number, y: number): void {
    const up = Math.min(1, (1.1 - this.hooks.state().hitLeft) * 2.2);
    g.fillStyle(0x4775c8).fillRoundedRect(x - 14, y - 11, 18, 10, 4);
    g.lineStyle(5, 0x3a5fa8).lineBetween(x - 12, y - 6, x - 20, y - 17).lineBetween(x - 12, y - 5, x - 25, y - 9);
    g.fillStyle(0x2f7d4f).fillCircle(x - 20, y - 19, 4).fillCircle(x - 27, y - 10, 4);
    g.fillStyle(0xf3bf97).fillCircle(x + 9, y - 7, 7);
    g.fillStyle(0x7a4a26).fillEllipse(x + 9, y - 11, 9, 4);
    this.drawHat(g, x + 10, y - 16 - Math.sin(up * Math.PI) * 34, 0);
    for (let i = 0; i < 3; i++) {
      const angle = this.clock * 7 + (i * Math.PI * 2) / 3;
      g.fillStyle(0xffe28a).fillCircle(x + 9 + Math.cos(angle) * 13, y - 22 + Math.sin(angle) * 4, 2.4);
    }
  }
}
