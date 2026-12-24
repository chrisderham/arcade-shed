// Draws Up the Beanstalk with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { GameEvent, Leaf, State } from './core';
import { STEP, step, WILT_SECONDS, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const FEATHERS = [0xffffff, 0xf6e7cf, 0xe8505b] as const;
const INK = 0x17162b;
const HUD = 56;

/** The sky's top and bottom colours at a few heights; it blends from one to the next on the way up. */
const SKIES: readonly { readonly h: number; readonly top: number; readonly bottom: number }[] = [
  { h: 0, top: 0x66b7e6, bottom: 0xd9f1e0 },
  { h: 5000, top: 0x3f7fc4, bottom: 0xa9d8f0 },
  { h: 10000, top: 0x6a4a9c, bottom: 0xf2a07a },
  { h: 16000, top: 0x14163a, bottom: 0x3a3a7a },
  { h: 26000, top: 0x080a1e, bottom: 0x1a1c48 },
];

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class BeanstalkScene extends Phaser.Scene {
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  /** Squashes on a bounce, then springs back: 1 to 0. */
  private squash = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('beanstalk');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 250);
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      this.squash = Math.max(0, this.squash - seconds * 5);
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

  /** From a height to a place in the picture. */
  private y(h: number): number {
    return WORLD.height - (h - this.hooks.state().view);
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'bounce':
        this.squash = 1;
        break;
      case 'bud':
        this.squash = 1;
        this.effects.burst(event.x, this.y(event.h), 10, [0xff7fb0, 0xffd1e3, 0xffd447], 200);
        break;
      case 'snap':
        this.effects.burst(event.x, this.y(event.h), 8, [0xa8804a, 0xc9a56a], 130);
        break;
      case 'wilt':
        this.effects.burst(event.x, this.y(event.h), 5, [0xd9c24a, 0xb8d65a], 100);
        break;
      case 'corn':
        this.effects.popUp(event.x, this.y(event.h), `+${event.points}`);
        break;
      case 'crow':
        this.effects.burst(event.x, this.y(event.h), 10, [INK, 0x34304f], 200);
        this.effects.popUp(event.x, this.y(event.h) - 12, `+${event.points}`);
        break;
      case 'lost':
        this.effects.burst(event.x, this.y(event.h) - 12, 20, FEATHERS, 240);
        if (event.why === 'crow') {
          this.effects.shout('Pecked!');
        } else {
          this.effects.shout('Whoops!');
        }
        if (!this.calm) {
          this.cameras.main.shake(180, 0.008);
        }
        break;
      case 'mark':
        this.effects.burst(200, 230, 18, CONFETTI, 280);
        this.effects.shout(`${event.feet} feet!`);
        break;
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    this.drawSky(g, state.view);
    this.drawStalk(g, state.view);
    for (const corn of state.corn) {
      const y = this.y(corn.h) + Math.sin(this.clock * 3 + corn.x) * 2;
      g.fillStyle(0x6bbf59).fillTriangle(corn.x - 7, y + 11, corn.x + 7, y + 11, corn.x, y - 3);
      g.fillStyle(0xffd447).fillEllipse(corn.x, y - 1, 11, 21);
      g.fillStyle(0xf2a541).fillCircle(corn.x - 2, y - 5, 1.5).fillCircle(corn.x + 2, y - 1, 1.5).fillCircle(corn.x - 2, y + 3, 1.5);
    }
    for (const leaf of state.leaves) {
      this.drawLeaf(g, state, leaf);
    }
    for (const crow of state.crows) {
      this.drawCrow(g, crow.x, this.y(crow.h), Math.sign(crow.vx) || 1);
    }
    const blink = state.safe > 0 && Math.floor(this.clock * 9) % 2 === 0;
    if (state.phase !== 'lost' && state.phase !== 'over' && !blink) {
      this.drawHen(g, state);
    }
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, HUD);
    this.effects.draw(g);
  }

  private drawSky(g: Pen, view: number): void {
    let low = SKIES[0];
    let high = SKIES[0];
    for (const sky of SKIES) {
      high = sky;
      if (sky.h > view) {
        break;
      }
      low = sky;
    }
    const at = (view - low.h) / Math.max(1, high.h - low.h);
    const top = blend(low.top, high.top, at);
    const bottom = blend(low.bottom, high.bottom, at);
    g.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(0, 0, WORLD.width, WORLD.height);
    // Stars come out near the top; clouds thin out on the way there.
    const stars = Math.min(1, Math.max(0, (view - 10000) / 5000));
    const clouds = 1 - Math.min(1, Math.max(0, (view - 8000) / 5000));
    for (let i = 0; i < 34 && stars > 0; i++) {
      const y = wrapTo((i * 83.7) % 760 + view * 0.06, 760) - 20;
      g.fillStyle(0xffffff, stars * (0.35 + (i % 4) * 0.18)).fillCircle((i * 137.5) % WORLD.width, y, 0.8 + (i % 3) * 0.4);
    }
    for (let i = 0; i < 6 && clouds > 0; i++) {
      const x = (i * 151 + 40) % WORLD.width;
      const y = wrapTo(i * 160 + view * 0.18, 960) - 100;
      g.fillStyle(0xffffff, 0.5 * clouds).fillEllipse(x, y, 90, 24).fillEllipse(x - 18, y - 9, 44, 26).fillEllipse(x + 16, y - 12, 40, 30);
    }
    // The garden she set out from.
    const ground = WORLD.height - 60 + view;
    if (ground < WORLD.height + 90) {
      g.fillStyle(0x4c9a42).fillEllipse(110, ground + 46, 420, 130).fillEllipse(340, ground + 52, 360, 120);
      g.fillStyle(0x3b7d38).fillRect(0, ground + 40, WORLD.width, 60);
      g.fillStyle(0xf6efe2).fillRect(296, ground - 36, 44, 34);
      g.fillStyle(0xb9553a).fillTriangle(288, ground - 34, 348, ground - 34, 318, ground - 62);
      g.fillStyle(0x7a4a1e).fillRect(312, ground - 20, 12, 18);
    }
  }

  /** Two stems twisting round each other. */
  private drawStalk(g: Pen, view: number): void {
    const stem = (h: number, turn: number) => 200 + Math.sin(h / 78 + turn) * 24 + Math.sin(h / 310) * 26;
    for (const [turn, colour, width] of [
      [0, 0x3d8b3d, 13],
      [Math.PI, 0x56aa4b, 11],
    ] as const) {
      g.lineStyle(width, colour);
      const from = Math.floor(view / 16) * 16;
      for (let h = from - 16; h < view + WORLD.height; h += 16) {
        g.lineBetween(stem(h, turn), this.y(h) + 1, stem(h + 16, turn), this.y(h + 16) - 1);
      }
    }
  }

  private drawLeaf(g: Pen, state: State, leaf: Leaf): void {
    const y = this.y(leaf.h);
    if (y < 20 || y > WORLD.height + 40) {
      return;
    }
    let colour = 0x5fc052;
    let vein = 0x8fe07a;
    let droop = 0;
    let shown = 1;
    if (leaf.kind === 'wilt') {
      colour = 0xc9c13f;
      vein = 0xf0ea8a;
    } else if (leaf.kind === 'drift') {
      colour = 0x3fb3a6;
      vein = 0x90e6da;
    } else if (leaf.kind === 'dead') {
      colour = 0xa8804a;
      vein = 0x7d5c30;
    }
    if (leaf.going !== null) {
      if (leaf.going <= 0) {
        // Growing back: a little shoot where it will be.
        g.lineStyle(2, 0xc9c13f, 0.7).lineBetween(leaf.x, y + 6, leaf.x - 5, y - 2).lineBetween(leaf.x, y + 6, leaf.x + 5, y - 2);
        return;
      }
      shown = leaf.going / WILT_SECONDS;
      droop = (1 - shown) * 34;
    } else if (state.vh > 420 && Math.abs(state.x - leaf.x) < leaf.width / 2 + 8 && Math.abs(state.h - leaf.h) < 45) {
      // It dips as she leaves it.
      droop = 5;
    }
    const half = leaf.width / 2;
    const top = y + droop;
    g.fillStyle(0x12321c, 0.25 * shown).fillEllipse(leaf.x, top + 9, leaf.width * 0.9, 9);
    g.fillStyle(colour, shown).fillEllipse(leaf.x, top + 5, leaf.width, 15);
    g.fillTriangle(leaf.x + half - 8, top, leaf.x + half - 8, top + 10, leaf.x + half + 6, top + 3);
    g.fillTriangle(leaf.x - half + 8, top, leaf.x - half + 8, top + 10, leaf.x - half - 6, top + 3);
    g.lineStyle(1.8, vein, shown).lineBetween(leaf.x - half + 4, top + 4, leaf.x + half - 4, top + 4);
    for (const dx of [-0.5, -0.2, 0.15, 0.45]) {
      g.lineBetween(leaf.x + dx * half, top + 4, leaf.x + dx * half + 6, top + 9);
    }
    if (leaf.kind === 'dead') {
      g.lineStyle(2.5, INK, 0.45 * shown).lineBetween(leaf.x - 4, top - 2, leaf.x + 2, top + 5).lineBetween(leaf.x + 2, top + 5, leaf.x - 3, top + 12);
    }
    if (leaf.bud !== null) {
      const x = leaf.x + leaf.bud;
      const bob = Math.sin(this.clock * 6) * 1.5;
      g.lineStyle(3, 0x3d8b3d).lineBetween(x, top + 2, x, top - 7);
      g.fillStyle(0xff7fb0).fillEllipse(x, top - 12 + bob, 26, 15);
      g.fillStyle(0xffd1e3).fillEllipse(x - 5, top - 14 + bob, 9, 7).fillEllipse(x + 6, top - 14 + bob, 8, 6);
      g.fillStyle(0xffd447).fillCircle(x, top - 16 + bob, 3.5);
    }
  }

  private drawCrow(g: Pen, x: number, y: number, side: number): void {
    const flap = Math.sin(this.clock * 13) * 9;
    g.fillStyle(0x2c2747).fillTriangle(x - 4, y - 1, x + 6, y - 1, x - 18, y - flap - 4).fillTriangle(x - 6, y - 1, x + 4, y - 1, x + 18, y - flap - 4);
    g.fillStyle(INK).fillEllipse(x, y, 24, 14).fillCircle(x + side * 11, y - 4, 7);
    g.fillTriangle(x - side * 9, y, x - side * 22, y - 5, x - side * 20, y + 5);
    g.fillStyle(0xf2a541).fillTriangle(x + side * 16, y - 7, x + side * 16, y, x + side * 26, y - 2);
    g.fillStyle(0xffffff).fillCircle(x + side * 12, y - 6, 2.4);
    g.fillStyle(0xd83a3f).fillCircle(x + side * 12.5, y - 6, 1.2);
  }

  /** Her feet are at her height, so the rest of her is above it. */
  private drawHen(g: Pen, state: State): void {
    const x = state.x;
    const y = this.y(state.h);
    const side = state.side;
    const wide = 1 + this.squash * 0.22;
    const tall = 1 - this.squash * 0.24;
    const up = state.vh > 0;
    const legs = up ? 7 : 4;
    g.lineStyle(2.4, 0xf2932e).lineBetween(x - 4, y - 7, x - 5, y - 7 + legs).lineBetween(x + 4, y - 7, x + 5, y - 7 + legs);
    const cy = y - 6 - 11 * tall;
    let flap = 5;
    if (!up) {
      flap = -7 + Math.sin(this.clock * 32) * 3;
    }
    g.fillStyle(0xffffff).fillTriangle(x - side * 7, cy - 3, x - side * 20 * wide, cy - 12, x - side * 12, cy + 6);
    g.fillEllipse(x, cy, 28 * wide, 23 * tall).fillCircle(x + side * 9, cy - 11 * tall, 7.5);
    g.fillStyle(0xe9dcc4).fillEllipse(x - side * 3, cy + flap * 0.4, 15 * wide, 9 + Math.abs(flap) * 0.5);
    g.fillStyle(0xe8323c).fillCircle(x + side * 6, cy - 18 * tall, 3.4).fillCircle(x + side * 10, cy - 19 * tall, 3.6).fillEllipse(x + side * 14, cy - 5 * tall, 4, 6);
    g.fillStyle(0xf2932e).fillTriangle(x + side * 15, cy - 14 * tall, x + side * 15, cy - 8 * tall, x + side * 23, cy - 11 * tall);
    g.fillStyle(INK).fillCircle(x + side * 11, cy - 12 * tall, 1.8);
  }
}

function wrapTo(value: number, size: number): number {
  return ((value % size) + size) % size;
}

function blend(from: number, to: number, at: number): number {
  const part = (shift: number) => {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    return Math.round(a + (b - a) * at) << shift;
  };
  return part(16) | part(8) | part(0);
}
