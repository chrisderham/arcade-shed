import { describe, expect, it } from 'vitest';
import type { GameEvent, State } from './core';
import { cartAt, critterAt, CRUMBLE, isPlankUp, jump, letGo, newGame, nextLevel, prepareLevel, ROWS, run, start, STEP, step } from './core';
import { LEVELS } from './levels';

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

function play(state: State, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

/** A made-up level: a long flat run with whatever is wanted on it. */
function flat(change: (rows: string[][]) => void = () => undefined): State {
  const state = newGame();
  const rows = Array.from({ length: ROWS }, (_, row) => [...(row < 13 ? ' ' : '#').repeat(60)]);
  change(rows);
  state.ground = { ...state.ground, squares: rows.map((row) => row.join('')), columns: 60, critters: [], troughs: [], level: { ...state.ground.level, carts: [] }, truffles: [58, 13] };
  state.apples.clear();
  state.pig.x = 5;
  state.pig.y = 13;
  start(state);
  return state;
}

function highest(state: State, hold: number): number {
  jump(state);
  let top = state.pig.y;
  for (let t = 0; t < 1.2; t += STEP) {
    if (t >= hold) {
      letGo(state);
    }
    step(state);
    top = Math.min(top, state.pig.y);
  }
  return 13 - top;
}

describe('running and jumping', () => {
  it('jumps higher the longer you hold', () => {
    const tap = highest(flat(), 0.03);
    const full = highest(flat(), 1);
    expect(tap).toBeLessThan(1.6);
    expect(full).toBeGreaterThan(3.2);
    expect(full).toBeLessThan(3.8);
  });

  it('can still jump just after running off an edge, but not long after', () => {
    const edge = () => {
      const state = flat((rows) => {
        for (const row of rows.slice(13)) {
          row.fill(' ', 8, 60);
        }
      });
      run(state, 1);
      while (state.pig.grounded) {
        step(state);
      }
      return state;
    };
    const soon = edge();
    play(soon, 0.06);
    jump(soon);
    expect(types(play(soon, 0.02))).toContain('jump');
    const late = edge();
    play(late, 0.15);
    jump(late);
    expect(types(play(late, 0.02))).not.toContain('jump');
  });

  it('remembers a jump asked for just before landing', () => {
    const state = flat();
    state.pig.y = 12;
    state.pig.vy = 8;
    state.pig.grounded = false;
    state.pig.offGround = 1;
    jump(state);
    expect(types(play(state, 0.13))).toContain('jump');
  });

  it('is stopped by bales and goes faster in mud', () => {
    const wall = flat((rows) => {
      rows[12][10] = 'B';
    });
    run(wall, 1);
    play(wall, 2);
    expect(wall.pig.x).toBeCloseTo(9.62, 1);
    const mud = flat((rows) => rows[13].fill('~'));
    run(mud, 1);
    play(mud, 1);
    expect(mud.pig.vx).toBeGreaterThan(8.5);
  });
});

describe('things on the farm', () => {
  it('a spring sends you higher than a jump', () => {
    const state = flat((rows) => {
      rows[12][8] = 'S';
    });
    run(state, 1);
    let top = 13;
    for (let i = 0; i < 160; i++) {
      step(state);
      top = Math.min(top, state.pig.y);
    }
    expect(top).toBeLessThan(6.5);
  });

  it('a plank can be jumped up through and stood on', () => {
    const state = flat((rows) => rows[10].fill('=', 3, 9));
    jump(state);
    play(state, 1);
    expect(state.pig.y).toBe(10);
    expect(state.pig.grounded).toBe(true);
  });

  it('a rotten plank gives way, and comes back', () => {
    const state = flat((rows) => rows[10].fill('%', 5, 6));
    state.pig.x = 5.5;
    state.pig.y = 10;
    expect(types(play(state, 0.05))).toContain('crumble');
    play(state, CRUMBLE.falls + 0.5);
    expect(state.pig.y).toBe(13);
    expect(isPlankUp(state, 5, 10)).toBe(false);
    play(state, CRUMBLE.back);
    expect(isPlankUp(state, 5, 10)).toBe(true);
  });

  it('a cart carries you along', () => {
    const state = flat();
    const cart = { column: 4, row: 9, width: 3, across: 6, down: 0, seconds: 4 };
    state.ground = { ...state.ground, level: { ...state.ground.level, carts: [cart] } };
    state.pig.x = 5.5;
    state.pig.y = 9;
    play(state, 2);
    expect(state.pig.y).toBe(9);
    expect(state.pig.x).toBeCloseTo(cartAt(cart, state.clock)[0] + 1.5, 1);
  });

  it('brambles and pits send you back to the last trough, a life down', () => {
    const state = flat((rows) => {
      rows[12][12] = '^';
    });
    state.ground = { ...state.ground, troughs: [[8.5, 13]] };
    run(state, 1);
    const events = types(play(state, 1.5));
    expect(events).toContain('trough');
    expect(events).toContain('hurt');
    run(state, 0);
    play(state, 1);
    expect(state.lives).toBe(4);
    expect(state.pig.x).toBeCloseTo(8.5, 1);
  });
});

describe('levels', () => {
  it.each(LEVELS)('$name is made properly', ({ rows, carts }) => {
    expect(rows).toHaveLength(ROWS);
    expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    const letters = rows.join('');
    expect(letters).toMatch(/^[ #~B=%S^agwvPCT]*$/);
    expect([letters.split('P').length, letters.split('T').length]).toEqual([2, 2]);
    expect(letters.split('C').length).toBeGreaterThanOrEqual(2);
    for (const cart of carts) {
      expect(Math.min(cart.row, cart.row + cart.down)).toBeGreaterThan(3);
    }
  });

  it('go round again, with quicker creatures', () => {
    const state = newGame();
    prepareLevel(state, 1);
    const [goose] = state.ground.critters;
    const travel = () => {
      state.clock = 0.1;
      const [before] = critterAt(state, goose);
      state.clock = 0.2;
      return Math.abs(critterAt(state, goose)[0] - before);
    };
    const first = travel();
    state.level = LEVELS.length;
    nextLevel(state);
    expect(state.phase).toBe('ready');
    expect(travel()).toBeGreaterThan(first * 1.1);
  });
});

/** What is held for the next moment: which way, and whether jump is down. */
interface Move {
  readonly way: -1 | 0 | 1;
  readonly up: boolean;
}

const MOVES: readonly Move[] = [
  { way: 1, up: false },
  { way: 1, up: true },
  { way: 0, up: false },
  { way: 0, up: true },
  { way: -1, up: false },
  { way: -1, up: true },
];
/** Steps of the game in each move the planner makes: a tenth of a second. */
const BEAT = 12;

function copy(state: State): State {
  return { ...state, pig: { ...state.pig }, trodden: new Map(state.trodden), apples: new Set() };
}

/** Presses and lets go as the move says, then lets the game run. */
function hold(state: State, move: Move, beat = BEAT): void {
  run(state, move.way);
  if (move.up && !state.jumpHeld) {
    jump(state);
  } else if (!move.up && state.jumpHeld) {
    letGo(state);
  }
  for (let i = 0; i < beat && state.phase === 'play'; i++) {
    step(state);
  }
}

interface Node {
  /** How many close shaves there have been on the way here. */
  readonly shaves: number;
  readonly state: State;
  readonly from: Node | null;
  readonly move: Move | null;
  readonly depth: number;
}

/** Whether this is too close for comfort: near a creature or brambles, or on the very edge of something. */
function isTight(state: State): boolean {
  const { pig, ground } = state;
  const { squares } = ground;
  const row = Math.round(pig.y);
  if (pig.grounded && pig.cart < 0) {
    const under = (x: number) => (squares[row]?.[Math.floor(x)] ?? ' ').replace(/[^#~B=%]/, ' ') !== ' ';
    if (!under(pig.x - 0.3) || !under(pig.x + 0.3)) {
      return true;
    }
  }
  const level = Math.floor(pig.y - 0.1);
  if ([-0.8, 0.8].some((by) => squares[level]?.[Math.floor(pig.x + by)] === '^')) {
    return true;
  }
  return ground.critters.some((critter) => {
    const [x, y] = critterAt(state, critter);
    const middle = critter.kind === 'goose' ? y - 0.4 : y;
    return Math.abs(x - pig.x) < 1.25 && Math.abs(middle - (pig.y - 0.4)) < 1.2;
  });
}

/**
 * Looks ahead with the game's own rules, always trying the most promising place next, until it is `far` squares on or
 * at the truffles, or has tried `most` places. Gives the moves to the best place it found.
 */
function plan(begin: State, far: number, most: number, careful = false): { moves: Move[]; done: boolean } {
  const goal = Math.min(begin.pig.x + far, begin.ground.truffles[0]);
  const buckets: Node[][] = [];
  const seen = new Set<string>();
  const add = (node: Node) => {
    const { pig } = node.state;
    const key = `${Math.round(pig.x * 3)},${Math.round(pig.y * 3)},${Math.round(pig.vx / 3)},${Math.round(pig.vy / 5)},${Math.floor(node.depth / 5)},${node.state.jumpHeld}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    // Time counts a little, so that waiting for a cart is allowed but dawdling isn't.
    const worth = Math.max(0, Math.round((goal - pig.x) * 4 + node.depth * 0.9 + node.shaves * 5));
    (buckets[worth] ??= []).push(node);
  };
  let best: Node = { state: copy(begin), from: null, move: null, depth: 0, shaves: 0 };
  let bestX = -Infinity;
  add(best);
  let done = false;
  for (let tried = 0; tried < most; tried++) {
    const node = buckets.find((bucket) => bucket && bucket.length > 0)?.pop();
    if (!node) {
      break;
    }
    const { pig, phase } = node.state;
    if (phase === 'cleared' || (goal < begin.ground.truffles[0] && pig.x >= goal && pig.grounded)) {
      best = node;
      done = true;
      break;
    }
    if (pig.grounded && pig.x > bestX && !(careful && isTight(node.state))) {
      best = node;
      bestX = pig.x;
    }
    for (const move of MOVES) {
      const next = copy(node.state);
      hold(next, move);
      if (next.phase !== 'hurt' && next.pig.y < ROWS) {
        const shave = careful && isTight(next);
        add({ state: next, from: node, move, depth: node.depth + 1, shaves: node.shaves + Number(shave) });
      }
    }
  }
  const moves: Move[] = [];
  for (let node: Node | null = best; node?.move; node = node.from) {
    moves.unshift(node.move);
  }
  return { moves, done };
}

/** Plans a whole level at once, then plays it without a slip. */
function finish(level: number): { cleared: boolean; seconds: number; x: number } {
  const state = newGame();
  prepareLevel(state, level);
  start(state);
  for (const move of plan(state, 999, 40000).moves) {
    hold(state, move);
  }
  return { cleared: state.phase === 'cleared', seconds: state.clock, x: state.pig.x };
}

describe('every level', () => {
  it.each(LEVELS.map(({ name, par }, level) => ({ name, par, level })))('$name can be finished, and inside its time', ({ level, par }) => {
    const result = finish(level);
    expect(result.cleared, `got to ${result.x.toFixed(1)}`).toBe(true);
    expect(result.seconds).toBeLessThan(par);
  });
});

/** Plays one level with a short view ahead and timing that slips by about `slip` seconds. Counts the lives it takes. */
function clumsy(level: number, seed: number, slip: number): { lost: number; seconds: number; where: number[] } {
  const random = seeded(seed);
  const state = newGame();
  prepareLevel(state, level);
  start(state);
  state.lives = 99;
  const where: number[] = [];
  while (state.phase !== 'cleared' && state.clock < 120) {
    if (state.phase === 'hurt') {
      where.push(Math.round(state.pig.x));
      run(state, 0);
      letGo(state);
      while (state.phase === 'hurt') {
        step(state);
      }
    }
    const { moves } = plan(state, 9, 700, true);
    if (moves.length === 0) {
      hold(state, { way: 0, up: false });
    }
    for (const move of moves.slice(0, 5)) {
      const late = (random() + random() + random() - 1.5) * 1.6 * slip;
      hold(state, move, Math.max(1, Math.round(BEAT + late / STEP)));
    }
  }
  return { lost: where.length, seconds: state.clock, where };
}

describe('difficulty', () => {
  it('forgives a player whose timing is a little out, but not one who rushes in blindly', () => {
    const lost = (level: number) => [1, 2, 3].reduce((sum, seed) => sum + clumsy(level, seed, 0.03).lost, 0) / 3;
    expect(lost(0)).toBeLessThan(3);
    expect(lost(4)).toBeLessThan(6);
  });
});
