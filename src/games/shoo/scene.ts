// Draws Shoo! with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { Bird, Burst, GameEvent, Prize, Rocket, State } from './core';
import { BOTTLES_X, BURST_SECONDS, burstRadius, GROUND_Y, STEP, step, VEG_X, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const FIREWORKS = [0xff5d73, 0xffc145, 0x5fe0cf, 0x8fb4ff, 0xd993ff, 0xa8e85c] as const;
const FEATHERS = [0x1c1a2e, 0x34304f, 0x4b4670] as const;

const PRIZE_WORDS: Readonly<Record<Prize, string>> = {
  big: 'Whoppers!',
  reload: 'More rockets!',
  scarecrow: 'Scarecrow!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class ShooScene extends Phaser.Scene {
  private sky!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('shoo');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.sky = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 250);
    this.drawSky();
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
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
    switch (event.type) {
      case 'scare':
        this.effects.burst(event.bird.x, event.bird.y, 6, FEATHERS, 150);
        this.effects.popUp(event.bird.x, event.bird.y - 12, `+${event.points}`);
        if (event.count === 4) {
          this.effects.shout('Quite a display!');
        }
        break;
      case 'eaten':
        this.effects.burst(event.x, GROUND_Y - 10, 18, [0x5fae4e, 0xf0902e, 0x7a5230], 260);
        this.shake(0.01);
        break;
      case 'knocked':
        this.effects.burst(event.x, GROUND_Y - 12, 16, [0xbfe9ff, 0xffffff, 0x9a6a3a], 240);
        this.effects.shout('Crate over!');
        this.shake(0.008);
        break;
      case 'saved':
        this.effects.burst(event.x, GROUND_Y - 20, 14, [0xe9c46a, 0xd4474f], 240);
        this.effects.shout('Saved!');
        break;
      case 'prize':
        this.effects.burst(event.x, event.y, 14, CONFETTI, 240);
        this.effects.shout(PRIZE_WORDS[event.prize]);
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('All clear!');
        break;
    }
  }

  private shake(strength: number): void {
    if (!this.calm) {
      this.cameras.main.shake(200, strength);
    }
  }

  /** Dusk over the village, drawn once. */
  private drawSky(): void {
    const g = this.sky;
    g.fillGradientStyle(0x2b2f6b, 0x2b2f6b, 0x7a4a86, 0x7a4a86, 1).fillRect(0, 56, WORLD.width, 330);
    g.fillGradientStyle(0x7a4a86, 0x7a4a86, 0xf08a6a, 0xf08a6a, 1).fillRect(0, 385, WORLD.width, 235);
    for (let i = 0; i < 46; i++) {
      const x = (i * 137.5) % WORLD.width;
      const y = 66 + ((i * 83) % 250);
      g.fillStyle(0xffffff, 0.25 + (i % 4) * 0.14).fillCircle(x, y, 0.7 + (i % 3) * 0.35);
    }
    g.fillStyle(0xfff3cf).fillCircle(334, 118, 18);
    g.fillStyle(0x363775).fillCircle(342, 112, 16);
    // Hills, church and cottages against the glow.
    g.fillStyle(0x5b3a6e).fillEllipse(80, 640, 330, 130).fillEllipse(340, 645, 300, 110);
    g.fillStyle(0x432b58);
    g.fillRect(96, 548, 22, 46).fillTriangle(94, 549, 120, 549, 107, 516).fillRect(116, 566, 42, 28).fillTriangle(112, 567, 162, 567, 137, 550);
    g.fillRect(262, 572, 30, 24).fillTriangle(257, 573, 297, 573, 277, 556).fillRect(300, 576, 26, 20).fillTriangle(296, 577, 330, 577, 313, 563);
    g.fillStyle(0xffd37a).fillRect(104, 558, 5, 9).fillRect(270, 579, 6, 7).fillRect(280, 579, 6, 7).fillRect(309, 582, 6, 6);
    // The hedge and the vegetable patch.
    g.fillStyle(0x27402f).fillRect(0, 598, WORLD.width, 40);
    for (let x = 0; x <= WORLD.width; x += 16) {
      g.fillCircle(x, 599, 9 + (x % 3));
    }
    g.fillStyle(0x4a3222).fillRect(0, GROUND_Y - 16, WORLD.width, WORLD.height - GROUND_Y + 16);
    g.fillStyle(0x5d4130);
    for (let y = GROUND_Y - 12; y < WORLD.height; y += 14) {
      g.fillRect(0, y, WORLD.width, 5);
    }
    for (const x of VEG_X) {
      g.fillStyle(0x33211a).fillEllipse(x, GROUND_Y + 5, 36, 10);
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    state.veg.forEach((there, i) => {
      if (there) {
        this.drawVeg(g, i, VEG_X[i], GROUND_Y + 4);
      } else {
        g.lineStyle(2, 0x6f8a4a).lineBetween(VEG_X[i], GROUND_Y + 4, VEG_X[i] - 5, GROUND_Y - 3).lineBetween(VEG_X[i], GROUND_Y + 4, VEG_X[i] + 4, GROUND_Y - 2);
      }
    });
    BOTTLES_X.forEach((x, i) => this.drawCrate(g, x, state.bottles[i], state.rockets[i], state.big > 0));
    if (state.scarecrow) {
      this.drawScarecrow(g, 136, GROUND_Y + 6);
    }
    for (const blast of state.bursts) {
      this.drawBurst(g, blast);
    }
    if (state.parcel) {
      this.drawParcel(g, state.parcel.x, state.parcel.y);
    }
    for (const bird of state.birds) {
      this.drawBird(g, bird);
    }
    for (const rocket of state.flying) {
      this.drawRocket(g, rocket);
    }
    this.effects.draw(g);
  }

  private drawBurst(g: Pen, blast: Burst): void {
    const radius = burstRadius(blast);
    const colour = FIREWORKS[blast.colour % FIREWORKS.length];
    const other = FIREWORKS[(blast.colour + 2) % FIREWORKS.length];
    const fading = 1 - Math.max(0, blast.age / BURST_SECONDS - 0.6) * 2;
    // The circle is exactly what it catches.
    g.fillStyle(colour, 0.2 * fading).fillCircle(blast.x, blast.y, radius);
    g.lineStyle(1.5, colour, 0.55 * fading).strokeCircle(blast.x, blast.y, radius);
    if (blast.age < 0.09) {
      g.fillStyle(0xffffff, 0.85).fillCircle(blast.x, blast.y, radius * 0.6);
    }
    const arms = blast.big ? 20 : 14;
    for (let i = 0; i < arms; i++) {
      const angle = (i / arms) * Math.PI * 2 + blast.colour;
      const long = i % 2 === 0 ? 1 : 0.68;
      const droop = blast.age * blast.age * 9;
      const x = blast.x + Math.cos(angle) * radius * long;
      const y = blast.y + Math.sin(angle) * radius * long + droop;
      const innerX = blast.x + Math.cos(angle) * radius * long * 0.55;
      const innerY = blast.y + Math.sin(angle) * radius * long * 0.55 + droop * 0.6;
      const spark = i % 2 === 0 ? colour : other;
      g.lineStyle(2, spark, 0.7 * fading).lineBetween(innerX, innerY, x, y);
      g.fillStyle(0xffffff, fading).fillCircle(x, y, 1.9);
    }
  }

  private drawRocket(g: Pen, rocket: Rocket): void {
    const speed = Math.hypot(rocket.vx, rocket.vy) || 1;
    const ux = rocket.vx / speed;
    const uy = rocket.vy / speed;
    const width = rocket.big ? 6 : 4;
    g.lineStyle(width * 0.8, 0xffb03b, 0.45).lineBetween(rocket.x - ux * 8, rocket.y - uy * 8, rocket.x - ux * 34, rocket.y - uy * 34);
    g.lineStyle(width * 0.5, 0xfff0b8, 0.9).lineBetween(rocket.x - ux * 8, rocket.y - uy * 8, rocket.x - ux * 20, rocket.y - uy * 20);
    g.lineStyle(width, FIREWORKS[rocket.colour % FIREWORKS.length]).lineBetween(rocket.x, rocket.y, rocket.x - ux * 9, rocket.y - uy * 9);
    // A small cross where it is going to burst.
    g.lineStyle(1.5, 0xffffff, 0.7);
    g.lineBetween(rocket.toX - 5, rocket.toY - 5, rocket.toX + 5, rocket.toY + 5).lineBetween(rocket.toX - 5, rocket.toY + 5, rocket.toX + 5, rocket.toY - 5);
  }

  private drawBird(g: Pen, bird: Bird): void {
    const { x, y } = bird;
    if (bird.kind !== 'magpie') {
      // A faint line back along its dive shows where it is heading.
      const speed = Math.hypot(bird.vx, bird.vy) || 1;
      const trail = Math.min(90, Math.hypot(x - bird.fromX, y - bird.fromY));
      g.lineStyle(1.5, 0xffffff, 0.22).lineBetween(x, y, x - (bird.vx / speed) * trail, y - (bird.vy / speed) * trail);
    }
    if (bird.kind === 'flock') {
      this.drawOneBird(g, bird, x - 9, y + 3, 0.8, 1);
      this.drawOneBird(g, bird, x + 9, y + 3, 0.8, 2);
      this.drawOneBird(g, bird, x, y - 5, 0.9, 0);
      return;
    }
    this.drawOneBird(g, bird, x, y, 1, 0);
    if (bird.kind === 'thief') {
      const glow = 0.5 + 0.5 * Math.sin(this.clock * 14);
      g.fillStyle(0xffc145, 0.25 + glow * 0.3).fillCircle(x, y + 10, 9);
      g.lineStyle(4, 0xff4d4d).lineBetween(x - 7, y + 10, x + 6, y + 10);
      g.fillStyle(0xffffff).fillTriangle(x + 6, y + 7, x + 6, y + 13, x + 11, y + 10);
      g.fillStyle(0xffe28a).fillCircle(x - 9, y + 10, 1.5 + glow * 1.6);
    }
  }

  private drawOneBird(g: Pen, bird: Bird, x: number, y: number, size: number, beat: number): void {
    let body = 0x17142a;
    let wing = 0x2c2747;
    let beak = 0xc9c3d8;
    if (bird.kind === 'gull') {
      body = 0xffffff;
      wing = 0xb9c4d8;
      beak = 0xffb03b;
    } else if (bird.kind === 'magpie') {
      wing = 0xf4f4ff;
    }
    const side = bird.vx < 0 ? -1 : 1;
    const flap = Math.sin(this.clock * 15 + beat * 2 + bird.fromX) * 8 * size;
    g.fillStyle(wing).fillTriangle(x - 3 * size, y - 1, x + 4 * size, y - 1, x - 13 * size, y - flap - 3);
    g.fillTriangle(x - 4 * size, y - 1, x + 3 * size, y - 1, x + 13 * size, y - flap - 3);
    g.fillStyle(body).fillEllipse(x, y, 15 * size, 9 * size);
    g.fillTriangle(x - side * 5 * size, y, x - side * 14 * size, y - 4 * size, x - side * 13 * size, y + 3 * size);
    g.fillCircle(x + side * 7 * size, y - 2 * size, 4.6 * size);
    g.fillStyle(beak).fillTriangle(x + side * 10 * size, y - 4 * size, x + side * 10 * size, y + 1 * size, x + side * 17 * size, y);
    const eye = bird.kind === 'gull' ? 0x17142a : 0xffffff;
    g.fillStyle(eye).fillCircle(x + side * 8 * size, y - 3 * size, 1.3 * size);
  }

  private drawCrate(g: Pen, x: number, up: boolean, rockets: number, big: boolean): void {
    const y = GROUND_Y + 6;
    if (!up) {
      g.lineStyle(4, 0x7a5230).lineBetween(x - 17, y, x + 15, y - 6).lineBetween(x - 12, y - 7, x + 18, y);
      g.fillStyle(0xbfe9ff, 0.7).fillTriangle(x - 4, y, x + 3, y, x, y - 9).fillTriangle(x + 8, y + 1, x + 14, y + 1, x + 9, y - 6);
      return;
    }
    // Two rows of five rockets stand in milk bottles, so you can count what is left.
    for (let i = 0; i < rockets; i++) {
      const back = i >= 5;
      const column = i % 5;
      const lift = back ? 9 : 0;
      const rocketX = x - 14 + column * 7;
      g.lineStyle(1, 0xd8c7a0).lineBetween(rocketX, y - 8 - lift, rocketX, y - 20 - lift);
      const colour = big ? 0xffc145 : FIREWORKS[(column + lift) % FIREWORKS.length];
      g.fillStyle(colour).fillRect(rocketX - 2, y - 25 - lift, 4, 9).fillTriangle(rocketX - 3, y - 25 - lift, rocketX + 3, y - 25 - lift, rocketX, y - 30 - lift);
    }
    g.fillStyle(0xd8f1ff, 0.55);
    for (let column = 0; column < 5; column++) {
      g.fillRect(x - 17 + column * 7, y - 13, 6, 12);
    }
    g.fillStyle(0x9a6a3a).fillRect(x - 20, y - 7, 40, 5).fillRect(x - 20, y, 40, 5);
    g.fillStyle(0x7a5230).fillRect(x - 20, y - 9, 4, 15).fillRect(x + 16, y - 9, 4, 15);
  }

  private drawVeg(g: Pen, which: number, x: number, y: number): void {
    switch (which) {
      case 0:
        g.fillStyle(0xe8742a).fillEllipse(x - 8, y - 10, 16, 20).fillEllipse(x + 8, y - 10, 16, 20);
        g.fillStyle(0xf59a3e).fillEllipse(x, y - 10, 17, 22);
        g.fillStyle(0x4c8a3a).fillRect(x - 2, y - 26, 5, 8);
        break;
      case 1:
        g.fillStyle(0x6bbf59).fillCircle(x, y - 11, 14);
        g.fillStyle(0x8fd977).fillCircle(x, y - 13, 9);
        g.lineStyle(1.5, 0x4c9a42).lineBetween(x, y - 1, x, y - 22).lineBetween(x, y - 10, x - 9, y - 17).lineBetween(x, y - 10, x + 9, y - 17);
        break;
      case 2:
        g.lineStyle(3, 0x58a84a).lineBetween(x, y - 15, x - 7, y - 30).lineBetween(x, y - 15, x, y - 33).lineBetween(x, y - 15, x + 7, y - 30);
        g.fillStyle(0xf57f2a).fillTriangle(x - 9, y - 18, x + 9, y - 18, x, y + 5).fillEllipse(x, y - 17, 18, 8);
        g.lineStyle(1.3, 0xc85f17).lineBetween(x - 5, y - 11, x, y - 11).lineBetween(x, y - 6, x + 4, y - 6);
        break;
      case 3:
        g.fillStyle(0xd83a3f).fillCircle(x, y - 11, 13);
        g.fillStyle(0xff7d78).fillEllipse(x - 5, y - 15, 5, 7);
        g.fillStyle(0x4c9a42).fillTriangle(x - 9, y - 22, x + 9, y - 22, x, y - 17).fillRect(x - 1, y - 28, 3, 7);
        break;
      case 4:
        g.fillStyle(0xf4f1df).fillRect(x - 5, y - 14, 10, 15);
        g.fillStyle(0xa9d88a).fillRect(x - 5, y - 20, 10, 7);
        g.fillStyle(0x4c9a42).fillTriangle(x - 5, y - 19, x + 1, y - 19, x - 12, y - 36).fillTriangle(x - 1, y - 19, x + 5, y - 19, x + 12, y - 36).fillTriangle(x - 4, y - 19, x + 4, y - 19, x, y - 38);
        break;
      default:
        g.fillStyle(0x3f8f45).fillEllipse(x, y - 8, 36, 17);
        g.lineStyle(2, 0x9ad46b).lineBetween(x - 13, y - 9, x + 13, y - 9).lineBetween(x - 9, y - 4, x + 9, y - 4);
        g.fillStyle(0xffd35c).fillTriangle(x + 15, y - 12, x + 15, y - 4, x + 23, y - 8);
        break;
    }
  }

  private drawScarecrow(g: Pen, x: number, y: number): void {
    g.lineStyle(4, 0x8a5a30).lineBetween(x, y, x, y - 48).lineBetween(x - 20, y - 34, x + 20, y - 34);
    g.fillStyle(0xd4474f).fillRect(x - 9, y - 38, 18, 22).fillRect(x - 19, y - 38, 38, 8);
    g.fillStyle(0xf0d9a0).fillCircle(x, y - 47, 8);
    g.fillStyle(0x17162b).fillCircle(x - 3, y - 48, 1.3).fillCircle(x + 3, y - 48, 1.3);
    g.fillStyle(0xe9c46a).fillEllipse(x, y - 53, 26, 6).fillTriangle(x - 8, y - 54, x + 8, y - 54, x, y - 67);
  }

  private drawParcel(g: Pen, x: number, y: number): void {
    g.lineStyle(1.5, 0xf6efe2).lineBetween(x, y + 15, x, y + 27);
    g.fillStyle(0xff4f8b).fillEllipse(x, y, 27, 32);
    g.fillStyle(0xffffff, 0.45).fillEllipse(x - 5, y - 6, 6, 10);
    g.fillStyle(0xe9c48b).fillRect(x - 9, y + 27, 18, 13);
    g.fillStyle(0xe8505b).fillRect(x - 2, y + 27, 4, 13).fillRect(x - 9, y + 32, 18, 3);
  }
}
