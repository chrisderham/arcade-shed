import { describe, expect, it } from 'vitest';
import type { GameEvent, State, Way } from './core';
import { chickAt, DIVE, diveStage, FOX, hop, isStream, itemX, laneAt, LOOP, NEST_X, nestAhead, newGame, nextFarm, pace, ROWS, rowY, start, STEP, step, TIME, WORLD } from './core';
import { FARMS } from './lanes';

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

/** In play with nobody visiting the nests and no chick, and the hen put where asked. */
function playing(row = 0, x = 200): State {
  const state = newGame();
  state.foxWait = 999;
  state.cornWait = 999;
  state.chickWait = 999;
  start(state);
  state.hen.row = row;
  state.hen.x = x;
  state.hen.y = rowY(row);
  return state;
}

function run(state: State, seconds: number, random = seeded(4)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

/** Stands the hen in the middle of the first thing in a lane, once it is well inside the picture. */
function aboard(state: State, row: number): void {
  const lane = laneAt(state.level, row)!;
  while (Math.abs(itemX(state, lane, 0) + lane.width / 2 - 200) > 3) {
    state.clock += STEP;
  }
  state.hen.row = row;
  state.hen.y = rowY(row);
  state.hen.x = itemX(state, lane, 0) + lane.width / 2;
}

describe('farms', () => {
  it.each(FARMS)('$name leaves gaps on the road and floats on the stream', ({ road, stream }) => {
    expect(road).toHaveLength(5);
    expect(stream).toHaveLength(5);
    for (const lane of [...road, ...stream]) {
      const starts = [...lane.at].sort((a, b) => a - b);
      starts.forEach((at, i) => {
        const next = starts[i + 1] ?? starts[0] + LOOP;
        expect(next - at - lane.width).toBeGreaterThan(20);
      });
      // Nothing pops in or out where it can be seen.
      expect(lane.width).toBeLessThanOrEqual(LOOP - WORLD.width);
    }
    for (const lane of road) {
      const widest = Math.max(...lane.at.map((at, i) => (lane.at[i + 1] ?? lane.at[0] + LOOP) - at - lane.width));
      expect(widest).toBeGreaterThan(100);
    }
  });
});

describe('the hen', () => {
  it('hops a row or a step at a time, and not off the edge', () => {
    const state = playing();
    hop(state, 'left');
    expect(types(run(state, 0.3))).toEqual(['hop']);
    expect(state.hen.x).toBeCloseTo(160);
    hop(state, 'down');
    expect(types(run(state, 0.3))).toEqual(['bump']);
    expect(state.hen.row).toBe(0);
    state.hen.x = 20;
    hop(state, 'left');
    expect(types(run(state, 0.3))).toEqual(['bump']);
  });

  it('remembers one hop asked for in mid air', () => {
    const state = playing(ROWS.verge);
    hop(state, 'left');
    run(state, 0.05);
    hop(state, 'left');
    run(state, 0.4);
    expect(state.hen.x).toBeCloseTo(120);
  });

  it('is bonked by traffic, and the last time ends the game', () => {
    const state = playing();
    const bonk = () => {
      aboard(state, 1);
      return types(run(state, 1.2));
    };
    expect(bonk()).toEqual(['mishap']);
    expect(state.lives).toBe(3);
    expect(state.hen.row).toBe(0);
    state.lives = 1;
    expect(bonk()).toEqual(['mishap', 'over']);
  });

  it('rides a log, and is swept away at the edge', () => {
    const state = playing();
    aboard(state, 8);
    const from = state.hen.x;
    expect(run(state, 1)).toEqual([]);
    expect(state.hen.x).toBeGreaterThan(from + 15);
    const events = run(state, 12);
    expect(events[0]).toMatchObject({ type: 'mishap', why: 'swept' });
  });

  it('falls in if there is nothing to land on', () => {
    const state = playing(ROWS.verge);
    const lane = laneAt(0, 7)!;
    const empty = () => lane.at.every((_, i) => itemX(state, lane, i) > 230 || itemX(state, lane, i) + lane.width < 170);
    while (!empty()) {
      state.clock += STEP;
    }
    hop(state, 'up');
    expect(run(state, 0.3)).toContainEqual(expect.objectContaining({ type: 'mishap', why: 'splash' }));
  });

  it('gets a ducking when the ducks dive', () => {
    const state = playing();
    const lane = laneAt(0, 10)!;
    const diver = lane.dives![0];
    while ((state.clock + diver * 1.7) % DIVE.cycle > 0.1 || Math.abs(itemX(state, lane, diver) - 200) > 60) {
      state.clock += STEP;
    }
    state.hen.row = 10;
    state.hen.y = rowY(10);
    state.hen.x = itemX(state, lane, diver) + lane.width / 2;
    expect(run(state, DIVE.warn)).toEqual([]);
    expect(run(state, 1.5)).toContainEqual(expect.objectContaining({ why: 'splash' }));
  });

  it('runs out of time', () => {
    const state = playing();
    const events = run(state, TIME + 0.1);
    expect(types(events)).toEqual(['hurry', 'mishap']);
  });
});

describe('the nests', () => {
  /** On a log just below a nest. */
  function below(nest: number): State {
    const state = playing();
    const lane = laneAt(0, 11)!;
    while (Math.abs(itemX(state, lane, 0) + lane.width / 2 - NEST_X[nest]) > 3) {
      state.clock += STEP;
    }
    state.hen.row = 11;
    state.hen.y = rowY(11);
    state.hen.x = NEST_X[nest];
    return state;
  }

  it('take one hen each, with a bonus for the time left, a chick and corn', () => {
    const state = below(2);
    state.hen.chick = true;
    state.corn = { nest: 2, left: 5 };
    hop(state, 'up');
    expect(run(state, 0.3)).toContainEqual(expect.objectContaining({ type: 'nest', chick: true, corn: true, points: 50 + TIME * 5 + 300 }));
    expect(state.nests).toEqual([false, false, true, false, false]);
    expect(state.hen.row).toBe(0);
    state.hen.x = 200;
    expect(nestAhead(state)).toBe(-1);
  });

  it('have hedges between them, which only stop her', () => {
    const state = below(2);
    state.hen.x = 162;
    hop(state, 'up');
    expect(types(run(state, 0.1))).toEqual(['bump']);
    expect(state.phase).toBe('play');
  });

  it('are safe while the fox only shows its ears, but not once it is in', () => {
    const early = below(1);
    early.fox = { nest: 1, age: 0 };
    hop(early, 'up');
    expect(types(run(early, 0.3))).toContain('nest');
    const late = below(1);
    late.fox = { nest: 1, age: FOX.ears };
    hop(late, 'up');
    expect(run(late, 0.3)).toContainEqual(expect.objectContaining({ why: 'fox' }));
  });

  it('finish the farm when all five are filled, and every third farm gives a life', () => {
    const state = below(4);
    state.nests = [true, true, true, true, false];
    state.level = 0;
    hop(state, 'up');
    expect(types(run(state, 0.3))).toContain('cleared');
    expect(state.lives).toBe(4);
    nextFarm(state);
    expect(state.nests).toEqual([false, false, false, false, false]);
    expect(state.phase).toBe('ready');
  });
});

describe('the lost chick', () => {
  it('climbs on when she lands beside it, and is lost with her', () => {
    const state = playing(ROWS.verge);
    state.chick = { row: ROWS.verge, item: -1, x: 160 };
    hop(state, 'left');
    expect(types(run(state, 0.3))).toEqual(['hop', 'chick']);
    expect(state.hen.chick).toBe(true);
    state.timeLeft = 0.01;
    run(state, 1.3);
    expect(state.hen.chick).toBe(false);
  });

  it('turns up where she can reach it', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const state = playing();
      state.level = seed % 4;
      state.chickWait = 0;
      step(state, seeded(seed));
      expect(state.chick).not.toBeNull();
      expect(chickAt(state)).not.toBeNull();
      expect(state.chick!.row === ROWS.verge || isStream(state.chick!.row)).toBe(true);
    }
  });
});

interface Skill {
  /** Seconds between deciding and hopping. */
  readonly lag: number;
  /** How far ahead it plans, in seconds. */
  readonly ahead: number;
  /** The room it leaves itself, in world units. */
  readonly margin: number;
  /** How often it just goes for it. */
  readonly slips: number;
}

interface Spot {
  readonly row: number;
  readonly x: number;
  readonly first: Way | null;
}

const BEAT = 0.3;

/** Is this place safe to be, at a time, with some room to spare? */
function safeAt(state: State, clock: number, row: number, x: number, margin: number): boolean {
  if (x < 12 || x > WORLD.width - 12) {
    return false;
  }
  const lane = laneAt(state.level, row);
  if (!lane) {
    return true;
  }
  const then = { ...state, clock };
  if (isStream(row)) {
    return lane.at.some((_, item) => {
      const left = itemX(then, lane, item);
      return x > left + margin && x < left + lane.width - margin && diveStage(then, lane, item) !== 'under';
    });
  }
  return lane.at.every((_, item) => {
    const left = itemX(then, lane, item);
    return x < left - 10 - margin || x > left + lane.width + 10 + margin;
  });
}

/** Looks through every route for the next few seconds, a beat at a time, and gives the first move of the best. */
function plan(state: State, { ahead, margin }: Skill): Way | null {
  const fine = (clock: number, row: number, x: number, drift: number) =>
    [0.08, 0.19, BEAT].every((t) => safeAt(state, clock + t, row, x + drift * (t - 0.08), margin));
  let spots: Spot[] = [{ row: state.hen.row, x: state.hen.x, first: null }];
  let best = spots[0];
  for (let beat = 0; beat * BEAT < ahead; beat++) {
    const clock = state.clock + beat * BEAT;
    const seen = new Map<number, Spot>();
    for (const spot of spots) {
      const nest = NEST_X.findIndex((x, i) => Math.abs(x - spot.x) < 18 - margin / 2 && !state.nests[i] && state.fox?.nest !== i);
      if (spot.row === 11 && nest >= 0) {
        return beat === 0 ? 'up' : spot.first;
      }
      const moves: readonly (readonly [Way | null, number, number])[] = [
        ['up', 1, 0],
        [null, 0, 0],
        ['left', 0, -40],
        ['right', 0, 40],
        ['down', -1, 0],
      ];
      for (const [way, up, across] of moves) {
        const row = spot.row + up;
        if (row < 0 || row > 11) {
          continue;
        }
        const lane = laneAt(state.level, row);
        const drift = isStream(row) && lane ? lane.speed * pace(state.level) : 0;
        const x = spot.x + across;
        const key = row * 100 + Math.round(x / 14);
        if (!seen.has(key) && fine(clock, row, x, drift)) {
          seen.set(key, { row, x: x + drift * BEAT, first: beat === 0 ? way : spot.first });
        }
      }
    }
    if (seen.size === 0) {
      break;
    }
    spots = [...seen.values()];
    best = spots.reduce((top, spot) => (spot.row > top.row ? spot : top));
  }
  return best.first;
}

/** Plays as a person might: plans a little way ahead, then hops a moment after deciding, and now and then just goes for it. */
function robot(seed: number, skill: Skill): { farms: number; seconds: number; lost: string[] } {
  const random = seeded(seed);
  const state = newGame();
  const lost: string[] = [];
  let seconds = 0;
  while (state.phase !== 'over' && state.level < 20) {
    start(state);
    let think = 0.3;
    let decided: Way | null = null;
    let wait = 0;
    while (state.phase === 'play' || state.phase === 'lost') {
      think -= STEP;
      wait -= STEP;
      if (decided && wait <= 0) {
        hop(state, decided);
        decided = null;
        think = 0.13 + random() * 0.1;
      } else if (!decided && think <= 0 && state.phase === 'play' && !state.hen.hop) {
        think = 0.12;
        decided = random() < skill.slips ? 'up' : plan(state, skill);
        wait = skill.lag * (0.5 + random());
      }
      for (const event of step(state, random)) {
        if (event.type === 'mishap') {
          lost.push(event.why);
          decided = null;
        }
      }
      seconds += STEP;
    }
    if (state.phase === 'cleared') {
      nextFarm(state);
    }
  }
  return { farms: state.level, seconds, lost };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  const play = (skill: Skill) => Array.from({ length: 12 }, (_, seed) => robot(seed + 1, skill));

  it('lets a steady player last a good while, but not for ever', () => {
    const farms = middle(play({ lag: 0.12, ahead: 3, margin: 6, slips: 0.004 }).map((game) => game.farms));
    expect(farms).toBeGreaterThanOrEqual(2);
    expect(farms).toBeLessThanOrEqual(10);
  });

  it('lets a casual player finish the first farm', () => {
    expect(middle(play({ lag: 0.15, ahead: 2.2, margin: 5, slips: 0.006 }).map((game) => game.farms))).toBeGreaterThanOrEqual(1);
  });
});
