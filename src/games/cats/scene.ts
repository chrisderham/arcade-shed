// Draws While the Cat's Away with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { Cat, CatName, GameEvent, State, Way } from './core';
import { COLUMNS, find, LEFT, placeOf, roomFor, ROWS, SQUARE, STEP, step, TOP, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const INK = 0x17162b;

interface Coat {
  readonly fur: number;
  readonly dark: number;
  readonly chest: number;
}

const COATS: Readonly<Record<CatName, Coat>> = {
  marmalade: { fur: 0xf28c38, dark: 0xc7621a, chest: 0xffe0b8 },
  soot: { fur: 0x3a3650, dark: 0x201e30, chest: 0x6b6687 },
  duchess: { fur: 0xf3efe6, dark: 0xc9bfae, chest: 0xffffff },
  scamp: { fur: 0x9a9384, dark: 0x5f594e, chest: 0xe2dccd },
};
const SCARED: Coat = { fur: 0x6fb7e8, dark: 0x3f83b8, chest: 0xd8f0ff };

/** Each room's floor, its pattern, and the furniture's top and side. */
const LOOKS = [
  { floor: 0x3b4a5e, tile: 0x44556b, top: 0xa9743f, side: 0x6d4422, trim: 0xc98f55 },
  { floor: 0x4a2d3b, tile: 0x553445, top: 0x3f8f7a, side: 0x24594c, trim: 0x63b59e },
  { floor: 0x4d4327, tile: 0x5a4e2e, top: 0xb5543f, side: 0x743023, trim: 0xd9795f },
  { floor: 0x2f2c4e, tile: 0x38345c, top: 0x7a68b8, side: 0x483b78, trim: 0x9d8ad8 },
] as const;

const AHEAD: Readonly<Record<Way, readonly [number, number]>> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

const xOf = (column: number) => LEFT + (column + 0.5) * SQUARE;
const yOf = (row: number) => TOP + (row + 0.5) * SQUARE;

export class CatsScene extends Phaser.Scene {
  private room!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  private drawn = -1;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('cats');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.room = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 360);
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
    const [column, row] = placeOf(this.hooks.state().mouse);
    switch (event.type) {
      case 'cheese':
        this.effects.burst(xOf(event.column), yOf(event.row), 14, [0xffd447, 0xfff0a8], 200);
        this.effects.shout('Cheese!');
        break;
      case 'nip':
        this.effects.burst(xOf(event.column), yOf(event.row), 12, [0x6fb7e8, 0xffffff], 220);
        this.effects.popUp(xOf(event.column), yOf(event.row) - 14, `+${event.points}`);
        break;
      case 'tart':
        this.effects.burst(xOf(event.column), yOf(event.row), 12, CONFETTI, 200);
        this.effects.popUp(xOf(event.column), yOf(event.row) - 14, `+${event.points}`);
        break;
      case 'caught':
        this.effects.burst(xOf(column), yOf(row), 16, [0xbdb6c9, 0xffffff], 200);
        this.effects.shout('Pounce!');
        if (!this.calm) {
          this.cameras.main.shake(180, 0.008);
        }
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('Not a crumb left!');
        break;
    }
  }

  /** The floor and furniture, drawn again only when the room changes. */
  private drawRoom(state: State): void {
    const g = this.room;
    const look = LOOKS[state.level % LOOKS.length];
    const { rows } = roomFor(state.level);
    g.clear();
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, WORLD.height);
    g.fillStyle(look.floor).fillRect(LEFT - 5, TOP, COLUMNS * SQUARE + 10, ROWS * SQUARE);
    const solid = (row: number, column: number) => rows[row]?.[column] === '#';
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const x = LEFT + column * SQUARE;
        const y = TOP + row * SQUARE;
        if ((row + column) % 2 === 0) {
          g.fillStyle(look.tile).fillRect(x, y, SQUARE, SQUARE);
        }
      }
    }
    // Side first, then the top set a little higher, so the furniture stands up from the floor.
    for (const [colour, dy, inset] of [
      [0x000000, 5, 2],
      [look.side, 2, 3],
      [look.top, -3, 3],
    ] as const) {
      g.fillStyle(colour, colour === 0 ? 0.25 : 1);
      for (let row = 0; row < ROWS; row++) {
        for (let column = 0; column < COLUMNS; column++) {
          if (!solid(row, column)) {
            continue;
          }
          const x = LEFT + column * SQUARE;
          const y = TOP + row * SQUARE + dy;
          g.fillRoundedRect(x + inset, y + inset, SQUARE - inset * 2, SQUARE - inset * 2, 6);
          if (solid(row, column + 1)) {
            g.fillRect(x + SQUARE / 2, y + inset, SQUARE, SQUARE - inset * 2);
          }
          if (solid(row + 1, column)) {
            g.fillRect(x + inset, y + SQUARE / 2, SQUARE - inset * 2, SQUARE);
          }
          if (solid(row, column + 1) && solid(row + 1, column) && solid(row + 1, column + 1)) {
            g.fillRect(x + SQUARE / 2, y + SQUARE / 2, SQUARE, SQUARE);
          }
        }
      }
    }
    // A few plates, books and pots on top.
    for (let row = 1; row < ROWS - 1; row++) {
      for (let column = 1; column < COLUMNS - 1; column++) {
        const pick = (row * 31 + column * 17) % 11;
        if (!solid(row, column) || pick > 2) {
          continue;
        }
        const x = xOf(column);
        const y = yOf(row) - 3;
        if (pick === 0) {
          g.fillStyle(0xf6efe2).fillCircle(x, y, 7);
          g.fillStyle(look.trim).fillCircle(x, y, 4);
        } else if (pick === 1) {
          g.fillStyle(0xe8505b).fillRect(x - 7, y - 5, 14, 10);
          g.fillStyle(0xf6efe2).fillRect(x - 5, y - 3, 10, 2);
        } else {
          g.fillStyle(look.trim).fillRoundedRect(x - 7, y - 5, 14, 10, 3);
        }
      }
    }
    const holeRow = rows.findIndex((line) => line.startsWith('-'));
    for (const x of [LEFT, LEFT + COLUMNS * SQUARE]) {
      g.fillStyle(0x0c0b16).fillCircle(x, yOf(holeRow), 12);
    }
    const [column, row] = find(roomFor(state.level), 'B');
    g.fillStyle(0x7d5426).fillEllipse(xOf(column), yOf(row) + 2, 40, 27);
    g.fillStyle(0xe8b8a0).fillEllipse(xOf(column), yOf(row) + 1, 31, 18);
    this.drawn = state.level;
  }

  private draw(): void {
    const state = this.hooks.state();
    if (this.drawn !== state.level) {
      this.drawRoom(state);
    }
    const g = this.art;
    g.clear();
    state.squares.forEach((line, row) =>
      line.forEach((square, column) => {
        if (square === '.') {
          g.fillStyle(0xf7dca4).fillCircle(xOf(column), yOf(row), 2.7);
        } else if (square === 'o') {
          this.drawCheese(g, xOf(column), yOf(row));
        }
      }),
    );
    if (state.tart) {
      const x = xOf(state.tart.column);
      const y = yOf(state.tart.row);
      g.fillStyle(0xe0b04c).fillCircle(x, y, 10);
      g.fillStyle(0xd42f4e).fillCircle(x, y, 7);
      g.fillStyle(0xffffff, 0.6).fillCircle(x - 2, y - 3, 1.8);
    }
    const asleep = state.cats.filter((cat) => cat.mood === 'asleep');
    asleep.forEach((cat, i) => this.drawSleeper(g, cat, i, asleep.length));
    if (state.phase !== 'over') {
      this.drawMouse(g, state);
    }
    for (const cat of state.cats) {
      if (cat.mood !== 'asleep') {
        this.drawCat(g, state, cat);
      }
    }
    // The wall over the mouse holes, so the mouse goes under it.
    g.fillStyle(INK).fillRect(0, TOP, LEFT, ROWS * SQUARE).fillRect(LEFT + COLUMNS * SQUARE, TOP, LEFT, ROWS * SQUARE);
    this.effects.draw(g);
  }

  private drawCheese(g: Pen, x: number, y: number): void {
    const bob = Math.sin(this.clock * 5 + x) * 1.2;
    g.fillStyle(0xffd447).fillTriangle(x - 10, y + 5 + bob, x + 10, y + 5 + bob, x + 8, y - 8 + bob);
    g.fillStyle(0xf2a541).fillRect(x - 10, y + 4 + bob, 20, 5);
    g.fillStyle(0xd98a1e).fillCircle(x + 3, y + 1 + bob, 2.2).fillCircle(x - 3, y + 6 + bob, 1.6);
  }

  private drawMouse(g: Pen, state: State): void {
    const { mouse } = state;
    const [column, row] = placeOf(mouse);
    const x = xOf(column);
    const y = yOf(row);
    const [dx, dy] = AHEAD[mouse.way];
    const run = mouse.moving ? Math.sin(this.clock * 26) * 1.5 : 0;
    if (state.phase === 'caught') {
      g.fillStyle(0xffffff, 0.7).fillCircle(x, y, 5);
      return;
    }
    g.lineStyle(2.4, 0xf0a0a8).lineBetween(x - dx * 8, y - dy * 8, x - dx * 15 + dy * run * 2, y - dy * 15 + dx * run * 2);
    g.fillStyle(0xcfc8dc).fillEllipse(x - dx * 2, y - dy * 2, 15 + Math.abs(dx) * 6, 15 + Math.abs(dy) * 6);
    const headX = x + dx * 6;
    const headY = y + dy * 6;
    for (const side of [-1, 1]) {
      const earX = headX - dx * 3 + dy * side * 6;
      const earY = headY - dy * 3 + dx * side * 6;
      g.fillStyle(0xcfc8dc).fillCircle(earX, earY, 5);
      g.fillStyle(0xf0a0a8).fillCircle(earX, earY, 2.8);
      g.fillStyle(INK).fillCircle(headX + dx * 1.5 + dy * side * 3, headY + dy * 1.5 + dx * side * 3, 1.4);
    }
    g.fillStyle(0xe8505b).fillCircle(headX + dx * 6, headY + dy * 6, 2.2);
  }

  private drawSleeper(g: Pen, cat: Cat, place: number, count: number): void {
    const [column, row] = find(roomFor(this.hooks.state().level), 'B');
    const x = xOf(column) + (place - (count - 1) / 2) * 9;
    const y = yOf(row) + Math.sin(this.clock * 2 + place) * 0.6;
    const coat = COATS[cat.name];
    g.fillStyle(coat.fur).fillCircle(x, y, 7);
    g.fillTriangle(x - 6, y - 3, x - 1, y - 6, x - 5, y - 10).fillTriangle(x + 6, y - 3, x + 1, y - 6, x + 5, y - 10);
    g.lineStyle(1.3, coat.dark).lineBetween(x - 4, y, x - 1, y).lineBetween(x + 1, y, x + 4, y);
  }

  private drawCat(g: Pen, state: State, cat: Cat): void {
    const [column, row] = placeOf(cat);
    const x = xOf(column);
    const y = yOf(row);
    const [dx, dy] = AHEAD[cat.way];
    if (cat.mood === 'fleeing') {
      // Just a streak and a pair of startled eyes.
      g.fillStyle(0xffffff, 0.35).fillEllipse(x - dx * 8, y - dy * 8, 10 + Math.abs(dx) * 16, 10 + Math.abs(dy) * 16);
      g.fillStyle(0xffffff).fillCircle(x - 4, y, 4).fillCircle(x + 4, y, 4);
      g.fillStyle(INK).fillCircle(x - 4, y, 1.8).fillCircle(x + 4, y, 1.8);
      return;
    }
    let coat = COATS[cat.name];
    const bolting = cat.mood === 'bolting';
    if (bolting) {
      const ending = state.cheeseLeft < 1.5 && Math.sin(this.clock * 20) > 0;
      coat = ending ? COATS[cat.name] : SCARED;
    }
    const swing = Math.sin(this.clock * 9 + cat.row) * 5;
    g.lineStyle(4, coat.dark).lineBetween(x - dx * 9, y - dy * 9, x - dx * 17 + dy * swing, y - dy * 17 + dx * swing);
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 9, 26, 9);
    g.fillStyle(coat.fur).fillEllipse(x - dx * 4, y - dy * 4 + 2, 20 + Math.abs(dx) * 6, 18 + Math.abs(dy) * 5);
    if (cat.name === 'scamp' || cat.name === 'marmalade') {
      g.lineStyle(2, coat.dark).lineBetween(x - dx * 7 - dy * 6, y - dy * 7 - dx * 6, x - dx * 7 + dy * 6, y - dy * 7 + dx * 6);
    }
    // The head always faces you, so its mood shows.
    const headX = x + dx * 5;
    const headY = y + dy * 4 - 3;
    const ears = bolting ? 3 : 0;
    g.fillStyle(coat.fur).fillTriangle(headX - 10, headY - 1, headX - 2, headY - 7, headX - 10 - ears, headY - 14 + ears * 2);
    g.fillTriangle(headX + 10, headY - 1, headX + 2, headY - 7, headX + 10 + ears, headY - 14 + ears * 2);
    g.fillCircle(headX, headY, 10);
    g.fillStyle(coat.chest).fillEllipse(headX, headY + 5, 11, 7);
    g.fillStyle(bolting ? 0xffffff : 0xd8f06a).fillEllipse(headX - 4, headY - 1, 6, bolting ? 8 : 5).fillEllipse(headX + 4, headY - 1, 6, bolting ? 8 : 5);
    g.fillStyle(INK).fillEllipse(headX - 4 + dx, headY - 1 + dy, 2, 4.5).fillEllipse(headX + 4 + dx, headY - 1 + dy, 2, 4.5);
    g.fillStyle(0xe88a92).fillTriangle(headX - 2, headY + 3, headX + 2, headY + 3, headX, headY + 5.5);
    if (cat.sprinting) {
      g.lineStyle(2, 0xffffff, 0.6);
      for (const side of [-7, 0, 7]) {
        g.lineBetween(x - dx * 18 + dy * side, y - dy * 18 + dx * side, x - dx * 27 + dy * side, y - dy * 27 + dx * side);
      }
    }
  }
}
