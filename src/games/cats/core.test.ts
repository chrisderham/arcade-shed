import { describe, expect, it } from 'vitest';
import type { Cat, GameEvent, State, Way } from './core';
import { catSpeed, cheeseSeconds, COLUMNS, distancesTo, find, newGame, nextRoom, nextTo, placeOf, ROWS, start, STEP, step, targetOf, turn, waysFrom } from './core';
import { ROOMS } from './rooms';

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

/** In play with every cat asleep for good. */
function quiet(): State {
  const state = newGame();
  start(state);
  for (const cat of state.cats) {
    cat.sleepLeft = 9999;
  }
  return state;
}

function put(who: { column: number; row: number; moving: boolean; along: number }, column: number, row: number): void {
  Object.assign(who, { column, row, moving: false, along: 0 });
}

describe('rooms', () => {
  it.each(ROOMS.map((room, level) => ({ name: room.name, level, rows: room.rows })))('$name is sound', ({ level, rows }) => {
    expect(rows).toHaveLength(ROWS);
    for (const row of rows) {
      expect(row).toMatch(/^[#.oBM-]{15}$/);
    }
    const letters = rows.join('');
    expect([letters.split('B').length, letters.split('M').length, letters.split('o').length]).toEqual([2, 2, 5]);
    const state = newGame();
    state.level = level - 1;
    nextRoom(state);
    const [column, row] = find(ROOMS[level], 'M');
    const far = distancesTo(state, column, row);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        if (rows[r][c] !== '#' && rows[r][c] !== '-') {
          expect(far[r * COLUMNS + c]).toBeLessThan(Infinity);
          // No dead ends, even for a cat, which can't use the mouse holes.
          expect(waysFrom(state, c, r, false).length).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });
});

describe('the mouse', () => {
  it('remembers a turn until there is somewhere to make it', () => {
    const state = quiet();
    put(state.mouse, 1, 1);
    const across = waysFrom(state, 1, 1, true).includes('right');
    expect(across).toBe(true);
    turn(state, 'right');
    run(state, 0.3);
    turn(state, 'down');
    let turned = false;
    for (let i = 0; i < 400 && !turned; i++) {
      step(state, seeded(1));
      turned = state.mouse.way === 'down';
    }
    expect(turned).toBe(true);
    expect(state.mouse.column).toBeGreaterThan(1);
  });

  it('turns round at once in the middle of a passage', () => {
    const state = quiet();
    put(state.mouse, 1, 1);
    turn(state, 'right');
    run(state, 0.3);
    const [x] = placeOf(state.mouse);
    turn(state, 'left');
    run(state, 0.1);
    expect(placeOf(state.mouse)[0]).toBeLessThan(x);
  });

  it('goes in at one mouse hole and out at the other', () => {
    const state = quiet();
    const row = ROOMS[0].rows.findIndex((line) => line.startsWith('-'));
    put(state.mouse, 1, row);
    turn(state, 'left');
    expect(types(run(state, 0.7))).toContain('hole');
    expect(state.mouse.column).toBeGreaterThan(10);
  });

  it('is caught by a prowling cat, and the last time ends the game', () => {
    const state = quiet();
    const [cat] = state.cats;
    const pounce = () => {
      cat.mood = 'prowling';
      Object.assign(state.cats[0], { mood: 'prowling' });
      put(state.cats[0], state.mouse.column, state.mouse.row);
      return types(run(state, 1.3));
    };
    expect(pounce()).toContain('caught');
    expect(state.lives).toBe(3);
    state.lives = 2;
    pounce();
    expect(pounce()).toContain('over');
  });
});

describe('cheese', () => {
  it('makes the cats bolt, and nipping them is worth more each time', () => {
    const state = quiet();
    const [column, row] = find(ROOMS[0], 'o');
    for (const cat of state.cats) {
      cat.mood = 'prowling';
      put(cat, 7, find(ROOMS[0], 'B')[1]);
    }
    const [way] = waysFrom(state, column, row, true);
    const [nextColumn, nextRow] = nextTo(column, row, way);
    put(state.mouse, nextColumn, nextRow);
    const back: Record<Way, Way> = { up: 'down', down: 'up', left: 'right', right: 'left' };
    turn(state, back[way]);
    expect(types(run(state, 0.3))).toContain('cheese');
    expect(state.cats.every((cat) => cat.mood === 'bolting')).toBe(true);
    const nips: number[] = [];
    for (const cat of state.cats.slice(0, 2)) {
      Object.assign(cat, state.mouse);
      for (const event of run(state, 0.02)) {
        if (event.type === 'nip') {
          nips.push(event.points);
        }
      }
    }
    expect(nips).toEqual([200, 400]);
    run(state, cheeseSeconds(0));
    expect(state.cats[3].mood).toBe('prowling');
  });
});

describe('the cats', () => {
  it('each make for somewhere different', () => {
    const state = quiet();
    state.lull = false;
    turn(state, 'left');
    run(state, 0.1);
    for (const cat of state.cats) {
      cat.mood = 'prowling';
      put(cat, 7, 1);
    }
    const [marmalade, soot, duchess] = state.cats.map((cat) => targetOf(state, cat).join());
    expect(new Set([marmalade, soot, duchess]).size).toBe(3);
  });

  it('get quicker, until they are faster than the mouse', () => {
    expect(catSpeed(0)).toBeLessThan(4);
    expect(catSpeed(12)).toBeGreaterThan(5);
  });

  it('finishing a room brings the next, and every third a life', () => {
    const state = quiet();
    state.level = 2;
    state.crumbsLeft = 0;
    expect(types(run(state, STEP))).toEqual(['cleared']);
    expect(state.lives).toBe(5);
    nextRoom(state);
    expect(state.level).toBe(3);
    expect(state.phase).toBe('ready');
  });
});

/**
 * Plays as a person might: makes for the nearest crumb it can reach well before any cat, and runs if there is none.
 * `lag` is how often it looks up, `care` how many squares of lead it wants, and `slips` how often it takes a silly turn.
 */
function robot(seed: number, lag: number, care: number, slips: number): { rooms: number; seconds: number; quickest: number } {
  const random = seeded(seed);
  const state = newGame();
  let seconds = 0;
  let quickest = Infinity;
  while (state.phase !== 'over' && state.level < 16) {
    start(state);
    let roomSeconds = 0;
    let think = 0;
    while ((state.phase === 'play' || state.phase === 'caught') && roomSeconds < 240) {
      think -= STEP;
      if (think <= 0 && state.phase === 'play') {
        think = lag * (0.6 + random() * 0.8);
        turn(state, choose(state, care, slips, random));
      }
      step(state, random);
      roomSeconds += STEP;
    }
    seconds += roomSeconds;
    if (roomSeconds >= 240) {
      break;
    }
    if (state.phase === 'cleared') {
      quickest = Math.min(quickest, roomSeconds);
      nextRoom(state);
    }
  }
  return { rooms: state.level, seconds, quickest };
}

/** How far a cat has to run to anywhere, given that it won't turn round in a passage. */
function reachOf(state: State, cat: Cat): number[] {
  if (!cat.moving) {
    return distancesTo(state, cat.column, cat.row);
  }
  const [column, row] = nextTo(cat.column, cat.row, cat.way);
  const behind = state.squares[cat.row][cat.column];
  state.squares[cat.row][cat.column] = '#';
  const far = distancesTo(state, column, row);
  state.squares[cat.row][cat.column] = behind;
  return far.map((steps) => steps + 1 - cat.along);
}

function choose(state: State, care: number, slips: number, random: () => number): Way {
  const { mouse } = state;
  let column = mouse.column;
  let row = mouse.row;
  if (mouse.moving && mouse.along > 0.2) {
    [column, row] = nextTo(column, row, mouse.way);
  }
  const options = waysFrom(state, column, row, true);
  if (random() < slips) {
    return options[Math.floor(random() * options.length)];
  }
  const danger = Array<number>(COLUMNS * ROWS).fill(99);
  const prey = Array<number>(COLUMNS * ROWS).fill(99);
  for (const cat of state.cats) {
    if (cat.mood === 'fleeing' || (cat.mood === 'asleep' && cat.sleepLeft > 1.5)) {
      continue;
    }
    const far = reachOf(state, cat);
    const map = cat.mood === 'bolting' ? prey : danger;
    far.forEach((steps, i) => {
      map[i] = Math.min(map[i], (steps * 5) / catSpeed(state.level));
    });
  }
  // Spreads out from the mouse along ways it can get through ahead of the cats.
  const seen = new Set<number>([row * COLUMNS + column]);
  const queue: { c: number; r: number; steps: number; first: Way | null }[] = [{ c: column, r: row, steps: 0, first: null }];
  let safest: Way = options[0];
  let safestLead = -Infinity;
  for (const { c, r, steps, first } of queue) {
    for (const way of waysFrom(state, c, r, true)) {
      const [nc, nr] = nextTo(c, r, way);
      const at = nr * COLUMNS + nc;
      const lead = danger[at] - (steps + 1);
      const begin = first ?? way;
      if (lead > safestLead) {
        safestLead = lead;
        safest = begin;
      }
      if (seen.has(at) || lead < care) {
        continue;
      }
      seen.add(at);
      const square = state.squares[nr][nc];
      const catchable = prey[at] < 2 && steps < 6 && state.cheeseLeft > 1.5;
      if (square === '.' || square === 'o' || catchable) {
        return begin;
      }
      queue.push({ c: nc, r: nr, steps: steps + 1, first: begin });
    }
  }
  return safest;
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player last a good while, but not for ever, and nobody clears a room in a flash', () => {
    const games = Array.from({ length: 7 }, (_, seed) => robot(seed + 1, 0.16, 1.5, 0.02));
    const rooms = middle(games.map((game) => game.rooms));
    expect(rooms).toBeGreaterThanOrEqual(2);
    expect(rooms).toBeLessThanOrEqual(12);
    expect(Math.min(...games.map((game) => game.quickest))).toBeGreaterThan(20);
  });

  it('lets a casual player finish the first room', () => {
    const games = Array.from({ length: 7 }, (_, seed) => robot(seed + 1, 0.24, 1, 0.05));
    expect(middle(games.map((game) => game.rooms))).toBeGreaterThanOrEqual(1);
  });
});
