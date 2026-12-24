// The rules of Cloudbuster, with nothing about drawing, sound or touch, so they can be tested on their own.
// A little crop duster drifts about the sky, breaking storm clouds into smaller and smaller ones.
// Distances are in world units: the picture is always 400 x 720. Times are in seconds and angles in radians.

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
/** What goes off one side of the sky comes back on the other. Below it is the village, which is only scenery. */
export const SKY = { top: 56, bottom: 620 } as const;
const SKY_HEIGHT = SKY.bottom - SKY.top;

const TURN = 3.9;
const THRUST = 290;
const DRAG = 0.55;
const TOP_SPEED = 250;
const PLANE_RADIUS = 9;

const PUFF_SPEED = 390;
const PUFF_LIFE = 0.85;
const PUFF_EVERY = 0.26;
const MOST_PUFFS = 4;
const FAN_ANGLE = 0.2;
const PUFF_RADIUS = 4;

export const CLOUD_RADIUS: Readonly<Record<Size, number>> = { 3: 38, 2: 23, 1: 13 };
const CLOUD_SPEED: Readonly<Record<Size, number>> = { 3: 26, 2: 44, 1: 64 };
const POINTS: Readonly<Record<Size, number>> = { 3: 20, 2: 50, 1: 100 };
const RIVAL_POINTS = 250;
const RIVAL_SPEED = 72;
const RIVAL_RADIUS = 13;

/** A cloud that is about to throw lightning glows for this long first. */
export const CHARGE = 0.9;
const BOLT_SPEED = 135;
const BOLT_LIFE = 2.2;

const START_LIVES = 3;
const MAX_LIVES = 5;
const LIFE_EVERY = 6000;
const LOST_SECONDS = 1.4;
const SAFE_SECONDS = 2.5;
/** A new plane waits until nothing is this close to the middle. */
const CLEAR_ROOM = 85;
/** The wide spray is counted in squirts, not timed. */
export const WIDE_SQUIRTS = 12;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'lost' | 'cleared' | 'over';
export type Size = 1 | 2 | 3;
export type Prize = 'wide' | 'umbrella';

export interface Cloud {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  readonly size: Size;
  /** Stormy clouds are darker, and when small they throw lightning. */
  readonly stormy: boolean;
  /** Picks its shape. */
  readonly look: number;
  /** Seconds until it next throws lightning. */
  wait: number;
}

/** A puff of spray, a bolt of lightning or a blob from the rival. */
export interface Flying {
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  left: number;
}

export interface Plane {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 0 is right, and it grows clockwise. */
  angle: number;
}

export interface Controls {
  /** -1, 0 or 1. */
  readonly turn: number;
  readonly thrust: boolean;
  readonly fire: boolean;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  wave: number;
  score: number;
  lives: number;
  nextLife: number;
  plane: Plane;
  thrusting: boolean;
  safe: number;
  lostLeft: number;
  puffWait: number;
  clouds: Cloud[];
  puffs: Flying[];
  bolts: Flying[];
  rival: { x: number; y: number; readonly vx: number; readonly baseY: number; age: number; wait: number } | null;
  rivalWait: number;
  parcel: { x: number; y: number; readonly prize: Prize; left: number } | null;
  wide: number;
  umbrella: boolean;
  /** How much cloud this wave began with, counted in small clouds. */
  total: number;
}

export type GameEvent =
  | { readonly type: 'puff' | 'cleared' | 'over' | 'life' | 'back' }
  | { readonly type: 'broken'; readonly x: number; readonly y: number; readonly size: Size; readonly points: number }
  | { readonly type: 'rival' | 'lost' | 'saved' | 'bolt'; readonly x: number; readonly y: number }
  | { readonly type: 'prize'; readonly prize: Prize; readonly x: number; readonly y: number };

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    wave: 0,
    score: 0,
    lives: START_LIVES,
    nextLife: LIFE_EVERY,
    plane: freshPlane(),
    thrusting: false,
    safe: 0,
    lostLeft: 0,
    puffWait: 0,
    clouds: [],
    puffs: [],
    bolts: [],
    rival: null,
    rivalWait: 0,
    parcel: null,
    wide: 0,
    umbrella: false,
    total: 1,
  };
  prepareWave(state, 0, random);
  return state;
}

export function nextWave(state: State, random: Random): void {
  prepareWave(state, state.wave + 1, random);
}

function freshPlane(): Plane {
  return { x: WORLD.width / 2, y: (SKY.top + SKY.bottom) / 2, vx: 0, vy: 0, angle: -Math.PI / 2 };
}

function prepareWave(state: State, wave: number, random: Random): void {
  state.phase = 'ready';
  state.wave = wave;
  state.plane = freshPlane();
  state.safe = SAFE_SECONDS;
  state.puffs = [];
  state.bolts = [];
  state.rival = null;
  state.rivalWait = 9 + random() * 6;
  state.parcel = null;
  const count = Math.min(8, 3 + wave);
  state.clouds = Array.from({ length: count }, () => {
    // Round the edges, well away from the plane.
    let x = random() * WORLD.width;
    let y = SKY.top + random() * SKY_HEIGHT;
    while (Math.hypot(x - state.plane.x, y - state.plane.y) < 160) {
      x = random() * WORLD.width;
      y = SKY.top + random() * SKY_HEIGHT;
    }
    return makeCloud(state, x, y, 3, random() < stormyChance(wave), random);
  });
  state.total = whatIsLeft(state);
}

/** The first two waves are only clouds. After that more and more of them are stormy. */
export function stormyChance(wave: number): number {
  if (wave < 2) {
    return 0;
  }
  return Math.min(0.75, 0.2 + wave * 0.07);
}

function makeCloud(state: State, x: number, y: number, size: Size, stormy: boolean, random: Random): Cloud {
  const angle = random() * Math.PI * 2;
  const speed = CLOUD_SPEED[size] * (0.75 + random() * 0.5) * Math.min(2.3, 1 + state.wave * 0.1);
  return {
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    size,
    stormy,
    look: Math.floor(random() * 1000),
    wait: 2 + random() * 4,
  };
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

function wrap(thing: { x: number; y: number }): void {
  thing.x = (thing.x + WORLD.width) % WORLD.width;
  thing.y = SKY.top + ((thing.y - SKY.top + SKY_HEIGHT) % SKY_HEIGHT);
}

/** The short way across, which may go off one side and on at the other. */
export function across(from: { x: number; y: number }, to: { x: number; y: number }): { dx: number; dy: number; distance: number } {
  let dx = to.x - from.x;
  let dy = to.y - from.y;
  if (Math.abs(dx) > WORLD.width / 2) {
    dx -= Math.sign(dx) * WORLD.width;
  }
  if (Math.abs(dy) > SKY_HEIGHT / 2) {
    dy -= Math.sign(dy) * SKY_HEIGHT;
  }
  return { dx, dy, distance: Math.hypot(dx, dy) };
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, controls: Controls, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  state.thrusting = false;
  if (state.phase !== 'play' && state.phase !== 'lost') {
    return events;
  }
  if (state.phase === 'play') {
    fly(state, controls, events);
  } else {
    waitForRoom(state, events);
  }
  moveThings(state);
  bringRival(state, random, events);
  throwLightning(state, random, events);
  hitThings(state, random, events);
  if (state.phase === 'play') {
    checkPlane(state, events);
  }
  if (state.score >= state.nextLife) {
    state.nextLife += LIFE_EVERY;
    if (state.lives < MAX_LIVES) {
      state.lives++;
      events.push({ type: 'life' });
    }
  }
  if (state.clouds.length === 0 && state.phase === 'play') {
    state.phase = 'cleared';
    state.bolts = [];
    events.push({ type: 'cleared' });
  }
  return events;
}

function fly(state: State, controls: Controls, events: GameEvent[]): void {
  const { plane } = state;
  state.safe = Math.max(0, state.safe - STEP);
  plane.angle += controls.turn * TURN * STEP;
  if (controls.thrust) {
    state.thrusting = true;
    plane.vx += Math.cos(plane.angle) * THRUST * STEP;
    plane.vy += Math.sin(plane.angle) * THRUST * STEP;
  }
  const slow = 1 - DRAG * STEP;
  plane.vx *= slow;
  plane.vy *= slow;
  const speed = Math.hypot(plane.vx, plane.vy);
  if (speed > TOP_SPEED) {
    plane.vx *= TOP_SPEED / speed;
    plane.vy *= TOP_SPEED / speed;
  }
  plane.x += plane.vx * STEP;
  plane.y += plane.vy * STEP;
  wrap(plane);

  state.puffWait -= STEP;
  if (controls.fire && state.puffWait <= 0 && state.puffs.length < MOST_PUFFS) {
    state.puffWait = PUFF_EVERY;
    if (state.wide > 0) {
      state.wide--;
      for (const turn of [-FAN_ANGLE, 0, FAN_ANGLE]) {
        puff(state, plane.angle + turn);
      }
    } else {
      puff(state, plane.angle);
    }
    events.push({ type: 'puff' });
  }
}

function puff(state: State, angle: number): void {
  const { plane } = state;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  state.puffs.push({
    x: plane.x + ux * 14,
    y: plane.y + uy * 14,
    vx: ux * PUFF_SPEED + plane.vx * 0.5,
    vy: uy * PUFF_SPEED + plane.vy * 0.5,
    left: PUFF_LIFE,
  });
}

function waitForRoom(state: State, events: GameEvent[]): void {
  state.lostLeft -= STEP;
  if (state.lostLeft > 0) {
    return;
  }
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  const middle = freshPlane();
  const near = [...state.clouds, ...state.bolts].some((thing) => across(middle, thing).distance < CLEAR_ROOM);
  // It never waits for ever: she is safe for a moment anyway.
  if (!near || state.lostLeft < -3) {
    state.plane = middle;
    state.safe = SAFE_SECONDS;
    state.phase = 'play';
    events.push({ type: 'back' });
  }
}

function moveThings(state: State): void {
  for (const cloud of state.clouds) {
    cloud.x += cloud.vx * STEP;
    cloud.y += cloud.vy * STEP;
    wrap(cloud);
  }
  const alive = (thing: Flying): boolean => {
    thing.x += thing.vx * STEP;
    thing.y += thing.vy * STEP;
    thing.left -= STEP;
    wrap(thing);
    return thing.left > 0;
  };
  state.puffs = state.puffs.filter(alive);
  state.bolts = state.bolts.filter(alive);
  if (state.parcel) {
    state.parcel.left -= STEP;
    state.parcel.y = Math.min(SKY.bottom - 20, state.parcel.y + 26 * STEP);
    if (state.parcel.left <= 0) {
      state.parcel = null;
    }
  }
}

/** A rival in a red triplane crosses the sky now and then, and from the third wave flicks ink at you. */
function bringRival(state: State, random: Random, events: GameEvent[]): void {
  const { rival } = state;
  if (!rival) {
    state.rivalWait -= STEP;
    if (state.rivalWait <= 0) {
      state.rivalWait = 16 + random() * 8;
      // Which way it flies: 1 is to the right.
      const side = random() < 0.5 ? 1 : -1;
      const y = SKY.top + 60 + random() * (SKY_HEIGHT - 160);
      state.rival = { x: WORLD.width / 2 - side * (WORLD.width / 2 + 20), y, vx: side * RIVAL_SPEED, baseY: y, age: 0, wait: 1.6 };
    }
    return;
  }
  rival.age += STEP;
  rival.x += rival.vx * STEP;
  rival.y = rival.baseY + Math.sin(rival.age * 1.8) * 34;
  rival.wait -= STEP;
  if (state.wave >= 2 && rival.wait <= 0 && state.phase === 'play' && state.safe <= 0) {
    rival.wait = 2.2;
    throwAt(state, rival, 0.35, random);
    events.push({ type: 'bolt', x: rival.x, y: rival.y });
  }
  if (rival.x < -30 || rival.x > WORLD.width + 30) {
    state.rival = null;
  }
}

function throwLightning(state: State, random: Random, events: GameEvent[]): void {
  if (state.phase !== 'play') {
    return;
  }
  for (const cloud of state.clouds) {
    if (!cloud.stormy || cloud.size !== 1) {
      continue;
    }
    cloud.wait -= STEP;
    if (cloud.wait <= 0) {
      cloud.wait = Math.max(2.6, 5 - state.wave * 0.2) * (0.8 + random() * 0.5);
      // Never at point-blank range, and never at a plane that has only just come back.
      if (state.safe <= 0 && state.bolts.length < 4 && across(cloud, state.plane).distance > 80) {
        throwAt(state, cloud, 0.5, random);
        events.push({ type: 'bolt', x: cloud.x, y: cloud.y });
      }
    }
  }
}

function throwAt(state: State, from: { x: number; y: number }, wobble: number, random: Random): void {
  const { dx, dy } = across(from, state.plane);
  const angle = Math.atan2(dy, dx) + (random() - 0.5) * wobble;
  state.bolts.push({ x: from.x, y: from.y, vx: Math.cos(angle) * BOLT_SPEED, vy: Math.sin(angle) * BOLT_SPEED, left: BOLT_LIFE });
}

function hitThings(state: State, random: Random, events: GameEvent[]): void {
  state.puffs = state.puffs.filter((each) => {
    const cloud = state.clouds.find((other) => across(each, other).distance < CLOUD_RADIUS[other.size] + PUFF_RADIUS);
    if (cloud) {
      breakUp(state, cloud, random, events);
      return false;
    }
    const { rival } = state;
    if (rival && Math.hypot(rival.x - each.x, rival.y - each.y) < RIVAL_RADIUS + PUFF_RADIUS) {
      state.rival = null;
      state.score += RIVAL_POINTS;
      const prize: Prize = random() < 0.6 ? 'wide' : 'umbrella';
      state.parcel = { x: Math.min(WORLD.width - 20, Math.max(20, rival.x)), y: rival.y, prize, left: 9 };
      events.push({ type: 'rival', x: rival.x, y: rival.y });
      return false;
    }
    return true;
  });
}

function breakUp(state: State, cloud: Cloud, random: Random, events: GameEvent[]): void {
  state.clouds = state.clouds.filter((other) => other !== cloud);
  const points = POINTS[cloud.size];
  state.score += points;
  events.push({ type: 'broken', x: cloud.x, y: cloud.y, size: cloud.size, points });
  if (cloud.size === 1) {
    return;
  }
  const smaller: Size = cloud.size === 3 ? 2 : 1;
  for (let i = 0; i < 2; i++) {
    state.clouds.push(makeCloud(state, cloud.x, cloud.y, smaller, cloud.stormy, random));
  }
}

function checkPlane(state: State, events: GameEvent[]): void {
  const { plane, parcel } = state;
  if (parcel && Math.hypot(parcel.x - plane.x, parcel.y - plane.y) < 24) {
    state.parcel = null;
    usePrize(state, parcel.prize);
    events.push({ type: 'prize', prize: parcel.prize, x: parcel.x, y: parcel.y });
  }
  if (state.safe > 0) {
    return;
  }
  // Clouds are soft at the edges, so a brush with one is forgiven.
  const cloud = state.clouds.some((each) => across(plane, each).distance < CLOUD_RADIUS[each.size] * 0.88 + PLANE_RADIUS);
  const bolt = state.bolts.find((each) => across(plane, each).distance < PLANE_RADIUS + 3);
  const { rival } = state;
  const bump = rival !== null && Math.hypot(rival.x - plane.x, rival.y - plane.y) < RIVAL_RADIUS + PLANE_RADIUS;
  if (!cloud && !bolt && !bump) {
    return;
  }
  if (bolt) {
    state.bolts = state.bolts.filter((each) => each !== bolt);
  }
  if (state.umbrella) {
    state.umbrella = false;
    state.safe = 1.5;
    events.push({ type: 'saved', x: plane.x, y: plane.y });
    return;
  }
  state.phase = 'lost';
  state.lives--;
  state.lostLeft = LOST_SECONDS;
  state.wide = 0;
  events.push({ type: 'lost', x: plane.x, y: plane.y });
}

export function usePrize(state: State, prize: Prize): void {
  if (prize === 'wide') {
    state.wide = WIDE_SQUIRTS;
  } else {
    state.umbrella = true;
  }
}

function whatIsLeft(state: State): number {
  return state.clouds.reduce((sum, { size }) => sum + (2 ** size - 1), 0);
}

/** How much of the wave is gone, 0 to 1. */
export function progress(state: State): number {
  return 1 - whatIsLeft(state) / state.total;
}
