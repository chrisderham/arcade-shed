import { describe, expect, it } from 'vitest';
import type { GameEvent, Side, State } from './core';
import { drawPlunger, flipperTip, letGo, needed, newGame, pivot, setFlipper, start, STEP, step } from './core';
import { ARCH, BALL_RADIUS, CAKES, COCONUTS, DUCKS, LANE_X, LEFT, MIDDLE, PLUNGER, RIGHT, TOMBOLA } from './table';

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

/** In play with the ball loose at a place. */
function loose(x: number, y: number, vx = 0, vy = 0): State {
  const state = newGame();
  start(state);
  state.onPlunger = false;
  state.inLane = false;
  state.ball = { x, y, vx, vy };
  return state;
}

function run(state: State, seconds: number, random = seeded(2)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('the plunger', () => {
  it.each([0, 0.3, 0.6, 1])('gets the ball out of the lane when drawn back %s', (charge) => {
    const state = newGame();
    start(state);
    drawPlunger(state);
    state.charge = charge;
    expect(letGo(state)).toBe(true);
    for (let t = 0; t < 3 && state.inLane; t += STEP) {
      step(state, seeded(1));
    }
    expect(state.inLane).toBe(false);
  });

  it('is out of reach while the ball is in play', () => {
    const state = loose(200, 400);
    drawPlunger(state);
    expect(letGo(state)).toBe(false);
  });
});

describe('the flippers', () => {
  it('are mirror images', () => {
    const state = newGame();
    expect(pivot(0).x + pivot(1).x).toBe(2 * MIDDLE);
    expect(flipperTip(state, 0).x + flipperTip(state, 1).x).toBeCloseTo(2 * MIDDLE);
  });

  it.each([0, 1] as const)('send the ball back up the table: flipper %s', (side: Side) => {
    const way = side === 0 ? 1 : -1;
    const state = loose(pivot(side).x + way * 34, 600);
    run(state, 0.12);
    setFlipper(state, side, true);
    run(state, 0.12);
    expect(state.ball.vy).toBeLessThan(-420);
    let highest = state.ball.y;
    for (let t = 0; t < 1.5; t += STEP) {
      step(state, seeded(1));
      highest = Math.min(highest, state.ball.y);
    }
    expect(highest).toBeLessThan(360);
  });

  it('can hold the ball still', () => {
    const state = loose(pivot(0).x + 8, 560);
    setFlipper(state, 0, true);
    run(state, 4);
    expect(state.ball.y).toBeLessThan(620);
    expect(Math.hypot(state.ball.vx, state.ball.vy)).toBeLessThan(20);
  });
});

describe('the stalls', () => {
  it('coconuts bounce the ball away and count', () => {
    const state = loose(COCONUTS[2].x + 3, 262, 0, 100);
    expect(types(run(state, 0.15))).toContain('coconut');
    expect(state.coconuts).toBe(1);
    expect(state.ball.vy).toBeLessThan(0);
  });

  it('cakes sell one at a time, and all three make a goal', () => {
    const state = loose(200, 0);
    const events: GameEvent[] = [];
    for (let i = 0; i < CAKES.count; i++) {
      state.ball = { x: CAKES.x - 14, y: CAKES.top + (i + 0.4) * CAKES.each, vx: 300, vy: 0 };
      events.push(...run(state, 0.05));
    }
    expect(types(events)).toEqual(['cake', 'cake', 'cake', 'goal']);
    expect(state.done.cakes).toBe(true);
  });

  it('ducks are hooked by going through the pond', () => {
    const state = loose((LEFT + DUCKS.x) / 2, DUCKS.bottom + 5, 0, -500);
    expect(types(run(state, 0.2))).toContain('duck');
  });

  it('the tombola gives a prize, and ends the round when everything else is done', () => {
    const state = loose(TOMBOLA.x, TOMBOLA.y + 30, 0, -400);
    expect(types(run(state, 0.2))).toContain('tombola');
    run(state, 1.2);
    expect(state.held).toBe(0);
    const lit = loose(TOMBOLA.x, TOMBOLA.y + 30, 0, -400);
    lit.done = { coconuts: true, cakes: true, ducks: true };
    expect(types(run(lit, 0.2))).toContain('round');
    expect(lit.round).toBe(1);
    expect(lit.done.cakes).toBe(false);
    expect(needed(1, 'coconuts')).toBeGreaterThan(needed(0, 'coconuts'));
  });
});

describe('losing the ball', () => {
  it('gives it back once if it was quick, then takes it', () => {
    const state = loose(MIDDLE, 690, 0, 100);
    state.save = 3;
    expect(types(run(state, 0.3))).toEqual(['saved']);
    expect(state.balls).toBe(3);
    expect(state.onPlunger).toBe(true);
    state.onPlunger = false;
    state.inLane = false;
    state.ball = { x: MIDDLE, y: 690, vx: 0, vy: 100 };
    expect(types(run(state, 0.3))).toEqual(['drained']);
    state.balls = 1;
    state.save = 0;
    state.onPlunger = false;
    state.inLane = false;
    state.ball = { x: MIDDLE, y: 690, vx: 0, vy: 100 };
    expect(types(run(state, 0.3))).toEqual(['drained', 'over']);
  });
});

interface Played {
  readonly score: number;
  readonly rounds: number;
  readonly seconds: number;
  readonly nudges: number;
  /** The shortest and longest that a ball lasted, saves included. */
  readonly shortest: number;
  readonly longest: number;
  readonly escaped: boolean;
}

/** Plays as a person might: flips when the ball comes within reach of a flipper, a bit early or late, and misses some. */
function robot(seed: number, late: number, misses: number, limit = 1200): Played {
  const random = seeded(seed);
  const state = newGame();
  start(state);
  let seconds = 0;
  let nudges = 0;
  let escaped = false;
  let ballSeconds = 0;
  const lasted: number[] = [];
  const plans: [number, number] = [-1, -1];
  while (state.phase !== 'over' && seconds < limit) {
    if (state.onPlunger) {
      drawPlunger(state);
      if (random() < 0.02) {
        letGo(state);
      }
    }
    for (const side of [0, 1] as const) {
      const way = side === 0 ? 1 : -1;
      const along = (state.ball.x - pivot(side).x) * way;
      const near = along > 0 && along < 66 && state.ball.y > 570 && state.ball.y < 650 && state.ball.vy > -60;
      if (near && plans[side] < 0 && !state.flippers[side].held) {
        // Waits for it to roll towards the tip, give or take.
        plans[side] = Math.max(0, (36 - along) / 260) + random() * late;
        if (random() < misses) {
          plans[side] = 0.5;
        }
      }
      if (plans[side] >= 0) {
        plans[side] -= STEP;
        if (plans[side] < 0) {
          setFlipper(state, side, true);
        }
      } else if (state.flippers[side].held && random() < 0.05) {
        setFlipper(state, side, false);
      }
    }
    for (const event of step(state, random)) {
      if (event.type === 'nudge') {
        nudges++;
      }
      if (event.type === 'drained') {
        lasted.push(ballSeconds);
        ballSeconds = 0;
      }
    }
    const { x, y } = state.ball;
    const outside = Math.hypot(x - ARCH.x, y - ARCH.y) > ARCH.radius - BALL_RADIUS + 1.5;
    escaped ||= x < LEFT + BALL_RADIUS - 1.5 || x > RIGHT - BALL_RADIUS + 1.5 || (y < ARCH.y && outside);
    escaped ||= !state.inLane && x > LANE_X - BALL_RADIUS + 1.5 && y > 215;
    seconds += STEP;
    ballSeconds += STEP;
  }
  return { score: state.score, rounds: state.round, seconds, nudges, shortest: Math.min(...lasted), longest: Math.max(...lasted), escaped };
}

function middle(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('whole games', () => {
  const steady = Array.from({ length: 10 }, (_, seed) => robot(seed + 1, 0.05, 0.12));

  it('never let the ball through a wall, and hardly ever need a nudge', () => {
    expect(steady.filter((game) => game.escaped)).toEqual([]);
    const minutes = steady.reduce((sum, game) => sum + game.seconds, 0) / 60;
    expect(steady.reduce((sum, game) => sum + game.nudges, 0) / minutes).toBeLessThan(0.5);
  });

  it('last a good while, but not for ever', () => {
    expect(middle(steady.map((game) => game.seconds))).toBeGreaterThan(75);
    expect(middle(steady.map((game) => game.seconds))).toBeLessThan(600);
  });

  it('start from the plunger', () => {
    expect(newGame().ball).toMatchObject(PLUNGER);
  });
});
