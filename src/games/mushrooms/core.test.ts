import { describe, expect, it } from 'vitest';
import type { GameEvent, State } from './core';
import { antAt, CELL, cellX, cellY, CLEARING, COLUMNS, keyOf, newGame, nextWave, ROWS, sendTo, start, STEP, step, strideSeconds, TOUGHNESS, WORLD } from './core';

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

/** In play in an empty wood, with no visitors and no acorns thrown. */
function playing(): State {
  const state = newGame(seeded(1));
  state.mushrooms.clear();
  state.waits = { wasp: 999, toad: 999, puffball: 999 };
  state.shotWait = 999;
  start(state);
  return state;
}

function run(state: State, seconds: number, random = seeded(3)): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

/** Puts one line of ants along a row, the leader first. */
function line(state: State, columns: number[], row: number, way: -1 | 1): void {
  const cells = columns.map((column) => ({ column, row }));
  state.lines = [{ cells, before: cells, way, down: true, dizzy: false }];
}

function mushroom(state: State, column: number, row: number, toadstool = false): void {
  state.mushrooms.set(keyOf(column, row), { column, row, left: TOUGHNESS, toadstool });
}

describe('the ants', () => {
  it('follow the leader, turning down a row at a mushroom and at the edge', () => {
    const state = playing();
    line(state, [5, 4, 3], 4, 1);
    mushroom(state, 8, 4);
    run(state, strideSeconds(0) * 3.5);
    expect(state.lines[0].cells[0]).toEqual({ column: 7, row: 5 });
    expect(state.lines[0].cells[1]).toEqual({ column: 7, row: 4 });
    expect(state.lines[0].way).toBe(-1);
    line(state, [COLUMNS - 1], 4, 1);
    run(state, strideSeconds(0) * 1.2);
    expect(state.lines[0].cells[0]).toEqual({ column: COLUMNS - 1, row: 5 });
  });

  it('never leave the wood, and wander in the clearing once they are down', () => {
    const state = playing();
    state.safe = 999;
    for (let t = 0; t < 120; t += STEP) {
      step(state, seeded(2));
      for (const each of state.lines) {
        expect(each.cells[0].row).toBeLessThan(ROWS);
      }
      if (t > 110) {
        expect(state.lines[0].cells[0].row).toBeGreaterThanOrEqual(CLEARING - 1);
      }
    }
    expect(state.lines.length).toBeGreaterThan(1);
  });

  it('split where they are hit, leaving a mushroom', () => {
    const state = playing();
    line(state, [9, 8, 7, 6, 5], 10, 1);
    const at = antAt(state, state.lines[0], 2);
    state.shots = [{ x: at.x, y: at.y + 14 }];
    const events = run(state, 0.03);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ant', split: true, points: 10 }));
    expect(state.lines.map((each) => each.cells.length)).toEqual([2, 2]);
    expect(state.mushrooms.size).toBe(1);
  });

  it('run straight down after a toadstool', () => {
    const state = playing();
    line(state, [9], 5, 1);
    mushroom(state, 10, 5, true);
    run(state, strideSeconds(0) * 5.5);
    expect(state.lines[0].cells[0].column).toBe(9);
    expect(state.lines[0].cells[0].row).toBe(10);
  });

  it('end the wave when they are all gone', () => {
    const state = playing();
    line(state, [9], 10, 1);
    state.shots = [{ x: cellX(9), y: cellY(10) + 14 }];
    expect(types(run(state, 0.03))).toEqual(['ant', 'cleared']);
    nextWave(state, seeded(1));
    expect(state.phase).toBe('ready');
    expect(state.lines[0].cells).toHaveLength(13);
  });
});

describe('the squirrel', () => {
  it('stays in the clearing', () => {
    const state = playing();
    sendTo(state, -50, 100);
    run(state, 1);
    expect(state.x).toBeGreaterThan(0);
    expect(state.y).toBeGreaterThan(cellY(CLEARING) - CELL);
    sendTo(state, 999, 999);
    run(state, 1);
    expect(state.x).toBeLessThan(WORLD.width);
    expect(state.y).toBeLessThan(WORLD.height - 10);
  });

  it('picks a mushroom with four acorns', () => {
    const state = playing();
    state.shotWait = 0;
    mushroom(state, 10, 24);
    sendTo(state, cellX(10), 660);
    const events = types(run(state, 1.5));
    expect(events.filter((type) => type === 'chip')).toHaveLength(TOUGHNESS - 1);
    expect(events).toContain('picked');
  });

  it('loses a life to an ant, is safe for a moment, and the last life ends the game', () => {
    const state = playing();
    line(state, [9, 8, 7, 6], 30, 1);
    state.x = cellX(9);
    state.y = cellY(30);
    sendTo(state, state.x, state.y);
    mushroom(state, 3, 3);
    state.mushrooms.get(keyOf(3, 3))!.left = 1;
    expect(types(run(state, 0.05))).toEqual(['hit']);
    run(state, 1.2);
    expect(state.lives).toBe(2);
    expect(state.safe).toBeGreaterThan(1);
    expect(state.lines[0].cells).toHaveLength(4);
    expect(state.mushrooms.get(keyOf(3, 3))!.left).toBe(TOUGHNESS);
    state.lives = 1;
    state.safe = 0;
    line(state, [9], 30, 1);
    state.x = cellX(9);
    state.y = cellY(30);
    expect(types(run(state, 1.3))).toEqual(['hit', 'over']);
  });
});

describe('visitors', () => {
  it('a wasp eats mushrooms in the clearing, a toad spoils them, and a puffball plants more', () => {
    const state = playing();
    state.safe = 999;
    mushroom(state, 3, 26);
    state.visitors = [{ kind: 'wasp', x: cellX(3), y: cellY(26), vx: 100, vy: 0, hits: 1, turn: 9 }];
    run(state, 0.02);
    expect(state.mushrooms.size).toBe(0);
    mushroom(state, 6, 8);
    state.visitors = [{ kind: 'toad', x: cellX(4), y: cellY(8), vx: 90, vy: 0, hits: 1, turn: 9 }];
    run(state, 1);
    expect(state.mushrooms.get(keyOf(6, 8))?.toadstool).toBe(true);
    state.visitors = [{ kind: 'puffball', x: cellX(12), y: 70, vx: 0, vy: 210, hits: 2, turn: 9 }];
    run(state, 4);
    expect(state.mushrooms.size).toBeGreaterThan(4);
    expect(state.visitors).toEqual([]);
  });

  it('are worth points, and a wasp more when it is close', () => {
    const state = playing();
    state.visitors = [{ kind: 'wasp', x: 200, y: 600, vx: 0, vy: 0, hits: 1, turn: 9 }];
    state.shots = [{ x: 200, y: 610 }];
    expect(run(state, 0.02)).toContainEqual(expect.objectContaining({ type: 'seen-off', points: 600 }));
  });
});

interface Played {
  readonly waves: number;
  readonly seconds: number;
  readonly quickest: number;
}

/** Plays as a person might: keeps away from what is close, and otherwise gets under the lowest line of ants. */
function robot(seed: number, reaction: number, wobble: number): Played {
  const random = seeded(seed);
  const state = newGame(random);
  let seconds = 0;
  let quickest = Infinity;
  while (state.phase !== 'over' && state.wave < 30) {
    start(state);
    let think = 0;
    let waveSeconds = 0;
    while (state.phase === 'play' || state.phase === 'hit') {
      think -= STEP;
      if (think <= 0) {
        think = reaction * (0.7 + random() * 0.6);
        const off = () => (random() + random() - 1) * wobble;
        const ants = state.lines.flatMap((each) => each.cells.map((_, i) => ({ ...antAt(state, each, i), vx: (each.way * CELL) / strideSeconds(state.wave), vy: 0 })));
        const threats = [...ants, ...state.visitors].filter((each) => Math.hypot(each.x - state.x, each.y - state.y) < 130);
        const heads = state.lines.map((each) => ({ ...antAt(state, each, 0), way: each.way }));
        const lowest = heads.sort((a, b) => b.y - a.y)[0];
        let toX = state.x;
        let toY = 665;
        if (lowest) {
          const flight = Math.max(0, state.y - lowest.y) / 640;
          toX = lowest.x + (lowest.way * CELL * (flight + 0.1)) / strideSeconds(state.wave) + off();
        }
        if (threats.length > 0) {
          let least = Infinity;
          for (let x = 20; x <= 380; x += 18) {
            for (const y of [575, 600, 625, 650, 675, 698]) {
              if (Math.hypot(x - state.x, y - state.y) > 110) {
                continue;
              }
              let cost = Math.abs(x - toX) * 0.4 + Math.abs(y - 655) * 0.2;
              for (const threat of threats) {
                for (const ahead of [0.08, 0.2, 0.4]) {
                  const gap = Math.hypot(threat.x + threat.vx * ahead + off() * 0.4 - x, threat.y + threat.vy * ahead - y);
                  cost += Math.max(0, 48 - gap) * 14;
                }
              }
              if (cost < least) {
                least = cost;
                state.toX = x;
                state.toY = y;
              }
            }
          }
          toX = state.toX;
          toY = state.toY;
        }
        sendTo(state, toX, toY);
      }
      step(state, random);
      waveSeconds += STEP;
    }
    seconds += waveSeconds;
    if (state.phase === 'cleared') {
      quickest = Math.min(quickest, waveSeconds);
      nextWave(state, random);
    }
  }
  return { waves: state.wave, seconds, quickest };
}

function middle(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player last a good while, but not for ever, and no luck clears a wave in a flash', () => {
    const games = Array.from({ length: 12 }, (_, seed) => robot(seed + 1, 0.16, 22));
    expect(middle(games.map((game) => game.waves))).toBeGreaterThanOrEqual(3);
    expect(middle(games.map((game) => game.waves))).toBeLessThanOrEqual(14);
    expect(Math.min(...games.map((game) => game.quickest))).toBeGreaterThan(6);
  });
});
