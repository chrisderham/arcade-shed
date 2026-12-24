// Flying bits, floating scores and big words: the fuss that every game makes when something good happens.

import Phaser from 'phaser';

export const FLAMES = [0xffe28a, 0xffb03b, 0xff5a1f] as const;
export const CONFETTI = [0xe8505b, 0xf2a541, 0x3fb8af, 0x4f86e8, 0xa56de2] as const;

/** Floating scores share these text objects, so a big chain reaction doesn't make hundreds. */
const POP_COUNT = 16;
const POP_SECONDS = 0.7;
const GRAVITY = 620;

interface Shard {
  x: number;
  y: number;
  readonly vx: number;
  vy: number;
  turn: number;
  readonly spin: number;
  readonly size: number;
  left: number;
  readonly colour: number;
}

interface Pop {
  readonly text: Phaser.GameObjects.Text;
  left: number;
}

export class Effects {
  private shards: Shard[] = [];
  private readonly pops: Pop[] = [];
  private nextPop = 0;
  private readonly banner: Phaser.GameObjects.Text;
  private bannerLeft = 0;

  /** Make it after the scene's own pictures, so that its words are on top. */
  constructor(
    scene: Phaser.Scene,
    pixels: number,
    private readonly width: number,
    bannerY: number,
  ) {
    const style = { fontFamily: 'Trebuchet MS, Avenir Next, sans-serif', fontStyle: 'bold', color: '#fff3df', stroke: '#17162b' };
    for (let i = 0; i < POP_COUNT; i++) {
      const text = scene.add.text(0, 0, '', { ...style, fontSize: 17, strokeThickness: 4 });
      text.setResolution(pixels).setOrigin(0.5).setVisible(false);
      this.pops.push({ text, left: 0 });
    }
    this.banner = scene.add.text(width / 2, bannerY, '', { ...style, fontSize: 38, color: '#ffd35c', strokeThickness: 7 });
    this.banner.setResolution(pixels).setOrigin(0.5).setVisible(false);
  }

  /** Big words that jump out and fade. */
  shout(words: string): void {
    this.banner.setText(words).setVisible(true);
    this.bannerLeft = 1;
  }

  /** A few words that float up from a place. */
  popUp(x: number, y: number, words: string): void {
    const pop = this.pops[this.nextPop];
    this.nextPop = (this.nextPop + 1) % POP_COUNT;
    pop.left = POP_SECONDS;
    pop.text.setText(words).setPosition(Phaser.Math.Clamp(x, 26, this.width - 26), y).setVisible(true);
  }

  /** Bits thrown out in every direction. */
  burst(x: number, y: number, count: number, colours: readonly number[], speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const push = speed * (0.35 + Math.random() * 0.65);
      this.shards.push({
        x,
        y,
        vx: Math.cos(angle) * push,
        vy: Math.sin(angle) * push - 60,
        turn: angle,
        spin: (Math.random() - 0.5) * 16,
        size: 4 + Math.random() * 6,
        left: 0.6 + Math.random() * 0.5,
        colour: colours[i % colours.length],
      });
    }
  }

  /** A box that falls to bits where it stands. */
  shatter(box: { x: number; y: number; width: number; height: number }, count: number, colour: number): void {
    for (let i = 0; i < count; i++) {
      this.shards.push({
        x: box.x + Math.random() * box.width,
        y: box.y + Math.random() * box.height,
        vx: (Math.random() - 0.5) * 190,
        vy: -Math.random() * 130,
        turn: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        size: 3 + Math.random() * 5,
        left: 0.75,
        colour,
      });
    }
  }

  confetti(): void {
    for (let i = 0; i < 6; i++) {
      this.burst(40 + i * 64, 180 + (i % 2) * 90, 16, CONFETTI, 380);
    }
  }

  move(seconds: number): void {
    for (const shard of this.shards) {
      shard.vy += GRAVITY * seconds;
      shard.x += shard.vx * seconds;
      shard.y += shard.vy * seconds;
      shard.turn += shard.spin * seconds;
      shard.left -= seconds;
    }
    this.shards = this.shards.filter((shard) => shard.left > 0);
    for (const pop of this.pops) {
      if (pop.left > 0) {
        pop.left -= seconds;
        pop.text.y -= 46 * seconds;
        pop.text.setAlpha(Math.min(1, pop.left * 3)).setVisible(pop.left > 0);
      }
    }
    if (this.bannerLeft > 0) {
      this.bannerLeft -= seconds;
      const grow = Math.min(1, (1 - this.bannerLeft) * 9);
      this.banner.setScale(1.5 - grow * 0.5).setAlpha(Math.min(1, this.bannerLeft * 3)).setVisible(this.bannerLeft > 0);
    }
  }

  draw(g: Phaser.GameObjects.Graphics): void {
    for (const shard of this.shards) {
      const corner = (angle: number, size: number) => ({
        x: shard.x + Math.cos(shard.turn + angle) * size,
        y: shard.y + Math.sin(shard.turn + angle) * size,
      });
      const a = corner(0, shard.size);
      const b = corner(2.3, shard.size * 0.7);
      const c = corner(4.1, shard.size * 0.8);
      g.fillStyle(shard.colour, Math.min(1, shard.left * 2.5)).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    }
  }
}
