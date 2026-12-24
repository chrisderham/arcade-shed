// Draws Slugs Away! with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { GameEvent, Hose, Pest, PestKind, Prize, State } from './core';
import { CHIP, GOLDEN_Y, LINE_Y, pestX, pestY, PLAYER_Y, STEP, step, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const DROPS = [0x9be7ff, 0xffffff, 0x5cc4f0] as const;
const SLIME = 0xc6f24e;

const COLOURS: Readonly<Record<PestKind, number>> = {
  slug: 0xf0a35e,
  caterpillar: 0x7ddc6a,
  snail: 0xd993ff,
  beetle: 0xff6b6b,
};

const WATER: Readonly<Record<Hose, number>> = { twin: 0x9be7ff, fan: 0xffd76a, soap: 0xffa8dc };

const PRIZE_WORDS: Readonly<Record<Prize, string>> = {
  twin: 'Twin hose!',
  fan: 'Sprinkler!',
  soap: 'Soapy water!',
  pots: 'New pots!',
  life: 'Extra life!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class SlugsScene extends Phaser.Scene {
  private garden!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('slugs');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.garden = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 400);
    this.drawGarden();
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
      case 'washed':
        this.effects.burst(event.x, event.y, 9, [...DROPS, COLOURS[event.kind]], 200);
        this.effects.popUp(event.x, event.y - 8, `+${event.points}`);
        break;
      case 'shell':
        this.effects.burst(event.x, event.y, 5, DROPS, 130);
        break;
      case 'chip':
        this.effects.burst(event.x, event.y, 6, [SLIME, 0xc8643c], 130);
        break;
      case 'golden':
        this.effects.burst(event.x, event.y, 20, CONFETTI, 260);
        this.effects.popUp(event.x, event.y + 14, `+${event.points}`);
        break;
      case 'prize':
        this.effects.shout(PRIZE_WORDS[event.kind]);
        break;
      case 'reached':
        this.effects.shout('They got to the veg!');
        break;
      case 'hit':
        this.effects.burst(this.hooks.state().x, PLAYER_Y - 14, 20, [SLIME, 0xe6ff9a, 0x8fbf2f], 260);
        this.shake();
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('Slugs away!');
        break;
    }
  }

  private shake(): void {
    if (!this.calm) {
      this.cameras.main.shake(220, 0.01);
    }
  }

  /** The garden by moonlight, seen from above, drawn once. */
  private drawGarden(): void {
    const g = this.garden;
    g.fillGradientStyle(0x12322f, 0x12322f, 0x1d4a37, 0x1d4a37, 1).fillRect(0, 56, WORLD.width, 594);
    for (let i = 0; i < 90; i++) {
      const x = (i * 97.3) % WORLD.width;
      const y = 70 + ((i * 61.7) % 480);
      g.lineStyle(1.5, 0x2f6b4a, 0.55).lineBetween(x, y, x - 2, y - 6).lineBetween(x, y, x + 3, y - 5);
    }
    // The row of lettuces they are after.
    g.fillStyle(0x3b2a22).fillRect(0, 650, WORLD.width, 70);
    g.fillStyle(0x4d382c);
    for (let y = 654; y < WORLD.height; y += 14) {
      g.fillRect(0, y, WORLD.width, 5);
    }
    for (let x = 20; x < WORLD.width; x += 40) {
      g.fillStyle(0x4fa84c).fillCircle(x - 7, 690, 9).fillCircle(x + 7, 690, 9).fillCircle(x, 683, 10);
      g.fillStyle(0x93d86f).fillCircle(x, 690, 8);
    }
    // They must not get past the string.
    g.lineStyle(1.5, 0xf6efe2, 0.35);
    for (let x = 4; x < WORLD.width; x += 14) {
      g.lineBetween(x, LINE_Y + 4, x + 7, LINE_Y + 4);
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    for (const chip of state.chips) {
      g.fillStyle((chip.x + chip.y) % 3 < 1 ? 0xb9552f : 0xcf6b40).fillRect(chip.x, chip.y, CHIP.width + 0.4, CHIP.height + 0.4);
    }
    for (const shot of state.shots) {
      const colour = state.hose ? WATER[state.hose] : 0x9be7ff;
      g.lineStyle(4, colour, 0.45).lineBetween(shot.x, shot.y + 4, shot.x - shot.vx * 0.03, shot.y + 18);
      g.fillStyle(colour).fillEllipse(shot.x, shot.y, 6, 11);
    }
    for (const pest of state.pests) {
      this.drawPest(g, state, pest);
    }
    for (const blob of state.blobs) {
      g.fillStyle(SLIME, 0.3).fillEllipse(blob.x, blob.y - 7, 7, 16);
      g.fillStyle(SLIME).fillCircle(blob.x, blob.y, 5.5);
      g.fillStyle(0xffffff, 0.7).fillCircle(blob.x - 1.5, blob.y - 1.5, 1.6);
    }
    if (state.golden) {
      this.drawSnail(g, state.golden.x, GOLDEN_Y, 0xffd447, 0xfff0a8, Math.sign(state.golden.vx), 1.25);
    }
    for (const prize of state.prizes) {
      this.drawPrize(g, prize.kind, prize.x, prize.y);
    }
    this.drawGardener(g, state);
    this.effects.draw(g);
  }

  private drawPest(g: Pen, state: State, pest: Pest): void {
    const x = pestX(state, pest);
    const y = pestY(state, pest);
    const wiggle = Math.sin(this.clock * 5 + pest.column);
    const colour = COLOURS[pest.kind];
    switch (pest.kind) {
      case 'slug':
        g.fillStyle(colour).fillEllipse(x, y + 3, 27 + wiggle * 2, 13).fillCircle(x + state.direction * 9, y - 1, 6);
        g.fillStyle(0xc87a3a).fillEllipse(x - state.direction * 3, y, 14, 6);
        this.drawStalks(g, x + state.direction * 9, y - 5, wiggle, colour);
        break;
      case 'caterpillar':
        for (let i = -2; i <= 2; i++) {
          g.fillStyle(i % 2 === 0 ? colour : 0x4fb04a).fillCircle(x + i * 5.5, y + 3 + Math.sin(this.clock * 7 + i * 1.4) * 2.2, 6);
        }
        this.drawStalks(g, x + state.direction * 11, y - 2, wiggle, colour);
        break;
      case 'snail':
        if (pest.hits > 1) {
          this.drawSnail(g, x, y, colour, 0xf3dcb4, state.direction, 1);
        } else {
          this.drawShell(g, x, y + 1, colour, 1);
        }
        break;
      case 'beetle':
        this.drawBeetle(g, x, y, pest.dive !== null, wiggle);
        break;
    }
  }

  private drawStalks(g: Pen, x: number, y: number, wiggle: number, colour: number): void {
    g.lineStyle(1.8, colour).lineBetween(x - 2, y, x - 4 + wiggle, y - 7).lineBetween(x + 2, y, x + 4 + wiggle, y - 7);
    g.fillStyle(0xffffff).fillCircle(x - 4 + wiggle, y - 7, 2.4).fillCircle(x + 4 + wiggle, y - 7, 2.4);
    g.fillStyle(0x17162b).fillCircle(x - 4 + wiggle, y - 6.6, 1.2).fillCircle(x + 4 + wiggle, y - 6.6, 1.2);
  }

  private drawShell(g: Pen, x: number, y: number, colour: number, size: number): void {
    g.fillStyle(colour).fillCircle(x, y, 10 * size);
    g.lineStyle(1.8 * size, 0x17162b, 0.35).strokeCircle(x, y, 6.5 * size).strokeCircle(x, y, 3 * size);
  }

  private drawSnail(g: Pen, x: number, y: number, shell: number, body: number, side: number, size: number): void {
    g.fillStyle(body).fillEllipse(x + side * 2, y + 8 * size, 28 * size, 7 * size).fillCircle(x + side * 12 * size, y + 4 * size, 4.5 * size);
    this.drawStalks(g, x + side * 12 * size, y + 1, 0, body);
    this.drawShell(g, x - side * 2, y - 1, shell, size);
  }

  private drawBeetle(g: Pen, x: number, y: number, flying: boolean, wiggle: number): void {
    g.lineStyle(1.8, 0x2a1626);
    for (const dy of [-4, 1, 6]) {
      g.lineBetween(x - 9, y + dy, x - 14, y + dy + wiggle * 2).lineBetween(x + 9, y + dy, x + 14, y + dy - wiggle * 2);
    }
    if (flying) {
      const beat = 6 + Math.sin(this.clock * 40) * 5;
      g.fillStyle(0xffffff, 0.5).fillEllipse(x - 14, y - 3, 18, beat).fillEllipse(x + 14, y - 3, 18, beat);
    }
    g.fillStyle(0x2a1626).fillCircle(x, y + 8, 6);
    g.fillStyle(COLOURS.beetle).fillEllipse(x, y - 1, 22, 19);
    g.lineStyle(1.8, 0x2a1626).lineBetween(x, y - 10, x, y + 7);
    g.fillStyle(0x2a1626).fillCircle(x - 5, y - 3, 2.2).fillCircle(x + 5, y - 3, 2.2).fillCircle(x - 4, y + 3, 1.8).fillCircle(x + 4, y + 3, 1.8);
    g.fillStyle(0xffffff).fillCircle(x - 3, y + 10, 1.7).fillCircle(x + 3, y + 10, 1.7);
  }

  private drawPrize(g: Pen, kind: Prize, x: number, y: number): void {
    const glow = 0.5 + 0.5 * Math.sin(this.clock * 8);
    g.fillStyle(0xffffff, 0.15 + glow * 0.15).fillCircle(x, y, 20);
    g.fillStyle(0x17162b).fillCircle(x, y, 15);
    g.lineStyle(2.5, 0xffd447).strokeCircle(x, y, 15);
    switch (kind) {
      case 'twin':
        g.fillStyle(WATER.twin).fillEllipse(x - 5, y, 6, 14).fillEllipse(x + 5, y, 6, 14);
        break;
      case 'fan':
        g.lineStyle(3, WATER.fan).lineBetween(x, y + 8, x, y - 9).lineBetween(x, y + 8, x - 8, y - 6).lineBetween(x, y + 8, x + 8, y - 6);
        break;
      case 'soap':
        g.lineStyle(2, WATER.soap).strokeCircle(x - 4, y + 2, 5).strokeCircle(x + 5, y - 1, 4).strokeCircle(x - 1, y - 7, 3);
        break;
      case 'pots':
        g.fillStyle(0xcf6b40).fillRect(x - 8, y - 8, 16, 5).fillRect(x - 6, y - 3, 12, 10);
        break;
      case 'life':
        g.fillStyle(0xff5d73).fillCircle(x - 4, y - 3, 4.6).fillCircle(x + 4, y - 3, 4.6).fillTriangle(x - 8, y - 1, x + 8, y - 1, x, y + 9);
        break;
    }
  }

  /** The gardener in a sun hat, seen from behind, hose pointing up the garden. */
  private drawGardener(g: Pen, state: State): void {
    const { x } = state;
    const y = PLAYER_Y;
    const blink = state.safe > 0 && Math.floor(this.clock * 10) % 2 === 0;
    if (state.phase === 'over' || blink) {
      return;
    }
    const slimed = state.phase === 'hit';
    const nozzle = state.hose ? WATER[state.hose] : 0xffc145;
    g.lineStyle(4, 0x3fae6a).lineBetween(x + 6, y - 10, x + 14, y + 4).lineBetween(x + 14, y + 4, x + 10, y + 18);
    g.fillStyle(0x2f4f9e).fillRect(x - 9, y - 4, 7, 12).fillRect(x + 2, y - 4, 7, 12);
    g.fillStyle(0x2f8f5b).fillRect(x - 9, y + 5, 8, 6).fillRect(x + 1, y + 5, 8, 6);
    g.fillStyle(slimed ? SLIME : 0xe8505b).fillRoundedRect(x - 11, y - 20, 22, 18, 5);
    g.fillStyle(0xe9c46a).fillEllipse(x, y - 21, 30, 11);
    g.fillStyle(0xf6dc92).fillEllipse(x, y - 24, 17, 9);
    g.fillStyle(0x6e7a99).fillRect(x - 3, y - 37, 6, 12);
    g.fillStyle(nozzle).fillRect(x - 4, y - 40, 8, 5);
    if (state.hose === 'twin') {
      g.fillStyle(nozzle).fillRect(x - 12, y - 38, 5, 10).fillRect(x + 7, y - 38, 5, 10);
    }
  }
}
