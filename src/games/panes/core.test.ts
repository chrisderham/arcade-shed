import { describe, expect, it } from 'vitest';
import type { GameEvent, State } from './core';
import { BALL_RADIUS, BAT, batWidth, buildPanes, CEILING, isBreakable, moveBat, newGame, nextLevel, serve, STEP, step, usePower, WORLD } from './core';
import { COLUMNS, LEVELS } from './levels';

/** Repeatable randomness (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Never drops a prize. */
const noPrize = () => 0.99;

/** A game in play with one ball and only these panes. */
function playing(rows: string[], ball: { x: number; y: number; vx: number; vy: number }): State {
  const state = newGame();
  state.panes = buildPanes(rows);
  state.phase = 'play';
  state.balls = [{ ...ball, idle: 0 }];
  return state;
}

function run(state: State, seconds: number, random = noPrize): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds && state.phase === 'play'; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

describe('levels', () => {
  it.each(LEVELS)('$name is well formed and fits above the bat', ({ rows }) => {
    for (const row of rows) {
      expect(row).toMatch(/^[a-eT*#.]+$/);
      expect(row).toHaveLength(COLUMNS);
    }
    const lowest = Math.max(...buildPanes(rows).map((pane) => pane.y + pane.height));
    expect(lowest).toBeLessThan(BAT.y - 200);
  });
});

describe('serving', () => {
  it('keeps the ball on the bat until it is served, then sends it up', () => {
    const state = newGame();
    moveBat(state, 90);
    expect(state.balls[0].x).toBe(90);
    expect(step(state, noPrize)).toEqual([]);
    serve(state, noPrize);
    expect(state.phase).toBe('play');
    expect(state.balls[0].vy).toBeLessThan(0);
  });

  it('keeps the bat inside the yard, also when it grows', () => {
    const state = newGame();
    moveBat(state, -500);
    expect(state.batX).toBe(BAT.width / 2);
    usePower(state, 'wide');
    expect(state.batX).toBe(BAT.wideWidth / 2);
  });
});

describe('bouncing', () => {
  it('goes the way the bat was hit', () => {
    for (const side of [-1, 1]) {
      const state = playing(['aaaaaaaaaa'], { x: 200 + side * 30, y: BAT.y - 20, vx: 0, vy: 300 });
      run(state, 0.1);
      expect(Math.sign(state.balls[0].vx)).toBe(side);
      expect(state.balls[0].vy).toBeLessThan(0);
    }
  });

  it('comes straight back down off a seam between two panes', () => {
    const state = playing(['aaaaaaaaaa'], { x: 200, y: 150, vx: 0, vy: -300 });
    const events = run(state, 0.2);
    expect(events.filter((event) => event.type === 'smash')).toHaveLength(1);
    expect(state.balls[0].vx).toBeCloseTo(0);
    expect(state.balls[0].vy).toBeGreaterThan(0);
  });

  it('never breaks stone', () => {
    const state = playing(['a........#'], { x: 370, y: 150, vx: 0, vy: -300 });
    expect(run(state, 0.2).some((event) => event.type === 'stone')).toBe(true);
    expect(state.panes).toHaveLength(2);
  });

  it('cracks toughened glass first and smashes it second', () => {
    const state = playing(['T........a'], { x: 28, y: 150, vx: 0, vy: -300 });
    expect(run(state, 0.2).map((event) => event.type)).toContain('crack');
    state.balls[0] = { x: 28, y: 150, vx: 0, vy: -300, idle: 0 };
    expect(run(state, 0.2).map((event) => event.type)).toContain('smash');
    expect(state.score).toBe(25);
  });
});

describe('scoring and losing', () => {
  it('is worth more for each pane smashed without touching the bat', () => {
    const state = playing(['a........a'], { x: 28, y: 150, vx: 0, vy: -300 });
    state.combo = 2;
    run(state, 0.2);
    expect(state.score).toBe(30);
  });

  it('takes a ball for a miss and ends after the last', () => {
    const state = newGame();
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      state.phase = 'play';
      state.balls = [{ x: 20, y: 700, vx: 0, vy: 300, idle: 0 }];
      moveBat(state, 300);
      seen.push(...run(state, 1).map((event) => event.type));
    }
    expect(seen).toEqual(['lost', 'lost', 'over']);
    expect(state.phase).toBe('over');
  });

  it('carries on while one of several balls is left', () => {
    const state = playing(['aaaaaaaaaa'], { x: 200, y: 300, vx: 0, vy: -300 });
    usePower(state, 'multi');
    expect(state.balls).toHaveLength(3);
    state.balls[0].y = WORLD.height + 50;
    step(state, noPrize);
    expect(state.balls).toHaveLength(2);
    expect(state.lives).toBe(3);
  });

  it('clears the level when only stone is left', () => {
    const state = playing(['a........#'], { x: 28, y: 150, vx: 0, vy: -300 });
    expect(run(state, 0.3).map((event) => event.type)).toContain('cleared');
    nextLevel(state);
    expect(state.phase).toBe('serve');
    expect(state.level).toBe(1);
  });
});

describe('fireworks', () => {
  it('blow up everything next to them, stone and toughened glass too, and nothing further off', () => {
    const state = playing(['aaaaa....a', 'a#*Ta....a', 'aaaaa....a'], { x: 380, y: 500, vx: 0, vy: 1 });
    state.panes.find((pane) => pane.glass === '*')!.fuse = 0;
    const events = run(state, STEP);
    expect(events.filter((event) => event.type === 'boom')).toHaveLength(1);
    // The box and its eight neighbours go; the two outer columns of the five stay.
    expect(state.panes).toHaveLength(18 - 9);
    expect(state.panes.some((pane) => pane.glass === '#')).toBe(false);
  });

  it('set each other off, one after another', () => {
    const state = playing(['***......a'], { x: 380, y: 500, vx: 0, vy: 1 });
    state.panes[0].fuse = 0;
    expect(run(state, STEP).filter((event) => event.type === 'boom')).toHaveLength(1);
    expect(run(state, 0.4).filter((event) => event.type === 'boom')).toHaveLength(2);
    expect(state.panes).toHaveLength(1);
  });

  it('go off when the ball hits them', () => {
    const state = playing(['*........a'], { x: 20, y: 150, vx: 0, vy: -300 });
    expect(run(state, 0.3).map((event) => event.type)).toContain('boom');
  });
});

describe('prizes', () => {
  it('fireball goes straight through glass, but not stone', () => {
    const state = playing(['#........a', 'T.........', 'a.........'], { x: 20, y: 200, vx: 0, vy: -300 });
    usePower(state, 'heavy');
    const events = run(state, 0.5).map((event) => event.type);
    expect(events.filter((type) => type === 'smash')).toHaveLength(2);
    expect(events).toContain('stone');
    expect(state.panes).toHaveLength(2);
  });

  it('fireball runs out after five panes, however many balls there are', () => {
    const state = playing(Array.from({ length: 8 }, () => 'a........a'), { x: 20, y: 320, vx: 0, vy: -300 });
    usePower(state, 'heavy');
    usePower(state, 'multi');
    usePower(state, 'multi');
    expect(state.balls).toHaveLength(3);
    state.balls.length = 1;
    state.balls[0] = { x: 20, y: 320, vx: 0, vy: -300, idle: 0 };
    run(state, 0.8);
    // Five it goes through, and the sixth it bounces off.
    expect(state.panes).toHaveLength(16 - 6);
  });

  it('a full combo sets the ball on fire', () => {
    const state = playing(['a........a'], { x: 20, y: 150, vx: 0, vy: -300 });
    state.combo = 7;
    expect(run(state, 0.2).map((event) => event.type)).toContain('fire');
    expect(state.heavyLeft).toBeGreaterThan(0);
  });

  it('bowling machine smashes glass above the bat', () => {
    const state = playing(['aaaaaaaaaa'], { x: 380, y: 300, vx: 0, vy: 1 });
    moveBat(state, 100);
    usePower(state, 'gun');
    const events = run(state, 1).map((event) => event.type);
    expect(events).toContain('shot');
    expect(events).toContain('smash');
  });

  it('safety net saves one ball and is used up', () => {
    const state = playing(['aaaaaaaaaa'], { x: 380, y: 660, vx: 0, vy: 300 });
    moveBat(state, 60);
    usePower(state, 'net');
    expect(run(state, 0.3).map((event) => event.type)).toContain('net');
    expect(state.balls[0].vy).toBeLessThan(0);
    expect(state.net).toBe(false);
  });

  it('balloon floats by and drops its parcel when popped', () => {
    const state = playing(['aaaaaaaaaa'], { x: 200, y: 372, vx: 0, vy: 1 });
    state.balloon = { x: 200, y: 372, vx: 60 };
    expect(run(state, STEP * 2).map((event) => event.type)).toContain('pop');
    expect(state.score).toBe(100);
    expect(state.drops).toHaveLength(1);
  });

  it('drops a bowling machine for the last five panes', () => {
    const state = playing(['a...aaaaa.'], { x: 20, y: 150, vx: 0, vy: -300 });
    run(state, 0.2);
    expect(state.drops.map((drop) => drop.kind)).toEqual(['gun']);
  });

  it('never makes you wait longer than nine panes for one', () => {
    const state = playing(['aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa'], { x: 380, y: 500, vx: 0, vy: 1 });
    for (let i = 0; i < 9; i++) {
      state.balls[0] = { x: 20 + i * 40, y: 185, vx: 0, vy: -300, idle: 0 };
      run(state, 0.1);
    }
    expect(state.panes).toHaveLength(21);
    expect(state.drops).toHaveLength(1);
  });
});

describe('luck', () => {
  it.each(LEVELS.map((level, index) => ({ name: level.name, index })))('never finishes $name in a flash', ({ index }) => {
    for (let game = 0; game < 40; game++) {
      const random = seeded(game * 100 + index);
      const state = newGame();
      while (state.level < index) {
        nextLevel(state);
      }
      serve(state, random);
      let aim = 0;
      let seconds = 0;
      while (state.phase === 'play' && seconds < 600) {
        const lowest = state.balls.reduce((a, b) => (b.y > a.y ? b : a));
        moveBat(state, lowest.x + aim * batWidth(state));
        for (const event of step(state, random)) {
          if (event.type === 'bat') {
            aim = random() * 0.8 - 0.4;
          }
        }
        seconds += STEP;
      }
      expect(seconds).toBeGreaterThan(15);
    }
  });
});

describe('a robot that never misses', () => {
  const cases = LEVELS.flatMap((level, index) => [1, 2, 3, 4, 5].map((seed) => ({ name: level.name, index, seed })));

  it.each(cases)('clears $name (seed $seed) with no ball trapped or escaping', ({ index, seed }) => {
    const random = seeded(seed * 1000 + index);
    const state = newGame();
    while (state.level < index) {
      nextLevel(state);
    }
    serve(state, random);
    let aim = 0;
    let seconds = 0;
    while (state.phase === 'play' && seconds < 600) {
      const lowest = state.balls.reduce((a, b) => (b.y > a.y ? b : a));
      moveBat(state, lowest.x + aim * batWidth(state));
      for (const event of step(state, random)) {
        if (event.type === 'bat') {
          aim = random() * 0.8 - 0.4;
        }
      }
      for (const ball of state.balls) {
        expect(ball.x >= BALL_RADIUS && ball.x <= WORLD.width - BALL_RADIUS && ball.y > CEILING - BALL_RADIUS).toBe(true);
      }
      seconds += STEP;
    }
    expect(state.phase).toBe('cleared');
    expect(state.panes.some(isBreakable)).toBe(false);
    // Longer than this would be a chore rather than a game.
    expect(seconds).toBeLessThan(300);
  });
});
