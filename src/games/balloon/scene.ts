// Draws Soft Landing with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects, FLAMES } from '../../shared/effects';
import type { Controls, GameEvent, Mishap, State } from './core';
import { BALLOON, fieldPoints, fieldsFor, GENTLE, gooseX, groundAt, gustAt, placeFor, STEP, step, TANK, windAt, wiresFor, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const INK = 0x17162b;
const HUD = 56;
const PAPER = 0xf6efe2;

const MISHAP_WORDS: Readonly<Record<Mishap, string>> = {
  bump: 'Too hard!',
  tangle: 'Tangled!',
  geese: 'Honk!',
  gas: 'Out of gas!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  controls(): Controls;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

/** Heights at which wisps show which way the air is going. */
const WISPS = [150, 205, 260, 315, 370, 425, 480] as const;

export class BalloonScene extends Phaser.Scene {
  private land!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private signs: Phaser.GameObjects.Text[] = [];
  private shownLevel = -1;
  private drift = WISPS.map(() => 0);
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('balloon');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.land = this.add.graphics();
    this.art = this.add.graphics();
    this.signs = Array.from({ length: 4 }, () =>
      this.add
        .text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '13px', fontStyle: 'bold', color: '#17162b', resolution: this.pixels })
        .setOrigin(0.5)
        .setVisible(false),
    );
    this.effects = new Effects(this, this.pixels, WORLD.width, 230);
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      const state = this.hooks.state();
      this.drift = this.drift.map((x, i) => x + (windAt(state.level, WISPS[i]) + gustAt(state.level, state.clock)) * seconds * 1.6);
      this.owed += seconds;
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), this.hooks.controls())) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      this.effects.move(seconds);
    }
    this.draw();
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'landed':
        this.effects.burst(event.x, event.y - 6, 16, CONFETTI, 210);
        this.effects.popUp(event.x, event.y - 90, `+${event.points}`);
        if (event.feather) {
          this.effects.shout('Like a feather!');
        } else {
          this.effects.shout('Landed!');
        }
        break;
      case 'low':
        this.effects.shout('Gas is low!');
        break;
      case 'mishap':
        this.effects.burst(event.x, event.y - 40, 26, [0xe8505b, 0xffd447, 0xffffff, 0x8a5a30], 240);
        this.effects.shout(MISHAP_WORDS[event.why]);
        if (!this.calm) {
          this.cameras.main.shake(200, 0.009);
        }
        break;
      case 'cleared':
        this.effects.confetti();
        break;
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    if (state.level !== this.shownLevel) {
      this.shownLevel = state.level;
      this.drawLand(state.level);
    }
    const g = this.art;
    g.clear();
    WISPS.forEach((y, i) => {
      const wind = windAt(state.level, y) + gustAt(state.level, state.clock);
      const length = 10 + Math.abs(wind) * 0.9;
      for (let k = 0; k < 3; k++) {
        const x = wrapTo(this.drift[i] + k * 157 + i * 61, WORLD.width + 80) - 40;
        const tail = x - Math.sign(wind) * length;
        g.lineStyle(2, 0xffffff, 0.42).lineBetween(tail, y + k * 9, x, y + k * 9);
        if (Math.abs(wind) > 6) {
          g.fillStyle(0xffffff, 0.55).fillTriangle(x, y + k * 9 - 4, x, y + k * 9 + 4, x + Math.sign(wind) * 7, y + k * 9);
        }
      }
    });
    this.drawFields(g, state);
    this.drawGeese(g, state);
    if (state.phase !== 'lost' && state.phase !== 'over') {
      this.drawBalloon(g, state);
    }
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, HUD);
    this.drawDials(g, state);
    this.effects.draw(g);
  }

  private drawLand(level: number): void {
    const g = this.land;
    const { ground, things } = placeFor(level);
    g.clear();
    // Morning, midday, evening and dusk take turns.
    const [top, bottom] = [
      [0x7cc4ea, 0xfbe3bf],
      [0x4fa3df, 0xd3eef7],
      [0x5b7fc0, 0xf8c48e],
      [0x4a4f92, 0xf0957c],
    ][Math.floor(level / 2) % 4];
    g.fillGradientStyle(top, top, bottom, bottom, 1).fillRect(0, HUD, WORLD.width, WORLD.height - HUD);
    g.fillStyle(0xffffff, 0.35).fillEllipse(80, 128, 100, 24).fillEllipse(66, 118, 50, 26).fillEllipse(322, 196, 110, 24).fillEllipse(338, 185, 52, 28);
    g.fillStyle(0x7fa89a, 0.7).fillEllipse(80, 560, 330, 150).fillEllipse(330, 570, 320, 180);

    for (const [x0, y0, x1, y1] of wiresFor(level)) {
      const sag = (y0 + y1) / 2 + 5;
      g.lineStyle(2, INK, 0.85).lineBetween(x0, y0, (x0 + x1) / 2, sag).lineBetween((x0 + x1) / 2, sag, x1, y1);
    }
    for (const { kind, x, h } of things) {
      const y = groundAt(level, x);
      if (kind === 'tree') {
        drawTree(g, x, y, h);
      } else if (kind === 'pylon') {
        drawPylon(g, x, y, h);
      } else if (kind === 'barn') {
        drawBarn(g, x, y, h);
      } else {
        drawChurch(g, x, y, h);
      }
    }
    const outline = ground.map(([x, y]) => new Phaser.Math.Vector2(x, y));
    g.fillStyle(0x4f8f42).fillPoints([new Phaser.Math.Vector2(0, WORLD.height), ...outline, new Phaser.Math.Vector2(WORLD.width, WORLD.height)], true);
    for (let i = 1; i < ground.length; i++) {
      g.lineStyle(5, 0x76b75a).lineBetween(ground[i - 1][0], ground[i - 1][1] + 2, ground[i][0], ground[i][1] + 2);
    }
    for (let i = 0; i < 16; i++) {
      const x = (i * 67 + 20) % WORLD.width;
      g.fillStyle(0x3f7a38).fillEllipse(x, groundAt(level, x) + 26 + ((i * 29) % 60), 26, 6);
    }
  }

  private drawFields(g: Pen, state: State): void {
    const fields = fieldsFor(state.level);
    this.signs.forEach((sign, i) => sign.setVisible(i < fields.length && !state.done[i]));
    fields.forEach(({ x, width }, i) => {
      const y = groundAt(state.level, x);
      const left = x - width / 2;
      if (state.done[i]) {
        g.fillStyle(0x9fc46a).fillRoundedRect(left, y - 1, width, 8, 2);
        g.lineStyle(3, PAPER).lineBetween(x - 6, y + 18, x - 1, y + 24).lineBetween(x - 1, y + 24, x + 9, y + 12);
        return;
      }
      g.fillStyle(0xf4d35e).fillRoundedRect(left, y - 1, width, 8, 2);
      for (let stripe = left + 5; stripe < left + width - 6; stripe += 14) {
        g.fillStyle(0xe8505b).fillRect(stripe, y - 1, 6, 8);
      }
      const wave = Math.sin(this.clock * 5 + i) * 2;
      for (const side of [left, left + width]) {
        g.lineStyle(2, PAPER).lineBetween(side, y, side, y - 15);
        g.fillStyle(0xe8505b).fillTriangle(side, y - 15, side, y - 8, side + 9, y - 11 + wave);
      }
      g.fillStyle(PAPER).fillRoundedRect(x - 17, y + 11, 34, 18, 4);
      this.signs[i].setText(String(fieldPoints(width))).setPosition(x, y + 20);
    });
  }

  private drawGeese(g: Pen, state: State): void {
    const lead = gooseX(state);
    const { geese } = placeFor(state.level);
    if (lead === null || !geese) {
      return;
    }
    const side = Math.sign(geese.speed);
    for (const [back, up] of [
      [-22, 0],
      [0, -8],
      [0, 8],
    ] as const) {
      const x = lead - side * (back + 6);
      const y = geese.y + up;
      const flap = Math.sin(this.clock * 11 + back) * 7;
      g.lineStyle(3.5, 0x6b5a48).lineBetween(x - 7, y, x, y - flap).lineBetween(x + 3, y, x - 1, y - flap);
      g.fillStyle(0xe9e2d3).fillEllipse(x, y, 18, 7);
      g.lineStyle(3, INK).lineBetween(x + side * 7, y - 1, x + side * 14, y - 3);
      g.fillStyle(0xf2932e).fillTriangle(x + side * 14, y - 5, x + side * 14, y - 1, x + side * 19, y - 3);
    }
  }

  private drawBalloon(g: Pen, state: State): void {
    const { x, y } = state;
    const lean = Math.max(-5, Math.min(5, state.vx * 0.08));
    const bagX = x + lean * 0.3;
    const bagY = y - BALLOON.bagUp;
    const r = BALLOON.bag;
    const rim = y - BALLOON.basketHeight;
    g.lineStyle(1.3, INK, 0.8).lineBetween(x - 7, rim, bagX - 12, bagY + 19).lineBetween(x + 7, rim, bagX + 12, bagY + 19);
    if (state.burning) {
      const reach = 15 + Math.sin(this.clock * 40) * 4;
      g.fillStyle(FLAMES[0]).fillTriangle(x - 5, rim - 4, x + 5, rim - 4, x, rim - 4 - reach);
      g.fillStyle(0xfff3a8).fillTriangle(x - 2.5, rim - 4, x + 2.5, rim - 4, x, rim - 4 - reach * 0.55);
    }
    // The bag: a round top drawn in to a neck, in broad stripes.
    g.fillStyle(0xd93f4c).fillCircle(bagX, bagY, r).fillTriangle(bagX - r * 0.86, bagY + r * 0.5, bagX + r * 0.86, bagY + r * 0.5, bagX, bagY + r * 1.75);
    g.fillStyle(0xffd447).fillEllipse(bagX, bagY + 1, r * 1.16, r * 2).fillTriangle(bagX - r * 0.5, bagY + r * 0.5, bagX + r * 0.5, bagY + r * 0.5, bagX, bagY + r * 1.6);
    g.fillStyle(0xd93f4c).fillEllipse(bagX, bagY, r * 0.44, r * 2);
    if (state.burning) {
      g.fillStyle(0xfff3a8, 0.28).fillCircle(bagX, bagY + 4, r * 0.85);
    }
    g.fillStyle(0xffffff, 0.3).fillEllipse(bagX - r * 0.42, bagY - r * 0.42, 9, 15);
    // The fan blows out the other side from the way it pushes.
    if (state.fanning !== 0) {
      const from = x - state.fanning * 11;
      for (let i = 0; i < 3; i++) {
        const far = wrapTo(this.clock * 60 + i * 8, 24);
        g.lineStyle(1.8, 0xffffff, 0.8 - far * 0.03).lineBetween(from - state.fanning * far, rim + 3 + i * 4, from - state.fanning * (far + 6), rim + 3 + i * 4);
      }
    }
    g.fillStyle(0xf3bf97).fillCircle(x, rim - 3, 3.6);
    g.fillStyle(0x3f7fc4).fillRect(x - 4, rim - 7, 8, 2.5);
    g.fillStyle(0xa8703a).fillRoundedRect(x - BALLOON.basketHalf, rim, BALLOON.basketHalf * 2, BALLOON.basketHeight, 3);
    g.lineStyle(1.2, 0x7a4a1e).lineBetween(x - 7, rim + 5, x + 7, rim + 5).lineBetween(x - 7, rim + 9, x + 7, rim + 9);
  }

  /** Under the score: the gas that is left, and how fast it is coming down, green when that is gentle enough to land. */
  private drawDials(g: Pen, state: State): void {
    const y = HUD + 9;
    g.fillStyle(INK, 0.6).fillRoundedRect(8, y, 142, 16, 6).fillRoundedRect(250, y, 142, 16, 6);
    let colour = 0xf2a541;
    if (state.gas <= 20) {
      colour = 0xe8505b;
    }
    // A flame for gas, and an arrow for falling.
    g.fillStyle(0xffd447).fillTriangle(14, y + 13, 24, y + 13, 19, y + 2);
    g.fillStyle(colour).fillRoundedRect(30, y + 4, Math.max(2, (state.gas / TANK) * 114), 8, 2);
    const fall = Math.max(0, state.vy);
    const gentle = fall <= GENTLE.down && Math.abs(state.vx) <= GENTLE.across;
    g.fillStyle(gentle ? 0x6fcf6a : 0xe8505b);
    g.fillTriangle(256, y + 4, 266, y + 4, 261, y + 13).fillRoundedRect(272, y + 4, Math.max(2, Math.min(1, fall / 80) * 114), 8, 2);
    g.fillStyle(PAPER).fillRect(272 + (GENTLE.down / 80) * 114, y + 2, 2, 12);
  }
}

function wrapTo(value: number, size: number): number {
  return ((value % size) + size) % size;
}

function drawTree(g: Pen, x: number, y: number, h: number): void {
  g.fillStyle(0x6b4524).fillRect(x - 3, y - h * 0.4, 6, h * 0.4 + 3);
  g.fillStyle(0x2f6b3a).fillEllipse(x, y - h * 0.4, 30, h * 0.44).fillEllipse(x, y - h * 0.68, 25, h * 0.64);
  g.fillStyle(0x4a8f4a).fillEllipse(x - 4, y - h * 0.74, 12, h * 0.34);
}

function drawPylon(g: Pen, x: number, y: number, h: number): void {
  const top = y - h;
  g.lineStyle(2.4, 0x3d4158).lineBetween(x - 9, y + 3, x - 2, top).lineBetween(x + 9, y + 3, x + 2, top);
  g.lineStyle(1.6, 0x3d4158);
  for (let i = 0; i < 4; i++) {
    const low = y - (h * i) / 4;
    const high = y - (h * (i + 1)) / 4;
    const wide = 9 - i * 1.8;
    g.lineBetween(x - wide, low, x + wide - 1.8, high).lineBetween(x + wide, low, x - wide + 1.8, high);
  }
  g.lineStyle(2.4, 0x3d4158).lineBetween(x - 12, top + 10, x + 12, top + 10).lineBetween(x - 9, top + 24, x + 9, top + 24);
  g.fillStyle(0xe8505b).fillCircle(x, top, 2.5);
}

function drawBarn(g: Pen, x: number, y: number, h: number): void {
  g.fillStyle(0xb23a34).fillRect(x - 24, y - h * 0.6, 48, h * 0.6 + 4);
  g.fillStyle(0x6d2430).fillTriangle(x - 28, y - h * 0.58, x + 28, y - h * 0.58, x, y - h);
  g.fillStyle(PAPER).fillRect(x - 9, y - h * 0.42, 18, h * 0.42 + 3);
  g.lineStyle(2, 0xb23a34).lineBetween(x - 9, y - h * 0.42, x + 9, y).lineBetween(x + 9, y - h * 0.42, x - 9, y);
}

function drawChurch(g: Pen, x: number, y: number, h: number): void {
  g.fillStyle(0xb9b3a6).fillRect(x - 13, y - h * 0.58, 26, h * 0.58 + 4);
  g.fillStyle(0x5a6078).fillTriangle(x - 16, y - h * 0.57, x + 16, y - h * 0.57, x, y - h);
  g.fillStyle(0x4a4658).fillRoundedRect(x - 4, y - h * 0.46, 8, 14, 4).fillRoundedRect(x - 5, y - 16, 10, 19, 4);
  g.fillStyle(PAPER).fillCircle(x, y - h * 0.24, 5);
  g.lineStyle(1.2, INK).lineBetween(x, y - h * 0.24, x, y - h * 0.24 - 4).lineBetween(x, y - h * 0.24, x + 3, y - h * 0.24);
}
