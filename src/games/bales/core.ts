// The rules of Bale Out, with nothing about drawing, sound or touch, so they can be tested on their own.
// The farmer runs by himself and turns round at the ends. You choose when he jumps, turns and climbs.
// Distances are in world units: the barn is always 400 x 720. Times are in seconds.

import type { Barn } from './barns';
import { BARNS } from './barns';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
export const TOP_FLOOR = 5;
const GROUND_Y = 664;
const FLOOR_GAP = 96;
/** The gap at one end of each upper floor, where bales drop to the next. */
export const OPENING = 56;
export const GOAT_X = 64;
/** The farmer has his lunch back once he is this close to the goat. */
const REACH_X = GOAT_X + 38;

export const RUN_SPEED = 84;
const CLIMB_SPEED = 92;
const JUMP_HEIGHT = 50;
export const JUMP_SECONDS = 0.66;
const GRAVITY = (8 * JUMP_HEIGHT) / (JUMP_SECONDS * JUMP_SECONDS);
const JUMP_PUSH = (4 * JUMP_HEIGHT) / JUMP_SECONDS;
/** A jump asked for this long before landing still happens. */
const JUMP_MEMORY = 0.14;
export const FARMER = { halfWidth: 5, height: 31 } as const;

export const BALE_RADIUS = 13;
/** A little smaller than it looks, so a near miss is a miss. */
const BALE_HIT_RADIUS = 10;
const BALE_GRAVITY = 1000;
const BOUNCE_PUSH = 330;
const HATCH_CHANCE = 0.4;
/** The goat rears up this long before each bale. */
export const WIND_UP = 0.55;

const START_LIVES = 3;
const MAX_LIVES = 5;
const HIT_SECONDS = 1.1;
const SAFE_AFTER_HIT = 2;
const SAFE_OFF_LADDER = 0.3;
const FORK_BALES = 3;
const HEAD_START = 16;
const TURNIP_SECONDS = 6;
const START_BONUS = 2000;
const BONUS_PER_SECOND = 40;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'hit' | 'cleared' | 'over';
export type Side = -1 | 1;
export type ItemKind = 'egg' | 'fork' | 'turnip' | 'pie';

export interface Farmer {
  x: number;
  /** The height of his boots. */
  y: number;
  vy: number;
  floor: number;
  facing: Side;
  mode: 'run' | 'air' | 'ladder';
  climbing: Side;
  /** Take the next ladder he comes to. */
  wantsUp: boolean;
  jumpAsked: number;
  /** Bales can't hurt him while this lasts. */
  safe: number;
  /** Bales cleared in this jump. */
  cleared: number;
}

export interface Bale {
  x: number;
  y: number;
  vy: number;
  /** The floor it is on, or is falling from. */
  floor: number;
  falling: boolean;
  readonly bouncy: boolean;
  jumped: boolean;
}

export interface Item {
  readonly kind: ItemKind;
  readonly x: number;
  readonly floor: number;
}

export interface State {
  phase: Phase;
  level: number;
  score: number;
  lives: number;
  bonus: number;
  farmer: Farmer;
  bales: Bale[];
  items: Item[];
  /** Seconds until the next bale. */
  nextBale: number;
  /** The goat is eating the turnip for this long. */
  goatBusy: number;
  /** Bales the pitchfork can still burst. */
  fork: number;
  hitLeft: number;
}

export type GameEvent =
  | { readonly type: 'jump' | 'land' | 'climb' | 'kick' | 'hit' | 'cleared' | 'over' }
  | { readonly type: 'over-bale' | 'burst'; readonly x: number; readonly y: number; readonly points: number; readonly count: number }
  | { readonly type: 'item'; readonly item: Item; readonly points: number };

export function floorY(floor: number): number {
  return GROUND_Y - floor * FLOOR_GAP;
}

/** Bales roll towards the open end of each floor: right on odd floors, left on even ones. */
export function rollDirection(floor: number): Side {
  return floor % 2 === 1 ? 1 : -1;
}

export function floorEnds(floor: number): { left: number; right: number } {
  if (floor === 0) {
    return { left: 0, right: WORLD.width };
  }
  if (rollDirection(floor) === 1) {
    return { left: 0, right: WORLD.width - OPENING };
  }
  return { left: OPENING, right: WORLD.width };
}

export function barnFor(level: number): Barn {
  return BARNS[level % BARNS.length];
}

/** Each time round the barns, everything is a bit quicker. */
function round(level: number): number {
  return Math.floor(level / BARNS.length);
}

export function baleSpeed(level: number): number {
  return Math.min(215, barnFor(level).speed * (1 + 0.1 * round(level)));
}

function baleEvery(level: number): number {
  return Math.max(1.5, barnFor(level).every * Math.pow(0.9, round(level)));
}

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    bonus: START_BONUS,
    farmer: farmerAt(0),
    bales: [],
    items: [],
    nextBale: 0,
    goatBusy: 0,
    fork: 0,
    hitLeft: 0,
  };
  enterBarn(state, 0, random);
  return state;
}

export function nextLevel(state: State, random: Random): void {
  enterBarn(state, state.level + 1, random);
}

function enterBarn(state: State, level: number, random: Random): void {
  state.level = level;
  state.phase = 'ready';
  state.bonus = START_BONUS;
  state.farmer = farmerAt(0);
  state.bales = [];
  state.items = layItems(level, random);
  state.nextBale = 1;
  state.goatBusy = 0;
  state.fork = 0;
  fillWithBales(state, random);
}

/** The goat has been at it for a while before the farmer gets there, so there are bales on every floor. */
function fillWithBales(state: State, random: Random): void {
  for (let t = 0; t < HEAD_START; t += STEP) {
    moveGoat(state, random, []);
    moveBales(state, random);
  }
  state.bales = state.bales.filter((bale) => bale.floor > 0 || bale.x > 230);
}

/** Starts at the end that bales roll away from, or by the wall on the ground. */
function farmerAt(floor: number): Farmer {
  const ends = floorEnds(floor);
  const facing: Side = floor === 0 || rollDirection(floor) === 1 ? 1 : -1;
  const x = facing === 1 ? ends.left + 24 : ends.right - 24;
  return { x, y: floorY(floor), vy: 0, floor, facing, mode: 'run', climbing: 1, wantsUp: false, jumpAsked: 0, safe: 0, cleared: 0 };
}

function layItems(level: number, random: Random): Item[] {
  const ladders = barnFor(level).ladders;
  const items: Item[] = [];
  const place = (kind: ItemKind, floor: number) => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const x = 85 + random() * 230;
      const byLadder = floor < TOP_FLOOR && ladders[floor].some((ladder) => Math.abs(ladder - x) < 24);
      const byItem = items.some((item) => item.floor === floor && Math.abs(item.x - x) < 34);
      if (!byLadder && !byItem) {
        items.push({ kind, x, floor });
        return;
      }
    }
  };
  place('fork', 1 + Math.floor(random() * 2));
  place('turnip', 3 + Math.floor(random() * 2));
  if (level > 0 && random() < 0.4) {
    place('pie', 1 + Math.floor(random() * 4));
  }
  for (let floor = 0; floor < TOP_FLOOR; floor++) {
    place('egg', floor);
    place('egg', floor);
  }
  return items;
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

export function jump(state: State): void {
  state.farmer.jumpAsked = JUMP_MEMORY;
}

export function turn(state: State, side: Side): void {
  state.farmer.facing = side;
}

/** Up: take the next ladder, or carry on up this one. Down: go back down this one, or forget the next. */
export function climb(state: State, up: boolean): void {
  const farmer = state.farmer;
  if (farmer.mode === 'ladder') {
    farmer.climbing = up ? 1 : -1;
  } else {
    farmer.wantsUp = up;
  }
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'hit') {
    state.hitLeft -= STEP;
    if (state.hitLeft <= 0) {
      afterHit(state, events);
    }
    return events;
  }
  if (state.phase !== 'play') {
    return events;
  }
  state.bonus = Math.max(0, state.bonus - BONUS_PER_SECOND * STEP);
  moveFarmer(state, events);
  moveGoat(state, random, events);
  moveBales(state, random);
  pickUp(state, events);
  meetBales(state, events);
  const farmer = state.farmer;
  if (state.phase === 'play' && farmer.floor === TOP_FLOOR && farmer.mode !== 'ladder' && farmer.x < REACH_X) {
    state.phase = 'cleared';
    state.score += bonusPoints(state);
    state.bales = [];
    events.push({ type: 'cleared' });
  }
  return events;
}

export function bonusPoints(state: State): number {
  return Math.ceil(state.bonus / 10) * 10;
}

function moveFarmer(state: State, events: GameEvent[]): void {
  const farmer = state.farmer;
  farmer.safe = Math.max(0, farmer.safe - STEP);
  farmer.jumpAsked = Math.max(0, farmer.jumpAsked - STEP);
  if (farmer.mode === 'ladder') {
    climbLadder(farmer);
    return;
  }

  const before = farmer.x;
  const ends = floorEnds(farmer.floor);
  farmer.x += farmer.facing * RUN_SPEED * STEP;
  if (farmer.x < ends.left + 12) {
    farmer.x = ends.left + 12;
    farmer.facing = 1;
  } else if (farmer.x > ends.right - 12) {
    farmer.x = ends.right - 12;
    farmer.facing = -1;
  }

  if (farmer.mode === 'air') {
    farmer.vy += GRAVITY * STEP;
    farmer.y += farmer.vy * STEP;
    if (farmer.y >= floorY(farmer.floor)) {
      farmer.y = floorY(farmer.floor);
      farmer.mode = 'run';
      farmer.cleared = 0;
      events.push({ type: 'land' });
    }
    return;
  }

  const ladder = farmer.wantsUp && ladderBetween(state, farmer.floor, before, farmer.x);
  if (ladder) {
    farmer.x = ladder;
    farmer.mode = 'ladder';
    farmer.climbing = 1;
    farmer.wantsUp = false;
    events.push({ type: 'climb' });
  } else if (farmer.jumpAsked > 0) {
    farmer.jumpAsked = 0;
    farmer.mode = 'air';
    farmer.vy = -JUMP_PUSH;
    events.push({ type: 'jump' });
  }
}

function ladderBetween(state: State, floor: number, from: number, to: number): number | undefined {
  if (floor >= TOP_FLOOR) {
    return undefined;
  }
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  return barnFor(state.level).ladders[floor].find((x) => x >= low && x <= high);
}

function climbLadder(farmer: Farmer): void {
  farmer.y -= farmer.climbing * CLIMB_SPEED * STEP;
  if (farmer.y <= floorY(farmer.floor + 1)) {
    farmer.floor++;
  } else if (farmer.y < floorY(farmer.floor)) {
    return;
  }
  farmer.y = floorY(farmer.floor);
  farmer.mode = 'run';
  farmer.jumpAsked = 0;
  farmer.safe = Math.max(farmer.safe, SAFE_OFF_LADDER);
}

function moveGoat(state: State, random: Random, events: GameEvent[]): void {
  if (state.goatBusy > 0) {
    state.goatBusy = Math.max(0, state.goatBusy - STEP);
    return;
  }
  const farmer = state.farmer;
  const tooClose = farmer.floor === TOP_FLOOR && farmer.x < GOAT_X + 150;
  if (tooClose && state.nextBale <= WIND_UP) {
    // No fair kicking one straight into his face.
    state.nextBale = WIND_UP;
    return;
  }
  state.nextBale -= STEP;
  if (state.nextBale <= 0) {
    state.nextBale = baleEvery(state.level) * (0.8 + random() * 0.4);
    const bouncy = random() * 100 < barnFor(state.level).bouncy;
    state.bales.push({ x: GOAT_X + 26, y: floorY(TOP_FLOOR) - BALE_RADIUS, vy: 0, floor: TOP_FLOOR, falling: false, bouncy, jumped: false });
    events.push({ type: 'kick' });
  }
}

function moveBales(state: State, random: Random): void {
  const speed = baleSpeed(state.level);
  for (const bale of state.bales) {
    if (bale.falling) {
      dropBale(bale, speed);
    } else {
      rollBale(state, bale, speed, random);
    }
  }
  state.bales = state.bales.filter((bale) => bale.x > -30);
}

function dropBale(bale: Bale, speed: number): void {
  bale.vy += BALE_GRAVITY * STEP;
  bale.y += bale.vy * STEP;
  const edge = WORLD.width - BALE_RADIUS;
  bale.x = Math.min(edge, Math.max(BALE_RADIUS, bale.x + rollDirection(bale.floor) * speed * 0.35 * STEP));
  const landing = floorY(bale.floor - 1) - BALE_RADIUS;
  if (bale.y >= landing) {
    bale.y = landing;
    bale.vy = 0;
    bale.floor--;
    bale.falling = false;
    bale.jumped = false;
  }
}

function rollBale(state: State, bale: Bale, speed: number, random: Random): void {
  const before = bale.x;
  const rest = floorY(bale.floor) - BALE_RADIUS;
  bale.x += rollDirection(bale.floor) * speed * STEP;
  if (bale.bouncy) {
    bale.vy += BALE_GRAVITY * STEP;
    bale.y += bale.vy * STEP;
    if (bale.y >= rest) {
      bale.y = rest;
      bale.vy = -BOUNCE_PUSH;
    }
  }
  if (bale.floor === 0) {
    return;
  }
  const ends = floorEnds(bale.floor);
  const offTheEnd = rollDirection(bale.floor) === 1 ? bale.x > ends.right + 6 : bale.x < ends.left - 6;
  const hatch = barnFor(state.level).hatches.some(
    ({ floor, x }) => floor === bale.floor && Math.min(before, bale.x) < x && Math.max(before, bale.x) >= x,
  );
  if (offTheEnd || (hatch && random() < HATCH_CHANCE)) {
    bale.falling = true;
    bale.vy = 0;
  }
}

function pickUp(state: State, events: GameEvent[]): void {
  const farmer = state.farmer;
  if (farmer.mode === 'ladder') {
    return;
  }
  const found = state.items.find((item) => item.floor === farmer.floor && Math.abs(item.x - farmer.x) < 14);
  if (!found) {
    return;
  }
  state.items = state.items.filter((item) => item !== found);
  const points = found.kind === 'egg' ? 50 : 100;
  state.score += points;
  if (found.kind === 'fork') {
    state.fork = FORK_BALES;
  } else if (found.kind === 'turnip') {
    state.goatBusy = TURNIP_SECONDS;
  } else if (found.kind === 'pie') {
    state.lives = Math.min(MAX_LIVES, state.lives + 1);
  }
  events.push({ type: 'item', item: found, points });
}

function meetBales(state: State, events: GameEvent[]): void {
  const farmer = state.farmer;
  if (farmer.mode === 'ladder') {
    return;
  }
  for (const bale of [...state.bales]) {
    const across = Math.abs(bale.x - farmer.x);
    if (farmer.mode === 'air' && !bale.jumped && !bale.falling && bale.floor === farmer.floor && across < 5 && bale.y > farmer.y) {
      bale.jumped = true;
      farmer.cleared++;
      const points = 100 * farmer.cleared;
      state.score += points;
      events.push({ type: 'over-bale', x: bale.x, y: farmer.y - 40, points, count: farmer.cleared });
    }
    if (!touches(farmer, bale)) {
      continue;
    }
    if (state.fork > 0) {
      state.fork--;
      state.score += 100;
      state.bales = state.bales.filter((other) => other !== bale);
      events.push({ type: 'burst', x: bale.x, y: bale.y, points: 100, count: 1 });
    } else if (farmer.safe <= 0) {
      state.phase = 'hit';
      state.hitLeft = HIT_SECONDS;
      events.push({ type: 'hit' });
      return;
    }
  }
}

function touches(farmer: Farmer, bale: Bale): boolean {
  const dx = Math.max(0, Math.abs(bale.x - farmer.x) - FARMER.halfWidth);
  const top = farmer.y - FARMER.height;
  const nearestY = Math.min(farmer.y, Math.max(top, bale.y));
  return Math.hypot(dx, bale.y - nearestY) < BALE_HIT_RADIUS;
}

/** Back on the floor he had reached, with the way clear for a moment. */
function afterHit(state: State, events: GameEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  state.phase = 'play';
  state.farmer = farmerAt(state.farmer.floor);
  state.farmer.safe = SAFE_AFTER_HIT;
  const floor = state.farmer.floor;
  state.bales = state.bales.filter((bale) => bale.floor < floor || bale.floor > floor + 1);
  state.fork = 0;
  state.nextBale = Math.max(state.nextBale, 1.2);
}

/** How far up the barn he is, 0 to 1. */
export function progress(state: State): number {
  return state.farmer.floor / TOP_FLOOR;
}
