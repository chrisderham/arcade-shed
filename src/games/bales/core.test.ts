import { describe, expect, it } from 'vitest';
import { BARNS } from './barns';
import type { Bale, GameEvent, State } from './core';
import { BALE_RADIUS, climb, floorEnds, floorY, GOAT_X, jump, JUMP_SECONDS, newGame, nextLevel, rollDirection, RUN_SPEED, baleSpeed, start, STEP, step, TOP_FLOOR, turn } from './core';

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

/** A barn with no goat kicks and nothing lying about. */
function quiet(): State {
  const state = newGame(seeded(1));
  state.items = [];
  state.bales = [];
  state.nextBale = 999;
  start(state);
  return state;
}

function rolling(floor: number, x: number): Bale {
  return { x, y: floorY(floor) - BALE_RADIUS, vy: 0, floor, falling: false, bouncy: false, jumped: false };
}

function run(state: State, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, () => 0.99));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('barns', () => {
  it.each(BARNS)('$name has ladders and trapdoors only where there is floor', ({ ladders, hatches }) => {
    expect(ladders).toHaveLength(TOP_FLOOR);
    ladders.forEach((places, floor) => {
      expect(places.length).toBeGreaterThan(0);
      for (const x of places) {
        for (const ends of [floorEnds(floor), floorEnds(floor + 1)]) {
          expect(x).toBeGreaterThan(ends.left + 14);
          expect(x).toBeLessThan(ends.right - 14);
        }
      }
    });
    for (const { floor, x } of hatches) {
      expect(floor).toBeGreaterThan(0);
      expect(ladders[floor - 1].every((ladder) => Math.abs(ladder - x) > 24)).toBe(true);
    }
  });
});

describe('the farmer', () => {
  it('waits for the first tap, then runs and turns round at the ends without falling off', () => {
    const state = newGame(seeded(1));
    const x = state.farmer.x;
    run(state, 0.5);
    expect(state.farmer.x).toBe(x);
    const playing = quiet();
    playing.farmer.floor = 1;
    playing.farmer.y = floorY(1);
    for (let i = 0; i < 20 / STEP; i++) {
      step(playing, () => 0.99);
      expect(playing.farmer.x).toBeLessThan(floorEnds(1).right);
      expect(playing.farmer.x).toBeGreaterThan(0);
    }
  });

  it('takes the next ladder when asked, and not otherwise', () => {
    const state = quiet();
    run(state, 4);
    expect(state.farmer.floor).toBe(0);
    climb(state, true);
    turn(state, -1);
    run(state, 9);
    expect(state.farmer.floor).toBe(1);
  });

  it('can change his mind on a ladder', () => {
    const state = quiet();
    climb(state, true);
    while (state.farmer.mode !== 'ladder') {
      step(state, () => 0.99);
    }
    run(state, 0.5);
    climb(state, false);
    run(state, 0.6);
    expect(state.farmer.mode).toBe('run');
    expect(state.farmer.floor).toBe(0);
  });

  it('is knocked over by a bale, loses a life and starts again on the same floor', () => {
    const state = quiet();
    state.farmer.floor = 3;
    state.farmer.y = floorY(3);
    state.farmer.x = 200;
    turn(state, -1);
    state.bales = [rolling(3, 100)];
    expect(types(run(state, 0.6))).toContain('hit');
    run(state, 1.2);
    expect(state.phase).toBe('play');
    expect(state.lives).toBe(2);
    expect(state.farmer.floor).toBe(3);
    expect(state.bales).toEqual([]);
  });

  it('is out when the last life goes', () => {
    const state = quiet();
    state.lives = 1;
    state.farmer.x = 200;
    state.bales = [rolling(0, 220)];
    expect(types(run(state, 2))).toEqual(['hit', 'over']);
    expect(state.phase).toBe('over');
  });

  it('scores for jumping a bale', () => {
    const state = quiet();
    state.farmer.x = 100;
    state.bales = [rolling(0, 100 + (RUN_SPEED + baleSpeed(0)) * (JUMP_SECONDS / 2))];
    jump(state);
    const events = types(run(state, 0.8));
    expect(events).toContain('over-bale');
    expect(events).not.toContain('hit');
    expect(state.score).toBe(100);
  });

  it('bursts three bales with the pitchfork, and no more', () => {
    const state = quiet();
    state.fork = 3;
    state.bales = [150, 200, 250, 300].map((x) => rolling(0, x));
    const events = types(run(state, 2));
    expect(events.filter((type) => type === 'burst')).toHaveLength(3);
    expect(events).toContain('hit');
  });

  it('gets his lunch back by reaching the goat', () => {
    const state = quiet();
    state.farmer.floor = TOP_FLOOR;
    state.farmer.y = floorY(TOP_FLOOR);
    state.farmer.x = GOAT_X + 60;
    turn(state, -1);
    expect(types(run(state, 0.5))).toContain('cleared');
    expect(state.score).toBeGreaterThan(1900);
    nextLevel(state, seeded(2));
    expect(state.phase).toBe('ready');
  });
});

describe('bales', () => {
  it('zigzag down every floor and roll away', () => {
    const state = quiet();
    state.farmer.safe = 999;
    state.bales = [rolling(TOP_FLOOR, 90)];
    const floors = new Set<number>();
    for (let t = 0; t < 30 && state.bales.length > 0; t += STEP) {
      floors.add(state.bales[0].floor);
      step(state, () => 0.99);
    }
    expect(floors.size).toBe(TOP_FLOOR + 1);
    expect(state.bales).toHaveLength(0);
  });

  it('stop while the goat eats the turnip', () => {
    const state = quiet();
    state.nextBale = 0.1;
    state.goatBusy = 6;
    expect(types(run(state, 5.9))).not.toContain('kick');
    expect(types(run(state, 0.4))).toContain('kick');
  });
});

/** Plays a barn as a person might: heads for the ladder, faces bales, and jumps them a little early or late. */
function robot(level: number, seed: number, wobble: number): { cleared: boolean; seconds: number; hits: number; jumped: number } {
  const random = seeded(seed);
  const state = newGame(random);
  while (state.level < level) {
    nextLevel(state, random);
  }
  state.lives = 5;
  start(state);
  let seconds = 0;
  let hits = 0;
  let jumped = 0;
  let early = 0;
  while ((state.phase === 'play' || state.phase === 'hit') && seconds < 180) {
    const farmer = state.farmer;
    if (farmer.mode === 'run') {
      const ladders = BARNS[level % BARNS.length].ladders[farmer.floor] ?? [GOAT_X];
      const target = ladders.reduce((a, b) => (Math.abs(b - farmer.x) < Math.abs(a - farmer.x) ? b : a));
      climb(state, true);
      const danger = state.bales
        .filter((bale) => bale.floor === farmer.floor && !bale.falling && (farmer.x - bale.x) * rollDirection(bale.floor) > -8)
        .sort((a, b) => Math.abs(a.x - farmer.x) - Math.abs(b.x - farmer.x))[0];
      const gap = danger ? Math.abs(danger.x - farmer.x) : Infinity;
      if (gap < 110) {
        turn(state, danger.x < farmer.x ? -1 : 1);
        if (gap < (RUN_SPEED + baleSpeed(level)) * (JUMP_SECONDS / 2 + early)) {
          jump(state);
          early = (random() - 0.5) * wobble;
        }
      } else if (Math.abs(target - farmer.x) > 2) {
        turn(state, target < farmer.x ? -1 : 1);
      }
    }
    for (const event of step(state, random)) {
      if (event.type === 'hit') {
        hits++;
      } else if (event.type === 'over-bale') {
        jumped++;
      }
    }
    seconds += STEP;
  }
  return { cleared: state.phase === 'cleared', seconds, hits, jumped };
}

describe('a robot farmer', () => {
  it.each(BARNS.map((barn, level) => ({ name: barn.name, level })))('finds $name fair but not a walkover', ({ level }) => {
    const games = Array.from({ length: 60 }, (_, seed) => robot(level, seed + 1, 0.16));
    const won = games.filter((game) => game.cleared).length;
    const hits = games.reduce((sum, game) => sum + game.hits, 0) / games.length;
    const quickest = Math.min(...games.map((game) => game.seconds));
    const summary = `won ${won}/60, ${hits.toFixed(2)} hits, quickest ${quickest.toFixed(0)}s`;
    expect(won, summary).toBeGreaterThan(50);
    expect(hits, summary).toBeLessThan(2.2);
    expect(quickest, summary).toBeGreaterThan(12);
  });
});
