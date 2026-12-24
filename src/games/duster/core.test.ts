import { describe, expect, it } from 'vitest';
import type { Cloud, Controls, GameEvent, Size, State } from './core';
import { across, newGame, nextWave, progress, SKY, start, STEP, step, stormyChance, usePrize, WIDE_SQUIRTS, WORLD } from './core';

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

const IDLE: Controls = { turn: 0, thrust: false, fire: false };

function cloud(x: number, y: number, size: Size, stormy = false): Cloud {
  return { x, y, vx: 0, vy: 0, size, stormy, look: 1, wait: 99 };
}

/** In play with these clouds, no visitors, and the plane open to harm. */
function playing(clouds: Cloud[]): State {
  const state = newGame(seeded(1));
  state.clouds = clouds;
  state.rivalWait = 999;
  start(state);
  state.safe = 0;
  return state;
}

function run(state: State, seconds: number, controls = IDLE): GameEvent[] {
  const events: GameEvent[] = [];
  const random = seeded(7);
  for (let t = 0; t < seconds; t += STEP) {
    events.push(...step(state, controls, random));
  }
  return events;
}

const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('the plane', () => {
  it('drifts on after the engine stops, slows, and wraps round the sky', () => {
    const state = playing([cloud(30, 600, 1)]);
    run(state, 0.5, { ...IDLE, thrust: true });
    const speed = Math.abs(state.plane.vy);
    expect(speed).toBeGreaterThan(80);
    run(state, 0.5);
    expect(Math.abs(state.plane.vy)).toBeLessThan(speed);
    state.plane.y = SKY.top + 1;
    run(state, 0.1);
    expect(state.plane.y).toBeGreaterThan(SKY.bottom - 40);
    state.plane.x = WORLD.width - 1;
    state.plane.vx = 100;
    run(state, 0.1);
    expect(state.plane.x).toBeLessThan(40);
  });

  it('measures the short way across the edges', () => {
    expect(across({ x: 10, y: 100 }, { x: 390, y: 100 }).dx).toBeCloseTo(-20);
  });

  it('comes back in the middle only when there is room, and is safe at first', () => {
    const state = playing([cloud(200, 338, 3), cloud(20, 600, 1)]);
    expect(types(run(state, 0.1))).toEqual(['lost']);
    expect(state.lives).toBe(2);
    run(state, 2);
    expect(state.phase).toBe('lost');
    state.clouds.shift();
    expect(types(run(state, 0.1))).toEqual(['back']);
    state.clouds.push(cloud(200, 338, 3));
    expect(types(run(state, 1))).toEqual([]);
  });

  it('has a last life', () => {
    const state = playing([cloud(200, 338, 3)]);
    state.lives = 1;
    expect(types(run(state, 2))).toEqual(['lost', 'over']);
  });
});

describe('clouds', () => {
  it('break in two, twice, and then are gone', () => {
    const state = playing([cloud(200, 200, 3), cloud(20, 600, 1)]);
    expect(types(run(state, 0.3, { ...IDLE, fire: true }))).toContain('broken');
    expect(state.clouds.filter(({ size }) => size === 2)).toHaveLength(2);
    expect(state.score).toBe(20);
    state.clouds = [cloud(200, 230, 1)];
    state.puffs = [];
    expect(types(run(state, 0.5, { ...IDLE, fire: true }))).toContain('cleared');
    expect(progress(state)).toBe(1);
  });

  it('start well away from the plane, and get stormier from the third wave', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const state = newGame(seeded(seed));
      for (const each of state.clouds) {
        expect(Math.hypot(each.x - state.plane.x, each.y - state.plane.y)).toBeGreaterThanOrEqual(160);
      }
    }
    expect([0, 1, 2, 20].map(stormyChance)).toEqual([0, 0, expect.any(Number), 0.75]);
  });

  it('throw lightning only when small, stormy and not too close', () => {
    const state = playing([{ ...cloud(200, 120, 1, true), wait: 0.05 }, { ...cloud(60, 120, 2, true), wait: 0.05 }]);
    expect(types(run(state, 0.1))).toEqual(['bolt']);
    const close = playing([{ ...cloud(200, 280, 1, true), wait: 0.05 }]);
    expect(types(run(close, 0.1))).toEqual([]);
  });
});

describe('prizes', () => {
  it('come from the rival', () => {
    const state = playing([cloud(20, 600, 1)]);
    state.rival = { x: 200, y: 250, vx: 0, baseY: 250, age: 0, wait: 99 };
    expect(types(run(state, 0.4, { ...IDLE, fire: true }))).toContain('rival');
    expect(state.parcel).not.toBeNull();
    state.plane.x = state.parcel!.x;
    state.plane.y = state.parcel!.y;
    expect(types(run(state, 0.05))).toEqual(['prize']);
  });

  it('run out: the spray by squirts, and the umbrella after one knock', () => {
    const state = playing([cloud(20, 600, 1)]);
    usePrize(state, 'wide');
    state.plane.angle = 0;
    run(state, 0.05, { ...IDLE, fire: true });
    expect(state.puffs).toHaveLength(3);
    expect(state.wide).toBe(WIDE_SQUIRTS - 1);
    usePrize(state, 'umbrella');
    state.clouds = [cloud(state.plane.x, state.plane.y, 1)];
    expect(types(run(state, 0.05))).toEqual(['saved']);
    expect(state.lives).toBe(3);
  });
});

interface Skill {
  /** Seconds between looking and doing. */
  readonly reaction: number;
  /** How far out its aim can be, in radians. */
  readonly wobble: number;
  /** How many seconds ahead it sees a bump coming. */
  readonly sees: number;
}

/** Plays as a person might: gets out of the way of what is about to hit it, and otherwise turns to the nearest cloud and fires. */
function robot(seed: number, skill: Skill): { waves: number; score: number; seconds: number; quickest: number } {
  const random = seeded(seed);
  const state = newGame(random);
  let seconds = 0;
  let quickest = Infinity;
  while (state.phase !== 'over' && state.wave < 25) {
    start(state);
    let waveSeconds = 0;
    let think = 0;
    let heading = state.plane.angle;
    let thrust = false;
    let fire = false;
    while (state.phase === 'play' || state.phase === 'lost') {
      think -= STEP;
      if (think <= 0) {
        think = skill.reaction * (0.7 + random() * 0.6);
        const { plane } = state;
        let danger = Infinity;
        let away = 0;
        thrust = false;
        fire = false;
        const things = [
          ...state.clouds.map((each) => ({ ...each, reach: { 3: 38, 2: 23, 1: 13 }[each.size] + 16 })),
          ...state.bolts.map((each) => ({ ...each, reach: 18 })),
          ...(state.rival ? [{ ...state.rival, vy: 0, reach: 32 }] : []),
        ];
        for (const thing of things) {
          const { dx, dy } = across(plane, thing);
          const vx = thing.vx - plane.vx;
          const vy = thing.vy - plane.vy;
          const when = Math.max(0, -(dx * vx + dy * vy) / (vx * vx + vy * vy + 1));
          const nearX = dx + vx * when;
          const nearY = dy + vy * when;
          if (when < skill.sees && when < danger && Math.hypot(nearX, nearY) < thing.reach) {
            danger = when;
            away = Math.atan2(-nearY, -nearX);
          }
        }
        const aims = state.clouds.map((each) => {
          const { dx, dy, distance } = across(plane, each);
          const flight = distance / 390;
          return { distance, angle: Math.atan2(dy + (each.vy - plane.vy * 0.5) * flight, dx + (each.vx - plane.vx * 0.5) * flight) };
        });
        const target = aims.sort((a, b) => a.distance - b.distance)[0];
        if (danger < Infinity) {
          heading = away;
          thrust = Math.cos(plane.angle - away) > 0.3;
          fire = true;
        } else if (target) {
          heading = target.angle + (random() + random() - 1) * skill.wobble;
          fire = Math.cos(plane.angle - target.angle) > 0.97 && target.distance < 330;
          thrust = target.distance > 260 && fire;
        }
      }
      const off = Math.atan2(Math.sin(heading - state.plane.angle), Math.cos(heading - state.plane.angle));
      const turn = Math.abs(off) < 0.04 ? 0 : Math.sign(off);
      step(state, { turn, thrust, fire }, random);
      waveSeconds += STEP;
    }
    seconds += waveSeconds;
    if (state.phase === 'cleared') {
      quickest = Math.min(quickest, waveSeconds);
      nextWave(state, random);
    }
  }
  return { waves: state.wave, score: state.score, seconds, quickest };
}

function middle(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

describe('difficulty', () => {
  it('lets a steady player last a good while, but not for ever, and no luck clears a wave in a flash', () => {
    const games = Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.2, wobble: 0.16, sees: 0.9 }));
    const waves = middle(games.map((game) => game.waves));
    expect(waves).toBeGreaterThanOrEqual(3);
    expect(waves).toBeLessThanOrEqual(14);
    expect(Math.min(...games.map((game) => game.quickest))).toBeGreaterThan(5);
  });

  it('lets a beginner finish the first wave', () => {
    const games = Array.from({ length: 16 }, (_, seed) => robot(seed + 1, { reaction: 0.36, wobble: 0.34, sees: 0.6 }));
    expect(middle(games.map((game) => game.waves))).toBeGreaterThanOrEqual(1);
  });
});
