// Draws Mind the Mushrooms with Phaser and runs its clock. The rules are in core.ts; the buttons and words in game.ts.

import Phaser from 'phaser';
import { Effects } from '../../shared/effects';
import type { GameEvent, Line, Mushroom, State, Visitor, VisitorKind } from './core';
import { antAt, CELL, cellX, cellY, CLEARING, STEP, step, TOUGHNESS, WORLD } from './core';

/** The longest gap between frames that is played out in full; after a longer one the game just carries on. */
const MAX_FRAME = 0.05;
const INK = 0x2a1a24;
/** The caps change from wave to wave. */
const CAPS = [0xd9483b, 0xe08a2e, 0xb5651d, 0xc05a9a, 0x4f7fd0] as const;
const BODIES = [0x5a2a1e, 0x3a2030, 0x7a2f1c] as const;
const LEAVES = [0xf2a541, 0xd9793b, 0x8fb84a] as const;

const VISITOR_WORDS: Readonly<Record<VisitorKind, string>> = { wasp: 'Buzz off!', toad: 'Hop it!', puffball: 'Poof!' };

export interface SceneHooks {
  state(): State;
  running(): boolean;
  /** Called every frame before the game moves on. */
  beforeFrame(seconds: number): void;
  onEvent(event: GameEvent): void;
}

type Pen = Phaser.GameObjects.Graphics;

export class MushroomsScene extends Phaser.Scene {
  private wood!: Pen;
  private art!: Pen;
  private effects!: Effects;
  private clock = 0;
  private owed = 0;
  /** Which way the squirrel faces, and how lately it threw. */
  private lean = 0;
  private sinceThrow = 9;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly hooks: SceneHooks,
    private readonly pixels: number,
  ) {
    super('mushrooms');
  }

  create(): void {
    this.cameras.main.setOrigin(0, 0).setZoom(this.pixels);
    this.wood = this.add.graphics();
    this.art = this.add.graphics();
    this.effects = new Effects(this, this.pixels, WORLD.width, 330);
    this.drawWood();
  }

  override update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, MAX_FRAME);
    if (this.hooks.running()) {
      this.hooks.beforeFrame(seconds);
      this.clock += seconds;
      this.sinceThrow += seconds;
      this.owed += seconds;
      const beforeX = this.hooks.state().x;
      while (this.owed >= STEP) {
        this.owed -= STEP;
        for (const event of step(this.hooks.state(), Math.random)) {
          this.react(event);
          this.hooks.onEvent(event);
        }
      }
      const moved = Math.max(-1, Math.min(1, (this.hooks.state().x - beforeX) / 4));
      this.lean += (moved - this.lean) * Math.min(1, seconds * 12);
      this.effects.move(seconds);
    }
    this.draw();
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'throw':
        this.sinceThrow = 0;
        break;
      case 'ant':
        this.effects.burst(event.x, event.y, 7, [...BODIES, 0xf6e7cf], 170);
        if (event.leader) {
          this.effects.popUp(event.x, event.y - 10, `+${event.points}`);
        }
        break;
      case 'chip':
        this.effects.burst(event.x, event.y, 2, [0xffffff, 0xf6e7cf], 90);
        break;
      case 'picked':
        this.effects.burst(event.x, event.y, 6, [0xffffff, CAPS[this.hooks.state().wave % CAPS.length]], 140);
        break;
      case 'seen-off':
        this.effects.burst(event.x, event.y, 16, LEAVES, 220);
        this.effects.popUp(event.x, event.y - 14, `+${event.points}`);
        this.effects.shout(VISITOR_WORDS[event.kind]);
        break;
      case 'life':
        this.effects.shout('Extra life!');
        break;
      case 'hit':
        this.effects.burst(this.hooks.state().x, this.hooks.state().y, 22, [0xc8743a, 0xf6e7cf, ...LEAVES], 250);
        if (!this.calm) {
          this.cameras.main.shake(200, 0.009);
        }
        break;
      case 'cleared':
        this.effects.confetti();
        this.effects.shout('Picnic saved!');
        break;
    }
  }

  /** A sunny wood, seen from above, with a picnic blanket in the clearing. Drawn once. */
  private drawWood(): void {
    const g = this.wood;
    const edge = cellY(CLEARING) - CELL / 2;
    g.fillGradientStyle(0xa9cf6a, 0xb8d978, 0x9cc65f, 0xaed06c, 1).fillRect(0, 56, WORLD.width, WORLD.height - 56);
    // Pools of sunlight.
    for (let i = 0; i < 16; i++) {
      g.fillStyle(0xf4f3a0, 0.22).fillEllipse((i * 131) % WORLD.width, 90 + ((i * 97) % 470), 70 + (i % 4) * 22, 44 + (i % 3) * 14);
    }
    for (let i = 0; i < 70; i++) {
      const x = (i * 83.7) % WORLD.width;
      const y = 66 + ((i * 59.3) % 490);
      if (i % 5 === 0) {
        g.fillStyle(LEAVES[i % LEAVES.length], 0.75).fillEllipse(x, y, 9, 5);
      } else if (i % 7 === 0) {
        g.fillStyle(0xffffff, 0.9).fillCircle(x - 2, y, 1.8).fillCircle(x + 2, y, 1.8).fillCircle(x, y - 2, 1.8).fillCircle(x, y + 2, 1.8);
        g.fillStyle(0xffd35c).fillCircle(x, y, 1.4);
      } else {
        g.lineStyle(1.5, 0x7fae4a, 0.8).lineBetween(x, y, x - 3, y - 6).lineBetween(x, y, x + 3, y - 6);
      }
    }
    // The blanket.
    g.fillStyle(0xf7f1e2).fillRect(0, edge, WORLD.width, WORLD.height - edge);
    for (let x = 0; x < WORLD.width; x += 40) {
      g.fillStyle(0xe8737a, 0.3).fillRect(x, edge, 20, WORLD.height - edge);
    }
    for (let y = edge; y < WORLD.height; y += 40) {
      g.fillStyle(0xe8737a, 0.3).fillRect(0, y, WORLD.width, 20);
    }
    for (let x = 4; x < WORLD.width; x += 9) {
      g.lineStyle(2, 0xf7f1e2).lineBetween(x, edge, x, edge - 6);
    }
    // What they are after, along the bottom.
    g.fillStyle(0xffffff).fillEllipse(48, 708, 46, 18).fillEllipse(352, 708, 46, 18);
    g.fillStyle(0xe9c48b).fillTriangle(34, 706, 62, 706, 48, 692);
    g.fillStyle(0xff9ec4).fillRect(38, 701, 20, 3);
    g.fillStyle(0xe8323c).fillCircle(344, 702, 6).fillCircle(356, 702, 6).fillCircle(350, 695, 6);
    g.lineStyle(1.5, 0x4c9a42).lineBetween(344, 696, 348, 686).lineBetween(356, 696, 348, 686);
  }

  private draw(): void {
    const state = this.hooks.state();
    const g = this.art;
    g.clear();
    const cap = CAPS[state.wave % CAPS.length];
    for (const mushroom of state.mushrooms.values()) {
      this.drawMushroom(g, mushroom, cap);
    }
    for (const line of state.lines) {
      this.drawLine(g, state, line);
    }
    for (const visitor of state.visitors) {
      this.drawVisitor(g, visitor);
    }
    for (const shot of state.shots) {
      g.fillStyle(0xb9793a).fillEllipse(shot.x, shot.y + 2, 7, 10);
      g.fillStyle(0x6d4422).fillEllipse(shot.x, shot.y - 3, 9, 5);
    }
    this.drawSquirrel(g, state);
    this.effects.draw(g);
  }

  private drawMushroom(g: Pen, mushroom: Mushroom, cap: number): void {
    const x = cellX(mushroom.column);
    const y = cellY(mushroom.row);
    const worn = mushroom.left / TOUGHNESS;
    const width = 9 + 9 * worn;
    let colour = cap;
    if (mushroom.toadstool) {
      colour = 0x6a3fa0;
    }
    g.fillStyle(0x000000, 0.14).fillEllipse(x + 1, y + 8, 15, 5);
    g.fillStyle(0xfbf3df).fillRoundedRect(x - 3, y - 1, 6, 9, 2);
    g.fillStyle(colour).fillEllipse(x, y - 2, width, 12 * worn + 2);
    g.fillStyle(0xfbf3df).fillRect(x - width / 2, y + 1, width, 2);
    g.fillStyle(mushroom.toadstool ? 0xc6f24e : 0xffffff);
    if (worn > 0.4) {
      g.fillCircle(x - 4, y - 3, 1.7).fillCircle(x + 3, y - 5, 1.7);
    }
    if (worn > 0.8) {
      g.fillCircle(x + 5, y - 1, 1.3);
    }
  }

  private drawLine(g: Pen, state: State, line: Line): void {
    for (let i = line.cells.length - 1; i >= 0; i--) {
      const { x, y } = antAt(state, line, i);
      if (x < -12 || x > WORLD.width + 12) {
        continue;
      }
      const from = line.before[i];
      const to = line.cells[i];
      let ux = Math.sign(to.column - from.column);
      const uy = Math.sign(to.row - from.row);
      if (ux === 0 && uy === 0) {
        ux = line.way;
      }
      this.drawAnt(g, x, y, ux, uy, i, state.wave, line.dizzy);
    }
  }

  private drawAnt(g: Pen, x: number, y: number, ux: number, uy: number, which: number, wave: number, dizzy: boolean): void {
    const colour = BODIES[wave % BODIES.length];
    const at = (along: number, across: number) => ({ x: x + ux * along - uy * across, y: y + uy * along + ux * across });
    const swing = Math.sin(this.clock * 26 + which * 1.8) * 2.5;
    g.lineStyle(1.6, colour);
    for (const along of [-3, 1, 5]) {
      for (const side of [-1, 1]) {
        const foot = at(along + swing * side * (along === 1 ? -1 : 1), side * 9);
        const hip = at(along, 0);
        g.lineBetween(hip.x, hip.y, foot.x, foot.y);
      }
    }
    const back = at(-6, 0);
    const chest = at(1, 0);
    const head = at(7, 0);
    g.fillStyle(colour).fillCircle(back.x, back.y, 5.6).fillCircle(chest.x, chest.y, 3.8).fillCircle(head.x, head.y, 4.6);
    if (which === 0) {
      // The leader wears a red neckerchief and has its eyes on lunch.
      g.fillStyle(0xe8323c).fillCircle(chest.x, chest.y, 4.4);
      const left = at(9, -2.5);
      const right = at(9, 2.5);
      g.fillStyle(dizzy ? 0xc6f24e : 0xffffff).fillCircle(left.x, left.y, 2.4).fillCircle(right.x, right.y, 2.4);
      g.fillStyle(INK).fillCircle(left.x, left.y, 1).fillCircle(right.x, right.y, 1);
      for (const side of [-1, 1]) {
        const tip = at(15, side * 5);
        g.lineStyle(1.4, colour).lineBetween(head.x, head.y, tip.x, tip.y);
      }
    } else if (which % 3 === 0) {
      // Some have already helped themselves.
      g.fillStyle(0xffe28a).fillTriangle(back.x - 5, back.y - 1, back.x + 6, back.y - 4, back.x + 3, back.y + 5);
    } else {
      g.fillStyle(0xffffff, 0.25).fillCircle(back.x - 1.5, back.y - 2, 1.8);
    }
  }

  private drawVisitor(g: Pen, visitor: Visitor): void {
    const { x, y } = visitor;
    const side = visitor.vx < 0 ? -1 : 1;
    if (visitor.kind === 'wasp') {
      const beat = Math.sin(this.clock * 60) * 4;
      g.fillStyle(0xffffff, 0.65).fillEllipse(x - 3, y - 10, 11, 14 + beat).fillEllipse(x + 5, y - 9, 10, 12 - beat);
      g.fillStyle(0xffc928).fillEllipse(x, y, 27, 15);
      g.fillStyle(INK).fillRect(x - 7, y - 7, 4, 14).fillRect(x + 1, y - 7, 4, 14).fillCircle(x + side * 12, y - 1, 5.5);
      g.fillTriangle(x - side * 12, y - 3, x - side * 12, y + 3, x - side * 20, y);
      g.fillStyle(0xffffff).fillCircle(x + side * 14, y - 3, 2);
    } else if (visitor.kind === 'toad') {
      const hop = Math.abs(Math.sin(this.clock * 7)) * 7;
      g.fillStyle(0x000000, 0.15).fillEllipse(x, y + 10, 26, 6);
      g.fillStyle(0x6f7f3a).fillEllipse(x, y + 2 - hop, 29, 19).fillEllipse(x - side * 9, y + 7 - hop * 0.5, 13, 8);
      g.fillStyle(0x8f9f4c).fillCircle(x + side * 9, y - 7 - hop, 5).fillCircle(x + side * 2, y - 8 - hop, 5);
      g.fillStyle(0xffd35c).fillCircle(x + side * 9, y - 8 - hop, 2.8).fillCircle(x + side * 2, y - 9 - hop, 2.8);
      g.fillStyle(INK).fillCircle(x + side * 9.5, y - 8 - hop, 1.3).fillCircle(x + side * 2.5, y - 9 - hop, 1.3);
      g.fillStyle(0x56632b).fillCircle(x - 6, y - hop, 2).fillCircle(x - 1, y + 4 - hop, 1.7);
    } else {
      g.fillStyle(0xffffff, 0.4).fillCircle(x, y - 14, 6).fillCircle(x + 3, y - 24, 4);
      g.fillStyle(visitor.hits > 1 ? 0xf7f1e2 : 0xd9c9a3).fillCircle(x, y, 12);
      g.fillStyle(0xc9b48a).fillCircle(x - 4, y - 3, 1.8).fillCircle(x + 3, y - 5, 1.8).fillCircle(x + 4, y + 3, 1.8).fillCircle(x - 3, y + 5, 1.6);
    }
  }

  /** The squirrel, seen from behind, with its tail over one shoulder. */
  private drawSquirrel(g: Pen, state: State): void {
    const blink = state.safe > 0 && Math.floor(this.clock * 10) % 2 === 0;
    if (state.phase === 'hit' || state.phase === 'over' || blink) {
      return;
    }
    const { x, y } = state;
    const lean = this.lean * 6;
    const reach = Math.max(0, 1 - this.sinceThrow * 9) * 5;
    const fur = 0xc8743a;
    g.fillStyle(0x000000, 0.16).fillEllipse(x, y + 14, 28, 8);
    // Tail.
    g.fillStyle(0xe09a5a).fillCircle(x - 11 - lean, y + 6, 7).fillCircle(x - 15 - lean * 1.3, y - 3, 8).fillCircle(x - 12 - lean * 1.5, y - 12, 7);
    g.fillStyle(0xf6d3a2).fillCircle(x - 14 - lean * 1.4, y - 6, 4);
    // Body, arms and head.
    g.lineStyle(4, fur).lineBetween(x + 6, y - 1, x + 7, y - 15 - reach).lineBetween(x - 6, y - 1, x - 4, y - 10);
    g.fillStyle(fur).fillEllipse(x, y + 4, 19, 23);
    g.fillStyle(fur).fillCircle(x + lean * 0.4, y - 9, 8.5);
    g.fillTriangle(x - 7 + lean * 0.4, y - 12, x - 2 + lean * 0.4, y - 16, x - 7 + lean * 0.4, y - 22);
    g.fillTriangle(x + 7 + lean * 0.4, y - 12, x + 2 + lean * 0.4, y - 16, x + 7 + lean * 0.4, y - 22);
    g.fillStyle(0x4f86e8).fillRect(x - 8, y - 3, 16, 4);
    g.fillStyle(0x8a4c22).fillEllipse(x - 5, y + 15, 8, 5).fillEllipse(x + 5, y + 15, 8, 5);
  }
}

