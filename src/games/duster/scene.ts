// Draws Cloudbuster with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { Cloud, Controls, GameEvent, Prize, State } from './core';
import { CHARGE, CLOUD_RADIUS, SKY, STEP, step, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const DROPS = [0xffffff, 0xbfe9ff, 0x8fb4ff] as const;
const WRECKAGE = [0xffd035, 0xe8505b, 0x8a5a30, 0xffffff] as const;
const INK = 0x17162b;

const PRIZE_WORDS: Readonly<Record<Prize, string>> = {
  wide: 'Wide spray!',
  umbrella: 'Umbrella!',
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

export class DusterScene extends Phaser.Scene {
  private sky!: Pen;
  private art!: Pen;
  private village!: Pen;
  private front!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('duster');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.sky = this.add.graphics();
    this.art = this.add.graphics();
    this.village = this.add.graphics();
    this.front = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 250);
    this.drawSky();
    this.drawVillage();
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      this.owed += seconds;
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), this.hooks.controls(), Math.random)) {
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
      case 'broken':
        this.effects.burst(event.x, event.y, 6 + event.size * 4, DROPS, 130 + event.size * 40);
        this.effects.popUp(event.x, event.y - 10, `+${event.points}`);
        break;
      case 'rival':
        this.effects.burst(event.x, event.y, 20, [0xe8505b, 0xffffff, 0x17162b], 260);
        this.effects.shout('Got the rival!');
        break;
      case 'prize':
        this.effects.burst(event.x, event.y, 12, CONFETTI, 200);
        this.effects.shout(PRIZE_WORDS[event.prize]);
        break;
      case 'saved':
        this.effects.burst(event.x, event.y, 14, [0xff7fb0, 0xffffff], 220);
        this.effects.shout('Saved!');
        break;
      case 'lost':
        this.effects.burst(event.x, event.y, 26, WRECKAGE, 280);
        this.effects.shout('Soaked!');
        if (!this.calm) {
          this.cameras.main.shake(220, 0.01);
        }
        break;
      case 'life':
        this.effects.shout('Extra life!');
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('Blue skies!');
        break;
    }
  }

  private drawSky(): void {
    const g = this.sky;
    g.fillGradientStyle(0x2f5f9e, 0x2f5f9e, 0x78a9cf, 0x78a9cf, 1).fillRect(0, SKY.top, WORLD.width, 380);
    g.fillGradientStyle(0x78a9cf, 0x78a9cf, 0xf5d6a4, 0xf5d6a4, 1).fillRect(0, SKY.top + 379, WORLD.width, 200);
    // A low sun, and thin streaks a long way off.
    g.fillStyle(0xfff1c4, 0.35).fillCircle(318, 520, 46);
    g.fillStyle(0xfff6dc).fillCircle(318, 520, 27);
    for (let i = 0; i < 9; i++) {
      g.fillStyle(0xffffff, 0.09).fillEllipse((i * 131) % WORLD.width, 110 + ((i * 97) % 420), 120 + (i % 3) * 40, 7);
    }
  }

  /** The fields under the flying, over the top of anything that dips below the sky; and the strip behind the score. */
  private drawVillage(): void {
    const g = this.village;
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, SKY.top);
    g.fillStyle(0x4f7f47).fillRect(0, SKY.bottom, WORLD.width, WORLD.height - SKY.bottom);
    g.fillStyle(0x3f6b3c).fillEllipse(70, SKY.bottom + 6, 260, 26).fillEllipse(330, SKY.bottom + 5, 240, 22);
    const strips = [0xd9b44a, 0x7fae54, 0xb98d3a, 0x5f9450, 0xe3c768] as const;
    strips.forEach((colour, i) => {
      g.fillStyle(colour).fillTriangle(i * 84 - 20, WORLD.height, i * 84 + 58, WORLD.height, i * 60 + 92, SKY.bottom + 18);
    });
    g.fillStyle(0xf6efe2).fillRect(188, SKY.bottom - 12, 24, 20).fillRect(222, SKY.bottom - 8, 20, 16);
    g.fillStyle(0xb9553a).fillTriangle(184, SKY.bottom - 11, 216, SKY.bottom - 11, 200, SKY.bottom - 25).fillTriangle(218, SKY.bottom - 7, 246, SKY.bottom - 7, 232, SKY.bottom - 18);
    for (const x of [24, 46, 150, 268, 290, 372]) {
      g.fillStyle(0x2f5a36).fillCircle(x, SKY.bottom - 2, 10);
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    this.front.clear();
    for (const cloud of state.clouds) {
      const reach = CLOUD_RADIUS[cloud.size] + 8;
      for (const [x, y] of copies(cloud.x, cloud.y, reach)) {
        this.drawCloud(g, cloud, x, y);
      }
    }
    for (const puff of state.puffs) {
      g.fillStyle(0xffffff, 0.35).fillCircle(puff.x - puff.vx * 0.02, puff.y - puff.vy * 0.02, 5);
      g.fillStyle(0xf3ffb8).fillCircle(puff.x, puff.y, 4);
    }
    for (const bolt of state.bolts) {
      this.drawBolt(g, bolt.x, bolt.y, bolt.vx, bolt.vy);
    }
    if (state.rival) {
      this.drawPlane(g, state.rival.x, state.rival.y, state.rival.vx < 0 ? Math.PI : 0, 0xd83a3f, 0x8f1f2b, true, 1.1);
    }
    if (state.parcel) {
      this.drawParcel(g, state.parcel.x, state.parcel.y, state.parcel.prize, state.parcel.left);
    }
    const { plane } = state;
    const blink = state.safe > 0 && Math.floor(this.clock * 9) % 2 === 0;
    if (state.phase !== 'lost' && state.phase !== 'over' && !blink) {
      for (const [x, y] of copies(plane.x, plane.y, 20)) {
        this.drawPlane(g, x, y, plane.angle, 0xffd035, 0xd99a1c, state.thrusting, 1);
        if (state.umbrella) {
          g.lineStyle(2, 0xff7fb0, 0.9).strokeCircle(x, y, 21);
          g.fillStyle(0xff7fb0, 0.18).fillCircle(x, y, 21);
        }
      }
    }
    if (state.wide > 0) {
      for (let i = 0; i < state.wide; i++) {
        this.front.fillStyle(0xf3ffb8).fillCircle(14 + i * 9, SKY.top + 12, 3);
      }
    }
    this.effects.draw(this.front);
  }

  /** The circles that make a cloud, from its own number, so each keeps its shape. */
  private drawCloud(g: Pen, cloud: Cloud, x: number, y: number): void {
    const r = CLOUD_RADIUS[cloud.size];
    const sway = Math.sin(this.clock * 1.4 + cloud.look) * r * 0.04;
    const glow = cloud.stormy && cloud.size === 1 && cloud.wait < CHARGE;
    let dark = 0x74839f;
    let light = 0xe9eef7;
    if (cloud.stormy) {
      dark = 0x2f2b4d;
      light = 0x67609a;
    }
    const lobes = Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * Math.PI * 2 + cloud.look;
      const size = r * (0.42 + (((cloud.look * (i + 3)) % 10) / 10) * 0.14);
      return { x: x + Math.cos(angle) * (r - size) * 1.06 + sway, y: y + Math.sin(angle) * (r - size) * 0.94, size };
    });
    g.fillStyle(dark);
    for (const lobe of lobes) {
      g.fillCircle(lobe.x, lobe.y + r * 0.08, lobe.size + 1.5);
    }
    g.fillStyle(light).fillCircle(x, y, r * 0.62);
    for (const lobe of lobes) {
      g.fillCircle(lobe.x, lobe.y - r * 0.04, lobe.size * 0.86);
    }
    g.fillStyle(0xffffff, cloud.stormy ? 0.12 : 0.75).fillCircle(x - r * 0.24, y - r * 0.32, r * 0.34).fillCircle(x + r * 0.16, y - r * 0.4, r * 0.26);
    // A grumpy face.
    const eye = Math.max(1.4, r * 0.075);
    g.fillStyle(INK).fillCircle(x - r * 0.24, y + r * 0.08, eye).fillCircle(x + r * 0.24, y + r * 0.08, eye);
    g.lineStyle(Math.max(1.2, r * 0.06), INK).lineBetween(x - r * 0.38, y - r * 0.1, x - r * 0.12, y).lineBetween(x + r * 0.38, y - r * 0.1, x + r * 0.12, y);
    g.lineBetween(x - r * 0.12, y + r * 0.34, x, y + r * 0.27).lineBetween(x, y + r * 0.27, x + r * 0.12, y + r * 0.34);
    if (glow) {
      const beat = 0.5 + 0.5 * Math.sin(this.clock * 30);
      g.lineStyle(2.5, 0xffe45c, 0.5 + beat * 0.5).strokeCircle(x, y, r + 4 + beat * 3);
    }
  }

  private drawBolt(g: Pen, x: number, y: number, vx: number, vy: number): void {
    const speed = Math.hypot(vx, vy) || 1;
    const ux = vx / speed;
    const uy = vy / speed;
    g.fillStyle(0xffe45c, 0.35).fillCircle(x, y, 8 + Math.sin(this.clock * 25) * 2);
    g.lineStyle(3, 0xfff3a8);
    g.lineBetween(x + ux * 9, y + uy * 9, x - uy * 4, y + ux * 4).lineBetween(x - uy * 4, y + ux * 4, x + uy * 4, y - ux * 4).lineBetween(x + uy * 4, y - ux * 4, x - ux * 9, y - uy * 9);
  }

  /** A plane seen from above, nose along its angle. */
  private drawPlane(g: Pen, x: number, y: number, angle: number, colour: number, shade: number, engine: boolean, size: number): void {
    const c = Math.cos(angle) * size;
    const s = Math.sin(angle) * size;
    const at = (along: number, out: number) => ({ x: x + c * along - s * out, y: y + s * along + c * out });
    const bar = (a0: number, o0: number, a1: number, o1: number, width: number, tint: number) => {
      const from = at(a0, o0);
      const to = at(a1, o1);
      g.lineStyle(width * size, tint).lineBetween(from.x, from.y, to.x, to.y);
      g.fillStyle(tint).fillCircle(from.x, from.y, (width * size) / 2).fillCircle(to.x, to.y, (width * size) / 2);
    };
    if (engine) {
      for (let i = 1; i <= 3; i++) {
        const smoke = at(-15 - i * 6, Math.sin(this.clock * 20 + i) * 2);
        g.fillStyle(0xffffff, 0.5 - i * 0.12).fillCircle(smoke.x, smoke.y, 1.5 + i);
      }
    }
    // Lower wing, tail, body, upper wing.
    bar(0, -14, 0, 14, 6, shade);
    bar(-12, -5, -12, 5, 4, shade);
    bar(-13, 0, 8, 0, 6, colour);
    bar(4, -15, 4, 15, 5, colour);
    bar(4, -11, 4, -9, 5, 0xffffff);
    bar(4, 9, 4, 11, 5, 0xffffff);
    const head = at(-3, 0);
    g.fillStyle(0x7a4a1e).fillCircle(head.x, head.y, 3 * size);
    g.fillStyle(0xf3bf97).fillCircle(head.x + c * 0.8, head.y + s * 0.8, 1.8 * size);
    const spin = Math.sin(this.clock * 50) * 7;
    const a = at(11, -spin);
    const b = at(11, spin);
    g.lineStyle(2, INK, 0.7).lineBetween(a.x, a.y, b.x, b.y);
  }

  private drawParcel(g: Pen, x: number, y: number, prize: Prize, left: number): void {
    if (left < 2 && Math.floor(this.clock * 8) % 2 === 0) {
      return;
    }
    g.fillStyle(0xff7fb0).fillEllipse(x, y - 16, 34, 20);
    g.fillStyle(0xffffff).fillEllipse(x, y - 16, 11, 20);
    g.lineStyle(1.2, 0xf6efe2).lineBetween(x - 15, y - 13, x - 5, y + 2).lineBetween(x + 15, y - 13, x + 5, y + 2);
    g.fillStyle(0xe9c48b).fillRoundedRect(x - 10, y, 20, 17, 3);
    if (prize === 'wide') {
      g.lineStyle(2, 0x3f9b47).lineBetween(x, y + 14, x, y + 4).lineBetween(x, y + 14, x - 6, y + 6).lineBetween(x, y + 14, x + 6, y + 6);
    } else {
      g.fillStyle(0xd83a7f).fillEllipse(x, y + 7, 13, 8);
      g.lineStyle(1.5, INK).lineBetween(x, y + 7, x, y + 14);
    }
  }
}

/** Where to draw something, and draw it again on the other side if it hangs over an edge. */
function copies(x: number, y: number, reach: number): (readonly [number, number])[] {
  const xs = [x];
  const ys = [y];
  if (x < reach) {
    xs.push(x + WORLD.width);
  } else if (x > WORLD.width - reach) {
    xs.push(x - WORLD.width);
  }
  if (y < SKY.top + reach) {
    ys.push(y + SKY.bottom - SKY.top);
  } else if (y > SKY.bottom - reach) {
    ys.push(y - SKY.bottom + SKY.top);
  }
  return xs.flatMap((each) => ys.map((other) => [each, other] as const));
}
