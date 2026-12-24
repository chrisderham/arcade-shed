import { describe, expect, it } from 'vitest';
import type { GameEvent, State, Vegetable } from './core';
import { aim, ANGLE, bestShot, fire, FLOOR, groundAt, hintPath, newGame, nextDuel, pick, start, STEP, step, WORLD } from './core';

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

function playing(seed = 1, twoPlayers = true): State {
  const state = newGame(seeded(seed));
  start(state, twoPlayers);
  state.wind = 0;
  return state;
}

/** Runs until whatever is in the air has landed and the next turn has come. */
function land(state: State, random = seeded(5)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < 30 && (state.phase === 'flight' || state.phase === 'settle'); t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

/** The best shot with a vegetable, all the way to the next turn. */
function shoot(state: State, vegetable: Vegetable): GameEvent[] {
  const best = bestShot(state, state.turn);
  expect(pick(state, vegetable)).toBe(true);
  aim(state, best.angle, best.power);
  return [...fire(state), ...land(state)];
}

describe('the hill', () => {
  it('always leaves both farmers able to hit each other, whatever the wind', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const state = playing(seed);
      for (const wind of [-55, 0, 55]) {
        state.wind = wind;
        expect(bestShot(state, 0).miss).toBeLessThan(26);
        expect(bestShot(state, 1).miss).toBeLessThan(26);
      }
    }
  });

  it('gets a hole where a turnip lands, but never one through the bottom', () => {
    const state = playing();
    aim(state, ANGLE.most, 0);
    const before = [...state.ground];
    fire(state);
    land(state);
    expect(state.ground.some((y, x) => y > before[x] + 10)).toBe(true);
    for (let i = 0; i < 40; i++) {
      state.phase = 'aim';
      state.farmers.forEach((farmer) => {
        farmer.health = 100;
      });
      aim(state, 1.2, 0.1 + (i % 9) * 0.1);
      fire(state);
      land(state);
    }
    expect(Math.max(...state.ground)).toBeLessThanOrEqual(FLOOR);
    expect(state.ground).toHaveLength(WORLD.width + 1);
  });
});

describe('a lob', () => {
  it('starts out along the dotted line', () => {
    const state = playing();
    state.wind = 40;
    aim(state, 1.1, 0.7);
    const dots = hintPath(state, 6);
    fire(state);
    for (let t = 0; t < 0.33 - STEP / 2; t += STEP) {
      step(state, seeded(1));
    }
    expect(Math.abs(state.lobs[0].x - dots[5].x)).toBeLessThan(2);
    expect(Math.abs(state.lobs[0].y - dots[5].y)).toBeLessThan(2);
  });

  it('hurts the other farmer, then it is their turn', () => {
    const state = playing();
    const events = shoot(state, 'turnip');
    expect(types(events)).toEqual(['lob', 'bang', 'hurt', 'turn']);
    expect(state.farmers[1].health).toBeLessThan(75);
    expect(state.farmers[0].health).toBe(100);
    expect(state.turn).toBe(1);
  });

  it('is blown by the wind', () => {
    const landed = [-60, 60].map((wind) => {
      const state = playing(3);
      state.wind = wind;
      aim(state, 1.25, 0.6);
      fire(state);
      return land(state).find((event) => event.type === 'bang' || event.type === 'gone');
    });
    expect(landed[0]).toMatchObject({ type: 'bang' });
    expect(landed[0]).not.toEqual(landed[1]);
  });

  it('can go right off the edge', () => {
    const state = playing();
    aim(state, 0.9, 1);
    fire(state);
    expect(types(land(state))).toEqual(['gone', 'turn']);
  });
});

describe('the other vegetables', () => {
  it('run out', () => {
    const state = playing();
    shoot(state, 'pumpkin');
    state.turn = 0;
    expect(pick(state, 'pumpkin')).toBe(false);
    expect(state.farmers[0].picked).toBe('turnip');
  });

  it('a pumpkin makes a bigger hole, peas burst into five, and a carrot digs first', () => {
    const pumpkin = shoot(playing(), 'pumpkin').find((event) => event.type === 'bang');
    expect(pumpkin).toMatchObject({ size: 54 });
    const peas = types(shoot(playing(), 'peas'));
    expect(peas).toContain('burst');
    expect(peas.filter((type) => type === 'bang' || type === 'gone')).toHaveLength(5);
    const state = playing();
    pick(state, 'carrot');
    aim(state, 0.5, 0.5);
    fire(state);
    const events = land(state);
    const dug = events.find((event) => event.type === 'dig') as { x: number };
    const bang = events.find((event) => event.type === 'bang') as { x: number };
    expect(bang.x - dug.x).toBeGreaterThan(15);
  });
});

describe('a duel', () => {
  it('ends when a farmer has had enough', () => {
    const state = playing(1, false);
    state.farmers[1].health = 5;
    const events = shoot(state, 'turnip');
    expect(types(events)).toContain('won');
    expect(state.phase).toBe('cleared');
    state.farmers[0].health = 30;
    nextDuel(state, seeded(2));
    expect(state.round).toBe(1);
    expect(state.farmers.map((farmer) => farmer.health)).toEqual([80, 100]);
  });

  it('is lost if you do it to yourself', () => {
    const state = playing(1, false);
    state.farmers[0].health = 5;
    aim(state, Math.PI / 2, 0.1);
    fire(state);
    expect(types(land(state))).toContain('over');
  });

  it('two players score nothing, and take it in turns to start', () => {
    const state = playing(1, true);
    state.farmers[1].health = 5;
    shoot(state, 'turnip');
    expect(state.score).toBe(0);
    nextDuel(state, seeded(2));
    expect(state.turn).toBe(1);
    expect(state.phase).toBe('aim');
  });

  it('the computer takes its turn by itself', () => {
    const state = playing(1, false);
    aim(state, ANGLE.most, 1);
    fire(state);
    land(state);
    expect(state.phase).toBe('think');
    for (let t = 0; t < 1.5 && state.phase === 'think'; t += STEP) {
      step(state, seeded(3));
    }
    expect(state.phase).toBe('flight');
    expect(groundAt(state, -50)).toBe(state.ground[0]);
  });
});

interface Played {
  readonly rounds: number;
  readonly turns: number;
  /** The fewest shots any duel was won with. */
  readonly fewest: number;
}

/** Plays as a person might: a poor first guess, then closer each time, and never perfect. */
function robot(seed: number, first: number, never: number, limit = 25): Played {
  const random = seeded(seed);
  const state = newGame(random);
  start(state, false);
  let turns = 0;
  let fewest = Infinity;
  while (state.phase !== 'over' && state.round < limit) {
    if (state.phase === 'aim') {
      const farmer = state.farmers[0];
      const best = bestShot(state, 0);
      const out = first * 0.62 ** farmer.shots + never;
      const off = () => (random() + random() + random() - 1.5) * out;
      if (farmer.shots >= 1 && farmer.stock.pumpkin > 0) {
        pick(state, 'pumpkin');
      } else if (farmer.shots >= 3 && farmer.stock.peas > 0) {
        pick(state, 'peas');
      }
      aim(state, best.angle + off(), best.power + off());
      fire(state);
      turns++;
    }
    step(state, random);
    if (state.phase === 'cleared') {
      fewest = Math.min(fewest, state.farmers[0].shots);
      nextDuel(state, random);
    }
  }
  return { rounds: state.round, turns, fewest };
}

function middle(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player win a few rounds, but not for ever, and never in a shot or two', () => {
    const games = Array.from({ length: 12 }, (_, seed) => robot(seed + 1, 0.14, 0.03, 12));
    expect(middle(games.map((game) => game.rounds))).toBeGreaterThanOrEqual(2);
    expect(middle(games.map((game) => game.rounds))).toBeLessThanOrEqual(10);
    expect(Math.min(...games.map((game) => game.fewest))).toBeGreaterThanOrEqual(3);
  });
});
