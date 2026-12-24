import { describe, expect, it } from 'vitest';
import type { Bird, BirdKind, GameEvent, State } from './core';
import { BOTTLES_X, fire, GROUND_Y, LOWEST_AIM, newGame, nextWave, planWave, ROCKETS, start, STEP, step, usePrize, VEG_X, WORLD } from './core';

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

/** A game in play with nothing on its way. The far-off arrival keeps the wave from ending. */
function quiet(): State {
  const state = newGame(seeded(1));
  state.arrivals = [{ at: 9999, kind: 'rook' }];
  start(state);
  return state;
}

function bird(kind: BirdKind, x: number, y: number, vy = 0, target = 0): Bird {
  return { kind, x, y, vx: 0, vy, fromX: x, fromY: 48, target, next: 9999 };
}

function run(state: State, seconds: number, random = seeded(3)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('rockets', () => {
  it('go up from the nearest crate that has any, and burst where you tapped', () => {
    const state = quiet();
    fire(state, 380, 200);
    expect(state.rockets).toEqual([ROCKETS, ROCKETS, ROCKETS - 1]);
    state.rockets[2] = 0;
    fire(state, 380, 200);
    expect(state.rockets).toEqual([ROCKETS, ROCKETS - 1, 0]);
    const bursts = run(state, 1.2).filter((event) => event.type === 'burst');
    expect(bursts).toHaveLength(2);
    expect(bursts[0]).toMatchObject({ x: 380, y: 200 });
  });

  it('run out', () => {
    const state = quiet();
    for (let i = 0; i < ROCKETS * 3; i++) {
      expect(fire(state, 200, 300)).toBe(true);
    }
    expect(fire(state, 200, 300)).toBe(false);
  });

  it('cannot be aimed into the vegetables', () => {
    const state = quiet();
    fire(state, 200, 700);
    expect(state.flying[0].toY).toBe(LOWEST_AIM);
  });
});

describe('bursts', () => {
  it('are worth more for each bird they catch', () => {
    const state = quiet();
    state.birds = [bird('rook', 200, 300), bird('rook', 215, 300), bird('rook', 185, 300), bird('rook', 330, 300)];
    fire(state, 200, 300);
    run(state, 1.2);
    expect(state.birds).toHaveLength(1);
    expect(state.score).toBe(25 + 50 + 75);
  });

  it('set off a stolen rocket, which carries on the count', () => {
    const state = quiet();
    state.birds = [bird('thief', 200, 300), bird('rook', 238, 300)];
    fire(state, 172, 300);
    const events = run(state, 1.6);
    expect(types(events).filter((type) => type === 'burst')).toHaveLength(2);
    expect(state.birds).toHaveLength(0);
    expect(state.score).toBe(50 + 50);
  });
});

describe('birds', () => {
  it('eat a vegetable, and the game ends with the last one', () => {
    const state = quiet();
    state.birds = [bird('rook', VEG_X[2], GROUND_Y - 40, 60, 2)];
    expect(types(run(state, 1))).toEqual(['eaten']);
    expect(state.veg.filter(Boolean)).toHaveLength(5);
    state.veg = [true, false, false, false, false, false];
    state.birds = [bird('rook', VEG_X[0], GROUND_Y - 40, 60, 0)];
    expect(types(run(state, 1))).toEqual(['eaten', 'over']);
  });

  it('knock over a crate until the next wave', () => {
    const state = quiet();
    state.birds = [bird('rook', BOTTLES_X[1], GROUND_Y - 40, 60, VEG_X.length + 1)];
    expect(types(run(state, 1))).toEqual(['knocked']);
    fire(state, 200, 300);
    expect(state.rockets[1]).toBe(ROCKETS);
    nextWave(state, seeded(2));
    expect(state.bottles).toEqual([true, true, true]);
  });

  it('split from a flock into three', () => {
    const state = quiet();
    state.birds = [{ ...bird('flock', 200, 200, 60), next: 210 }];
    expect(types(run(state, 0.3))).toEqual(['split']);
    expect(state.birds.map((each) => each.kind)).toEqual(['rook', 'rook', 'rook']);
  });

  it('are seen off once by the scarecrow', () => {
    const state = quiet();
    usePrize(state, 'scarecrow');
    state.birds = [bird('rook', VEG_X[0], GROUND_Y - 40, 60, 0), bird('rook', VEG_X[1], GROUND_Y - 60, 60, 1)];
    expect(types(run(state, 1.5))).toEqual(['saved', 'eaten']);
  });
});

describe('waves', () => {
  it('end with a bonus once the sky is clear, and regrow a vegetable after every third', () => {
    const state = quiet();
    state.arrivals = [];
    state.veg[4] = false;
    expect(types(run(state, 0.1))).toEqual(['cleared']);
    expect(state.score).toBe(5 * 100 + 30 * 10);
    expect(state.veg[4]).toBe(false);
    nextWave(state, seeded(1));
    nextWave(state, seeded(1));
    state.arrivals = [];
    start(state);
    run(state, 0.1);
    expect(state.veg[4]).toBe(true);
  });

  it('start with plain rooks and bring in the others one at a time', () => {
    const kinds = (wave: number) => new Set(Array.from({ length: 40 }, (_, seed) => planWave(wave, seeded(seed))).flat().map((each) => each.kind)).size;
    expect([0, 1, 2, 3, 4].map(kinds)).toEqual([1, 2, 3, 4, 5]);
  });
});

/** Plays as a person might: looks for the most urgent bird, aims ahead of it, and is a bit slow and a bit off. */
function robot(seed: number, reaction: number, wobble: number): { waves: number; lostInFirst: number; seconds: number } {
  const random = seeded(seed);
  const state = newGame(random);
  let lostInFirst = 0;
  let seconds = 0;
  while (state.phase !== 'over' && state.wave < 40) {
    start(state);
    let wait = reaction;
    const aimedAt = new Map<Bird, number>();
    while (state.phase === 'play') {
      wait -= STEP;
      if (wait <= 0) {
        const threats = state.birds
          .filter((each) => each.y > 90 && each.x > 0 && each.x < WORLD.width && (aimedAt.get(each) ?? -9) < state.clock - 1.3)
          .sort((a, b) => (GROUND_Y - a.y) / (a.vy || 20) - (GROUND_Y - b.y) / (b.vy || 20));
        const pick = threats[0];
        if (pick) {
          const lead = 0.3 + (GROUND_Y - pick.y) / 640;
          const off = () => (random() + random() - 1) * wobble;
          fire(state, pick.x + pick.vx * lead + off(), Math.min(LOWEST_AIM, pick.y + pick.vy * lead) + off());
          for (const each of threats) {
            if (Math.hypot(each.x - pick.x, each.y - pick.y) < 30) {
              aimedAt.set(each, state.clock);
            }
          }
          wait = reaction * (0.7 + random() * 0.6);
        }
      }
      step(state, random);
      seconds += STEP;
    }
    if (state.wave === 0) {
      lostInFirst = state.veg.filter((there) => !there).length;
    }
    if (state.phase === 'cleared') {
      nextWave(state, random);
    }
  }
  return { waves: state.wave, lostInFirst, seconds };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  const play = (reaction: number, wobble: number) => Array.from({ length: 40 }, (_, seed) => robot(seed + 1, reaction, wobble));

  it('lets a steady player last a good while, but not for ever', () => {
    const games = play(0.55, 34);
    const waves = middle(games.map((game) => game.waves));
    expect(waves).toBeGreaterThanOrEqual(6);
    expect(waves).toBeLessThanOrEqual(14);
  });

  it('goes easy on a beginner in the first wave', () => {
    const games = play(0.9, 60);
    expect(middle(games.map((game) => game.lostInFirst))).toBeLessThanOrEqual(1);
    expect(middle(games.map((game) => game.waves))).toBeGreaterThanOrEqual(3);
  });
});
