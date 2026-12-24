// The rules of Pig in a Hurry, with nothing about drawing, sound or touch, so they can be tested on their own.
// A pig runs and jumps across the farm to the truffles. Places are in squares, across from the left and down from the
// top. The pig's place is the middle of its feet. Speeds are squares a second. Times are in seconds.
// Everything that moves on its own goes by the clock alone, so it can be learnt, and the robot can plan.

import type { CartPlan, Level } from './levels';
import { LEVELS } from './levels';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
export const ROWS = 16;

export const PIG = { width: 0.76, height: 0.8 } as const;
const RUN = 6.2;
const MUD_RUN = 9;
const SPEED_UP = 42;
const SLOW_DOWN = 50;
/** In the air it answers a little less. */
const AIR = 0.7;
const GRAVITY = 38;
const FALL = 17;
const JUMP = 16.2;
/** Letting go early cuts the jump short. */
const CUT = 0.42;
const SPRING = 24;
/** You can still jump this long after running off an edge. */
const COYOTE = 0.1;
/** A jump asked for this long before landing still happens. */
const EARLY = 0.13;

export const CRUMBLE = { falls: 0.5, back: 3.2 } as const;
const GOOSE = { speed: 1.7, patch: 4, width: 0.62, height: 0.75 } as const;
const WASP = { swing: 1.9, seconds: 2.7, size: 0.5 } as const;

const START_LIVES = 5;
const MAX_LIVES = 7;
const HURT_SECONDS = 0.9;
const SAFE_SECONDS = 1.5;
/** An extra life for every so many apples. */
const LIFE_EVERY = 60;
const POINTS = { apple: 25, level: 500, second: 20 } as const;

export type Phase = 'ready' | 'play' | 'hurt' | 'cleared' | 'over';

export interface Critter {
  readonly kind: 'goose' | 'wasp';
  /** The middle of its patch, and how far it goes each way. */
  readonly x: number;
  readonly y: number;
  readonly across: number;
  readonly down: number;
  readonly seconds: number;
  readonly offset: number;
}

/** A level, taken apart. None of this changes in play. */
export interface Ground {
  readonly level: Level;
  readonly columns: number;
  readonly squares: readonly string[];
  readonly critters: readonly Critter[];
  readonly troughs: readonly (readonly [number, number])[];
  readonly start: readonly [number, number];
  readonly truffles: readonly [number, number];
}

export interface Pig {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** The cart it is standing on, or -1. */
  cart: number;
  /** Since it last stood on something. */
  offGround: number;
  /** Since jump was pressed. */
  asked: number;
  /** Going up from a jump that can still be cut short. */
  jumping: boolean;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  level: number;
  score: number;
  lives: number;
  /** Runs for the whole level, whatever happens. */
  clock: number;
  ground: Ground;
  pig: Pig;
  /** What is being held. */
  going: -1 | 0 | 1;
  jumpHeld: boolean;
  /** Apples still there, as row * 1000 + column. */
  apples: Set<number>;
  picked: number;
  /** When each rotten plank was first trodden on. */
  trodden: Map<number, number>;
  /** How many troughs have been reached. */
  troughs: number;
  safe: number;
  hurtLeft: number;
}

export type GameEvent =
  | { readonly type: 'jump' | 'land' | 'spring' | 'trough' | 'hurt' | 'over' | 'life' }
  | { readonly type: 'apple' | 'crumble'; readonly column: number; readonly row: number }
  | { readonly type: 'cleared'; readonly bonus: number };

export function levelFor(level: number): Level {
  return LEVELS[level % LEVELS.length];
}

/** Second time round, the geese and wasps are quicker. */
function pace(level: number): number {
  return 1 + Math.min(0.6, Math.floor(level / LEVELS.length) * 0.25);
}

const isEarth = (square: string) => square === '#' || square === '~' || square === 'B';

export function takeApart(level: Level): Ground {
  const { rows } = level;
  const critters: Critter[] = [];
  const troughs: (readonly [number, number])[] = [];
  let start: readonly [number, number] = [0, 0];
  let truffles: readonly [number, number] = [0, 0];
  rows.forEach((line, row) =>
    [...line].forEach((letter, column) => {
      const place = [column + 0.5, row + 1] as const;
      if (letter === 'P') {
        start = place;
      } else if (letter === 'T') {
        truffles = place;
      } else if (letter === 'C') {
        troughs.push(place);
      } else if (letter === 'g') {
        critters.push(gooseAt(rows, column, row));
      } else if (letter === 'w') {
        critters.push({ kind: 'wasp', x: column + 0.5, y: row + 0.5, across: 0, down: WASP.swing, seconds: WASP.seconds, offset: column % 7 });
      } else if (letter === 'v') {
        critters.push({ kind: 'wasp', x: column + 0.5, y: row + 0.5, across: WASP.swing * 1.3, down: 0, seconds: WASP.seconds * 1.2, offset: column % 7 });
      }
    }),
  );
  troughs.sort((a, b) => a[0] - b[0]);
  return { level, columns: rows[0].length, squares: rows, critters, troughs, start, truffles };
}

/** A goose walks as far as the ground, a wall or its temper lets it. */
function gooseAt(rows: readonly string[], column: number, row: number): Critter {
  const reach = (by: -1 | 1): number => {
    let far = 0;
    while (far < GOOSE.patch) {
      const next = column + by * (far + 1);
      const ahead = rows[row][next] ?? '#';
      if (isEarth(ahead) || ahead === '^' || ahead === 'S' || !isEarth(rows[row + 1][next] ?? ' ')) {
        break;
      }
      far++;
    }
    return far;
  };
  const left = reach(-1);
  const right = reach(1);
  const across = (left + right) / 2;
  return { kind: 'goose', x: column + 0.5 + (right - left) / 2, y: row + 1, across, down: 0, seconds: Math.max(2, (across * 4) / GOOSE.speed), offset: column % 5 };
}

/** Where a creature is: its middle for a wasp, its feet for a goose. The last number is the way it is facing. */
export function critterAt(state: State, critter: Critter): readonly [number, number, 1 | -1] {
  const time = state.clock * pace(state.level) + critter.offset;
  const turn = (time / critter.seconds) % 1;
  if (critter.kind === 'goose') {
    // A steady walk, there and back.
    const out = turn < 0.5;
    const along = out ? turn * 4 - 1 : 3 - turn * 4;
    return [critter.x + critter.across * along, critter.y, out ? 1 : -1];
  }
  const swing = Math.sin(turn * Math.PI * 2);
  const facing = critter.across > 0 && Math.cos(turn * Math.PI * 2) > 0 ? 1 : -1;
  return [critter.x + critter.across * swing, critter.y + critter.down * swing, facing];
}

/** The top left corner of a cart. */
export function cartAt(cart: CartPlan, clock: number): readonly [number, number] {
  const along = 0.5 - 0.5 * Math.cos((clock / cart.seconds) * Math.PI * 2);
  return [cart.column + cart.across * along, cart.row + cart.down * along];
}

function pigAt([x, y]: readonly [number, number]): Pig {
  return { x, y, vx: 0, vy: 0, facing: 1, grounded: true, cart: -1, offGround: 0, asked: 9, jumping: false };
}

export function newGame(): State {
  const ground = takeApart(levelFor(0));
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    clock: 0,
    ground,
    pig: pigAt(ground.start),
    going: 0,
    jumpHeld: false,
    apples: new Set(),
    picked: 0,
    trodden: new Map(),
    troughs: 0,
    safe: 0,
    hurtLeft: 0,
  };
  prepareLevel(state, 0);
  return state;
}

export function nextLevel(state: State): void {
  prepareLevel(state, state.level + 1);
}

export function prepareLevel(state: State, level: number): void {
  state.phase = 'ready';
  state.level = level;
  state.clock = 0;
  state.ground = takeApart(levelFor(level));
  state.pig = pigAt(state.ground.start);
  state.trodden = new Map();
  state.troughs = 0;
  state.safe = 0;
  state.apples = new Set();
  state.ground.squares.forEach((line, row) =>
    [...line].forEach((letter, column) => {
      if (letter === 'a') {
        state.apples.add(row * 1000 + column);
      }
    }),
  );
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

/** Says which way is being held. */
export function run(state: State, way: -1 | 0 | 1): void {
  state.going = way;
}

export function jump(state: State): void {
  state.jumpHeld = true;
  if (state.phase === 'play') {
    state.pig.asked = 0;
  }
}

export function letGo(state: State): void {
  state.jumpHeld = false;
}

function squareAt(state: State, column: number, row: number): string {
  if (column < 0 || column >= state.ground.columns) {
    return '#';
  }
  return state.ground.squares[row]?.[column] ?? ' ';
}

/** Whether a rotten plank is there to be stood on just now. */
export function isPlankUp(state: State, column: number, row: number): boolean {
  const since = state.trodden.get(row * 1000 + column);
  if (since === undefined) {
    return true;
  }
  const passed = state.clock - since;
  return passed < CRUMBLE.falls || passed > CRUMBLE.back;
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'hurt') {
    state.clock += STEP;
    state.hurtLeft -= STEP;
    if (state.hurtLeft <= 0) {
      afterHurt(state, events);
    }
    return events;
  }
  if (state.phase !== 'play') {
    return events;
  }
  state.clock += STEP;
  state.safe = Math.max(0, state.safe - STEP);
  rideCart(state);
  steer(state);
  leap(state, events);
  moveAcross(state);
  moveDown(state, events);
  touchThings(state, events);
  return events;
}

/** A cart takes the pig along with it. */
function rideCart(state: State): void {
  const { pig } = state;
  if (pig.cart < 0) {
    return;
  }
  const cart = state.ground.level.carts[pig.cart];
  const [x, y] = cartAt(cart, state.clock);
  const [beforeX] = cartAt(cart, state.clock - STEP);
  pig.x += x - beforeX;
  pig.y = y;
}

function steer(state: State): void {
  const { pig, going } = state;
  const muddy = pig.grounded && squareAt(state, Math.floor(pig.x), Math.round(pig.y)) === '~';
  let top = RUN;
  // Speed picked up in the mud lasts through the jump.
  if (muddy || (!pig.grounded && Math.abs(pig.vx) > RUN && Math.sign(pig.vx) === going)) {
    top = MUD_RUN;
  }
  const grip = pig.grounded ? 1 : AIR;
  const wanted = going * top;
  const quickening = going !== 0 && Math.sign(pig.vx) === going && Math.abs(pig.vx) < top;
  const change = (quickening ? SPEED_UP : SLOW_DOWN) * grip * STEP;
  if (Math.abs(wanted - pig.vx) <= change) {
    pig.vx = wanted;
  } else {
    pig.vx += Math.sign(wanted - pig.vx) * change;
  }
  if (going !== 0) {
    pig.facing = going;
  }
}

function leap(state: State, events: GameEvent[]): void {
  const { pig } = state;
  if (pig.asked < EARLY && (pig.grounded || pig.offGround < COYOTE)) {
    pig.vy = -JUMP;
    pig.grounded = false;
    pig.cart = -1;
    pig.offGround = COYOTE;
    pig.asked = EARLY;
    pig.jumping = true;
    events.push({ type: 'jump' });
  }
  pig.asked += STEP;
  if (pig.jumping && !state.jumpHeld && pig.vy < 0) {
    pig.vy *= CUT;
    pig.jumping = false;
  }
}

function moveAcross(state: State): void {
  const { pig } = state;
  const half = PIG.width / 2;
  pig.x += pig.vx * STEP;
  const top = Math.floor(pig.y - PIG.height);
  const bottom = Math.ceil(pig.y - 0.02) - 1;
  for (let row = top; row <= bottom; row++) {
    const right = Math.floor(pig.x + half);
    if (isEarth(squareAt(state, right, row)) && pig.x < right) {
      pig.x = right - half - 0.001;
      pig.vx = Math.min(0, pig.vx);
    }
    const left = Math.floor(pig.x - half);
    if (isEarth(squareAt(state, left, row)) && pig.x > left + 1) {
      pig.x = left + 1 + half + 0.001;
      pig.vx = Math.max(0, pig.vx);
    }
  }
}

function moveDown(state: State, events: GameEvent[]): void {
  const { pig } = state;
  const before = pig.y;
  const falling = pig.vy;
  const wasOn = pig.grounded;
  pig.vy = Math.min(FALL, pig.vy + GRAVITY * STEP);
  if (pig.cart < 0) {
    pig.y += pig.vy * STEP;
  }
  const left = Math.floor(pig.x - PIG.width / 2);
  const right = Math.floor(pig.x + PIG.width / 2);
  pig.grounded = false;
  if (pig.vy < 0) {
    const row = Math.floor(pig.y - PIG.height);
    for (let column = left; column <= right; column++) {
      if (isEarth(squareAt(state, column, row))) {
        pig.y = row + 1 + PIG.height;
        pig.vy = 0;
        break;
      }
    }
    pig.cart = -1;
  } else {
    land(state, before, left, right, events);
  }
  if (pig.grounded) {
    pig.vy = 0;
    pig.offGround = 0;
    pig.jumping = false;
    if (!wasOn && falling > 6) {
      events.push({ type: 'land' });
    }
  } else {
    pig.offGround += STEP;
  }
}

function land(state: State, before: number, left: number, right: number, events: GameEvent[]): void {
  const { pig } = state;
  const { carts } = state.ground.level;
  for (let i = 0; i < carts.length; i++) {
    const [x, y] = cartAt(carts[i], state.clock);
    const [, beforeY] = cartAt(carts[i], state.clock - STEP);
    const over = pig.x + PIG.width / 2 > x && pig.x - PIG.width / 2 < x + carts[i].width;
    if (over && (pig.cart === i || (before <= beforeY + 0.05 && pig.y >= y))) {
      pig.y = y;
      pig.cart = i;
      pig.grounded = true;
      return;
    }
  }
  pig.cart = -1;
  const row = Math.floor(pig.y);
  if (before > row + 0.001) {
    return;
  }
  for (let column = left; column <= right; column++) {
    const square = squareAt(state, column, row);
    const rotten = square === '%' && isPlankUp(state, column, row);
    if (!isEarth(square) && square !== '=' && !rotten) {
      continue;
    }
    pig.y = row;
    pig.grounded = true;
    const key = row * 1000 + column;
    if (rotten && state.clock - (state.trodden.get(key) ?? -9) > CRUMBLE.back) {
      state.trodden.set(key, state.clock);
      events.push({ type: 'crumble', column, row });
    }
  }
}

function touchThings(state: State, events: GameEvent[]): void {
  const { pig, ground } = state;
  const half = PIG.width / 2;
  if (pig.y > ROWS + 1.5) {
    hurt(state, events);
    return;
  }
  const middle = Math.floor(pig.y - PIG.height / 2);
  for (let row = middle - 1; row <= middle + 1; row++) {
    for (let column = Math.floor(pig.x - half); column <= Math.floor(pig.x + half); column++) {
      const square = squareAt(state, column, row);
      const key = row * 1000 + column;
      if (square === 'a' && state.apples.has(key) && pig.y > row && pig.y - PIG.height < row + 1) {
        state.apples.delete(key);
        state.picked++;
        state.score += POINTS.apple;
        events.push({ type: 'apple', column, row });
        if (state.picked % LIFE_EVERY === 0 && state.lives < MAX_LIVES) {
          state.lives++;
          events.push({ type: 'life' });
        }
      } else if (square === 'S' && pig.vy >= 0 && pig.y > row + 0.45 && pig.y <= row + 1 && Math.abs(pig.x - column - 0.5) < 0.62) {
        pig.vy = -SPRING;
        pig.grounded = false;
        pig.jumping = false;
        pig.offGround = COYOTE;
        events.push({ type: 'spring' });
      } else if (square === '^' && pig.y > row + 0.45 && pig.y - PIG.height < row + 1 && Math.abs(pig.x - column - 0.5) < 0.62) {
        hurt(state, events);
        return;
      }
    }
  }
  if (state.safe <= 0 && ground.critters.some((critter) => touches(state, critter))) {
    hurt(state, events);
    return;
  }
  const next = ground.troughs[state.troughs];
  if (next && pig.x >= next[0]) {
    state.troughs++;
    events.push({ type: 'trough' });
  }
  if (Math.abs(pig.x - ground.truffles[0]) < 0.8 && Math.abs(pig.y - ground.truffles[1]) < 1) {
    const bonus = POINTS.level + Math.max(0, Math.ceil(ground.level.par - state.clock)) * POINTS.second;
    state.phase = 'cleared';
    state.score += bonus;
    events.push({ type: 'cleared', bonus });
  }
}

function touches(state: State, critter: Critter): boolean {
  const { pig } = state;
  if (Math.abs(critter.x - pig.x) > critter.across + 2) {
    return false;
  }
  const [x, y] = critterAt(state, critter);
  if (critter.kind === 'goose') {
    return Math.abs(x - pig.x) < (GOOSE.width + PIG.width) / 2 && pig.y > y - GOOSE.height && pig.y - PIG.height < y;
  }
  return Math.abs(x - pig.x) < (WASP.size + PIG.width) / 2 && Math.abs(y - (pig.y - PIG.height / 2)) < (WASP.size + PIG.height) / 2;
}

function hurt(state: State, events: GameEvent[]): void {
  state.phase = 'hurt';
  state.hurtLeft = HURT_SECONDS;
  events.push({ type: 'hurt' });
}

function afterHurt(state: State, events: GameEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  const { troughs, start: first } = state.ground;
  state.pig = pigAt(troughs[state.troughs - 1] ?? first);
  state.trodden.clear();
  state.safe = SAFE_SECONDS;
  state.phase = 'play';
}

/** How far through the level, 0 to 1. */
export function progress(state: State): number {
  const [from] = state.ground.start;
  const [to] = state.ground.truffles;
  return Math.max(0, Math.min(1, (state.pig.x - from) / (to - from)));
}
