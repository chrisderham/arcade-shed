// Draws Village Fête with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { GameEvent, Goal, Prize, Side, State } from './core';
import { flipperTip, needed, pivot, SAVE_SECONDS, STEP, step, tombolaLit, WORLD } from './core';
import { ARCH, BALL_RADIUS, CAKES, COCONUT_RADIUS, COCONUTS, DUCKS, FLIPPER, GATE, LANE_FLOOR, LANE_X, LEFT, MIDDLE, RIGHT, TOMBOLA, WALLS } from './table';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const INK = 0x17162b;
const CREAM = 0xf6efe2;
const TRAIL = 9;

const GOAL_WORDS: Readonly<Record<Goal, string>> = {
  coconuts: 'Coconut champion!',
  cakes: 'Cakes sold out!',
  ducks: 'All ducks hooked!',
};

const PRIZE_WORDS: Readonly<Record<Prize, string>> = {
  points: 'Bath salts!',
  big: 'The big teddy!',
  save: 'Second chance!',
  ball: 'Extra ball!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class FeteScene extends Phaser.Scene {
  private table!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private trail: { x: number; y: number }[] = [];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('fete');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.table = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 440);
    this.drawTable();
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
      this.followBall();
    }
    this.draw();
  }

  private followBall(): void {
    const { ball, onPlunger, held } = this.hooks.state();
    if (onPlunger || held > 0) {
      this.trail = [];
      return;
    }
    this.trail.unshift({ x: ball.x, y: ball.y });
    this.trail.length = Math.min(this.trail.length, TRAIL);
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'coconut':
        this.effects.burst(event.x, event.y, 5, [0x8a5a30, CREAM], 170);
        this.effects.popUp(event.x, event.y - 26, `+${event.points}`);
        break;
      case 'sling':
        this.effects.burst(event.x, event.y, 4, [0xffd35c, 0xffffff], 140);
        break;
      case 'cake':
        this.effects.burst(event.x, event.y, 12, [0xff9ec4, CREAM, 0xe8505b], 200);
        this.effects.popUp(event.x - 34, event.y, `+${event.points}`);
        break;
      case 'duck':
        this.effects.burst(event.x, event.y, 10, [0x9be7ff, 0xffd83d], 190);
        this.effects.popUp(event.x + 26, event.y, `+${event.points}`);
        break;
      case 'goal':
        this.effects.shout(GOAL_WORDS[event.goal]);
        break;
      case 'tombola':
        this.effects.burst(TOMBOLA.x, TOMBOLA.y, 16, CONFETTI, 230);
        this.effects.shout(PRIZE_WORDS[event.prize]);
        break;
      case 'round':
        this.effects.confetti();
        this.effects.shout(event.extra ? 'Best in show! +1 ball' : 'Best in show!');
        break;
      case 'saved':
        this.effects.shout('Have it back!');
        break;
      case 'drained':
        this.shake();
        break;
      case 'nudge':
        this.shake();
        break;
    }
  }

  private shake(): void {
    if (!this.calm) {
      this.cameras.main.shake(140, 0.006);
    }
  }

  /** The green and everything on it that never moves, drawn once. */
  private drawTable(): void {
    const g = this.table;
    g.fillStyle(0x3d2a4f).fillRect(0, 56, WORLD.width, WORLD.height - 56);
    // The mown green: an arch on top of a rectangle.
    g.fillStyle(0x4f9a4a).fillCircle(ARCH.x, ARCH.y, ARCH.radius).fillRect(LEFT, ARCH.y, RIGHT - LEFT, WORLD.height - ARCH.y);
    for (let y = 80; y < WORLD.height; y += 48) {
      const above = Math.max(0, ARCH.y - y);
      const half = Math.sqrt(ARCH.radius ** 2 - above ** 2);
      g.fillStyle(0x5aa953).fillRect(ARCH.x - half, y, half * 2, 24);
    }
    // Launch lane.
    g.fillStyle(0x7a5230).fillRect(LANE_X, 212, RIGHT - LANE_X, LANE_FLOOR - 212);
    g.fillStyle(0x3d2a4f).fillRect(LANE_X, LANE_FLOOR, RIGHT - LANE_X, 24);
    this.drawBunting(g);
    // Duck pond.
    g.fillStyle(0x2f8fc4).fillRoundedRect(LEFT, DUCKS.top - 4, DUCKS.x - LEFT, DUCKS.bottom - DUCKS.top + 8, 8);
    for (let y = DUCKS.top + 12; y < DUCKS.bottom; y += 18) {
      g.lineStyle(1.5, 0x9be7ff, 0.6).lineBetween(LEFT + 6, y, LEFT + 16, y).lineBetween(LEFT + 20, y + 8, LEFT + 30, y + 8);
    }
    // Paths of straw to the flippers.
    g.fillStyle(0xe0b04c, 0.35).fillRect(LEFT, 490, 21, 230).fillRect(2 * MIDDLE - LEFT - 21, 490, 21, 230);
    for (const side of [1, -1]) {
      const x = (away: number) => MIDDLE - side * away;
      g.fillStyle(0xe8505b).fillTriangle(x(112), 486, x(112), 545, x(74), 567);
      g.fillStyle(0xf9a24b).fillTriangle(x(108), 506, x(108), 541, x(86), 553);
      g.fillStyle(0x7a4f86).fillTriangle(x(153), 562, x(153), 612, x(76), 604);
    }
    for (const wall of WALLS) {
      if (wall.kind === 'cakes') {
        continue;
      }
      const colour = wall.kind === 'sling' ? 0xffd35c : CREAM;
      g.lineStyle(4.5, colour).lineBetween(wall.from.x, wall.from.y, wall.to.x, wall.to.y);
      g.fillStyle(colour).fillCircle(wall.from.x, wall.from.y, 2.2).fillCircle(wall.to.x, wall.to.y, 2.2);
    }
    this.drawStall(g);
  }

  private drawBunting(g: Pen): void {
    const pieces = 26;
    for (let i = 1; i < pieces; i++) {
      const angle = Math.PI + (Math.PI * i) / pieces;
      const radius = ARCH.radius - 4;
      const x = ARCH.x + Math.cos(angle) * radius;
      const y = ARCH.y + Math.sin(angle) * radius;
      const inX = ARCH.x + Math.cos(angle) * (radius - 15);
      const inY = ARCH.y + Math.sin(angle) * (radius - 15);
      const dx = -Math.sin(angle) * 6;
      const dy = Math.cos(angle) * 6;
      g.fillStyle(CONFETTI[i % CONFETTI.length], 0.9).fillTriangle(x - dx, y - dy, x + dx, y + dy, inX, inY);
    }
  }

  /** The cake stall's striped awning, over the wall that the cakes stand against. */
  private drawStall(g: Pen): void {
    const height = CAKES.each * CAKES.count;
    g.fillStyle(0xb98a5a).fillRect(CAKES.x, CAKES.top, LANE_X - CAKES.x, height);
    for (let i = 0; i < 12; i++) {
      g.fillStyle(i % 2 === 0 ? 0xff7fb0 : 0xffffff).fillRect(CAKES.x + 2, CAKES.top + (i * height) / 12, LANE_X - CAKES.x - 3, height / 12);
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    this.drawSigns(g, state);
    this.drawTombola(g, state);
    this.drawDucks(g, state);
    this.drawCakes(g, state);
    COCONUTS.forEach((at, i) => this.drawCoconut(g, at.x, at.y, state.wobble[i]));
    if (!state.inLane) {
      g.lineStyle(4, 0xffd35c).lineBetween(GATE.from.x, GATE.from.y, GATE.to.x, GATE.to.y);
    }
    this.drawPlunger(g, state);
    this.drawFlipper(g, state, 0);
    this.drawFlipper(g, state, 1);
    if (state.save > 0) {
      const share = state.save / SAVE_SECONDS;
      g.lineStyle(4, 0xffd35c, 0.9).lineBetween(MIDDLE - 34 * share, 700, MIDDLE + 34 * share, 700);
    }
    if (state.held <= 0 && state.phase !== 'over') {
      this.drawBall(g, state);
    }
    this.effects.draw(g);
  }

  /** Three rows of lamps in the middle of the green: how far along each stall is. */
  private drawSigns(g: Pen, state: State): void {
    const sold = state.cakes.filter(Boolean).length;
    const rows: readonly (readonly [Goal, number, number])[] = [
      ['coconuts', state.coconuts, 0x8a5a30],
      ['cakes', sold, 0xff7fb0],
      ['ducks', state.ducks, 0xffd83d],
    ];
    g.fillStyle(0x3b2a22, 0.75).fillRoundedRect(MIDDLE - 62, 372, 124, 84, 10);
    rows.forEach(([goal, count, colour], row) => {
      const y = 389 + row * 25;
      const full = needed(state.round, goal);
      let share = Math.min(1, count / full);
      if (state.done[goal]) {
        share = 1;
      }
      this.drawSignIcon(g, goal, MIDDLE - 47, y);
      g.fillStyle(0x17162b, 0.8).fillRoundedRect(MIDDLE - 32, y - 6, 84, 12, 6);
      if (share > 0.13) {
        g.fillStyle(colour).fillRoundedRect(MIDDLE - 32, y - 6, 84 * share, 12, 6);
      }
      if (state.done[goal]) {
        g.lineStyle(3, 0xffffff).lineBetween(MIDDLE + 4, y, MIDDLE + 9, y + 4).lineBetween(MIDDLE + 9, y + 4, MIDDLE + 18, y - 4);
      }
    });
  }

  private drawSignIcon(g: Pen, goal: Goal, x: number, y: number): void {
    if (goal === 'coconuts') {
      g.fillStyle(0x8a5a30).fillCircle(x, y, 7);
      g.fillStyle(INK).fillCircle(x - 2, y - 2, 1.2).fillCircle(x + 2, y - 2, 1.2).fillCircle(x, y + 1.5, 1.2);
    } else if (goal === 'cakes') {
      g.fillStyle(0xe9c48b).fillRect(x - 6, y - 1, 12, 7);
      g.fillStyle(0xff9ec4).fillEllipse(x, y - 1, 14, 7);
      g.fillStyle(0xe8323c).fillCircle(x, y - 5, 2.2);
    } else {
      g.fillStyle(0xffd83d).fillEllipse(x - 1, y + 2, 13, 8).fillCircle(x + 3, y - 3, 4);
      g.fillStyle(0xf2932e).fillTriangle(x + 6, y - 4, x + 6, y - 1, x + 10, y - 2);
    }
  }

  private drawTombola(g: Pen, state: State): void {
    const { x, y } = TOMBOLA;
    const lit = tombolaLit(state);
    const beat = 0.5 + 0.5 * Math.sin(this.clock * 9);
    if (lit) {
      g.lineStyle(4, 0xffd35c, 0.4 + beat * 0.6).strokeCircle(x, y, 26 + beat * 6);
    }
    g.fillStyle(0x4f86e8).fillCircle(x, y, 22);
    const pace = state.held > 0 ? 9 : 0.7;
    const turn = this.clock * pace;
    for (let i = 0; i < 8; i++) {
      const angle = turn + (i * Math.PI) / 4;
      g.fillStyle(i % 2 === 0 ? 0xffd35c : 0xe8505b).fillCircle(x + Math.cos(angle) * 17, y + Math.sin(angle) * 17, 3.6);
    }
    g.fillStyle(INK).fillCircle(x, y, 11);
    if (lit) {
      // Arrows up the green: this is where to aim.
      for (let i = 0; i < 3; i++) {
        const arrowY = 356 - i * 9;
        const on = Math.floor(this.clock * 6) % 3 === i;
        g.lineStyle(3, 0xffd35c, on ? 1 : 0.35).lineBetween(x - 8, arrowY + 4, x, arrowY - 3).lineBetween(x, arrowY - 3, x + 8, arrowY + 4);
      }
    }
  }

  private drawDucks(g: Pen, state: State): void {
    const left = Math.max(0, needed(state.round, 'ducks') - state.ducks);
    const middle = (LEFT + DUCKS.x) / 2;
    for (let i = 0; i < Math.min(4, left); i++) {
      const y = DUCKS.top + 14 + i * 25 + Math.sin(this.clock * 3 + i) * 2;
      g.fillStyle(0xffd83d).fillEllipse(middle, y, 18, 11).fillCircle(middle + 5, y - 7, 5.5);
      g.fillStyle(0xf2932e).fillTriangle(middle + 9, y - 9, middle + 9, y - 5, middle + 15, y - 7);
      g.fillStyle(INK).fillCircle(middle + 6, y - 8, 1.2);
    }
  }

  private drawCakes(g: Pen, state: State): void {
    state.cakes.forEach((sold, i) => {
      if (sold) {
        return;
      }
      const y = CAKES.top + (i + 0.5) * CAKES.each;
      const x = CAKES.x + 1;
      g.fillStyle(0xe9c48b).fillRoundedRect(x - 5, y - 14, 10, 28, 3);
      g.fillStyle([0xff9ec4, 0x8a5a30, 0xfff3b0][i]).fillRoundedRect(x - 7, y - 14, 6, 28, 3);
      g.fillStyle(0xe8323c).fillCircle(x - 7, y, 3.4);
    });
  }

  private drawCoconut(g: Pen, x: number, y: number, since: number): void {
    const jolt = Math.max(0, 1 - since * 5);
    const size = COCONUT_RADIUS + jolt * 4;
    g.fillStyle(0x000000, 0.2).fillCircle(x + 3, y + 5, size);
    g.fillStyle(jolt > 0 ? 0xffffff : 0xe8505b).fillCircle(x, y, size);
    g.fillStyle(CREAM).fillCircle(x, y, size - 4);
    g.fillStyle(0x7d4e28).fillCircle(x, y, size - 7);
    g.lineStyle(1.5, 0xa9743f);
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.9 + 0.3;
      g.lineBetween(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, x + Math.cos(angle + 0.2) * 11, y + Math.sin(angle + 0.2) * 11);
    }
    g.fillStyle(INK).fillCircle(x - 4, y - 3, 2).fillCircle(x + 4, y - 3, 2).fillCircle(x, y + 4, 2.4);
  }

  private drawPlunger(g: Pen, state: State): void {
    const x = (LANE_X + RIGHT) / 2;
    const pull = Math.max(0, state.charge) * 14;
    if (state.onPlunger) {
      const share = Math.max(0, state.charge);
      g.fillStyle(INK, 0.6).fillRoundedRect(x - 5, 560, 10, 104, 5);
      if (share > 0.08) {
        const height = 104 * share;
        g.fillStyle(share > 0.85 ? 0xe8505b : 0xffd35c).fillRoundedRect(x - 5, 664 - height, 10, height, 5);
      }
      const bob = Math.sin(this.clock * 6) * 4;
      g.lineStyle(4, 0xffffff, 0.9).lineBetween(x - 8, 544 + bob, x, 535 + bob).lineBetween(x, 535 + bob, x + 8, 544 + bob);
    }
    g.fillStyle(0xe8505b).fillRect(x - 9, LANE_FLOOR + pull * 0.4, 18, 6);
    g.lineStyle(3, CREAM).lineBetween(x, LANE_FLOOR + 6, x, 720);
  }

  private drawFlipper(g: Pen, state: State, side: Side): void {
    const from = pivot(side);
    const to = flipperTip(state, side);
    const length = FLIPPER.length;
    const nx = -(to.y - from.y) / length;
    const ny = (to.x - from.x) / length;
    const shape = (grow: number, colour: number, drop: number) => {
      const thick = FLIPPER.thick + grow;
      const tip = FLIPPER.tip + grow;
      g.fillStyle(colour, drop > 0 ? 0.25 : 1);
      g.fillCircle(from.x, from.y + drop, thick).fillCircle(to.x, to.y + drop, tip);
      g.fillTriangle(from.x + nx * thick, from.y + ny * thick + drop, from.x - nx * thick, from.y - ny * thick + drop, to.x + nx * tip, to.y + ny * tip + drop);
      g.fillTriangle(from.x - nx * thick, from.y - ny * thick + drop, to.x - nx * tip, to.y - ny * tip + drop, to.x + nx * tip, to.y + ny * tip + drop);
    };
    shape(0, 0x000000, 5);
    shape(0, 0xffffff, 0);
    shape(-2.5, state.flippers[side].held ? 0xffc145 : 0x4f86e8, 0);
    g.fillStyle(CREAM).fillCircle(from.x, from.y, 4);
  }

  private drawBall(g: Pen, state: State): void {
    const { x, y } = state.ball;
    this.trail.forEach((at, i) => {
      if (i > 0) {
        g.fillStyle(0xffffff, 0.22 * (1 - i / TRAIL)).fillCircle(at.x, at.y, BALL_RADIUS * (1 - i / (TRAIL * 1.6)));
      }
    });
    g.fillStyle(0x000000, 0.3).fillCircle(x + 2, y + 4, BALL_RADIUS);
    g.fillStyle(0xd42f38).fillCircle(x, y, BALL_RADIUS);
    g.lineStyle(1.6, 0xffffff, 0.85).lineBetween(x - 5, y - 4, x + 5, y + 4);
    g.fillStyle(0xffffff, 0.75).fillCircle(x - 3, y - 3.5, 2);
  }
}
