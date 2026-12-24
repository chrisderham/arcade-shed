import { describe, expect, it } from 'vitest';
import type { GameEvent, Leaf, LeafKind, State } from './core';
import { airTime, BOUNCE_HEIGHT, feet, newGame, start, steerTo, STEP, step, WORLD } from './core';

/** The slowest way of steering is an arrow key; see game.ts. */
const KEY_SPEED = 330;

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

function leaf(kind: LeafKind, x: number, h: number, bud: number | null = null): Leaf {
  return { kind, x, home: x, swing: 0, pace: 0, h, width: 70, bud, going: null, path: true };
}

/** In play above these leaves, with nothing else about. */
function playing(leaves: Leaf[]): State {
  const state = newGame(seeded(1));
  start(state);
  state.leaves = leaves;
  state.crows = [];
  state.corn = [];
  state.h = 260;
  state.vh = 0;
  return state;
}

function run(state: State, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  const random = seeded(9);
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('the beanstalk', () => {
  it('can always be climbed: the next good leaf is in reach by arrow key, with room to spare', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const random = seeded(seed);
      const state = newGame(random);
      const path = new Map<number, Leaf>();
      // Goes up without playing, to see everything that grows.
      state.phase = 'play';
      for (let h = 200; h < 18000; h += 300) {
        state.h = h;
        state.vh = 0;
        state.crows = [];
        step(state, random);
        for (const each of state.leaves) {
          if (each.path) {
            path.set(each.h, each);
          }
        }
        state.phase = 'play';
      }
      const way = [...path.values()].sort((a, b) => a.h - b.h);
      expect(way.length).toBeGreaterThan(100);
      for (let i = 1; i < way.length; i++) {
        const [from, to] = [way[i - 1], way[i]];
        const up = to.h - from.h;
        expect(up).toBeLessThan(BOUNCE_HEIGHT * 0.8);
        expect(to.kind).not.toBe('dead');
        const across = Math.abs(to.home - from.home) + from.swing + to.swing - to.width / 2;
        expect(across).toBeLessThan(airTime(up) * KEY_SPEED);
        expect(to.home - to.swing - to.width / 2).toBeGreaterThanOrEqual(0);
        expect(to.home + to.swing + to.width / 2).toBeLessThanOrEqual(WORLD.width);
        // Two awkward leaves never come together.
        expect(from.kind === 'leaf' || to.kind === 'leaf').toBe(true);
      }
    }
  });
});

describe('leaves', () => {
  it('bounce her over and over, and a bud bounces her higher', () => {
    const state = playing([leaf('leaf', 200, 200)]);
    expect(types(run(state, 3)).filter((type) => type === 'bounce').length).toBeGreaterThanOrEqual(2);
    const sprung = playing([leaf('leaf', 200, 200, 0)]);
    expect(types(run(sprung, 1))).toContain('bud');
    expect(sprung.best).toBeGreaterThan(state.best + 100);
  });

  it('that wilt take one bounce, and dead ones none', () => {
    const state = playing([leaf('wilt', 200, 200)]);
    expect(types(run(state, 1))).toEqual(['bounce', 'wilt']);
    expect(state.leaves.find(({ h }) => h === 200)!.going).toBeLessThan(0);
    const dead = playing([leaf('dead', 200, 200), leaf('leaf', 200, 120)]);
    expect(types(run(dead, 0.8))).toEqual(['snap', 'bounce']);
  });

  it('that have wilted grow back', () => {
    const state = playing([leaf('wilt', 200, 200)]);
    run(state, 0.6);
    state.leaves.push(leaf('leaf', 200, 120));
    expect(state.leaves[0].going).not.toBeNull();
    run(state, 2.8);
    expect(state.leaves.find(({ h }) => h === 200)!.going).toBeNull();
  });

  it('are only landed on from above', () => {
    const state = playing([leaf('leaf', 200, 300)]);
    state.h = 250;
    state.vh = 500;
    run(state, 0.2);
    expect(state.h).toBeGreaterThan(300);
  });
});

describe('the hen', () => {
  it('goes to where she is steered, but not all at once', () => {
    const state = playing([leaf('leaf', 200, 200)]);
    steerTo(state, 1000);
    run(state, 0.1);
    expect(state.x).toBeGreaterThan(250);
    expect(state.x).toBeLessThan(270);
    run(state, 0.5);
    expect(state.x).toBeLessThan(WORLD.width);
  });

  it('comes back on a sound leaf after a fall, and the third fall is the last', () => {
    const state = playing([]);
    state.h = 60;
    expect(types(run(state, 1.6))).toEqual(['lost', 'back']);
    expect(state.lives).toBe(2);
    expect(types(run(state, 1.5))).toContain('bounce');
    state.lives = 1;
    state.leaves = [];
    expect(types(run(state, 4))).toEqual(['lost', 'over']);
  });

  it('can bounce on a crow, but is knocked off if she meets one any other way', () => {
    const state = playing([leaf('leaf', 200, 100)]);
    state.crows = [{ x: 200, h: 220, vx: 0 }];
    expect(types(run(state, 0.4))).toEqual(['crow']);
    expect(state.vh).toBeGreaterThan(0);
    const under = playing([leaf('leaf', 200, 100)]);
    under.h = 170;
    under.vh = 400;
    under.crows = [{ x: 200, h: 260, vx: 0 }];
    expect(run(under, 0.4)).toContainEqual(expect.objectContaining({ type: 'lost', why: 'crow' }));
  });

  it('scores for height, corn and passing marks', () => {
    const state = playing([leaf('leaf', 200, 200)]);
    state.corn = [{ x: 200, h: 270 }];
    expect(types(run(state, 0.05))).toContain('corn');
    state.score = 0;
    state.best = 2440;
    state.view = 2100;
    state.h = 2440;
    state.vh = 620;
    expect(run(state, 0.5)).toContainEqual({ type: 'mark', feet: 250 });
    expect(state.score).toBeGreaterThan(10);
    expect(feet(state)).toBeGreaterThan(240);
  });
});

interface Skill {
  readonly reaction: number;
  /** How far out it can be when it picks a spot to land. */
  readonly wobble: number;
  /** How fast it moves its finger. */
  readonly speed: number;
}

/** Plays as a person might: picks the highest leaf it can come down on, and steers for it, a bit late and a bit off. */
function robot(seed: number, { reaction, wobble, speed }: Skill): { feet: number; score: number; seconds: number; lost: Record<string, number> } {
  const random = seeded(seed);
  const state = newGame(random);
  const lost: Record<string, number> = {};
  start(state);
  let seconds = 0;
  let think = 0;
  let goal = state.x;
  let hand = state.x;
  while (state.phase !== 'over' && seconds < 900) {
    think -= STEP;
    if (think <= 0) {
      think = reaction * (0.7 + random() * 0.6);
      // Doesn't lunge for what it would only just clear at the very top of a bounce.
      const spare = 2 * 1050 * 14;
      const reachable = state.leaves.filter((each) => {
        const drop = state.vh * state.vh + 2 * 1050 * (state.h - each.h);
        if (each.kind === 'dead' || each.going !== null || drop < spare || each.h < state.view + 20) {
          return false;
        }
        const wait = (state.vh + Math.sqrt(drop)) / 1050;
        return wait > 0 && Math.abs(each.x - state.x) - each.width / 3 < wait * speed * 0.85;
      });
      const target = reachable.sort((a, b) => b.h - a.h)[0];
      if (target) {
        goal = target.x + (random() + random() - 1) * wobble;
      }
      // Keeps out from under a crow until she is past it or on her way down.
      const crow = state.crows.find((each) => each.h > state.h - 10 && each.h < state.h + 200);
      if (crow && state.vh > 0) {
        const there = crow.x + crow.vx * 0.25;
        if (Math.abs(goal - there) < 55) {
          const side = state.x < there ? -1 : 1;
          goal = there + side * 60;
        }
      }
    }
    hand += Math.max(-speed * STEP, Math.min(speed * STEP, goal - hand));
    steerTo(state, hand);
    for (const event of step(state, random)) {
      if (event.type === 'lost') {
        lost[event.why] = (lost[event.why] ?? 0) + 1;
      } else if (event.type === 'back') {
        hand = state.x;
        goal = state.x;
      }
    }
    seconds += STEP;
  }
  return { feet: feet(state), score: state.score, seconds, lost };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player climb a good way, but not for ever', () => {
    const climbs = Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.16, wobble: 20, speed: 420 }).feet);
    expect(middle(climbs)).toBeGreaterThan(400);
    expect(middle(climbs)).toBeLessThan(4000);
  });

  it('lets a beginner get off the ground', () => {
    const climbs = Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.34, wobble: 42, speed: 280 }).feet);
    expect(middle(climbs)).toBeGreaterThan(150);
  });
});
