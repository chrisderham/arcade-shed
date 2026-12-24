import { describe, expect, it } from 'vitest';
import type { GameEvent, State } from './core';
import { GOLDEN_Y, LINE_Y, linePests, marchSpeed, movePlayer, newGame, nextWave, pestX, pestY, PLAYER_Y, SQUIRTS, start, STEP, step, usePrize, WORLD } from './core';
import { COLUMNS, WAVES } from './waves';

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

/** In play with these pests, no pots, and nothing thrown or crossing. */
function playing(rows: string[]): State {
  const state = newGame();
  state.pests = linePests(rows);
  state.total = state.pests.length;
  state.chips = [];
  state.blobWait = 999;
  state.goldenWait = 999;
  state.diveWait = 999;
  start(state);
  return state;
}

function run(state: State, seconds: number, random = seeded(5)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('waves', () => {
  it.each(WAVES)('$name is well formed', ({ rows }) => {
    for (const row of rows) {
      expect(row).toMatch(/^[scnb.]+$/);
      expect(row).toHaveLength(COLUMNS);
    }
  });
});

describe('the pests', () => {
  it('march to the edge, step down and turn back', () => {
    const state = playing(['ssssssss']);
    movePlayer(state, 0);
    state.shotWait = 999;
    const top = state.top;
    const events = run(state, 5);
    expect(types(events)).toContain('march');
    expect(state.top).toBeGreaterThan(top);
    for (const pest of state.pests) {
      expect(pestX(state, pest)).toBeGreaterThan(0);
      expect(pestX(state, pest)).toBeLessThan(WORLD.width);
    }
  });

  it('go faster as there are fewer', () => {
    const state = playing(['ssssssss']);
    const before = marchSpeed(state);
    state.pests = state.pests.slice(0, 1);
    expect(marchSpeed(state)).toBeGreaterThan(before * 2);
  });

  it('cost a life when they reach the vegetables, and are swept back up', () => {
    const state = playing(['s.......']);
    state.shotWait = 999;
    state.top = LINE_Y;
    expect(types(run(state, STEP))).toEqual(['reached', 'hit']);
    run(state, 1.2);
    expect(state.lives).toBe(2);
    expect(state.phase).toBe('play');
    expect(state.top).toBeLessThan(LINE_Y - 100);
  });

  it('beetles fly down and go back to their places', () => {
    const state = playing(['b.......']);
    state.wave = 2;
    state.diveWait = 0;
    state.shotWait = 999;
    movePlayer(state, 380);
    expect(types(run(state, 0.1))).toContain('dive');
    expect(state.pests[0].dive).not.toBeNull();
    state.diveWait = 999;
    run(state, 4);
    expect(state.pests[0].dive).toBeNull();
  });
});

describe('the hose', () => {
  it('washes off a slug at once, and a snail at the second go', () => {
    const state = playing(['s.......']);
    movePlayer(state, pestX(state, state.pests[0]));
    expect(types(run(state, 2))).toContain('washed');
    expect(state.phase).toBe('cleared');
    expect(state.score).toBe(10);
    const snail = playing(['n.......']);
    movePlayer(snail, pestX(snail, snail.pests[0]) + 12);
    const events = types(run(snail, 2.4));
    expect(events.filter((type) => type === 'shell')).toHaveLength(1);
    expect(events).toContain('washed');
  });

  it('only runs while you press, so a pot can be a shelter', () => {
    const state = playing(['s.......']);
    state.chips = newGame().chips;
    const chips = state.chips.length;
    movePlayer(state, 62);
    state.firing = false;
    expect(types(run(state, 1.5))).not.toContain('squirt');
    expect(state.chips).toHaveLength(chips);
    state.firing = true;
    expect(types(run(state, 0.1))).toContain('squirt');
  });

  it('loses its prize at the end of the wave', () => {
    const state = playing(['s.......']);
    usePrize(state, 'twin');
    nextWave(state);
    expect(state.hose).toBeNull();
    expect(state.squirts).toBe(0);
  });

  it('goes back to normal when a prize runs out', () => {
    const state = playing(['s.......']);
    movePlayer(state, 390);
    usePrize(state, 'fan');
    run(state, 0.45);
    expect(state.shots.length).toBeGreaterThanOrEqual(6);
    run(state, SQUIRTS.fan * 0.4);
    expect(state.hose).toBeNull();
  });

  it('soapy water goes through three', () => {
    const state = playing(['s.......', 's.......', 's.......', 's.......']);
    state.shotWait = 0;
    usePrize(state, 'soap');
    movePlayer(state, pestX(state, state.pests[0]) + 10);
    step(state, seeded(1));
    state.shotWait = 999;
    run(state, 1.5);
    expect(state.pests).toHaveLength(1);
  });

  it('wins a prize from the golden snail', () => {
    const state = playing(['s.......']);
    state.golden = { x: 300, vx: 0 };
    state.shots = [{ x: 300, y: GOLDEN_Y + 20, vx: 0, through: 0, met: [] }];
    movePlayer(state, 300);
    expect(types(run(state, 0.1))).toContain('golden');
    expect(state.score).toBe(200);
    expect(types(run(state, 6))).toContain('prize');
  });
});

describe('the pots', () => {
  it('are worn away by your own hose, one chip a squirt', () => {
    const state = playing(['.......s']);
    state.chips = newGame().chips;
    const chips = state.chips.length;
    movePlayer(state, 62);
    step(state, seeded(1));
    state.shotWait = 999;
    expect(types(run(state, 0.5))).toEqual(['chip']);
    expect(state.chips).toHaveLength(chips - 1);
  });

  it('are no use for sitting behind all night', () => {
    const cleared = Array.from({ length: 30 }, (_, seed) => {
      const random = seeded(seed + 1);
      const state = newGame();
      while (state.phase !== 'over' && state.wave < 40) {
        start(state);
        movePlayer(state, 62);
        while (state.phase === 'play' || state.phase === 'hit') {
          step(state, random);
        }
        if (state.phase === 'cleared') {
          nextWave(state);
        }
      }
      return state.wave;
    });
    expect(middle(cleared)).toBeLessThanOrEqual(4);
  });
});

describe('slime', () => {
  it('chips the pots, which shelter you', () => {
    const state = playing(['s.......']);
    state.chips = newGame().chips;
    state.shotWait = 999;
    const chips = state.chips.length;
    movePlayer(state, 70);
    state.blobs = [{ x: 70, y: 500 }];
    expect(types(run(state, 1.2))).toContain('chip');
    expect(state.chips.length).toBeLessThan(chips);
    expect(state.lives).toBe(3);
  });

  it('costs a life, then leaves you safe for a moment, and the third ends the game', () => {
    const state = playing(['s.......']);
    movePlayer(state, 200);
    const splat = () => {
      state.blobs = [{ x: 200, y: PLAYER_Y - 50 }];
      return types(run(state, 0.4));
    };
    expect(splat()).toContain('hit');
    run(state, 1);
    expect(state.lives).toBe(2);
    expect(splat()).not.toContain('hit');
    state.lives = 1;
    state.safe = 0;
    expect(splat()).toContain('hit');
    expect(types(run(state, 1.1))).toContain('over');
  });
});

interface Threat {
  readonly x: number;
  readonly reach: number;
}

/** What is about to land and roughly where, as a player would judge it. */
function threatsTo(state: State, misjudge: () => number): Threat[] {
  const blobs = state.blobs.filter((blob) => blob.y > 430 && blob.y < PLAYER_Y).map((blob) => ({ x: blob.x + misjudge(), reach: 24 }));
  const beetles = state.pests.flatMap(({ dive }) => {
    if (!dive || dive.y < 400 || dive.y > PLAYER_Y + 20) {
      return [];
    }
    const wait = Math.max(0, PLAYER_Y - 20 - dive.y) / 190;
    return [{ x: dive.x + dive.vx * wait + misjudge(), reach: 34 }];
  });
  return [...blobs, ...beetles];
}

/** The spot nearest to where it wants to be that is clear, and that it can reach without crossing under anything. */
function safeSpot(from: number, wanted: number, threats: readonly Threat[]): number {
  let best = from;
  let least = Infinity;
  for (let x = 20; x <= WORLD.width - 20; x += 8) {
    let cost = Math.abs(x - wanted);
    for (const threat of threats) {
      if (Math.abs(threat.x - x) < threat.reach) {
        cost += 1000;
      } else if ((threat.x - from) * (threat.x - x) < 0) {
        cost += 400;
      }
    }
    // When every spot costs the same, the nearest is quickest to get to.
    cost += Math.abs(x - from) * 0.1;
    if (cost < least) {
      least = cost;
      best = x;
    }
  }
  return best;
}

/** Plays as a person might: keeps out from under what is landing, and otherwise lines up on the nearest pest. */
function robot(seed: number, reaction: number, wobble: number): { waves: number; seconds: number; quickest: number } {
  const random = seeded(seed);
  const state = newGame();
  let seconds = 0;
  let quickest = Infinity;
  while (state.phase !== 'over' && state.wave < 40) {
    start(state);
    let waveSeconds = 0;
    let think = 0;
    let goal = state.x;
    while (state.phase === 'play' || state.phase === 'hit') {
      think -= STEP;
      if (think <= 0) {
        think = reaction * (0.7 + random() * 0.6);
        const threats = threatsTo(state, () => (random() + random() - 1) * wobble * 0.5);
        const prize = state.prizes.find((each) => each.y > 300);
        if (prize) {
          goal = prize.x;
        } else {
          const nearest = [...state.pests].sort((a, b) => Math.abs(pestX(state, a) - state.x) - Math.abs(pestX(state, b) - state.x))[0];
          if (nearest) {
            const flight = (PLAYER_Y - pestY(state, nearest)) / 520;
            goal = pestX(state, nearest) + state.direction * marchSpeed(state) * flight + (random() + random() - 1) * wobble;
          }
        }
        if (threats.length > 0) {
          goal = safeSpot(state.x, goal, threats);
        }
      }
      movePlayer(state, state.x + Math.max(-420 * STEP, Math.min(420 * STEP, goal - state.x)));
      step(state, random);
      waveSeconds += STEP;
    }
    seconds += waveSeconds;
    if (state.phase === 'cleared') {
      quickest = Math.min(quickest, waveSeconds);
      nextWave(state);
    }
  }
  return { waves: state.wave, seconds, quickest };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  const play = (reaction: number, wobble: number) => Array.from({ length: 30 }, (_, seed) => robot(seed + 1, reaction, wobble));

  it('lets a steady player last a good while, but not for ever, and no luck clears a wave in a flash', () => {
    const games = play(0.22, 24);
    const waves = middle(games.map((game) => game.waves));
    expect(waves).toBeGreaterThanOrEqual(5);
    expect(waves).toBeLessThanOrEqual(14);
    expect(Math.min(...games.map((game) => game.quickest))).toBeGreaterThan(12);
  });

  it('lets a beginner see a few waves', () => {
    expect(middle(play(0.42, 44).map((game) => game.waves))).toBeGreaterThanOrEqual(2);
  });
});
