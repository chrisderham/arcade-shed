// The rules of Smashing Panes, with nothing about drawing, sound or touch, so they can be tested on their own.
// Distances are in world units: the yard is always 400 x 720 whatever the screen. Times are in seconds.

import { COLUMNS, LEVELS } from './levels';

export const WORLD = { width: 400, height: 720 } as const;
/** The ball bounces off this; the score sits above it. */
export const CEILING = 56;
export const BAT = { y: 628, height: 16, width: 78, wideWidth: 122 } as const;
export const BALL_RADIUS = 7;
export const PANE = { left: 0, top: 92, cellWidth: 40, cellHeight: 24, gap: 3 } as const;

/** One physics step. Even the fastest ball moves less than half a pane in it, so it can't pass through one. */
export const STEP = 1 / 120;

const START_SPEED = 330;
const SPEED_PER_LEVEL = 18;
const SPEED_PER_BAT_HIT = 4.5;
const MAX_SPEED = 590;
const SLOW_FACTOR = 0.68;
/** The steepest bounce off the end of the bat, measured from straight up. */
const MAX_BOUNCE = (62 * Math.PI) / 180;
/** The least share of the speed that is up or down, so a ball never just crosses from side to side. */
const MIN_VERTICAL = 0.24;
const MAX_COMBO = 8;
const START_BALLS = 3;
const MAX_BALLS = 5;
const DROP_CHANCE = 0.1;
/** However the luck falls, a prize drops after this many panes without one. */
const LONGEST_DROUGHT = 9;
const DROP_SPEED = 135;
/**
 * How much of each prize you get: seconds of a wide bat or slow ball, panes a fireball goes through, volleys from
 * the bowling machine. The strong ones are counted, not timed, so no run of luck can clear a level with one.
 */
export const POWER_FULL = { wide: 14, slow: 8, heavy: 5, gun: 4 } as const;
/** A full combo lets the ball go through this many panes. */
const ON_FIRE_PANES = 2;
const MAX_BALLS_IN_PLAY = 3;
const SHOT_SPEED = 640;
const SHOT_EVERY = 0.3;
/** The safety net, just below the bat. */
export const NET_Y = 690;
/** From the middle of a box of fireworks: reaches the eight cells round it. */
const BLAST = { across: PANE.cellWidth * 1.3, down: PANE.cellHeight * 1.3 } as const;
/** The wait between one box going off and the next one it sets off. */
const FUSE = 0.11;
/** With this many panes left a bowling machine always drops, so the last few aren't a chore. */
const FINALE = 5;
const BALLOON = { first: 9, every: 16, everyInFinale: 7, speed: 62, y: 372, radius: 17, points: 100 } as const;
/** After this long without smashing anything a ball is knocked off its line, in case it is trapped in a loop. */
const STUCK_SECONDS = 9;

export type Random = () => number;
export type PowerKind = 'wide' | 'multi' | 'slow' | 'life' | 'heavy' | 'gun' | 'net';
export type Phase = 'serve' | 'play' | 'cleared' | 'over';

export interface Pane {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly glass: string;
  hits: number;
  /** Seconds until a lit box of fireworks goes off. */
  fuse?: number;
}

/** A ball fired from the bat. */
export interface Shot {
  readonly x: number;
  y: number;
}

/** Floats across with a parcel: pop it for points and a prize. */
export interface Balloon {
  x: number;
  y: number;
  readonly vx: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds since this ball last did any damage. */
  idle: number;
}

export interface Drop {
  x: number;
  y: number;
  readonly kind: PowerKind;
}

export interface State {
  phase: Phase;
  level: number;
  score: number;
  /** Balls left, counting the one in play. */
  lives: number;
  /** Panes smashed since a ball last touched the bat. */
  combo: number;
  batX: number;
  speed: number;
  wideLeft: number;
  slowLeft: number;
  /** Panes that balls can still go straight through, shared between all of them. */
  heavyLeft: number;
  /** Volleys the bat has still to fire. */
  gunLeft: number;
  gunWait: number;
  /** Saves one ball, then it is gone. */
  net: boolean;
  /** Panes smashed since the last prize. */
  drought: number;
  balloon: Balloon | null;
  balloonWait: number;
  /** Breakable panes the level began with. */
  total: number;
  panes: Pane[];
  balls: Ball[];
  drops: Drop[];
  shots: Shot[];
}

export type GameEvent =
  | { readonly type: 'bat' | 'wall' | 'stone' | 'lost' | 'cleared' | 'over' | 'fire' | 'shot' | 'net' }
  | { readonly type: 'boom' | 'pop'; readonly x: number; readonly y: number }
  | { readonly type: 'crack' | 'smash'; readonly pane: Pane; readonly points: number; readonly combo: number }
  | { readonly type: 'power'; readonly kind: PowerKind };

export function newGame(): State {
  const state: State = {
    phase: 'serve',
    level: 0,
    score: 0,
    lives: START_BALLS,
    combo: 0,
    batX: WORLD.width / 2,
    speed: START_SPEED,
    wideLeft: 0,
    slowLeft: 0,
    heavyLeft: 0,
    gunLeft: 0,
    gunWait: 0,
    net: false,
    drought: 0,
    balloon: null,
    balloonWait: BALLOON.first,
    total: 0,
    panes: [],
    balls: [],
    drops: [],
    shots: [],
  };
  startLevel(state, 0);
  return state;
}

export function nextLevel(state: State): void {
  startLevel(state, state.level + 1);
}

/** Levels go round again after the last one, faster each time. */
export function levelName(level: number): string {
  return LEVELS[level % LEVELS.length].name;
}

function startLevel(state: State, level: number): void {
  state.level = level;
  state.panes = buildPanes(LEVELS[level % LEVELS.length].rows);
  state.total = panesLeft(state);
  readyToServe(state);
}

export function buildPanes(rows: readonly string[]): Pane[] {
  const panes: Pane[] = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < COLUMNS; c++) {
      const glass = row[c];
      if (glass === '.') {
        continue;
      }
      panes.push({
        x: PANE.left + c * PANE.cellWidth + PANE.gap / 2,
        y: PANE.top + r * PANE.cellHeight + PANE.gap / 2,
        width: PANE.cellWidth - PANE.gap,
        height: PANE.cellHeight - PANE.gap,
        glass,
        hits: glass === 'T' ? 2 : 1,
      });
    }
  });
  return panes;
}

function readyToServe(state: State): void {
  state.phase = 'serve';
  state.combo = 0;
  state.speed = Math.min(MAX_SPEED, START_SPEED + state.level * SPEED_PER_LEVEL);
  state.wideLeft = 0;
  state.slowLeft = 0;
  state.heavyLeft = 0;
  state.gunLeft = 0;
  state.drops = [];
  state.shots = [];
  state.balloon = null;
  state.balloonWait = BALLOON.first;
  state.balls = [{ x: state.batX, y: BAT.y - BALL_RADIUS, vx: 0, vy: 0, idle: 0 }];
  moveBat(state, state.batX);
}

export function batWidth(state: State): number {
  return state.wideLeft > 0 ? BAT.wideWidth : BAT.width;
}

export function moveBat(state: State, x: number): void {
  const half = batWidth(state) / 2;
  state.batX = clamp(x, half, WORLD.width - half);
  if (state.phase === 'serve') {
    state.balls[0].x = state.batX;
  }
}

export function serve(state: State, random: Random): void {
  if (state.phase !== 'serve') {
    return;
  }
  state.phase = 'play';
  const side = random() < 0.5 ? -1 : 1;
  aim(state.balls[0], side * (0.2 + random() * 0.25), currentSpeed(state));
}

function currentSpeed(state: State): number {
  return state.slowLeft > 0 ? state.speed * SLOW_FACTOR : state.speed;
}

/** Sends a ball upwards, `angle` radians to the right of straight up. */
function aim(ball: Ball, angle: number, speed: number): void {
  ball.vx = Math.sin(angle) * speed;
  ball.vy = -Math.cos(angle) * speed;
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'play') {
    return events;
  }
  state.wideLeft = Math.max(0, state.wideLeft - STEP);
  state.slowLeft = Math.max(0, state.slowLeft - STEP);

  for (const ball of state.balls) {
    moveBall(state, ball, random, events);
  }
  moveShots(state, random, events);
  moveBalloon(state, random, events);
  burnFuses(state, random, events);
  state.balls = state.balls.filter((ball) => ball.y - BALL_RADIUS < WORLD.height);
  moveDrops(state, events);

  if (!state.panes.some(isBreakable)) {
    state.phase = 'cleared';
    state.drops = [];
    state.shots = [];
    events.push({ type: 'cleared' });
  } else if (state.balls.length === 0) {
    loseBall(state, events);
  }
  return events;
}

/** How much of the level is done, 0 to 1. */
export function progress(state: State): number {
  return 1 - panesLeft(state) / state.total;
}

function panesLeft(state: State): number {
  return state.panes.filter(isBreakable).length;
}

export function isBreakable(pane: Pane): boolean {
  return pane.glass !== '#';
}

function loseBall(state: State, events: GameEvent[]): void {
  state.lives--;
  if (state.lives > 0) {
    events.push({ type: 'lost' });
    readyToServe(state);
  } else {
    state.phase = 'over';
    state.drops = [];
    events.push({ type: 'over' });
  }
}

function moveBall(state: State, ball: Ball, random: Random, events: GameEvent[]): void {
  ball.idle += STEP;
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;
  bounceOffWalls(ball, events);
  bounceOffBat(state, ball, events);
  bounceOffPane(state, ball, random, events);
  bounceOffNet(state, ball, events);
  keepSpeed(ball, currentSpeed(state));
}

function bounceOffWalls(ball: Ball, events: GameEvent[]): void {
  let hit = false;
  if (ball.x < BALL_RADIUS && ball.vx < 0) {
    ball.vx = -ball.vx;
    hit = true;
  } else if (ball.x > WORLD.width - BALL_RADIUS && ball.vx > 0) {
    ball.vx = -ball.vx;
    hit = true;
  }
  if (ball.y < CEILING + BALL_RADIUS && ball.vy < 0) {
    ball.vy = -ball.vy;
    hit = true;
  }
  ball.x = clamp(ball.x, BALL_RADIUS, WORLD.width - BALL_RADIUS);
  if (hit) {
    events.push({ type: 'wall' });
  }
}

/** Where the ball lands on the bat sets the way it goes: the middle sends it up, the ends send it wide. */
function bounceOffBat(state: State, ball: Ball, events: GameEvent[]): void {
  const half = batWidth(state) / 2;
  const reached = ball.y + BALL_RADIUS >= BAT.y && ball.y <= BAT.y + BAT.height;
  const offset = ball.x - state.batX;
  if (ball.vy <= 0 || !reached || Math.abs(offset) > half + BALL_RADIUS) {
    return;
  }
  state.speed = Math.min(MAX_SPEED, state.speed + SPEED_PER_BAT_HIT);
  state.combo = 0;
  aim(ball, clamp(offset / half, -1, 1) * MAX_BOUNCE, currentSpeed(state));
  ball.y = BAT.y - BALL_RADIUS;
  events.push({ type: 'bat' });
}

/** Bounces off the pane the ball is furthest into, if any. One at a time, so a seam between two acts as flat. */
function bounceOffPane(state: State, ball: Ball, random: Random, events: GameEvent[]): void {
  const hit = touching(state, ball.x, ball.y, BALL_RADIUS);
  if (!hit) {
    return;
  }
  const through = state.heavyLeft > 0 && isBreakable(hit) && hit.glass !== '*';
  if (!through) {
    turnBack(ball, hit);
  }
  if (isBreakable(hit)) {
    ball.idle = 0;
    if (through) {
      state.heavyLeft--;
      hit.hits = 1;
    }
    const comboBefore = state.combo;
    damage(state, hit, random, events);
    if (comboBefore < MAX_COMBO && state.combo === MAX_COMBO) {
      state.heavyLeft = Math.max(state.heavyLeft, ON_FIRE_PANES);
      events.push({ type: 'fire' });
    }
  } else {
    if (ball.idle > STUCK_SECONDS) {
      ball.idle = 0;
      rotate(ball, (random() - 0.5) * 1.2);
    }
    events.push({ type: 'stone' });
  }
}

/** The pane that a circle is furthest into. */
function touching(state: State, x: number, y: number, radius: number): Pane | null {
  let found: Pane | null = null;
  let nearest = radius * radius;
  for (const pane of state.panes) {
    const dx = x - clamp(x, pane.x, pane.x + pane.width);
    const dy = y - clamp(y, pane.y, pane.y + pane.height);
    const distance = dx * dx + dy * dy;
    if (distance < nearest) {
      nearest = distance;
      found = pane;
    }
  }
  return found;
}

function bounceOffNet(state: State, ball: Ball, events: GameEvent[]): void {
  if (state.net && ball.vy > 0 && ball.y + BALL_RADIUS >= NET_Y) {
    state.net = false;
    ball.vy = -ball.vy;
    events.push({ type: 'net' });
  }
}

/** The bat fires from both ends, by itself. */
function moveShots(state: State, random: Random, events: GameEvent[]): void {
  state.gunWait = Math.max(0, state.gunWait - STEP);
  if (state.gunLeft > 0 && state.gunWait === 0) {
    state.gunWait = SHOT_EVERY;
    state.gunLeft--;
    const reach = batWidth(state) / 2 - 8;
    state.shots.push({ x: state.batX - reach, y: BAT.y }, { x: state.batX + reach, y: BAT.y });
    events.push({ type: 'shot' });
  }
  state.shots = state.shots.filter((shot) => {
    shot.y -= SHOT_SPEED * STEP;
    if (popBalloon(state, shot.x, shot.y, 4, random, events)) {
      return false;
    }
    const hit = touching(state, shot.x, shot.y, 4);
    if (hit && isBreakable(hit)) {
      damage(state, hit, random, events);
    }
    return !hit && shot.y > CEILING;
  });
}

function moveBalloon(state: State, random: Random, events: GameEvent[]): void {
  if (!state.balloon) {
    state.balloonWait -= STEP;
    if (state.balloonWait <= 0) {
      const fromLeft = random() < 0.5;
      const x = fromLeft ? -30 : WORLD.width + 30;
      state.balloon = { x, y: BALLOON.y, vx: fromLeft ? BALLOON.speed : -BALLOON.speed };
      state.balloonWait = panesLeft(state) <= FINALE ? BALLOON.everyInFinale : BALLOON.every;
    }
    return;
  }
  const balloon = state.balloon;
  balloon.x += balloon.vx * STEP;
  balloon.y = BALLOON.y + Math.sin(balloon.x / 28) * 12;
  if (balloon.x < -40 || balloon.x > WORLD.width + 40) {
    state.balloon = null;
    return;
  }
  for (const ball of state.balls) {
    if (popBalloon(state, ball.x, ball.y, BALL_RADIUS, random, events)) {
      return;
    }
  }
}

function popBalloon(state: State, x: number, y: number, radius: number, random: Random, events: GameEvent[]): boolean {
  const balloon = state.balloon;
  if (!balloon || Math.hypot(x - balloon.x, y - balloon.y) > BALLOON.radius + radius) {
    return false;
  }
  state.balloon = null;
  state.score += BALLOON.points;
  dropPrize(state, balloon.x, balloon.y, random);
  events.push({ type: 'pop', x: balloon.x, y: balloon.y });
  return true;
}

function burnFuses(state: State, random: Random, events: GameEvent[]): void {
  for (const pane of [...state.panes]) {
    if (pane.fuse === undefined) {
      continue;
    }
    pane.fuse -= STEP;
    if (pane.fuse <= 0) {
      explode(state, pane, random, events);
    }
  }
}

/** Smashes the box and everything round it, stone and all. Other boxes are lit rather than smashed. */
function explode(state: State, box: Pane, random: Random, events: GameEvent[]): void {
  events.push({ type: 'boom', x: box.x + box.width / 2, y: box.y + box.height / 2 });
  smash(state, box, random, events);
  for (const pane of [...state.panes]) {
    if (Math.abs(pane.x - box.x) > BLAST.across || Math.abs(pane.y - box.y) > BLAST.down) {
      continue;
    }
    if (pane.glass === '*') {
      pane.fuse ??= FUSE;
    } else {
      smash(state, pane, random, events);
    }
  }
}

function turnBack(ball: Ball, pane: Pane): void {
  const centreX = pane.x + pane.width / 2;
  const centreY = pane.y + pane.height / 2;
  const sideX = ball.x < centreX ? -1 : 1;
  const sideY = ball.y < centreY ? -1 : 1;
  const depthX = pane.width / 2 + BALL_RADIUS - Math.abs(ball.x - centreX);
  const depthY = pane.height / 2 + BALL_RADIUS - Math.abs(ball.y - centreY);
  if (depthX < depthY) {
    ball.x += sideX * depthX;
    ball.vx = sideX * Math.abs(ball.vx);
  } else {
    ball.y += sideY * depthY;
    ball.vy = sideY * Math.abs(ball.vy);
  }
}

function damage(state: State, pane: Pane, random: Random, events: GameEvent[]): void {
  if (pane.glass === '*') {
    pane.fuse ??= 0;
    return;
  }
  pane.hits--;
  if (pane.hits > 0) {
    events.push({ type: 'crack', pane, points: 0, combo: state.combo });
    return;
  }
  smash(state, pane, random, events);
}

function smash(state: State, pane: Pane, random: Random, events: GameEvent[]): void {
  state.combo = Math.min(MAX_COMBO, state.combo + 1);
  const worth = pane.glass === 'T' ? 25 : 10;
  const points = worth * state.combo;
  state.score += points;
  state.panes = state.panes.filter((other) => other !== pane);
  events.push({ type: 'smash', pane, points, combo: state.combo });
  state.drought++;
  if (panesLeft(state) === FINALE) {
    state.drops.push({ x: pane.x + pane.width / 2, y: pane.y + pane.height / 2, kind: 'gun' });
    state.balloonWait = Math.min(state.balloonWait, BALLOON.everyInFinale);
  } else if (random() < DROP_CHANCE || state.drought >= LONGEST_DROUGHT) {
    dropPrize(state, pane.x + pane.width / 2, pane.y + pane.height / 2, random);
  }
}

function dropPrize(state: State, x: number, y: number, random: Random): void {
  state.drought = 0;
  let kind = pickPower(random());
  // Never two strong prizes at once: together they finish a level on their own.
  if (isStrong(kind) && (state.heavyLeft > 0 || state.gunLeft > 0 || state.drops.some((drop) => isStrong(drop.kind)))) {
    kind = 'wide';
  }
  state.drops.push({ x, y, kind });
}

function isStrong(kind: PowerKind): boolean {
  return kind === 'heavy' || kind === 'gun' || kind === 'multi';
}

/** How often each prize comes up, out of 100. */
const PRIZES: readonly (readonly [PowerKind, number])[] = [
  ['multi', 18],
  ['heavy', 17],
  ['gun', 17],
  ['wide', 20],
  ['net', 14],
  ['slow', 9],
  ['life', 5],
];

function pickPower(roll: number): PowerKind {
  let left = roll * 100;
  for (const [kind, share] of PRIZES) {
    left -= share;
    if (left < 0) {
      return kind;
    }
  }
  return 'life';
}

function moveDrops(state: State, events: GameEvent[]): void {
  const reach = batWidth(state) / 2 + 12;
  const falling: Drop[] = [];
  for (const drop of state.drops) {
    drop.y += DROP_SPEED * STEP;
    const caught = drop.y > BAT.y - 10 && drop.y < BAT.y + BAT.height + 10 && Math.abs(drop.x - state.batX) < reach;
    if (caught) {
      usePower(state, drop.kind);
      events.push({ type: 'power', kind: drop.kind });
    } else if (drop.y < WORLD.height + 20) {
      falling.push(drop);
    }
  }
  state.drops = falling;
}

export function usePower(state: State, kind: PowerKind): void {
  switch (kind) {
    case 'wide':
      state.wideLeft = POWER_FULL.wide;
      moveBat(state, state.batX);
      break;
    case 'slow':
      state.slowLeft = POWER_FULL.slow;
      break;
    case 'heavy':
      state.heavyLeft = POWER_FULL.heavy;
      break;
    case 'gun':
      state.gunLeft = POWER_FULL.gun;
      break;
    case 'net':
      state.net = true;
      break;
    case 'life':
      state.lives = Math.min(MAX_BALLS, state.lives + 1);
      break;
    case 'multi': {
      const first = state.balls[0];
      if (first) {
        for (const turn of [-0.35, 0.35]) {
          if (state.balls.length >= MAX_BALLS_IN_PLAY) {
            break;
          }
          const extra = { ...first, idle: 0 };
          rotate(extra, turn);
          state.balls.push(extra);
        }
      }
      break;
    }
  }
}

function rotate(ball: Ball, angle: number): void {
  const { vx, vy } = ball;
  ball.vx = vx * Math.cos(angle) - vy * Math.sin(angle);
  ball.vy = vx * Math.sin(angle) + vy * Math.cos(angle);
}

/** Holds the ball at the right speed, and never lets it travel too close to level. */
function keepSpeed(ball: Ball, speed: number): void {
  const length = Math.hypot(ball.vx, ball.vy) || 1;
  let ux = ball.vx / length;
  let uy = ball.vy / length;
  if (Math.abs(uy) < MIN_VERTICAL) {
    uy = uy < 0 ? -MIN_VERTICAL : MIN_VERTICAL;
    const across = Math.sqrt(1 - MIN_VERTICAL * MIN_VERTICAL);
    ux = ux < 0 ? -across : across;
  }
  ball.vx = ux * speed;
  ball.vy = uy * speed;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}
