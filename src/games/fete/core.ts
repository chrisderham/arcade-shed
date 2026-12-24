// The rules of Village Fête, with nothing about drawing, sound or touch, so they can be tested on their own.
// Pinball: keep the ball up with two flippers and visit the stalls. Finish all three, then the tombola, to end a round.
// Distances are in world units: the table is always 400 x 720. Times are in seconds.

import type { Point, Wall } from './table';
import { BALL_RADIUS, CAKES, COCONUT_RADIUS, COCONUTS, DRAIN_Y, DUCKS, FLIPPER, GATE, MIDDLE, PLUNGER, TOMBOLA, WALLS } from './table';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
/** The ball is moved this many times a step, so that it never goes far enough at once to miss a wall. */
const SUBSTEPS = 4;

const GRAVITY = 500;
const TOP_SPEED = 1080;
const BOUNCE = 0.42;
const FLIPPER_BOUNCE = 0.28;
const FLIP_SPEED = 13;
const DROP_SPEED = 9;
const LAUNCH = { least: 860, most: 1060, seconds: 0.9 } as const;
const COCONUT_KICK = 400;
const SLING_KICK = 330;

const START_BALLS = 3;
const MAX_BALLS = 5;
export const SAVE_SECONDS = 12;
const HOLD_SECONDS = 1.1;
/** A ball that hardly moves for this long gets a nudge. */
const REST_SECONDS = 1.2;

const POINTS = { coconut: 50, sling: 10, cake: 200, cakes: 1000, duck: 200, ducks: 1000, coconuts: 1000, tombola: 250, round: 5000 } as const;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'over';
export type Side = 0 | 1;
export type Goal = 'coconuts' | 'cakes' | 'ducks';
export type Prize = 'points' | 'big' | 'save' | 'ball';

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Flipper {
  angle: number;
  /** Radians a second; minus is on the way up. */
  speed: number;
  held: boolean;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  round: number;
  score: number;
  /** Counts the one in play. */
  balls: number;
  ball: Ball;
  flippers: [Flipper, Flipper];
  /** Waiting to be launched. */
  onPlunger: boolean;
  /** How far the plunger is drawn back, 0 to 1, or -1 if nobody has hold of it. */
  charge: number;
  /** Still in the launch lane, so the gate is open. */
  inLane: boolean;
  /** While this lasts a lost ball comes straight back. */
  save: number;
  /** Seconds left inside the tombola, or 0. */
  held: number;
  tombolaRest: number;
  resting: number;
  coconuts: number;
  ducks: number;
  /** Which cakes have been sold. */
  cakes: boolean[];
  done: Record<Goal, boolean>;
  /** Seconds since each coconut was last hit, for drawing. */
  wobble: number[];
}

export type GameEvent =
  | { readonly type: 'launch' | 'flip' | 'saved' | 'drained' | 'nudge' | 'over' | 'ready' }
  | { readonly type: 'coconut' | 'sling' | 'cake' | 'duck'; readonly x: number; readonly y: number; readonly points: number }
  | { readonly type: 'goal'; readonly goal: Goal; readonly points: number }
  | { readonly type: 'tombola'; readonly prize: Prize; readonly points: number }
  | { readonly type: 'round'; readonly points: number; readonly extra: boolean };

export function needed(round: number, goal: Goal): number {
  if (goal === 'coconuts') {
    return Math.min(40, 12 + round * 4);
  }
  if (goal === 'ducks') {
    return Math.min(8, 4 + round);
  }
  return CAKES.count;
}

export function newGame(): State {
  return {
    phase: 'ready',
    round: 0,
    score: 0,
    balls: START_BALLS,
    ball: { ...PLUNGER, vx: 0, vy: 0 },
    flippers: [
      { angle: FLIPPER.rest, speed: 0, held: false },
      { angle: FLIPPER.rest, speed: 0, held: false },
    ],
    onPlunger: true,
    charge: -1,
    inLane: true,
    save: 0,
    held: 0,
    tombolaRest: 0,
    resting: 0,
    coconuts: 0,
    ducks: 0,
    cakes: Array.from({ length: CAKES.count }, () => false),
    done: { coconuts: false, cakes: false, ducks: false },
    wobble: COCONUTS.map(() => 9),
  };
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

export function setFlipper(state: State, side: Side, held: boolean): void {
  state.flippers[side].held = held;
}

export function drawPlunger(state: State): void {
  if (state.phase === 'play' && state.onPlunger && state.charge < 0) {
    state.charge = 0;
  }
}

/** Lets go of the plunger. True if that launched the ball. */
export function letGo(state: State): boolean {
  if (state.phase !== 'play' || state.charge < 0) {
    return false;
  }
  state.ball.vy = -(LAUNCH.least + (LAUNCH.most - LAUNCH.least) * state.charge);
  state.charge = -1;
  state.onPlunger = false;
  state.inLane = true;
  return true;
}

export function tombolaLit(state: State): boolean {
  return state.done.coconuts && state.done.cakes && state.done.ducks;
}

export function pivot(side: Side): Point {
  const way = side === 0 ? -1 : 1;
  return { x: MIDDLE + way * FLIPPER.reach, y: FLIPPER.y };
}

export function flipperTip(state: State, side: Side): Point {
  const from = pivot(side);
  const way = side === 0 ? 1 : -1;
  const { angle } = state.flippers[side];
  return { x: from.x + way * Math.cos(angle) * FLIPPER.length, y: from.y + Math.sin(angle) * FLIPPER.length };
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'play') {
    return events;
  }
  state.wobble = state.wobble.map((seconds) => seconds + STEP);
  state.tombolaRest = Math.max(0, state.tombolaRest - STEP);
  if (state.charge >= 0) {
    state.charge = Math.min(1, state.charge + STEP / LAUNCH.seconds);
  }
  const loose = !state.onPlunger && state.held <= 0;
  if (state.held > 0) {
    holdBall(state, random);
  }
  if (loose && !state.inLane) {
    state.save = Math.max(0, state.save - STEP);
  }
  for (let i = 0; i < SUBSTEPS; i++) {
    const seconds = STEP / SUBSTEPS;
    state.flippers.forEach((flipper) => swing(flipper, seconds));
    if (loose && state.phase === 'play' && !state.onPlunger && state.held <= 0) {
      moveBall(state, seconds, random, events);
    }
  }
  if (loose && !state.onPlunger) {
    wakeBall(state, random, events);
  }
  return events;
}

function swing(flipper: Flipper, seconds: number): void {
  const before = flipper.angle;
  if (flipper.held) {
    flipper.angle = Math.max(FLIPPER.up, flipper.angle - FLIP_SPEED * seconds);
  } else {
    flipper.angle = Math.min(FLIPPER.rest, flipper.angle + DROP_SPEED * seconds);
  }
  flipper.speed = (flipper.angle - before) / seconds;
}

function moveBall(state: State, seconds: number, random: Random, events: GameEvent[]): void {
  const { ball } = state;
  const beforeY = ball.y;
  ball.vy += GRAVITY * (1 + Math.min(0.3, state.round * 0.05)) * seconds;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > TOP_SPEED) {
    ball.vx *= TOP_SPEED / speed;
    ball.vy *= TOP_SPEED / speed;
  }
  ball.x += ball.vx * seconds;
  ball.y += ball.vy * seconds;

  for (const wall of WALLS) {
    hitWall(state, wall, events);
  }
  if (state.inLane) {
    if (ball.x < GATE.from.x - BALL_RADIUS * 2) {
      state.inLane = false;
    } else if (ball.vy > 0 && ball.y > PLUNGER.y - 3 && ball.x > GATE.from.x) {
      backToPlunger(state);
      return;
    }
  } else {
    hitWall(state, GATE, events);
  }
  COCONUTS.forEach((coconut, i) => hitCoconut(state, coconut, i, events));
  hitFlipper(state, 0);
  hitFlipper(state, 1);

  const crossed = (beforeY - DUCKS.line) * (ball.y - DUCKS.line) < 0;
  if (crossed && ball.x < DUCKS.x) {
    hookDuck(state, events);
  }
  if (state.tombolaRest <= 0 && !state.inLane && Math.hypot(ball.x - TOMBOLA.x, ball.y - TOMBOLA.y) < TOMBOLA.radius) {
    enterTombola(state, random, events);
  }
  if (ball.y > DRAIN_Y) {
    drain(state, events);
  }
}

/** Pushes the ball out of whatever it touches and turns it back. Gives how hard it hit, or 0 if it didn't. */
function bounce(ball: Ball, x: number, y: number, reach: number, springy: number, pushX = 0, pushY = 0): number {
  const dx = ball.x - x;
  const dy = ball.y - y;
  const distance = Math.hypot(dx, dy);
  if (distance >= reach || distance === 0) {
    return 0;
  }
  const nx = dx / distance;
  const ny = dy / distance;
  ball.x = x + nx * reach;
  ball.y = y + ny * reach;
  const into = -((ball.vx - pushX) * nx + (ball.vy - pushY) * ny);
  if (into <= 0) {
    return 0;
  }
  ball.vx += (1 + springy) * into * nx;
  ball.vy += (1 + springy) * into * ny;
  return into;
}

function nearest(ball: Ball, from: Point, to: Point): { x: number; y: number; along: number } {
  const wx = to.x - from.x;
  const wy = to.y - from.y;
  const along = Math.min(1, Math.max(0, ((ball.x - from.x) * wx + (ball.y - from.y) * wy) / (wx * wx + wy * wy)));
  return { x: from.x + wx * along, y: from.y + wy * along, along };
}

function hitWall(state: State, wall: Wall, events: GameEvent[]): void {
  const { ball } = state;
  const at = nearest(ball, wall.from, wall.to);
  const force = bounce(ball, at.x, at.y, BALL_RADIUS, BOUNCE);
  if (force === 0) {
    return;
  }
  if (wall.kind === 'sling' && force > 50) {
    const away = Math.hypot(ball.x - at.x, ball.y - at.y) || 1;
    ball.vx += ((ball.x - at.x) / away) * SLING_KICK;
    ball.vy += ((ball.y - at.y) / away) * SLING_KICK;
    state.score += POINTS.sling;
    events.push({ type: 'sling', x: at.x, y: at.y, points: POINTS.sling });
  } else if (wall.kind === 'cakes' && force > 40) {
    sellCake(state, at.y, events);
  }
}

function hitCoconut(state: State, coconut: Point, which: number, events: GameEvent[]): void {
  const { ball } = state;
  const reach = COCONUT_RADIUS + BALL_RADIUS;
  const force = bounce(ball, coconut.x, coconut.y, reach, 0);
  if (force === 0) {
    return;
  }
  ball.vx += ((ball.x - coconut.x) / reach) * COCONUT_KICK;
  ball.vy += ((ball.y - coconut.y) / reach) * COCONUT_KICK;
  state.wobble[which] = 0;
  state.score += POINTS.coconut;
  state.coconuts++;
  events.push({ type: 'coconut', x: coconut.x, y: coconut.y, points: POINTS.coconut });
  if (state.coconuts >= needed(state.round, 'coconuts')) {
    finishGoal(state, 'coconuts', events);
  }
}

function hitFlipper(state: State, side: Side): void {
  const { ball } = state;
  const from = pivot(side);
  const at = nearest(ball, from, flipperTip(state, side));
  const { speed } = state.flippers[side];
  // The flipper's own speed where the ball touches it: the further from the pivot, the faster.
  const reach = BALL_RADIUS + FLIPPER.thick - (FLIPPER.thick - FLIPPER.tip) * at.along;
  const way = side === 0 ? 1 : -1;
  bounce(ball, at.x, at.y, reach, FLIPPER_BOUNCE, -way * speed * (at.y - from.y), way * speed * (at.x - from.x));
}

function sellCake(state: State, y: number, events: GameEvent[]): void {
  const which = Math.min(CAKES.count - 1, Math.max(0, Math.floor((y - CAKES.top) / CAKES.each)));
  if (state.cakes[which]) {
    return;
  }
  state.cakes[which] = true;
  state.score += POINTS.cake;
  events.push({ type: 'cake', x: CAKES.x, y: CAKES.top + (which + 0.5) * CAKES.each, points: POINTS.cake });
  if (state.cakes.every(Boolean)) {
    finishGoal(state, 'cakes', events);
    if (!tombolaLit(state)) {
      state.cakes = state.cakes.map(() => false);
    }
  }
}

function hookDuck(state: State, events: GameEvent[]): void {
  state.ducks++;
  state.score += POINTS.duck;
  events.push({ type: 'duck', x: DUCKS.x / 2 + 6, y: DUCKS.line, points: POINTS.duck });
  if (state.ducks >= needed(state.round, 'ducks')) {
    finishGoal(state, 'ducks', events);
  }
}

function finishGoal(state: State, goal: Goal, events: GameEvent[]): void {
  if (state.done[goal]) {
    return;
  }
  state.done[goal] = true;
  state.score += POINTS[goal];
  events.push({ type: 'goal', goal, points: POINTS[goal] });
}

function enterTombola(state: State, random: Random, events: GameEvent[]): void {
  const { ball } = state;
  ball.x = TOMBOLA.x;
  ball.y = TOMBOLA.y;
  ball.vx = 0;
  ball.vy = 0;
  state.held = HOLD_SECONDS;
  if (tombolaLit(state)) {
    finishRound(state, events);
    return;
  }
  const prize = drawTicket(state, random());
  let points: number = POINTS.tombola;
  if (prize === 'big') {
    points *= 5;
  } else if (prize === 'save') {
    state.save = SAVE_SECONDS;
  } else if (prize === 'ball') {
    state.balls++;
  }
  state.score += points;
  events.push({ type: 'tombola', prize, points });
}

/** An extra ball is one ticket in twenty five. */
function drawTicket(state: State, roll: number): Prize {
  if (roll < 0.04 && state.balls < MAX_BALLS) {
    return 'ball';
  }
  if (roll < 0.25) {
    return 'big';
  }
  if (roll < 0.5) {
    return 'save';
  }
  return 'points';
}

function finishRound(state: State, events: GameEvent[]): void {
  const points = POINTS.round * (state.round + 1);
  state.score += points;
  state.round++;
  const extra = state.round % 2 === 0 && state.balls < MAX_BALLS;
  if (extra) {
    state.balls++;
  }
  state.coconuts = 0;
  state.ducks = 0;
  state.cakes = state.cakes.map(() => false);
  state.done = { coconuts: false, cakes: false, ducks: false };
  events.push({ type: 'round', points, extra });
}

function holdBall(state: State, random: Random): void {
  state.held -= STEP;
  if (state.held <= 0) {
    state.held = 0;
    state.tombolaRest = 1.5;
    // Out of the front, a little to one side or the other, so that it can't come out the same way for ever.
    const way = random() < 0.5 ? -1 : 1;
    state.ball.vx = way * (60 + random() * 150);
    state.ball.vy = 90 + random() * 60;
  }
}

function backToPlunger(state: State): void {
  state.ball = { ...PLUNGER, vx: 0, vy: 0 };
  state.onPlunger = true;
  state.inLane = true;
  state.charge = -1;
  state.resting = 0;
  state.save = SAVE_SECONDS;
}

function drain(state: State, events: GameEvent[]): void {
  if (state.save > 0) {
    events.push({ type: 'saved' });
    backToPlunger(state);
    // One rescue a ball.
    state.save = 0;
    return;
  }
  state.balls--;
  events.push({ type: 'drained' });
  if (state.balls <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  backToPlunger(state);
}

/** A ball cradled on a raised flipper is the player's business; any other that stops is given a push. */
function wakeBall(state: State, random: Random, events: GameEvent[]): void {
  const { ball } = state;
  const cradled = ball.y > 540 && state.flippers.some((flipper) => flipper.held);
  if (state.held > 0 || cradled || Math.hypot(ball.vx, ball.vy) > 14) {
    state.resting = 0;
    return;
  }
  state.resting += STEP;
  if (state.resting > REST_SECONDS) {
    state.resting = 0;
    ball.vx = (random() - 0.5) * 300;
    ball.vy = -160 - random() * 120;
    events.push({ type: 'nudge' });
  }
}

/** How much of the round is done, 0 to 1. */
export function progress(state: State): number {
  const share = (goal: Goal, count: number): number => {
    if (state.done[goal]) {
      return 1;
    }
    return count / needed(state.round, goal);
  };
  const sold = state.cakes.filter(Boolean).length;
  return (share('coconuts', state.coconuts) + share('ducks', state.ducks) + share('cakes', sold)) / 3;
}
