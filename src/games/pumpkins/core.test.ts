import { describe, expect, it } from 'vitest';
import type { GameEvent, State, Way } from './core';
import { COLUMNS, drop, FUSE, gateFound, LEAST, MOST, MOVES, newGame, nextGarden, placeOf, PULP_SECONDS, ROWS, splash, start, STEP, step, walk, WAYS } from './core';
import { GARDENS } from './gardens';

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

function run(state: State, seconds: number, random = seeded(2)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

/** The first garden, in play, with its crates taken away and one snail shut out of reach. */
function bare(): State {
  const state = newGame(seeded(1));
  state.squares = state.squares.map((line) => line.map((square) => (square === '+' ? ' ' : square)));
  state.gate = { column: 9, row: 13 };
  state.hidden = [];
  state.pests = [{ kind: 'snail', column: 9, row: 13, way: null, along: 0 }];
  state.squares[12][9] = '#';
  state.squares[13][8] = '#';
  start(state);
  return state;
}

describe('gardens', () => {
  it.each(GARDENS)('$name is walled in and joined up', ({ rows }) => {
    expect(rows).toHaveLength(ROWS);
    const seen = new Set(['1,1']);
    const queue = [[1, 1]];
    for (const [c, r] of queue) {
      for (const way of WAYS) {
        const at = [c + MOVES[way][0], r + MOVES[way][1]];
        if (rows[at[1]][at[0]] !== '#' && !seen.has(at.join())) {
          seen.add(at.join());
          queue.push(at);
        }
      }
    }
    expect(seen.size).toBe(rows.join('').replace(/#/g, '').length);
    for (const row of rows) {
      expect(row).toMatch(/^#[#. S]{9}#$/);
    }
    expect(rows[0] + rows[ROWS - 1]).toBe('#'.repeat(COLUMNS * 2));
  });

  it('hide a gate and three prizes, with every pest well away from you', () => {
    const state = newGame(seeded(3));
    for (let level = 0; level < 12; level++) {
      expect(state.squares[state.gate.row][state.gate.column]).toBe('+');
      expect(state.hidden).toHaveLength(3);
      for (const pest of state.pests) {
        expect(pest.column + pest.row).toBeGreaterThanOrEqual(9);
        expect(state.squares[pest.row][pest.column]).toBe(' ');
      }
      nextGarden(state, seeded(level));
    }
  });
});

describe('walking', () => {
  it('goes round a corner without having to be exact', () => {
    const state = bare();
    state.y = 1.3;
    walk(state, 'right');
    run(state, 0.5);
    expect(state.x).toBeGreaterThan(2);
    expect(state.y).toBe(1);
    // A little past the opening, with a pillar ahead.
    state.x = 2.6;
    walk(state, 'down');
    run(state, 0.6);
    expect(state.x).toBe(3);
    expect(state.y).toBeGreaterThan(1.5);
  });

  it('stops at walls', () => {
    const state = bare();
    walk(state, 'left');
    run(state, 1);
    expect([state.x, state.y]).toEqual([1, 1]);
  });
});

describe('pumpkins', () => {
  it('go pop in a cross that stops at walls and the first crate', () => {
    const state = bare();
    state.squares[1][3] = '+';
    state.squares[1][4] = '+';
    expect(splash(state, 1, 1, 5).map((at) => at.join()).sort()).toEqual(['1,1', '1,2', '1,3', '1,4', '1,5', '1,6', '2,1', '3,1']);
    drop(state);
    step(state, seeded(1));
    state.x = 7;
    state.y = 7;
    const events = types(run(state, FUSE + 0.05));
    expect(events.filter((type) => type === 'crate')).toHaveLength(1);
    expect(state.squares[1][3]).toBe(' ');
    expect(state.squares[1][4]).toBe('+');
  });

  it('can be walked off but not back on to, and only so many at once', () => {
    const state = bare();
    drop(state);
    walk(state, 'right');
    run(state, 0.7);
    expect(state.pumpkins).toHaveLength(1);
    walk(state, 'left');
    run(state, 0.7);
    expect(state.x).toBe(2);
    drop(state);
    expect(types(run(state, 0.02))).toEqual([]);
  });

  it('set each other off', () => {
    const state = bare();
    state.x = 7;
    state.y = 13;
    state.pumpkins = [
      { column: 1, row: 1, reach: 2, fuse: 0.01, underfoot: false },
      { column: 3, row: 1, reach: 2, fuse: 2, underfoot: false },
    ];
    expect(types(run(state, 0.2)).filter((type) => type === 'pop')).toHaveLength(2);
  });

  it('see off pests, and you too if you stay, which costs a prize', () => {
    const state = bare();
    state.pests[0] = { kind: 'crow', column: 3, row: 1, way: null, along: 0 };
    state.squares[1][2] = ' ';
    state.pumpkins = [{ column: 1, row: 1, reach: 2, fuse: 0.01, underfoot: true }];
    state.has.reach = 4;
    state.x = 1;
    state.y = 2;
    const events = types(run(state, 0.05));
    expect(events).toContain('pest');
    expect(events).toContain('hurt');
    run(state, 1.2);
    expect(state.lives).toBe(3);
    expect(state.has.reach).toBe(3);
    expect(state.safe).toBeGreaterThan(1);
  });
});

describe('prizes', () => {
  it('never go past the top, and stop appearing there', () => {
    const state = bare();
    state.has = { ...MOST };
    state.prizes = [{ column: 1, row: 1, prize: 'reach' }];
    expect(types(run(state, 0.02))).toEqual(['prize']);
    expect(state.has).toEqual(MOST);
    nextGarden(state, seeded(1));
    expect(state.hidden).toEqual([]);
    state.has = { ...LEAST };
    nextGarden(state, seeded(1));
    expect(state.hidden).toHaveLength(3);
  });
});

describe('the gate', () => {
  it('only opens once the pests are gone', () => {
    const state = bare();
    state.gate = { column: 1, row: 1 };
    expect(types(run(state, 0.1))).toEqual([]);
    state.pests = [];
    expect(types(run(state, 0.1))).toEqual(['cleared']);
    expect(state.score).toBeGreaterThan(300);
  });
});

/** How a player judges things: `lag` between looks, and how often it drops without checking its way out. */
interface Skill {
  readonly lag: number;
  readonly rash: number;
  /** How many squares away a pest has to be to be ignored. */
  readonly wary: number;
}

interface Route {
  readonly column: number;
  readonly row: number;
  readonly steps: number;
  readonly first: Way | null;
}

/** Everywhere you can walk to from a square, nearest first. */
function routes(state: State, column: number, row: number, avoid: (c: number, r: number, steps: number) => boolean): Route[] {
  const seen = new Set<number>([row * COLUMNS + column]);
  const list: Route[] = [{ column, row, steps: 0, first: null }];
  for (const at of list) {
    for (const way of WAYS) {
      const c = at.column + MOVES[way][0];
      const r = at.row + MOVES[way][1];
      const key = r * COLUMNS + c;
      if (seen.has(key) || state.squares[r][c] !== ' ' || state.pumpkins.some((each) => each.column === c && each.row === r)) {
        continue;
      }
      if (avoid(c, r, at.steps + 1)) {
        continue;
      }
      seen.add(key);
      list.push({ column: c, row: r, steps: at.steps + 1, first: at.first ?? way });
    }
  }
  return list;
}

/** Plays as a person might: gets clear of pumpkins, keeps off pests, and otherwise works through crates and pests. */
function robot(seed: number, skill: Skill): { gardens: number; seconds: number; quickest: number } {
  const random = seeded(seed);
  const state = newGame(random);
  let seconds = 0;
  let quickest = Infinity;
  while (state.phase !== 'over' && state.level < 14) {
    start(state);
    let think = 0;
    let here = 0;
    while ((state.phase === 'play' || state.phase === 'hurt') && here < 400) {
      think -= STEP;
      if (think <= 0 && state.phase === 'play') {
        think = skill.lag * (0.6 + random() * 0.8);
        decide(state, skill, random);
      }
      step(state, random);
      here += STEP;
    }
    seconds += here;
    if (state.phase !== 'cleared') {
      break;
    }
    quickest = Math.min(quickest, here);
    nextGarden(state, random);
  }
  return { gardens: state.level, seconds, quickest };
}

function decide(state: State, skill: Skill, random: () => number): void {
  const column = Math.round(state.x);
  const row = Math.round(state.y);
  const doomed = new Set<string>();
  for (const pumpkin of state.pumpkins) {
    for (const at of splash(state, pumpkin.column, pumpkin.row, pumpkin.reach)) {
      doomed.add(at.join());
    }
  }
  const burning = new Set(state.pulp.map((pulp) => `${pulp.column},${pulp.row}`));
  const pests = state.pests.map(placeOf);
  const pestNear = (c: number, r: number, reach: number) => pests.some(([x, y]) => Math.abs(x - c) + Math.abs(y - r) < reach);
  const avoid = (c: number, r: number, steps: number) => burning.has(`${c},${r}`) || (steps <= 4 && pestNear(c, r, skill.wary));
  const ways = routes(state, column, row, avoid);
  const go = (route: Route | undefined) => {
    if (route?.first) {
      walk(state, route.first);
    } else {
      walk(state, settle(state));
    }
  };
  if (doomed.has(`${column},${row}`) || pestNear(column, row, skill.wary)) {
    const out = ways.find((at) => !doomed.has(`${at.column},${at.row}`) && !pestNear(at.column, at.row, skill.wary));
    go(out ?? routes(state, column, row, () => false).find((at) => !doomed.has(`${at.column},${at.row}`)));
    return;
  }
  const open = (at: Route) => !doomed.has(`${at.column},${at.row}`);
  if (state.pests.length === 0 && gateFound(state)) {
    const gate = ways.find((at) => at.column === state.gate.column && at.row === state.gate.row && open(at));
    if (gate) {
      go(gate);
      return;
    }
  }
  const prize = ways.find((at) => open(at) && state.prizes.some((each) => each.column === at.column && each.row === at.row));
  if (prize) {
    go(prize);
    return;
  }
  const worth = (c: number, r: number) => {
    const covered = splash(state, c, r, state.has.reach);
    const crates = covered.filter(([x, y]) => state.squares[y][x] === '+').length;
    const hits = pests.filter(([x, y]) => covered.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 0.8)).length;
    return crates + hits * 3;
  };
  const canDrop = state.pumpkins.length === 0;
  const safeDrop = (c: number, r: number) => {
    const covered = new Set(splash(state, c, r, state.has.reach).map((at) => at.join()));
    return routes(state, c, r, avoid).some((at) => !covered.has(`${at.column},${at.row}`) && at.steps <= 5);
  };
  let best: Route | undefined;
  let bestWorth = 0;
  for (const at of ways.slice(0, 40)) {
    const value = worth(at.column, at.row) / (at.steps + 2);
    if (value > bestWorth && open(at) && safeDrop(at.column, at.row)) {
      best = at;
      bestWorth = value;
    }
  }
  if (best && best.steps === 0) {
    walk(state, settle(state));
    if (canDrop) {
      drop(state);
    }
    return;
  }
  if (canDrop && random() < skill.rash && worth(column, row) > 0) {
    drop(state);
  }
  const next = best && ways.find((at) => at.steps === 1 && at.first === best.first);
  if (next && !open(next)) {
    // Waits for the pop rather than walking into it.
    walk(state, settle(state));
    return;
  }
  go(best);
}

/** The way to the middle of the square, if not there already. */
function settle(state: State): Way | null {
  const across = state.x - Math.round(state.x);
  const down = state.y - Math.round(state.y);
  if (Math.abs(across) > 0.25) {
    return across > 0 ? 'left' : 'right';
  }
  if (Math.abs(down) > 0.25) {
    return down > 0 ? 'up' : 'down';
  }
  return null;
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player last a good while, and nobody clears a garden in a flash', () => {
    const games = Array.from({ length: 8 }, (_, seed) => robot(seed + 1, { lag: 0.12, rash: 0.01, wary: 1.8 }));
    const gardens = middle(games.map((game) => game.gardens));
    expect(gardens).toBeGreaterThanOrEqual(2);
    expect(gardens).toBeLessThanOrEqual(12);
    expect(Math.min(...games.map((game) => game.quickest))).toBeGreaterThan(15);
  });

  it('gives a pop time to be seen', () => {
    expect(PULP_SECONDS).toBeGreaterThan(0.3);
  });
});
