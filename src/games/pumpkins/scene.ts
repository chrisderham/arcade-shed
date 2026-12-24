// Draws Pop Goes the Pumpkin with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { CONFETTI, Effects } from '../../shared/effects';
import type { GameEvent, Pest, Prize, State, Way } from './core';
import { COLUMNS, FUSE, gateFound, MOVES, placeOf, PULP_SECONDS, ROWS, STEP, step, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const SQUARE = 36;
const LEFT = (WORLD.width - COLUMNS * SQUARE) / 2;
const TOP = 62;
const INK = 0x17162b;
const ORANGE = 0xf28c28;
const PULP = [0xf28c28, 0xffc04a, 0xfff0a8, 0xd9661a];

/** Grass, its stripe, the hedge and its light side, for each garden in turn. */
const LOOKS = [
  { grass: 0x6fae4e, stripe: 0x68a548, hedge: 0x2f6b3c, light: 0x4a8f50 },
  { grass: 0xa8a05a, stripe: 0x9f9753, hedge: 0x6b5a3a, light: 0x8f7a50 },
  { grass: 0x7aa96a, stripe: 0x72a062, hedge: 0x7a2f4a, light: 0xa84a68 },
  { grass: 0x5f9f86, stripe: 0x58967e, hedge: 0x2a5f7a, light: 0x468aa8 },
  { grass: 0x8a7ab0, stripe: 0x8272a8, hedge: 0x43306b, light: 0x6a5296 },
  { grass: 0x9fb8c8, stripe: 0x96b0c1, hedge: 0x46647a, light: 0x6d8ea6 },
] as const;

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

export const PRIZE_WORDS: Readonly<Record<Prize, string>> = { pumpkins: 'Another pumpkin!', reach: 'A bigger pop!', speed: 'Quicker boots!' };

export class PumpkinsScene extends Phaser.Scene {
  private garden!: Pen;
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
    super('pumpkins');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.garden = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 300);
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
    const state = this.hooks.state();
    switch (event.type) {
      case 'pop':
        this.effects.burst(xOf(event.column), yOf(event.row), 16, PULP, 260);
        if (!this.calm) {
          this.cameras.main.shake(110, 0.005);
        }
        break;
      case 'crate':
        this.effects.burst(xOf(event.column), yOf(event.row), 7, [0xb07a3e, 0xd9a566], 150);
        break;
      case 'pest':
        this.effects.burst(xOf(event.column), yOf(event.row), 10, [0xffffff, 0xffe08a], 180);
        this.effects.popUp(xOf(event.column), yOf(event.row) - 16, `+${event.points}`);
        if (state.pests.length === 0) {
          this.effects.shout('Now for the gate!');
        }
        break;
      case 'gate':
        this.effects.popUp(xOf(state.gate.column), yOf(state.gate.row) - 16, 'The gate!');
        break;
      case 'prize':
        this.effects.popUp(xOf(state.x), yOf(state.y) - 20, PRIZE_WORDS[event.prize]);
        break;
      case 'hurt':
        this.effects.burst(xOf(state.x), yOf(state.y), 14, [0xffffff, 0xd94a4a], 200);
        this.effects.shout('Ouch!');
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.burst(xOf(state.gate.column), yOf(state.gate.row), 14, CONFETTI, 200);
        break;
    }
  }

  private look() {
    return LOOKS[this.hooks.state().level % LOOKS.length];
  }

  /** The grass and hedges, drawn again only when the garden changes. */
  private drawGarden(state: State): void {
    const g = this.garden;
    const look = this.look();
    g.clear();
    g.fillStyle(INK).fillRect(0, 0, WORLD.width, WORLD.height);
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        const x = LEFT + column * SQUARE;
        const y = TOP + row * SQUARE;
        g.fillStyle((row + column) % 2 === 0 ? look.grass : look.stripe).fillRect(x, y, SQUARE, SQUARE);
        if ((row * 7 + column * 5) % 6 === 0) {
          g.lineStyle(1.5, look.light, 0.6).lineBetween(x + 12, y + 24, x + 10, y + 18).lineBetween(x + 14, y + 24, x + 15, y + 17);
        }
      }
    }
    for (let row = 0; row < ROWS; row++) {
      for (let column = 0; column < COLUMNS; column++) {
        if (state.squares[row][column] !== '#') {
          continue;
        }
        const x = LEFT + column * SQUARE;
        const y = TOP + row * SQUARE;
        const edge = row === 0 || column === 0 || row === ROWS - 1 || column === COLUMNS - 1;
        if (edge) {
          // The brick wall round the outside.
          g.fillStyle(0x8f5b46).fillRect(x, y, SQUARE, SQUARE);
          g.fillStyle(0xb57a60);
          for (let line = 0; line < 3; line++) {
            const shift = line % 2 === 0 ? 0 : 9;
            g.fillRect(x + 1, y + line * 12 + 1, 16 - shift, 9).fillRect(x + 19 - shift, y + line * 12 + 1, 16, 9);
          }
        } else {
          g.fillStyle(0x000000, 0.22).fillRoundedRect(x + 2, y + 6, SQUARE - 3, SQUARE - 4, 9);
          g.fillStyle(look.hedge).fillRoundedRect(x + 1, y + 1, SQUARE - 2, SQUARE - 2, 9);
          g.fillStyle(look.light).fillRoundedRect(x + 3, y + 1, SQUARE - 6, SQUARE - 11, 8);
          g.fillStyle(look.hedge, 0.6).fillCircle(x + 11, y + 10, 3).fillCircle(x + 23, y + 8, 3).fillCircle(x + 18, y + 18, 3);
        }
      }
    }
    this.drawn = state.level;
  }

  private draw(): void {
    const state = this.hooks.state();
    if (this.drawn !== state.level) {
      this.drawGarden(state);
    }
    const g = this.art;
    g.clear();
    if (gateFound(state)) {
      this.drawGate(g, state);
    }
    for (const { column, row, prize } of state.prizes) {
      this.drawPrize(g, xOf(column), yOf(row), prize);
    }
    state.squares.forEach((line, row) =>
      line.forEach((square, column) => {
        if (square === '+') {
          this.drawCrate(g, LEFT + column * SQUARE, TOP + row * SQUARE);
        }
      }),
    );
    for (const pumpkin of state.pumpkins) {
      const quick = 1 + (FUSE - pumpkin.fuse) * 1.6;
      const size = 12.5 + Math.sin(this.clock * 7 * quick) * 1.6;
      this.drawPumpkin(g, xOf(pumpkin.column), yOf(pumpkin.row), size, true);
    }
    for (const pest of state.pests) {
      this.drawPest(g, pest);
    }
    this.drawYou(g, state);
    for (const pulp of state.pulp) {
      const life = pulp.left / PULP_SECONDS;
      const x = xOf(pulp.column);
      const y = yOf(pulp.row);
      g.fillStyle(0xf28c28, 0.35 + life * 0.6).fillCircle(x, y, 13 + life * 7);
      g.fillStyle(0xffd15c, life).fillCircle(x, y, 8 + life * 6);
      g.fillStyle(0xfff6d0, life).fillCircle(x, y, 9 * life);
      g.fillStyle(0xfff0c4, life).fillEllipse(x - 11, y + 7, 4, 7).fillEllipse(x + 10, y - 8, 4, 7);
    }
    this.drawKit(g, state);
    this.effects.draw(g);
  }

  private drawGate(g: Pen, state: State): void {
    const x = xOf(state.gate.column);
    const y = yOf(state.gate.row);
    const open = state.pests.length === 0;
    if (open) {
      g.fillStyle(0xfff0a8, 0.35 + Math.sin(this.clock * 6) * 0.2).fillCircle(x, y, 21);
    }
    g.fillStyle(0x6b4a2a).fillRect(x - 15, y - 15, 4, 30).fillRect(x + 11, y - 15, 4, 30);
    g.lineStyle(3, 0xf6efe2);
    const reach = open ? 6 : 22;
    for (const dy of [-9, 0, 9]) {
      g.lineBetween(x - 11, y + dy, x - 11 + reach, y + dy);
    }
    g.lineBetween(x - 11, y + 9, x - 11 + reach, y - 9);
  }

  private drawPrize(g: Pen, x: number, y: number, prize: Prize): void {
    const bob = Math.sin(this.clock * 4 + x) * 1.5;
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 13, 22, 6);
    g.fillStyle(0xf6efe2).fillCircle(x, y + bob, 14);
    if (prize === 'pumpkins') {
      this.drawPumpkin(g, x, y + bob + 1, 8, false);
    } else if (prize === 'reach') {
      g.lineStyle(4, 0xd9661a).lineBetween(x - 9, y + bob, x + 9, y + bob).lineBetween(x, y - 9 + bob, x, y + 9 + bob);
      g.fillStyle(0xffc04a).fillCircle(x, y + bob, 4);
    } else {
      g.fillStyle(0x3f8f7a).fillRoundedRect(x - 5, y - 9 + bob, 7, 14, 2).fillRoundedRect(x - 5, y + bob, 14, 7, 3);
      g.fillStyle(INK).fillRect(x - 5, y + 6 + bob, 14, 2);
    }
  }

  private drawCrate(g: Pen, x: number, y: number): void {
    g.fillStyle(0x000000, 0.2).fillRect(x + 3, y + 6, SQUARE - 4, SQUARE - 6);
    g.fillStyle(0x8a5a2b).fillRoundedRect(x + 2, y + 2, SQUARE - 4, SQUARE - 4, 3);
    g.fillStyle(0xc98f4f);
    for (let i = 0; i < 3; i++) {
      g.fillRect(x + 5, y + 5 + i * 9, SQUARE - 10, 7);
    }
    g.fillStyle(0xa87038).fillRect(x + 4, y + 3, 5, SQUARE - 6).fillRect(x + SQUARE - 9, y + 3, 5, SQUARE - 6);
  }

  private drawPumpkin(g: Pen, x: number, y: number, size: number, lit: boolean): void {
    g.fillStyle(0x000000, lit ? 0.2 : 0).fillEllipse(x, y + size, size * 2, size * 0.5);
    g.fillStyle(0xd9661a).fillEllipse(x - size * 0.55, y, size * 1.1, size * 1.7).fillEllipse(x + size * 0.55, y, size * 1.1, size * 1.7);
    g.fillStyle(ORANGE).fillEllipse(x, y, size * 1.2, size * 1.8);
    g.fillStyle(0xffc04a, 0.7).fillEllipse(x - size * 0.2, y - size * 0.3, size * 0.3, size * 0.7);
    g.lineStyle(size * 0.28, 0x3f6b2f).lineBetween(x, y - size * 0.8, x + size * 0.3, y - size * 1.25);
    if (lit) {
      const spark = 2.5 + Math.sin(this.clock * 40) * 1.2;
      g.fillStyle(0xffe066).fillCircle(x + size * 0.35, y - size * 1.35, spark);
      g.fillStyle(0xffffff).fillCircle(x + size * 0.35, y - size * 1.35, spark * 0.5);
    }
  }

  private drawPest(g: Pen, pest: Pest): void {
    const [column, row] = placeOf(pest);
    const x = xOf(column);
    const y = yOf(row);
    const way: Way = pest.way ?? 'down';
    const face = way === 'left' ? -1 : 1;
    const beat = Math.sin(this.clock * 12 + pest.column);
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 12, 26, 7);
    if (pest.kind === 'snail') {
      g.fillStyle(0xe6d5a8).fillEllipse(x + face * 2, y + 9, 28, 8).fillEllipse(x + face * 13, y + 3, 8, 13);
      g.lineStyle(1.8, 0xe6d5a8).lineBetween(x + face * 13, y - 2, x + face * 10, y - 9).lineBetween(x + face * 14, y - 2, x + face * 17, y - 9);
      g.fillStyle(0xb5543f).fillCircle(x - face * 3, y, 11);
      g.lineStyle(2, 0x7d2f22).strokeCircle(x - face * 3, y, 6.5);
      g.fillStyle(0x7d2f22).fillCircle(x - face * 3, y, 2.5);
      g.fillStyle(INK).fillCircle(x + face * 10, y - 9, 1.8).fillCircle(x + face * 17, y - 9, 1.8);
      return;
    }
    if (pest.kind === 'rabbit') {
      const hop = Math.abs(beat) * 5;
      g.fillStyle(0xb8a48a).fillEllipse(x - face * 3, y + 4 - hop, 23, 17).fillCircle(x + face * 8, y - 3 - hop, 8);
      g.fillEllipse(x + face * 4, y - 14 - hop, 5, 15).fillEllipse(x + face * 9, y - 14 - hop, 5, 15);
      g.fillStyle(0xf0c0c0).fillEllipse(x + face * 9, y - 14 - hop, 2, 10);
      g.fillStyle(0xffffff).fillCircle(x - face * 14, y + 3 - hop, 4.5);
      g.fillStyle(INK).fillCircle(x + face * 10, y - 4 - hop, 1.9);
      return;
    }
    if (pest.kind === 'mole') {
      g.fillStyle(0x6d4a2c).fillEllipse(x, y + 10, 32, 12);
      g.fillStyle(0x4a4258).fillCircle(x, y, 11).fillEllipse(x, y + 5, 21, 12);
      g.fillStyle(0xf0a0a8).fillCircle(x + face * 3, y + 1, 4);
      g.fillStyle(0xf6d0c8).fillEllipse(x - 11, y + 8 + beat, 9, 6).fillEllipse(x + 11, y + 8 - beat, 9, 6);
      g.lineStyle(1.5, INK).lineBetween(x - 6, y - 3, x - 3, y - 4).lineBetween(x + 4, y - 4, x + 7, y - 3);
      return;
    }
    g.fillStyle(0x23202f).fillEllipse(x, y + 1, 21, 18);
    g.fillTriangle(x - 5, y - 3, x - 19, y - 6 - beat * 6, x - 7, y + 7).fillTriangle(x + 5, y - 3, x + 19, y - 6 - beat * 6, x + 7, y + 7);
    g.fillCircle(x + face * 4, y - 9, 8);
    g.fillStyle(0xf2b134).fillTriangle(x + face * 10, y - 12, x + face * 10, y - 6, x + face * 18, y - 8);
    g.fillStyle(0xffffff).fillCircle(x + face * 6, y - 10, 2.8);
    g.fillStyle(0xd92f2f).fillCircle(x + face * 6.5, y - 10, 1.5);
  }

  /** The gardener, in a straw hat. */
  private drawYou(g: Pen, state: State): void {
    if (state.phase === 'over') {
      return;
    }
    if (state.safe > 0 && Math.sin(this.clock * 26) > 0.3) {
      return;
    }
    const x = xOf(state.x);
    const y = yOf(state.y);
    const [dx, dy] = MOVES[state.facing];
    const stride = state.going ? Math.sin(this.clock * 16) * 3 : 0;
    g.fillStyle(0x000000, 0.22).fillEllipse(x, y + 13, 24, 7);
    if (state.phase === 'hurt') {
      // Sat down with a bump, seeing stars.
      g.fillStyle(0x3f6fb5).fillEllipse(x, y + 6, 24, 14);
      g.fillStyle(0xf2c9a0).fillCircle(x, y - 4, 8);
      for (let i = 0; i < 3; i++) {
        const turn = this.clock * 6 + (i * Math.PI * 2) / 3;
        g.fillStyle(0xffe066).fillCircle(x + Math.cos(turn) * 14, y - 13 + Math.sin(turn) * 4, 2.5);
      }
      return;
    }
    g.fillStyle(0x4a3222).fillEllipse(x - 5, y + 11 + stride * 0.6, 8, 6).fillEllipse(x + 5, y + 11 - stride * 0.6, 8, 6);
    g.fillStyle(0xd94a4a).fillRoundedRect(x - 10, y - 4, 20, 13, 5);
    g.fillStyle(0x3f6fb5).fillRoundedRect(x - 7, y, 14, 11, 3);
    g.fillStyle(0xf2c9a0).fillCircle(x - 11, y + 3 + stride * 0.5, 3.2).fillCircle(x + 11, y + 3 - stride * 0.5, 3.2);
    g.fillCircle(x, y - 7, 8);
    if (dy >= 0) {
      g.fillStyle(INK).fillCircle(x - 3 + dx * 3, y - 6, 1.4).fillCircle(x + 3 + dx * 3, y - 6, 1.4);
    }
    g.fillStyle(0xe0b04c).fillEllipse(x, y - 11, 25, 8);
    g.fillStyle(0xf2cc70).fillEllipse(x, y - 14, 14, 9);
    g.fillStyle(0xb5543f).fillRect(x - 7, y - 13, 14, 2.5);
  }

  /** What you are carrying, on the strip under the garden. */
  private drawKit(g: Pen, state: State): void {
    const y = TOP + ROWS * SQUARE + 17;
    for (let i = 0; i < state.has.pumpkins; i++) {
      const used = i >= state.has.pumpkins - state.pumpkins.length;
      if (used) {
        g.lineStyle(1.5, 0x8a87b0).strokeCircle(250 + i * 18, y, 7);
      } else {
        this.drawPumpkin(g, 250 + i * 18, y, 7, false);
      }
    }
    for (let i = 0; i < state.has.reach; i++) {
      g.fillStyle(0xffc04a).fillRect(325 + i * 8, y - 6, 5, 12);
    }
    for (let i = 0; i < state.has.speed; i++) {
      g.fillStyle(0x5fbf9f).fillTriangle(370 + i * 9, y - 6, 370 + i * 9, y + 6, 377 + i * 9, y);
    }
  }
}
