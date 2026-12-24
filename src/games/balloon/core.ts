// The rules of Soft Landing, with nothing about drawing, sound or touch, so they can be tested on their own.
// A hot-air balloon sinks unless the burner is lit, goes where the wind takes it, and must be set down gently on every field.
// Distances are in world units: the picture is always 400 x 720, with y downwards. Times are in seconds.

import type { Field, Place, Thing } from './places';
import { PLACES } from './places';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
const TOP = 56;

/** The balloon's place is the middle of the bottom of its basket. */
export const BALLOON = { basketHalf: 8, basketHeight: 14, bag: 24, bagUp: 56 } as const;
/** How far the balloon can go up: the top of the bag stays in the picture. */
const CEILING = TOP + BALLOON.bagUp + BALLOON.bag;

const SINK = 34;
const LIFT = 92;
const AIR_DRAG = 0.34;
/** How firmly the wind takes hold, and how hard the little fans push. */
const WIND_HOLD = 0.75;
const FAN = 50;
/** Hedges and trees keep the wind off this close to the ground. */
const SHELTER = 45;

export const TANK = 100;
const BURN_GAS = 8;
const FAN_GAS = 2.6;
const FIELD_GAS = 18;
/** A new balloon has at least this much. */
const FRESH_GAS = 70;

/** The fastest it can touch down, going down and going sideways. */
export const GENTLE = { down: 36, across: 24 } as const;
const FEATHER = 18;

const START_LIVES = 3;
const MAX_LIVES = 5;
const LOST_SECONDS = 1.3;
const LIFE_EVERY = 8;
const POINTS = { wide: 100, middling: 200, narrow: 300, feather: 50, gas: 3 } as const;

export const GOOSE_LOOP = 640;
const GOOSE_REACH = { x: 30, y: 9 } as const;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'lost' | 'cleared' | 'over';
export type Mishap = 'bump' | 'tangle' | 'geese' | 'gas';

export interface Controls {
  readonly burn: boolean;
  /** -1, 0 or 1. */
  readonly fan: number;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  level: number;
  score: number;
  lives: number;
  clock: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gas: number;
  /** Which fields have been landed on. */
  done: boolean[];
  /** True while the basket is on the ground. */
  resting: boolean;
  burning: boolean;
  fanning: number;
  lostLeft: number;
}

export type GameEvent =
  | { readonly type: 'landed'; readonly x: number; readonly y: number; readonly points: number; readonly feather: boolean }
  | { readonly type: 'touch' | 'low' | 'back' | 'over' }
  | { readonly type: 'mishap'; readonly why: Mishap; readonly x: number; readonly y: number }
  | { readonly type: 'cleared'; readonly bonus: number; readonly life: boolean };

export function placeFor(level: number): Place {
  return PLACES[level % PLACES.length];
}

/** Each time round the fields are narrower and the wind is stronger. */
function lap(level: number): number {
  return Math.min(3, Math.floor(level / PLACES.length));
}

export function fieldsFor(level: number): readonly Field[] {
  const narrower = 1 - lap(level) * 0.15;
  return placeFor(level).fields.map(({ x, width }) => ({ x, width: width * narrower }));
}

export function windAt(level: number, y: number): number {
  const layer = placeFor(level).winds.find(({ to }) => y < to);
  return (layer?.speed ?? 0) * (1 + lap(level) * 0.35);
}

/** How much the wind comes and goes, on top of what it does anyway: not at all in the first two places, then more and more. */
export function gustAt(level: number, clock: number): number {
  const strength = Math.min(70, Math.max(0, level - 1) * 6);
  return (Math.sin(clock * 0.9) + Math.sin(clock * 1.7 + level)) * 0.5 * strength;
}

/** Each time round there is less gas to set out with, and less waiting on each field. */
export function tankFor(level: number): number {
  return TANK - lap(level) * 15;
}

export function newGame(): State {
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    clock: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    gas: TANK,
    done: [],
    resting: false,
    burning: false,
    fanning: 0,
    lostLeft: 0,
  };
  preparePlace(state, 0);
  return state;
}

export function nextPlace(state: State): void {
  preparePlace(state, state.level + 1);
}

function preparePlace(state: State, level: number): void {
  state.phase = 'ready';
  state.level = level;
  state.clock = 0;
  state.gas = tankFor(level);
  state.done = placeFor(level).fields.map(() => false);
  launch(state);
}

function launch(state: State): void {
  state.x = placeFor(state.level).start;
  state.y = CEILING + 20;
  state.vx = 0;
  state.vy = 0;
  state.resting = false;
  state.burning = false;
  state.fanning = 0;
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

export function groundAt(level: number, x: number): number {
  const { ground } = placeFor(level);
  for (let i = 1; i < ground.length; i++) {
    const [x0, y0] = ground[i - 1];
    const [x1, y1] = ground[i];
    if (x <= x1) {
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return ground[ground.length - 1][1];
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, controls: Controls): GameEvent[] {
  const events: GameEvent[] = [];
  state.burning = false;
  state.fanning = 0;
  if (state.phase === 'lost') {
    state.clock += STEP;
    state.lostLeft -= STEP;
    if (state.lostLeft <= 0) {
      afterMishap(state, events);
    }
    return events;
  }
  if (state.phase !== 'play') {
    return events;
  }
  state.clock += STEP;
  useGas(state, controls, events);
  if (state.resting) {
    if (!state.burning) {
      if (state.gas <= 0) {
        mishap(state, 'gas', events);
      }
      return events;
    }
    state.resting = false;
    state.vy = -6;
  }
  float(state);
  const why = whatItHits(state);
  if (why) {
    mishap(state, why, events);
    return events;
  }
  touchDown(state, events);
  return events;
}

function useGas(state: State, controls: Controls, events: GameEvent[]): void {
  if (state.gas <= 0) {
    return;
  }
  const before = state.gas;
  state.burning = controls.burn;
  if (state.burning) {
    state.gas -= BURN_GAS * STEP;
  }
  if (controls.fan !== 0 && !state.resting) {
    state.fanning = controls.fan;
    state.gas -= FAN_GAS * STEP;
  }
  state.gas = Math.max(0, state.gas);
  if (before > 20 && state.gas <= 20) {
    events.push({ type: 'low' });
  }
}

function float(state: State): void {
  let lift = SINK - state.vy * AIR_DRAG;
  if (state.burning) {
    lift -= LIFT;
  }
  state.vy += lift * STEP;
  let wind = windAt(state.level, state.y) + gustAt(state.level, state.clock);
  if (groundAt(state.level, state.x) - state.y < SHELTER) {
    wind *= 0.35;
  }
  state.vx += ((wind - state.vx) * WIND_HOLD + state.fanning * FAN) * STEP;
  state.x += state.vx * STEP;
  state.y += state.vy * STEP;
  if (state.y < CEILING) {
    state.y = CEILING;
    state.vy = Math.max(0, state.vy);
  }
  const edge = BALLOON.bag + 2;
  if (state.x < edge || state.x > WORLD.width - edge) {
    state.x = Math.min(WORLD.width - edge, Math.max(edge, state.x));
    state.vx = 0;
  }
}

function touchDown(state: State, events: GameEvent[]): void {
  const ground = groundAt(state.level, state.x);
  if (state.y < ground) {
    return;
  }
  if (state.vy > GENTLE.down || Math.abs(state.vx) > GENTLE.across) {
    mishap(state, 'bump', events);
    return;
  }
  const speed = state.vy;
  state.y = ground;
  state.vx = 0;
  state.vy = 0;
  state.resting = true;
  const field = fieldsFor(state.level).findIndex(({ x, width }, i) => !state.done[i] && Math.abs(x - state.x) <= width / 2);
  if (field < 0) {
    events.push({ type: 'touch' });
    return;
  }
  state.done[field] = true;
  const feather = speed < FEATHER;
  let points = fieldPoints(fieldsFor(state.level)[field].width);
  if (feather) {
    points += POINTS.feather;
  }
  state.score += points;
  state.gas = Math.min(tankFor(state.level), state.gas + FIELD_GAS - lap(state.level) * 3);
  events.push({ type: 'landed', x: state.x, y: state.y, points, feather });
  if (state.done.every(Boolean)) {
    finish(state, events);
  }
}

export function fieldPoints(width: number): number {
  if (width >= 70) {
    return POINTS.wide;
  }
  if (width >= 52) {
    return POINTS.middling;
  }
  return POINTS.narrow;
}

function finish(state: State, events: GameEvent[]): void {
  const bonus = Math.ceil(state.gas) * POINTS.gas;
  state.score += bonus;
  const life = (state.level + 1) % LIFE_EVERY === 0 && state.lives < MAX_LIVES;
  if (life) {
    state.lives++;
  }
  state.phase = 'cleared';
  events.push({ type: 'cleared', bonus, life });
}

function mishap(state: State, why: Mishap, events: GameEvent[]): void {
  state.phase = 'lost';
  state.lives--;
  state.lostLeft = LOST_SECONDS;
  events.push({ type: 'mishap', why, x: state.x, y: state.y });
}

function afterMishap(state: State, events: GameEvent[]): void {
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  state.gas = Math.max(FRESH_GAS - lap(state.level) * 5, state.gas);
  launch(state);
  state.phase = 'play';
  events.push({ type: 'back' });
}

/** Where the leader of the geese is now, or null if there are none here. */
export function gooseX(state: State): number | null {
  const { geese } = placeFor(state.level);
  if (!geese) {
    return null;
  }
  // They set out from off the picture, on the far side from the start.
  const along = (state.clock * Math.abs(geese.speed)) % GOOSE_LOOP;
  if (geese.speed > 0) {
    return along - 80;
  }
  return WORLD.width + 80 - along;
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** The solid part of something, a little smaller than it looks. */
export function boxOf(level: number, { kind, x, h }: Thing): Box {
  const half = { tree: 13, pylon: 6, barn: 24, church: 15 }[kind];
  const bottom = groundAt(level, x);
  return { left: x - half, right: x + half, top: bottom - h + 3, bottom };
}

/** Wires, from the top of each pylon to the next: x, y, x, y. */
export function wiresFor(level: number): readonly (readonly [number, number, number, number])[] {
  const pylons = placeFor(level).things.filter(({ kind }) => kind === 'pylon');
  return pylons.slice(1).map((to, i) => {
    const from = pylons[i];
    return [from.x, groundAt(level, from.x) - from.h + 10, to.x, groundAt(level, to.x) - to.h + 10] as const;
  });
}

function whatItHits(state: State): Mishap | null {
  const bagY = state.y - BALLOON.bagUp;
  const bag = BALLOON.bag - 3;
  const basket: Box = {
    left: state.x - BALLOON.basketHalf,
    right: state.x + BALLOON.basketHalf,
    top: state.y - BALLOON.basketHeight,
    bottom: state.y - 1,
  };
  for (const thing of placeFor(state.level).things) {
    const box = boxOf(state.level, thing);
    const dx = state.x - Math.min(box.right, Math.max(box.left, state.x));
    const dy = bagY - Math.min(box.bottom, Math.max(box.top, bagY));
    const touches = basket.left < box.right && basket.right > box.left && basket.top < box.bottom && basket.bottom > box.top;
    if (touches || Math.hypot(dx, dy) < bag) {
      return 'tangle';
    }
  }
  for (const [x0, y0, x1, y1] of wiresFor(state.level)) {
    const at = Math.min(1, Math.max(0, (state.x - x0) / (x1 - x0)));
    const y = y0 + (y1 - y0) * at;
    // The ropes between the basket and the bag count too.
    if (state.x > x0 - BALLOON.basketHalf && state.x < x1 + BALLOON.basketHalf && y > bagY - bag && y < state.y) {
      return 'tangle';
    }
  }
  const goose = gooseX(state);
  const { geese } = placeFor(state.level);
  if (goose !== null && geese) {
    const dx = Math.max(0, Math.abs(state.x - goose) - GOOSE_REACH.x);
    const dy = Math.max(0, Math.abs(bagY - geese.y) - GOOSE_REACH.y);
    const inBasket = Math.abs(state.x - goose) < GOOSE_REACH.x + BALLOON.basketHalf && geese.y > basket.top - GOOSE_REACH.y && geese.y < basket.bottom;
    if (inBasket || Math.hypot(dx, dy) < bag) {
      return 'geese';
    }
  }
  return null;
}

/** How many of the fields have been landed on, 0 to 1. */
export function progress(state: State): number {
  return state.done.filter(Boolean).length / state.done.length;
}
