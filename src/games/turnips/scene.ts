// Draws Turnip for the Books with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { Effects } from '../../shared/effects';
import type { Farmer, GameEvent, Lob, Side, State, Vegetable } from './core';
import { hintPath, STEP, step, TRAY, VEGETABLES, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const INK = 0x17162b;
const CREAM = 0xf6efe2;
const SOIL = [0x8a5a34, 0x9b6a3f, 0x6f4526] as const;
const SHIRTS = [0x3f7fd6, 0xd9483b] as const;

/** The two wooden signs to choose from before the first lob. */
export const SIGNS = [
  { x: 200, y: 180, width: 230, height: 50, words: 'Against the computer' },
  { x: 200, y: 244, width: 230, height: 50, words: 'Two players' },
] as const;

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;
type Words = Phaser.GameObjects.Text;

export class TurnipsScene extends Phaser.Scene {
  private art!: Pen;
  private effects!: Effects;
  private signWords: Words[] = [];
  private stockWords: Words[] = [];
  private turnWords!: Words;
  private windWords!: Words;
  private clock = 0;
  private owed = 0;
  private readonly clouds = [
    { x: 60, y: 118, size: 1 },
    { x: 210, y: 168, size: 0.75 },
    { x: 330, y: 135, size: 1.15 },
  ];
  /** Seconds since each farmer threw, for the swing of the catapult. */
  private readonly sinceLob = [9, 9];
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('turnips');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.art = this.add.graphics();
    this.signWords = SIGNS.map((sign) => this.write(sign.x, sign.y, 19, sign.words));
    this.stockWords = VEGETABLES.map((_, i) => this.write(i * TRAY.each + 76, TRAY.top + 34, 18, ''));
    this.turnWords = this.write(WORLD.width / 2, 104, 17, '');
    this.windWords = this.write(WORLD.width / 2, 76, 14, '');
    this.effects = new Effects(this, this.pixels, WORLD.width, 260);
  }

  private write(x: number, y: number, size: number, words: string): Words {
    const style = { fontFamily: 'Trebuchet MS, Avenir Next, sans-serif', fontStyle: 'bold', fontSize: size, color: '#fff3df', stroke: '#17162b', strokeThickness: 4 };
    return this.add.text(x, y, words, style).setResolution(this.pixels).setOrigin(0.5);
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      this.owed += seconds;
      this.sinceLob[0] += seconds;
      this.sinceLob[1] += seconds;
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), Math.random)) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      this.effects.move(seconds);
      this.blowClouds(seconds);
    }
    this.draw();
  }

  private blowClouds(seconds: number): void {
    const { wind } = this.hooks.state();
    for (const cloud of this.clouds) {
      cloud.x += wind * cloud.size * seconds;
      if (cloud.x > WORLD.width + 60) {
        cloud.x = -60;
      } else if (cloud.x < -60) {
        cloud.x = WORLD.width + 60;
      }
    }
  }

  /** The player's own lob comes from game.ts rather than from a step. */
  react(event: GameEvent): void {
    const state = this.hooks.state();
    switch (event.type) {
      case 'lob':
        this.sinceLob[event.side] = 0;
        break;
      case 'burst':
        this.effects.burst(event.x, event.y, 8, [0x7ed957, 0x4c9a42], 120);
        break;
      case 'dig':
        this.effects.burst(event.x, event.y, 10, SOIL, 150);
        break;
      case 'bang':
        this.effects.burst(event.x, event.y, Math.round(event.size * 0.7), [...SOIL, 0xffd35c, 0xffffff], 130 + event.size * 4);
        if (!this.calm && event.size > 20) {
          this.cameras.main.shake(180, event.size / 6000);
        }
        break;
      case 'hurt': {
        const farmer = state.farmers[event.side];
        this.effects.popUp(farmer.x, farmer.y - 62, `-${event.amount}`);
        break;
      }
      case 'won':
        this.effects.confetti();
        this.effects.shout('Jolly good shot!');
        break;
    }
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    this.drawSky(g);
    this.drawBarn(g, state, 0);
    this.drawBarn(g, state, 1);
    this.drawHill(g, state);
    state.farmers.forEach((farmer, side) => this.drawFarmer(g, state, farmer, side as Side));
    if (state.phase === 'aim') {
      this.drawHint(g, state);
    }
    for (const each of state.lobs) {
      this.drawLob(g, each);
    }
    this.drawWind(g, state);
    this.drawTray(g, state);
    this.drawSigns(g, state);
    this.effects.draw(g);
  }

  private drawSky(g: Pen): void {
    g.fillGradientStyle(0x7cc4ec, 0x7cc4ec, 0xffe9bd, 0xffe9bd, 1).fillRect(0, 56, WORLD.width, 540);
    g.fillStyle(0xfff3b0, 0.5).fillCircle(338, 112, 34);
    g.fillStyle(0xffe066).fillCircle(338, 112, 24);
    for (const { x, y, size } of this.clouds) {
      g.fillStyle(0xffffff, 0.85);
      g.fillEllipse(x, y, 74 * size, 22 * size).fillCircle(x - 14 * size, y - 8 * size, 13 * size).fillCircle(x + 8 * size, y - 12 * size, 17 * size);
    }
    // Far hills.
    g.fillStyle(0x9ccf9a).fillEllipse(70, 600, 360, 250).fillEllipse(340, 610, 340, 220);
  }

  /** The ground, a strip at a time: it changes shape whenever something lands. */
  private drawHill(g: Pen, state: State): void {
    const width = 2;
    for (let x = 0; x < WORLD.width; x += width) {
      const top = state.ground[x];
      g.fillStyle(SOIL[0]).fillRect(x, top, width, TRAY.top - top);
      g.fillStyle(SOIL[2]).fillRect(x, Math.max(top, 590 + Math.sin(x * 0.03) * 9), width, 80);
      g.fillStyle(0x4c9a42).fillRect(x, top, width, 11);
      g.fillStyle(0x7ed957).fillRect(x, top, width, 5);
    }
    for (let i = 0; i < 34; i++) {
      const x = (i * 61) % WORLD.width;
      const y = 420 + ((i * 47) % 210);
      if (y > state.ground[x] + 18) {
        g.fillStyle(SOIL[1]).fillEllipse(x, y, 9 + (i % 3) * 3, 6);
      }
    }
  }

  private drawBarn(g: Pen, state: State, side: Side): void {
    const x = side === 0 ? 12 : WORLD.width - 12;
    const y = state.ground[x] + 6;
    const colour = side === 0 ? 0x5a86b8 : 0xb8483b;
    g.fillStyle(colour).fillRect(x - 24, y - 48, 48, 48);
    g.fillStyle(0x5b3a2a).fillTriangle(x - 30, y - 46, x + 30, y - 46, x, y - 76);
    g.fillStyle(CREAM).fillRect(x - 11, y - 28, 22, 28);
    g.lineStyle(2.5, colour).lineBetween(x - 11, y - 28, x + 11, y).lineBetween(x + 11, y - 28, x - 11, y);
  }

  private drawFarmer(g: Pen, state: State, farmer: Farmer, side: Side): void {
    const { x, y } = farmer;
    const way = side === 0 ? 1 : -1;
    const beaten = farmer.health <= 0;
    // The catapult: its arm lies back along the aim, further for more power, and flies up when it throws.
    const swing = Math.max(0, 1 - this.sinceLob[side] * 2.5);
    const back = 16 + farmer.power * 12;
    let cupX = x - way * Math.cos(farmer.angle) * back;
    let cupY = y - 22 + Math.sin(farmer.angle) * back * 0.5;
    if (swing > 0) {
      cupX = x + way * 12;
      cupY = y - 44;
    }
    g.fillStyle(0x000000, 0.18).fillEllipse(x, y + 1, 40, 7);
    g.lineStyle(5, 0x7a5230).lineBetween(x - 13, y, x, y - 22).lineBetween(x + 13, y, x, y - 22);
    g.lineStyle(5, 0xb98a5a).lineBetween(x, y - 22, cupX, cupY);
    g.fillStyle(0x7a5230).fillCircle(cupX, cupY, 6.5);
    const loaded = state.turn === side && (state.phase === 'aim' || state.phase === 'think');
    if (loaded) {
      this.drawVegetable(g, farmer.picked, cupX, cupY - 6, 0.75, 0);
    }
    // The farmer, standing in front.
    const hop = state.winner === side ? Math.abs(Math.sin(this.clock * 9)) * 9 : 0;
    const feet = y - hop;
    g.fillStyle(0x3a4a7a).fillRect(x - 7, feet - 10, 6, 10).fillRect(x + 1, feet - 10, 6, 10);
    g.fillStyle(SHIRTS[side]).fillRoundedRect(x - 9, feet - 25, 18, 17, 5);
    g.fillStyle(0xf2c9a0).fillCircle(x, feet - 31, 8);
    g.fillStyle(0xe0b04c).fillEllipse(x, feet - 36, 26, 6).fillRoundedRect(x - 7, feet - 45, 14, 9, 3);
    g.fillStyle(INK);
    if (beaten) {
      g.lineStyle(1.6, INK).lineBetween(x - 5, feet - 33, x - 1, feet - 29).lineBetween(x - 1, feet - 33, x - 5, feet - 29);
      g.lineBetween(x + 1, feet - 33, x + 5, feet - 29).lineBetween(x + 5, feet - 33, x + 1, feet - 29);
    } else {
      g.fillCircle(x + way * 2 - 2.5, feet - 31, 1.3).fillCircle(x + way * 2 + 2.5, feet - 31, 1.3);
    }
    // Health.
    const width = 52;
    const left = Math.min(WORLD.width - width - 4, Math.max(4, x - width / 2));
    g.fillStyle(INK, 0.85).fillRoundedRect(left - 2, y - 64, width + 4, 11, 5);
    if (farmer.health > 4) {
      g.fillStyle(farmer.health > 35 ? 0x7ed957 : 0xff6b4a).fillRoundedRect(left, y - 62, (width * farmer.health) / 100, 7, 3);
    }
    if (loaded) {
      const bob = Math.sin(this.clock * 6) * 3;
      g.fillStyle(0xffd35c).fillTriangle(x - 8, y - 82 + bob, x + 8, y - 82 + bob, x, y - 71 + bob);
    }
  }

  private drawHint(g: Pen, state: State): void {
    hintPath(state, 9).forEach((dot, i) => {
      g.fillStyle(INK, 0.35).fillCircle(dot.x, dot.y + 1, 4.4 - i * 0.28);
      g.fillStyle(0xffffff, 1 - i * 0.08).fillCircle(dot.x, dot.y, 3.8 - i * 0.28);
    });
  }

  private drawLob(g: Pen, each: Lob): void {
    if (each.dug >= 0) {
      g.fillStyle(SOIL[1]).fillCircle(each.x, each.y, 7);
      return;
    }
    if (each.y < 62) {
      // Off the top: an arrow shows where it has got to.
      const x = Math.min(WORLD.width - 10, Math.max(10, each.x));
      g.fillStyle(0xffd35c).fillTriangle(x - 9, 74, x + 9, 74, x, 61);
      return;
    }
    if (each.burst) {
      g.fillStyle(0x4c9a42).fillCircle(each.x, each.y, 5);
      g.fillStyle(0x9bef6a).fillCircle(each.x - 1, each.y - 1, 3.4);
      return;
    }
    this.drawVegetable(g, each.kind, each.x, each.y, 1, each.age * 7);
  }

  private drawVegetable(g: Pen, kind: Vegetable, x: number, y: number, size: number, turn: number): void {
    const at = (across: number, down: number) => ({
      x: x + (across * Math.cos(turn) - down * Math.sin(turn)) * size,
      y: y + (across * Math.sin(turn) + down * Math.cos(turn)) * size,
    });
    const blob = (across: number, down: number, radius: number, colour: number) => {
      const place = at(across, down);
      g.fillStyle(colour).fillCircle(place.x, place.y, radius * size);
    };
    const wedge = (points: readonly (readonly [number, number])[], colour: number) => {
      const [a, b, c] = points.map(([across, down]) => at(across, down));
      g.fillStyle(colour).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    };
    if (kind === 'turnip') {
      wedge([[-4, -5], [-8, -17], [0, -7]], 0x4c9a42);
      wedge([[4, -5], [8, -17], [0, -7]], 0x7ed957);
      wedge([[-5, 5], [5, 5], [0, 15]], 0xfbf3df);
      blob(0, 0, 9, 0xfbf3df);
      blob(0, -3, 7.5, 0xb85aa8);
    } else if (kind === 'carrot') {
      wedge([[-3, -9], [-7, -18], [1, -10]], 0x4c9a42);
      wedge([[3, -9], [7, -18], [-1, -10]], 0x7ed957);
      wedge([[-6, -8], [6, -8], [0, 15]], 0xf28a2e);
      blob(0, -7, 6, 0xf28a2e);
    } else if (kind === 'peas') {
      blob(-9, 0, 5, 0x4c9a42);
      blob(9, 0, 5, 0x4c9a42);
      blob(-4, 1, 7, 0x4c9a42);
      blob(4, 1, 7, 0x4c9a42);
      blob(-7, 0, 3.6, 0x9bef6a);
      blob(0, 0, 4, 0x9bef6a);
      blob(7, 0, 3.6, 0x9bef6a);
    } else {
      wedge([[-3, -8], [3, -8], [3, -17]], 0x4c9a42);
      blob(-6, 0, 9, 0xe0701c);
      blob(6, 0, 9, 0xe0701c);
      blob(0, 0, 10, 0xf6902f);
    }
  }

  private drawWind(g: Pen, state: State): void {
    const strength = Math.round(Math.abs(state.wind) / 5);
    const way = state.wind < 0 ? -1 : 1;
    const middle = WORLD.width / 2;
    g.fillStyle(INK, 0.55).fillRoundedRect(middle - 62, 63, 124, 26, 13);
    this.windWords.setText(strength === 0 ? 'No wind' : `Wind ${strength}`);
    if (strength > 0) {
      const from = middle + way * 38;
      const to = from + way * (6 + strength);
      g.lineStyle(4, 0xffd35c).lineBetween(from, 76, to, 76);
      g.fillStyle(0xffd35c).fillTriangle(to, 70, to, 82, to + way * 8, 76);
    }
  }

  private drawTray(g: Pen, state: State): void {
    g.fillStyle(0x5b3a2a).fillRect(0, TRAY.top - 4, WORLD.width, WORLD.height - TRAY.top + 4);
    g.fillStyle(0x7a5230).fillRect(0, TRAY.top - 4, WORLD.width, 4);
    let shown: Side = state.turn;
    if (!state.twoPlayers) {
      shown = 0;
    }
    const farmer = state.farmers[shown];
    const open = state.phase === 'aim';
    VEGETABLES.forEach((kind, i) => {
      const left = i * TRAY.each + 4;
      const stock = farmer.stock[kind];
      const picked = farmer.picked === kind;
      g.fillStyle(picked ? 0xe9c48b : 0x9b6a3f, open ? 1 : 0.6).fillRoundedRect(left, TRAY.top + 4, TRAY.each - 8, TRAY.height - 8, 9);
      if (picked) {
        g.lineStyle(3, 0xffd35c).strokeRoundedRect(left, TRAY.top + 4, TRAY.each - 8, TRAY.height - 8, 9);
      }
      this.drawVegetable(g, kind, left + 32, TRAY.top + 35, 1.3, 0);
      if (stock <= 0) {
        g.fillStyle(0x5b3a2a, 0.75).fillRoundedRect(left, TRAY.top + 4, TRAY.each - 8, TRAY.height - 8, 9);
      }
      let words = `×${stock}`;
      if (stock === Infinity) {
        words = 'lots';
      }
      this.stockWords[i].setText(words);
    });
    this.turnWords.setText('');
    if (state.twoPlayers && open) {
      this.turnWords.setText(state.turn === 0 ? 'Blue farm to lob' : 'Red farm to lob');
    }
  }

  private drawSigns(g: Pen, state: State): void {
    const showing = state.phase === 'ready';
    SIGNS.forEach((sign, i) => {
      this.signWords[i].setVisible(showing);
      if (!showing) {
        return;
      }
      const left = sign.x - sign.width / 2;
      const top = sign.y - sign.height / 2;
      g.fillStyle(0x5b3a2a).fillRoundedRect(left - 3, top - 2, sign.width + 6, sign.height + 8, 10);
      g.fillStyle(0xb98a5a).fillRoundedRect(left, top, sign.width, sign.height, 8);
      g.lineStyle(1.5, 0x9b6a3f).lineBetween(left + 10, top + 14, left + sign.width - 14, top + 13).lineBetween(left + 14, top + 38, left + sign.width - 8, top + 39);
    });
  }
}
