import { describe, expect, it } from 'vitest';
import type { Controls, GameEvent, State } from './core';
import { BALLOON, boxOf, fieldsFor, GENTLE, gooseX, groundAt, newGame, nextPlace, placeFor, start, STEP, step, TANK, windAt, wiresFor, WORLD } from './core';
import { GROUND, PLACES } from './places';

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

const IDLE: Controls = { burn: false, fan: 0 };

function playing(x: number, y: number, level = 0): State {
  const state = newGame();
  for (let i = 0; i < level; i++) {
    nextPlace(state);
  }
  start(state);
  state.x = x;
  state.y = y;
  return state;
}

function run(state: State, seconds: number, controls = IDLE): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, controls));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe.each(PLACES.map((place, level) => [place.name, level] as const))('%s', (_name, level) => {
  const { ground, things, winds, start: from } = PLACES[level];

  it('has ground all the way across, above the buttons, and wind all the way down', () => {
    expect(ground[0][0]).toBe(0);
    expect(ground[ground.length - 1][0]).toBe(WORLD.width);
    for (const [, y] of ground) {
      expect(y).toBeGreaterThanOrEqual(460);
      expect(y).toBeLessThanOrEqual(615);
    }
    expect(winds[winds.length - 1].to).toBe(GROUND);
    expect(from).toBeGreaterThan(BALLOON.bag);
  });

  it('has flat fields with clear air above them', () => {
    for (const { x, width } of fieldsFor(level)) {
      expect(groundAt(level, x - width / 2)).toBeCloseTo(groundAt(level, x));
      expect(groundAt(level, x + width / 2)).toBeCloseTo(groundAt(level, x));
      // Somewhere in it the bag can come straight down with nothing in the way.
      const clear = [-0.25, -0.1, 0, 0.1, 0.25].some((at) => {
        const spot = x + at * width;
        const free = things.every((thing) => {
          const box = boxOf(level, thing);
          return spot + BALLOON.bag + 1 < box.left || spot - BALLOON.bag - 1 > box.right;
        });
        const wired = wiresFor(level).some(([x0, , x1]) => spot > x0 - 8 && spot < x1 + 8);
        return free && !wired && spot > BALLOON.bag + 2 && spot < WORLD.width - BALLOON.bag - 2;
      });
      expect(clear, `field at ${x}`).toBe(true);
    }
  });
});

describe('the balloon', () => {
  it('sinks, and rises on the burner, which uses gas', () => {
    const state = playing(200, 300);
    run(state, 1);
    expect(state.vy).toBeGreaterThan(15);
    run(state, 1.5, { burn: true, fan: 0 });
    expect(state.vy).toBeLessThan(0);
    expect(state.gas).toBeLessThan(TANK);
    state.gas = 0;
    run(state, 0.1, { burn: true, fan: 0 });
    expect(state.burning).toBe(false);
  });

  it('goes with the wind, which is not the same at every height', () => {
    const high = playing(200, 180, 1);
    run(high, 2);
    expect(high.x).toBeLessThan(195);
    expect(windAt(1, 180)).toBeLessThan(0);
    expect(windAt(1, 400)).toBeGreaterThan(0);
    expect(Math.abs(windAt(1 + PLACES.length, 180))).toBeGreaterThan(Math.abs(windAt(1, 180)));
  });

  it('lands once on each field, for gas and points, and can take off again', () => {
    const state = playing(200, 580);
    state.gas = 50;
    const events = run(state, 1);
    expect(events).toEqual([expect.objectContaining({ type: 'landed', points: 100 })]);
    expect(state.gas).toBe(68);
    expect(state.resting).toBe(true);
    run(state, 0.3, { burn: true, fan: 0 });
    expect(state.y).toBeLessThan(588);
    expect(types(run(state, 2.5))).toEqual(['touch']);
  });

  it('is lost if it comes down hard, or into something, or runs out of gas', () => {
    const hard = playing(200, 580);
    hard.vy = GENTLE.down + 5;
    expect(run(hard, 0.5)).toEqual([expect.objectContaining({ why: 'bump' })]);
    const tree = placeFor(0).things[0];
    const tangled = playing(tree.x, groundAt(0, tree.x) - tree.h + 10);
    expect(run(tangled, 0.1)).toEqual([expect.objectContaining({ why: 'tangle' })]);
    const empty = playing(30, 589);
    empty.gas = 0;
    expect(run(empty, 0.5)).toContainEqual(expect.objectContaining({ why: 'gas' }));
    expect(types(run(empty, 1.5))).toContain('back');
    expect(empty.lives).toBe(2);
    expect(empty.gas).toBeGreaterThanOrEqual(70);
  });

  it('keeps clear of wires and geese', () => {
    const level = PLACES.findIndex(({ name }) => name === 'Power Lines');
    const [x0, y0, x1] = wiresFor(level)[0];
    const wired = playing((x0 + x1) / 2, y0 + 20, level);
    expect(run(wired, 0.05)).toEqual([expect.objectContaining({ why: 'tangle' })]);
    const fair = PLACES.findIndex(({ geese }) => geese !== undefined);
    const state = playing(200, PLACES[fair].geese!.y + BALLOON.bagUp, fair);
    while (Math.abs(gooseX(state)! - 200) > 30) {
      state.clock += STEP;
    }
    expect(run(state, 0.05)).toEqual([expect.objectContaining({ why: 'geese' })]);
  });

  it('finishes a place when every field is done, with a bonus for gas, and has three lives', () => {
    const state = playing(200, 585);
    state.done = [false, true];
    expect(types(run(state, 1))).toEqual(['landed', 'cleared']);
    const last = playing(200, 580);
    last.lives = 1;
    last.vy = 90;
    expect(types(run(last, 2))).toEqual(['mishap', 'over']);
  });
});

interface Skill {
  readonly reaction: number;
  /** How far out it judges heights and distances. */
  readonly wobble: number;
  /** How much faster than it should it likes to go. */
  readonly brisk: number;
}

/** Plays as a person might: goes up and over to the nearest field, then comes down on it, checking now and then. */
function robot(seed: number, { reaction, wobble, brisk }: Skill): { places: number; score: number; seconds: number; lost: Record<string, number> } {
  const random = seeded(seed);
  const state = newGame();
  const lost: Record<string, number> = {};
  let seconds = 0;
  const off = () => (random() + random() - 1) * wobble;
  while (state.phase !== 'over' && state.level < 32) {
    start(state);
    let think = 0;
    let controls: Controls = IDLE;
    while (state.phase === 'play' || state.phase === 'lost') {
      think -= STEP;
      if (think <= 0) {
        think = reaction * (0.7 + random() * 0.6);
        controls = decide(state, brisk, off);
      }
      for (const event of step(state, controls)) {
        if (event.type === 'mishap') {
          lost[event.why] = (lost[event.why] ?? 0) + 1;
        }
      }
      seconds += STEP;
    }
    if (state.phase === 'cleared') {
      nextPlace(state);
    }
  }
  return { places: state.level, score: state.score, seconds, lost };
}

function decide(state: State, brisk: number, off: () => number): Controls {
  const { level } = state;
  const { things, geese } = placeFor(level);
  const x = state.x + off();
  const y = state.y + off();
  const fields = fieldsFor(level).flatMap((field, i) => (state.done[i] ? [] : [field]));
  const field = fields.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (!field) {
    return IDLE;
  }
  // Aims for the side of the field with the most room.
  const near = things.map((thing) => boxOf(level, thing));
  const room = (spot: number) => Math.min(spot - 26, 374 - spot, ...near.map((box) => Math.max(box.left - spot, spot - box.right) - 24));
  const target = [-0.3, -0.15, 0, 0.15, 0.3].map((at) => field.x + at * field.width).sort((a, b) => room(b) - room(a))[0];
  const dx = target - x;
  const overhead = Math.abs(dx) < Math.max(7, field.width * 0.2);
  let down: number;
  if (overhead) {
    const left = groundAt(level, target) - y;
    down = Math.min(62, 15 + left * 0.42) * brisk;
  } else {
    const between = near.filter((box) => box.right > Math.min(x, target) - 34 && box.left < Math.max(x, target) + 34);
    const wires = wiresFor(level).filter(([x0, , x1]) => x1 > Math.min(x, target) - 34 && x0 < Math.max(x, target) + 34);
    const low = Math.min(groundAt(level, x), groundAt(level, target), ...between.map((box) => box.top), ...wires.map(([, y0, , y1]) => Math.min(y0, y1)));
    down = Math.max(-60, Math.min(55, (low - 34 - y) * 0.9)) * brisk;
  }
  const goose = gooseX(state);
  if (goose !== null && geese) {
    const coming = (state.x - goose) * Math.sign(geese.speed);
    const inWay = y - 56 - 40 < geese.y && y + 22 > geese.y;
    if (coming > -50 && coming < 190 && inWay) {
      down = y - 34 > geese.y ? 60 : -60;
    }
  }
  const across = Math.max(-62, Math.min(62, dx * 0.75)) * brisk;
  // Waits over where it is until it is high enough to set off sideways.
  const blocked = near.some((box) => box.top < y + 6 && Math.abs((box.left + box.right) / 2 - x) < 75 && Math.sign(box.left - x) === Math.sign(dx) && Math.abs(dx) > Math.abs(box.left - x));
  const wanted = blocked ? 0 : across;
  const gap = wanted - state.vx;
  return { burn: state.vy > down, fan: Math.abs(gap) < 7 ? 0 : Math.sign(gap) };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('can be finished all the way round by a careful player', () => {
    const best = Math.max(...Array.from({ length: 6 }, (_, seed) => robot(seed + 1, { reaction: 0.08, wobble: 3, brisk: 1 }).places));
    expect(best).toBeGreaterThanOrEqual(PLACES.length);
  });

  it('lets a steady player last a good while, but not for ever', () => {
    const places = middle(Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.18, wobble: 8, brisk: 1.15 }).places));
    expect(places).toBeGreaterThanOrEqual(3);
    expect(places).toBeLessThanOrEqual(20);
  });

  it('lets a beginner finish the first place', () => {
    const places = middle(Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.4, wobble: 18, brisk: 1.45 }).places));
    expect(places).toBeGreaterThanOrEqual(1);
  });
});
