// Draws Why Did the Chicken? with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { GameEvent, Mishap, State, Vehicle, Way } from './core';
import { chickAt, diveStage, FOX, HURRY, itemX, laneAt, NEST_X, ROW_HEIGHT, ROWS, rowY, STEP, step, TIME, WORLD } from './core';
import type { Lane } from './lanes';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const FEATHERS = [0xffffff, 0xf6e7cf, 0xe8505b] as const;
const WATER = [0xbfe9ff, 0xffffff, 0x5cb8e6] as const;
const CAR_COLOURS = [0xe8505b, 0xf2a541, 0x4f86e8, 0xf6efe2] as const;
const INK = 0x17162b;

const MISHAP_WORDS: Readonly<Record<Mishap, string>> = {
  bonk: 'Bonk!',
  splash: 'Splash!',
  swept: 'Swept away!',
  fox: 'Fox!',
  late: 'Too late!',
};

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class ChickenScene extends Phaser.Scene {
  private farm!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('chicken');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.farm = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 368);
    this.drawFarm();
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
      case 'mishap':
        if (event.why === 'splash' || event.why === 'swept') {
          this.effects.burst(event.x, event.y, 20, WATER, 230);
        } else {
          this.effects.burst(event.x, event.y, 20, FEATHERS, 230);
        }
        this.effects.shout(MISHAP_WORDS[event.why]);
        this.shake();
        break;
      case 'nest':
        this.effects.burst(event.x, event.y, 14, CONFETTI, 220);
        this.effects.popUp(event.x, event.y + 26, `+${event.points}`);
        if (event.chick) {
          this.effects.shout('Chick saved!');
        }
        break;
      case 'chick':
        this.effects.popUp(event.x, event.y - 22, 'Cheep!');
        break;
      case 'hurry':
        this.effects.shout('Hurry up!');
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('All home!');
        break;
    }
  }

  private shake(): void {
    if (!this.calm) {
      this.cameras.main.shake(180, 0.008);
    }
  }

  /** Everything that never moves, drawn once. */
  private drawFarm(): void {
    const g = this.farm;
    const top = (row: number) => rowY(row) - ROW_HEIGHT / 2;
    // Hedge with the nests let into it.
    g.fillStyle(0x24593a).fillRect(0, 56, WORLD.width, ROW_HEIGHT);
    for (let i = 0; i < 40; i++) {
      g.fillStyle(i % 2 === 0 ? 0x2f7046 : 0x1f4d32).fillCircle((i * 53) % WORLD.width, 62 + ((i * 17) % 38), 9);
    }
    // Stream.
    g.fillStyle(0x2b7fb8).fillRect(0, top(ROWS.nests - 1), WORLD.width, 5 * ROW_HEIGHT);
    for (let i = 0; i < 46; i++) {
      const x = (i * 71) % WORLD.width;
      const y = top(ROWS.nests - 1) + 8 + ((i * 37) % (5 * ROW_HEIGHT - 14));
      g.lineStyle(2, 0x7cc4ea, 0.35).lineBetween(x, y, x + 16, y);
    }
    // Verges.
    for (const row of [ROWS.verge, ROWS.start]) {
      g.fillStyle(0x5da24c).fillRect(0, top(row), WORLD.width, ROW_HEIGHT);
      for (let x = 6; x < WORLD.width; x += 23) {
        const y = top(row) + 10 + ((x * 7) % 30);
        g.lineStyle(1.5, 0x86c96a).lineBetween(x, y, x - 3, y - 6).lineBetween(x, y, x + 3, y - 6);
        if (x % 4 === 0) {
          g.fillStyle(0xffffff).fillCircle(x + 10, y + 3, 2.6);
          g.fillStyle(0xffd35c).fillCircle(x + 10, y + 3, 1.2);
        }
      }
    }
    // Road.
    g.fillStyle(0x4a4a5c).fillRect(0, top(ROWS.verge - 1), WORLD.width, 5 * ROW_HEIGHT);
    for (let row = ROWS.road + 1; row < ROWS.verge; row++) {
      for (let x = 8; x < WORLD.width; x += 40) {
        g.fillStyle(0xf6efe2, 0.5).fillRect(x, top(row) + ROW_HEIGHT - 1.5, 20, 3);
      }
    }
    g.fillStyle(0xd9c9a3).fillRect(0, top(ROWS.verge - 1) - 2, WORLD.width, 4).fillRect(0, top(ROWS.start) - 2, WORLD.width, 4);
    g.fillStyle(INK).fillRect(0, top(ROWS.start) + ROW_HEIGHT, WORLD.width, WORLD.height);
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    this.drawNests(g, state);
    for (let row = ROWS.stream; row < ROWS.nests; row++) {
      const lane = laneAt(state.level, row)!;
      lane.at.forEach((_, item) => {
        const x = itemX(state, lane, item);
        if (lane.kind === 'log') {
          this.drawLog(g, x, rowY(row), lane.width);
        } else {
          this.drawDucks(g, state, lane, item, x, rowY(row));
        }
      });
    }
    const chickX = chickAt(state);
    if (state.chick && chickX !== null) {
      this.drawChick(g, chickX, rowY(state.chick.row) + Math.sin(this.clock * 9) * 1.5, 1);
    }
    const under = state.phase === 'lost' || state.phase === 'over';
    if (!under) {
      this.drawHen(g, state);
    }
    for (let row = ROWS.road; row < ROWS.verge; row++) {
      const lane = laneAt(state.level, row)!;
      lane.at.forEach((_, item) => {
        this.drawVehicle(g, lane.kind as Vehicle, itemX(state, lane, item), rowY(row), lane.width, Math.sign(lane.speed), row + item);
      });
    }
    this.drawTime(g, state);
    this.effects.draw(g);
  }

  private drawNests(g: Pen, state: State): void {
    const y = rowY(ROWS.nests);
    NEST_X.forEach((x, i) => {
      g.fillStyle(0x3a2a1c).fillRoundedRect(x - 25, y - 21, 50, 45, 10);
      g.fillStyle(0xe0b04c).fillEllipse(x, y + 12, 42, 16);
      g.lineStyle(2, 0xb98426).lineBetween(x - 17, y + 10, x + 14, y + 15).lineBetween(x - 12, y + 16, x + 18, y + 9);
      if (state.nests[i]) {
        this.drawBird(g, x, y + 1, 'down', 0.95, 0);
      } else if (state.fox?.nest === i) {
        this.drawFox(g, x, y, state.fox.age);
      } else if (state.corn?.nest === i) {
        g.fillStyle(0x6bbf59).fillTriangle(x - 9, y + 12, x + 9, y + 12, x, y - 4);
        g.fillStyle(0xffd447).fillEllipse(x, y - 3, 12, 24);
        g.fillStyle(0xf2a541).fillCircle(x - 2, y - 8, 1.6).fillCircle(x + 2, y - 3, 1.6).fillCircle(x - 2, y + 2, 1.6);
      }
    });
  }

  private drawFox(g: Pen, x: number, y: number, age: number): void {
    const up = age < FOX.ears ? 14 + Math.sin(this.clock * 20) : Math.max(0, 14 - (age - FOX.ears) * 90);
    const top = y + up;
    g.fillStyle(0xf07b2c).fillTriangle(x - 14, top - 4, x - 5, top - 9, x - 13, top - 20).fillTriangle(x + 14, top - 4, x + 5, top - 9, x + 13, top - 20);
    if (up < 13) {
      g.fillStyle(0xf07b2c).fillCircle(x, top, 14);
      g.fillStyle(0xffffff).fillTriangle(x - 12, top + 3, x + 12, top + 3, x, top + 15);
      g.fillStyle(INK).fillCircle(x, top + 12, 3).fillCircle(x - 5, top - 2, 2).fillCircle(x + 5, top - 2, 2);
    } else {
      g.fillStyle(0xe0b04c).fillEllipse(x, y + 12, 42, 16);
    }
  }

  private drawLog(g: Pen, x: number, y: number, width: number): void {
    g.fillStyle(0x1c5f8f, 0.5).fillRoundedRect(x + 2, y - 13, width, 34, 15);
    g.fillStyle(0x8a5a30).fillRoundedRect(x, y - 16, width, 32, 15);
    g.fillStyle(0xa9743f).fillRoundedRect(x + 6, y - 12, width - 18, 9, 4);
    g.lineStyle(2, 0x6d4422).lineBetween(x + 22, y + 5, x + width * 0.5, y + 5).lineBetween(x + width * 0.55, y + 10, x + width - 26, y + 10);
    g.fillStyle(0xe3bd84).fillEllipse(x + width - 9, y, 17, 30);
    g.lineStyle(1.5, 0xa9743f).strokeEllipse(x + width - 9, y, 10, 18);
  }

  private drawDucks(g: Pen, state: State, lane: Lane, item: number, x: number, y: number): void {
    const stage = diveStage(state, lane, item);
    const side = Math.sign(lane.speed);
    const count = Math.round(lane.width / 34);
    for (let i = 0; i < count; i++) {
      const cx = x + (i + 0.5) * (lane.width / count);
      if (stage === 'under') {
        g.lineStyle(2, 0xbfe9ff, 0.7).strokeEllipse(cx, y + 2, 22 + Math.sin(this.clock * 6 + i) * 5, 11);
        continue;
      }
      const dip = stage === 'warn' ? 4 + Math.sin(this.clock * 26 + i) * 2.5 : Math.sin(this.clock * 3 + i) * 1.2;
      // The ones that dive have a different coat, so you can learn which to trust.
      const diver = lane.dives?.includes(item) ?? false;
      const body = diver ? 0xf2b84b : 0xf4f1e6;
      g.fillStyle(0x1c5f8f, 0.5).fillEllipse(cx, y + 11, 35, 15);
      g.fillStyle(body).fillEllipse(cx, y + 3 + dip, 33, 25 - dip);
      g.fillTriangle(cx - side * 10, y - 3 + dip, cx - side * 19, y - 7 + dip, cx - side * 14, y + 6 + dip);
      g.fillStyle(diver ? 0xd99a2e : 0xd8d2bf).fillEllipse(cx - side * 3, y + 4 + dip, 17, 11);
      g.fillStyle(diver ? 0x7a4a1e : 0x2f7d5b).fillCircle(cx + side * 11, y - 5 + dip, 7.5);
      g.fillStyle(0xf2932e).fillEllipse(cx + side * 19, y - 4 + dip, 9, 5);
      g.fillStyle(0xffffff).fillCircle(cx + side * 13, y - 7 + dip, 1.9);
      if (stage === 'warn') {
        g.lineStyle(2, 0xffffff, 0.8).strokeEllipse(cx, y + 11, 38, 12);
      }
    }
  }

  private drawVehicle(g: Pen, kind: Vehicle, x: number, y: number, width: number, side: number, which: number): void {
    // Drawn facing right from the back bumper; `at` turns it round for the other way.
    const at = (along: number, size = 0) => (side > 0 ? x + along : x + width - along - size);
    g.fillStyle(0x000000, 0.22).fillRoundedRect(x + 2, y - 12, width, 32, 8);
    const wheel = (along: number, dy: number, w: number, h: number) => g.fillStyle(0x22212f).fillRoundedRect(at(along, w), y + dy, w, h, 3);
    const lamps = () => g.fillStyle(0xfff0a8).fillRect(at(width - 4, 4), y - 11, 4, 6).fillRect(at(width - 4, 4), y + 5, 4, 6);
    switch (kind) {
      case 'tractor':
        wheel(0, -19, 22, 9);
        wheel(0, 10, 22, 9);
        wheel(38, -14, 13, 6);
        wheel(38, 8, 13, 6);
        g.fillStyle(0x3f9b47).fillRoundedRect(at(4, 26), y - 12, 26, 24, 4).fillRoundedRect(at(26, 28), y - 7, 28, 14, 4);
        g.fillStyle(0xbfe9ff).fillRect(at(9, 14), y - 8, 14, 16);
        g.fillStyle(0xffd35c).fillRect(at(50, 4), y - 6, 4, 12);
        break;
      case 'car':
        for (const along of [6, 31]) {
          wheel(along, -16, 9, 5);
          wheel(along, 11, 9, 5);
        }
        g.fillStyle(CAR_COLOURS[which % CAR_COLOURS.length]).fillRoundedRect(x, y - 13, width, 26, 8);
        g.fillStyle(0x2f3b57).fillRoundedRect(at(10, 24), y - 10, 24, 20, 5);
        g.fillStyle(CAR_COLOURS[which % CAR_COLOURS.length]).fillRect(at(15, 12), y - 10, 12, 20);
        lamps();
        break;
      case 'quad':
        for (const along of [0, 23]) {
          wheel(along, -15, 11, 8);
          wheel(along, 7, 11, 8);
        }
        g.fillStyle(0xa56de2).fillRoundedRect(at(3, 28), y - 7, 28, 14, 5);
        g.fillStyle(0xf3bf97).fillCircle(at(15), y, 7);
        g.fillStyle(0xffd35c).fillCircle(at(14), y, 6);
        break;
      case 'combine':
        wheel(8, -20, 18, 8);
        wheel(8, 12, 18, 8);
        g.fillStyle(0xd8423f).fillRoundedRect(at(0, 62), y - 15, 62, 30, 5);
        g.fillStyle(0xe9bd4f).fillRect(at(8, 26), y - 9, 26, 18);
        g.fillStyle(0xbfe9ff).fillRect(at(44, 14), y - 10, 14, 20);
        g.fillStyle(0xf2a541).fillRect(at(66, 16), y - 21, 16, 42);
        for (let i = -18; i <= 18; i += 6) {
          g.lineStyle(2, 0x7a4a1e).lineBetween(at(66), y + i, at(82), y + i + Math.sin(this.clock * 14) * 2);
        }
        break;
      case 'lorry':
        for (const along of [8, 24, 76]) {
          wheel(along, -19, 12, 5);
          wheel(along, 14, 12, 5);
        }
        g.fillStyle(0xf6efe2).fillRoundedRect(at(0, 70), y - 16, 70, 32, 3);
        g.fillStyle(0x4f86e8).fillRect(at(0, 70), y - 4, 70, 8);
        g.fillStyle(0x4f86e8).fillRoundedRect(at(73, 25), y - 14, 25, 28, 6);
        g.fillStyle(0xbfe9ff).fillRect(at(84, 7), y - 11, 7, 22);
        lamps();
        break;
    }
  }

  private drawHen(g: Pen, state: State): void {
    const { hen } = state;
    let lift = 0;
    if (hen.hop) {
      lift = Math.sin(hen.hop.done * Math.PI);
    }
    g.fillStyle(0x000000, 0.25).fillEllipse(hen.x, hen.y + 13, 24 - lift * 6, 9 - lift * 2);
    this.drawBird(g, hen.x, hen.y - lift * 9, hen.way, 1 + lift * 0.12, lift);
    if (hen.chick) {
      this.drawChick(g, hen.x, hen.y - 12 - lift * 13, 0.72);
    }
  }

  private drawBird(g: Pen, x: number, y: number, way: Way, size: number, flap: number): void {
    const s = size;
    const side = way === 'left' ? -1 : 1;
    const across = way === 'left' || way === 'right';
    g.lineStyle(2.4, 0xf2932e).lineBetween(x - 4 * s, y + 9 * s, x - 5 * s, y + 15 * s).lineBetween(x + 4 * s, y + 9 * s, x + 5 * s, y + 15 * s);
    const wing = 5 + flap * 9;
    g.fillStyle(0xe9dcc4).fillEllipse(x - 12 * s, y + (1 - flap * 4) * s, wing * s, 14 * s).fillEllipse(x + 12 * s, y + (1 - flap * 4) * s, wing * s, 14 * s);
    if (across) {
      g.fillStyle(0xffffff).fillTriangle(x - side * 7 * s, y - 2 * s, x - side * 19 * s, y - 11 * s, x - side * 12 * s, y + 7 * s);
      g.fillEllipse(x, y + 1 * s, 26 * s, 21 * s).fillCircle(x + side * 8 * s, y - 9 * s, 7 * s);
      g.fillStyle(0xe8323c).fillCircle(x + side * 5 * s, y - 16 * s, 3.2 * s).fillCircle(x + side * 9 * s, y - 17 * s, 3.4 * s).fillEllipse(x + side * 13 * s, y - 4 * s, 4 * s, 6 * s);
      g.fillStyle(0xf2932e).fillTriangle(x + side * 14 * s, y - 12 * s, x + side * 14 * s, y - 6 * s, x + side * 21 * s, y - 9 * s);
      g.fillStyle(INK).fillCircle(x + side * 10 * s, y - 10 * s, 1.7 * s);
      return;
    }
    g.fillStyle(0xffffff).fillEllipse(x, y + 2 * s, 24 * s, 22 * s).fillCircle(x, y - 8 * s, 7.5 * s);
    g.fillStyle(0xe8323c).fillCircle(x, y - 17 * s, 3.4 * s).fillCircle(x, y - 13.500 * s, 3 * s);
    if (way === 'up') {
      // From behind: tail feathers, and just the tip of the beak.
      g.fillStyle(0xe9dcc4).fillTriangle(x - 8 * s, y + 4 * s, x + 8 * s, y + 4 * s, x, y + 14 * s);
      g.fillStyle(0xffffff).fillTriangle(x - 5 * s, y + 3 * s, x + 5 * s, y + 3 * s, x, y + 11 * s);
      return;
    }
    g.fillStyle(0xf2932e).fillTriangle(x - 3.5 * s, y - 8 * s, x + 3.5 * s, y - 8 * s, x, y - 2 * s);
    g.fillStyle(INK).fillCircle(x - 4 * s, y - 10 * s, 1.6 * s).fillCircle(x + 4 * s, y - 10 * s, 1.6 * s);
  }

  private drawChick(g: Pen, x: number, y: number, size: number): void {
    g.lineStyle(1.8, 0xf2932e).lineBetween(x - 3, y + 7 * size, x - 3, y + 11 * size).lineBetween(x + 3, y + 7 * size, x + 3, y + 11 * size);
    g.fillStyle(0xffd83d).fillCircle(x, y + 2 * size, 8.500 * size).fillCircle(x, y - 6 * size, 6 * size);
    g.fillStyle(0xf2932e).fillTriangle(x - 2.500 * size, y - 6 * size, x + 2.500 * size, y - 6 * size, x, y - 2 * size);
    g.fillStyle(INK).fillCircle(x - 2.800 * size, y - 7.500 * size, 1.2).fillCircle(x + 2.800 * size, y - 7.500 * size, 1.2);
  }

  /** The time left, as a bar under the farm. */
  private drawTime(g: Pen, state: State): void {
    const y = 692;
    let colour = 0xf2a541;
    if (state.timeLeft <= HURRY) {
      colour = Math.sin(this.clock * 12) > 0 ? 0xffffff : 0xe8505b;
    }
    g.fillStyle(0x2c2947).fillRoundedRect(16, y, 368, 12, 6);
    const width = (368 * state.timeLeft) / TIME;
    if (width > 12) {
      g.fillStyle(colour).fillRoundedRect(16, y, width, 12, 6);
    }
  }
}
