// The rules of Why Did the Chicken?, with nothing about drawing, sound or touch, so they can be tested on their own.
// A hen hops over a busy road and then a stream, on logs and the backs of ducks, to fill five nests.
// Distances are in world units: the farm is always 400 x 720. Times are in seconds.

import type { Farm, Float, Lane, Vehicle } from './lanes';
import { FARMS } from './lanes';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;

/** Rows count up from the verge the hen starts on. */
export const ROWS = { start: 0, road: 1, verge: 6, stream: 7, nests: 12 } as const;
export const ROW_HEIGHT = 48;
const START_Y = 656;
const HOP = 40;
const HOP_SECONDS = 0.12;
/** Everything in a lane goes round a loop this long, so it leaves one side well before it comes back on the other. */
export const LOOP = 600;
const OFF_LEFT = -110;

export const NEST_X = [40, 120, 200, 280, 360] as const;
const NEST_REACH = 21;
const HEN_HALF = 10;
/** How far over the edge of a log she can be and still keep her footing. */
const TOEHOLD = 9;

export const TIME = 35;
export const HURRY = 8;
const LOST_SECONDS = 1.1;
const START_LIVES = 4;
const MAX_LIVES = 5;
/** An extra life after every third farm. */
const LIFE_EVERY = 3;

export const DIVE = { cycle: 5.4, warn: 3.2, under: 4.1 } as const;
export const FOX = { ears: 1.1, stay: 3.4 } as const;

const POINTS = { row: 10, nest: 50, second: 5, corn: 100, chick: 200, farm: 300 } as const;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'lost' | 'cleared' | 'over';
export type Way = 'up' | 'down' | 'left' | 'right';
export type Mishap = 'bonk' | 'splash' | 'swept' | 'fox' | 'late';

export interface Hop {
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toRow: number;
  /** 0 to 1. */
  done: number;
}

export interface Hen {
  x: number;
  y: number;
  row: number;
  way: Way;
  hop: Hop | null;
  /** The furthest row this hen has reached, so going back and forth earns nothing. */
  furthest: number;
  /** A chick is riding on her back. */
  chick: boolean;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  level: number;
  score: number;
  lives: number;
  /** Seconds since the farm began: everything in the lanes is worked out from this. */
  clock: number;
  timeLeft: number;
  lostLeft: number;
  hen: Hen;
  /** One hop can be waiting while another finishes. */
  next: Way | null;
  nests: boolean[];
  /** A lost chick waits on the middle verge, or on a log if `item` isn't -1; then x is from the log's left end. */
  chick: { readonly row: number; readonly item: number; readonly x: number } | null;
  chickWait: number;
  fox: { readonly nest: number; age: number } | null;
  foxWait: number;
  corn: { readonly nest: number; left: number } | null;
  cornWait: number;
}

export type GameEvent =
  | { readonly type: 'hop' | 'bump' | 'hurry' | 'cleared' | 'over' }
  | { readonly type: 'chick'; readonly x: number; readonly y: number }
  | { readonly type: 'mishap'; readonly why: Mishap; readonly x: number; readonly y: number }
  | { readonly type: 'nest'; readonly x: number; readonly y: number; readonly points: number; readonly chick: boolean; readonly corn: boolean };

export function rowY(row: number): number {
  return START_Y - row * ROW_HEIGHT;
}

export function farmFor(level: number): Farm {
  return FARMS[level % FARMS.length];
}

/** Gentle to begin with, and quicker from farm to farm, up to a limit. */
export function pace(level: number): number {
  return Math.min(2.2, 0.65 + level * 0.1);
}

export function laneAt(level: number, row: number): Lane | null {
  const farm = farmFor(level);
  return farm.road[row - ROWS.road] ?? farm.stream[row - ROWS.stream] ?? null;
}

export function isStream(row: number): boolean {
  return row >= ROWS.stream && row < ROWS.nests;
}

/** The left end of one thing in a lane. */
export function itemX(state: State, lane: Lane, item: number): number {
  const along = lane.at[item] + lane.speed * pace(state.level) * state.clock;
  return ((along % LOOP) + LOOP) % LOOP + OFF_LEFT;
}

export type DiveStage = 'up' | 'warn' | 'under';

export function diveStage(state: State, lane: Lane, item: number): DiveStage {
  if (!lane.dives?.includes(item)) {
    return 'up';
  }
  const at = (state.clock + item * 1.7) % DIVE.cycle;
  if (at < DIVE.warn) {
    return 'up';
  }
  return at < DIVE.under ? 'warn' : 'under';
}

function newHen(): Hen {
  return { x: WORLD.width / 2, y: rowY(0), row: 0, way: 'up', hop: null, furthest: 0, chick: false };
}

export function newGame(): State {
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    clock: 0,
    timeLeft: TIME,
    lostLeft: 0,
    hen: newHen(),
    next: null,
    nests: [],
    chick: null,
    chickWait: 0,
    fox: null,
    foxWait: 0,
    corn: null,
    cornWait: 0,
  };
  prepareFarm(state, 0);
  return state;
}

export function nextFarm(state: State): void {
  prepareFarm(state, state.level + 1);
}

function prepareFarm(state: State, level: number): void {
  state.phase = 'ready';
  state.level = level;
  state.clock = 0;
  state.nests = NEST_X.map(() => false);
  state.chick = null;
  state.chickWait = 6;
  state.fox = null;
  state.foxWait = 7;
  state.corn = null;
  state.cornWait = 9;
  sendHen(state);
}

function sendHen(state: State): void {
  state.hen = newHen();
  state.next = null;
  state.timeLeft = TIME;
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

/** Asks for a hop. It happens on the next step, or as soon as the hop under way is done. */
export function hop(state: State, way: Way): void {
  if (state.phase === 'play') {
    state.next = way;
  }
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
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
  tickTime(state, events);
  visitNests(state, random);
  bringChick(state, random);

  const { hen } = state;
  if (!hen.hop && state.next) {
    const way = state.next;
    state.next = null;
    takeOff(state, way, events);
  }
  if (hen.hop) {
    fly(state, hen.hop, events);
  } else if (isStream(hen.row)) {
    drift(state, events);
  }
  if (state.phase === 'play') {
    lookBothWays(state, events);
  }
  return events;
}

function tickTime(state: State, events: GameEvent[]): void {
  const before = state.timeLeft;
  state.timeLeft -= STEP;
  if (before > HURRY && state.timeLeft <= HURRY) {
    events.push({ type: 'hurry' });
  }
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    mishap(state, 'late', events);
  }
}

function mishap(state: State, why: Mishap, events: GameEvent[]): void {
  if (state.phase !== 'play') {
    return;
  }
  state.phase = 'lost';
  state.lostLeft = LOST_SECONDS;
  state.next = null;
  events.push({ type: 'mishap', why, x: state.hen.x, y: state.hen.y });
}

function afterMishap(state: State, events: GameEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  state.phase = 'play';
  sendHen(state);
}

/** The nest she would hop into from here, or -1 if there is a hedge in the way or it is taken. */
export function nestAhead(state: State): number {
  return NEST_X.findIndex((x, i) => Math.abs(x - state.hen.x) <= NEST_REACH && !state.nests[i]);
}

function takeOff(state: State, way: Way, events: GameEvent[]): void {
  const { hen } = state;
  hen.way = way;
  let toX = hen.x;
  let toRow = hen.row;
  if (way === 'up') {
    toRow++;
  } else if (way === 'down') {
    toRow--;
  } else if (way === 'left') {
    toX -= HOP;
  } else {
    toX += HOP;
  }
  if (toRow === ROWS.nests) {
    const nest = nestAhead(state);
    if (nest < 0) {
      events.push({ type: 'bump' });
      return;
    }
    toX = NEST_X[nest];
  }
  if (toRow < 0 || toX < HEN_HALF || toX > WORLD.width - HEN_HALF) {
    events.push({ type: 'bump' });
    return;
  }
  hen.hop = { fromX: hen.x, fromY: hen.y, toX, toRow, done: 0 };
  events.push({ type: 'hop' });
}

function fly(state: State, hop: Hop, events: GameEvent[]): void {
  const { hen } = state;
  hop.done = Math.min(1, hop.done + STEP / HOP_SECONDS);
  // Along a log she keeps moving with it, so a hop is the same length whichever way it floats.
  let carried = 0;
  const lane = laneAt(state.level, hen.row);
  if (lane && hop.toRow === hen.row && isStream(hen.row)) {
    carried = lane.speed * pace(state.level) * HOP_SECONDS * hop.done;
  }
  hen.x = hop.fromX + (hop.toX - hop.fromX) * hop.done + carried;
  hen.y = hop.fromY + (rowY(hop.toRow) - hop.fromY) * hop.done;
  if (hop.done === 1) {
    hen.hop = null;
    hen.row = hop.toRow;
    land(state, events);
  }
}

function land(state: State, events: GameEvent[]): void {
  const { hen } = state;
  if (hen.row > hen.furthest) {
    hen.furthest = hen.row;
    state.score += POINTS.row;
  }
  if (hen.row === ROWS.nests) {
    settle(state, events);
    return;
  }
  if (isStream(hen.row) && floatUnder(state) < 0) {
    mishap(state, 'splash', events);
    return;
  }
  const chickX = chickAt(state);
  if (state.chick && chickX !== null && state.chick.row === hen.row && Math.abs(chickX - hen.x) < 25) {
    state.chick = null;
    hen.chick = true;
    events.push({ type: 'chick', x: hen.x, y: hen.y });
  }
}

/** Which log or raft of ducks she is standing on, or -1. */
function floatUnder(state: State): number {
  const { hen } = state;
  const lane = laneAt(state.level, hen.row);
  if (!lane) {
    return -1;
  }
  return lane.at.findIndex((_, item) => {
    const left = itemX(state, lane, item);
    const on = hen.x > left - TOEHOLD && hen.x < left + lane.width + TOEHOLD;
    return on && diveStage(state, lane, item) !== 'under';
  });
}

function drift(state: State, events: GameEvent[]): void {
  const { hen } = state;
  const lane = laneAt(state.level, hen.row);
  if (!lane) {
    return;
  }
  hen.x += lane.speed * pace(state.level) * STEP;
  if (hen.x < 0 || hen.x > WORLD.width) {
    mishap(state, 'swept', events);
  } else if (floatUnder(state) < 0) {
    mishap(state, 'splash', events);
  }
}

function lookBothWays(state: State, events: GameEvent[]): void {
  const { hen } = state;
  // Half way through a hop she counts as being in the nearer lane.
  const row = Math.round((START_Y - hen.y) / ROW_HEIGHT);
  if (row < ROWS.road || row >= ROWS.verge) {
    return;
  }
  const lane = laneAt(state.level, row);
  const hit = lane?.at.some((_, item) => {
    const left = itemX(state, lane, item);
    return hen.x + HEN_HALF > left + 3 && hen.x - HEN_HALF < left + lane.width - 3;
  });
  if (hit) {
    mishap(state, 'bonk', events);
  }
}

function settle(state: State, events: GameEvent[]): void {
  const { hen } = state;
  const nest = NEST_X.indexOf(hen.x as (typeof NEST_X)[number]);
  if (state.fox?.nest === nest && state.fox.age >= FOX.ears) {
    mishap(state, 'fox', events);
    return;
  }
  if (state.fox?.nest === nest) {
    // She got there first.
    state.fox = null;
  }
  state.nests[nest] = true;
  const corn = state.corn?.nest === nest;
  let points = POINTS.nest + Math.ceil(state.timeLeft) * POINTS.second;
  if (corn) {
    points += POINTS.corn;
    state.corn = null;
  }
  if (hen.chick) {
    points += POINTS.chick;
  }
  state.score += points;
  events.push({ type: 'nest', x: hen.x, y: hen.y, points, chick: hen.chick, corn });
  if (state.nests.every(Boolean)) {
    state.score += POINTS.farm;
    if ((state.level + 1) % LIFE_EVERY === 0) {
      state.lives = Math.min(MAX_LIVES, state.lives + 1);
    }
    state.phase = 'cleared';
    events.push({ type: 'cleared' });
    return;
  }
  sendHen(state);
}

/** From the third farm a fox looks into empty nests: ears first, so there is time to think again. Corn turns up too. */
function visitNests(state: State, random: Random): void {
  const free = (not: number | undefined) => NEST_X.flatMap((_, i) => (state.nests[i] || i === not ? [] : [i]));
  if (state.fox) {
    state.fox.age += STEP;
    if (state.fox.age > FOX.ears + FOX.stay) {
      state.fox = null;
      state.foxWait = 3 + random() * 4;
    }
  } else if (state.level >= 2) {
    state.foxWait -= STEP;
    const nests = free(state.corn?.nest);
    if (state.foxWait <= 0 && nests.length > 0) {
      state.foxWait = 4;
      state.fox = { nest: nests[Math.floor(random() * nests.length)], age: 0 };
    }
  }
  if (state.corn) {
    state.corn.left -= STEP;
    if (state.corn.left <= 0) {
      state.corn = null;
    }
  } else {
    state.cornWait -= STEP;
    const nests = free(state.fox?.nest);
    if (state.cornWait <= 0 && nests.length > 0) {
      state.cornWait = 9 + random() * 6;
      state.corn = { nest: nests[Math.floor(random() * nests.length)], left: 8 };
    }
  }
}

function bringChick(state: State, random: Random): void {
  if (state.chick || state.hen.chick) {
    return;
  }
  state.chickWait -= STEP;
  if (state.chickWait > 0) {
    return;
  }
  state.chickWait = 10 + random() * 6;
  const logs = [7, 8, 9, 10].filter((row) => laneAt(state.level, row)?.kind === 'log');
  const row = logs[Math.floor(random() * logs.length)];
  const lane = row === undefined ? null : laneAt(state.level, row);
  if (state.level > 0 && lane && random() < 0.6) {
    state.chick = { row, item: Math.floor(random() * lane.at.length), x: lane.width / 2 };
  } else {
    state.chick = { row: ROWS.verge, item: -1, x: 40 + Math.floor(random() * 9) * 40 };
  }
}

/** Where the lost chick is now, or null if there isn't one. */
export function chickAt(state: State): number | null {
  const { chick } = state;
  if (!chick) {
    return null;
  }
  const lane = laneAt(state.level, chick.row);
  if (chick.item < 0 || !lane) {
    return chick.x;
  }
  return itemX(state, lane, chick.item) + chick.x;
}

/** How many of the nests are filled, 0 to 1. */
export function progress(state: State): number {
  return state.nests.filter(Boolean).length / NEST_X.length;
}

export type { Float, Vehicle };
