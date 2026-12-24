// The rules of Turnip for the Books, with nothing about drawing, sound or touch, so they can be tested on their own.
// Two farmers take turns to lob vegetables over a hill. The wind blows, and every bang leaves a hole.
// Distances are in world units: the view is always 400 x 720. Times are in seconds.

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
/** Nothing digs deeper than this; the tray of vegetables is below it. */
export const FLOOR = 632;
export const TRAY = { top: 648, height: 68, each: 100 } as const;

const GRAVITY = 260;
const SPEED = { least: 120, most: 470 } as const;
export const ANGLE = { least: 0.09, most: 1.75 } as const;
const REACH = 17;
const AT = [42, 358] as const;
const FULL = 100;
const MENDED = 50;
const BURROW = { far: 75, speed: 300 } as const;
const PEAS = 5;

export const VEGETABLES = ['turnip', 'carrot', 'peas', 'pumpkin'] as const;
export type Vegetable = (typeof VEGETABLES)[number];

/** How wide the hole is, how much a direct hit hurts, and how many of them each farmer has for a duel. */
const KINDS: Readonly<Record<Vegetable, { readonly blast: number; readonly hurt: number; readonly stock: number }>> = {
  turnip: { blast: 32, hurt: 34, stock: Infinity },
  carrot: { blast: 26, hurt: 34, stock: 2 },
  peas: { blast: 15, hurt: 12, stock: 1 },
  pumpkin: { blast: 54, hurt: 48, stock: 1 },
};

const POINTS = { hurt: 10, win: 500, left: 5 } as const;

export type Random = () => number;
export type Side = 0 | 1;
export type Phase = 'ready' | 'aim' | 'think' | 'flight' | 'settle' | 'cleared' | 'over';

export interface Farmer {
  readonly x: number;
  /** Where the feet are. */
  y: number;
  health: number;
  /** Radians up from level, towards the other farmer. */
  angle: number;
  /** 0 to 1. */
  power: number;
  picked: Vegetable;
  stock: Record<Vegetable, number>;
  shots: number;
}

export interface Lob {
  readonly kind: Vegetable;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** How far a carrot has dug, or -1 while it is in the air. */
  dug: number;
  /** Peas burst out of their pod at the top. */
  burst: boolean;
}

export interface State {
  phase: Phase;
  twoPlayers: boolean;
  /** Counts from 0. */
  round: number;
  score: number;
  turn: Side;
  farmers: [Farmer, Farmer];
  /** The height of the ground at every unit across, from 0 to 400. Bigger is lower down. */
  ground: number[];
  /** Sideways pull, in units a second each second. */
  wind: number;
  lobs: Lob[];
  wait: number;
  /** What the computer has decided on, while it takes aim. */
  plan: { angle: number; power: number } | null;
  /** Set when the duel is over. */
  winner: Side | null;
}

export type GameEvent =
  | { readonly type: 'lob'; readonly side: Side }
  | { readonly type: 'burst' | 'dig'; readonly x: number; readonly y: number }
  | { readonly type: 'bang'; readonly x: number; readonly y: number; readonly kind: Vegetable; readonly size: number }
  | { readonly type: 'hurt'; readonly side: Side; readonly amount: number }
  | { readonly type: 'gone' | 'over' }
  | { readonly type: 'turn'; readonly side: Side }
  | { readonly type: 'won'; readonly side: Side; readonly bonus: number };

function newFarmer(side: Side, health: number): Farmer {
  return {
    x: AT[side],
    y: 0,
    health,
    angle: 1,
    power: 0.6,
    picked: 'turnip',
    stock: { turnip: Infinity, carrot: KINDS.carrot.stock, peas: KINDS.peas.stock, pumpkin: KINDS.pumpkin.stock },
    shots: 0,
  };
}

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    twoPlayers: false,
    round: 0,
    score: 0,
    turn: 0,
    farmers: [newFarmer(0, FULL), newFarmer(1, FULL)],
    ground: [],
    wind: 0,
    lobs: [],
    wait: 0,
    plan: null,
    winner: null,
  };
  prepareDuel(state, random);
  return state;
}

/** The next round against the computer, or another duel for two players. */
export function nextDuel(state: State, random: Random): void {
  let health = FULL;
  if (!state.twoPlayers) {
    health = Math.min(FULL, state.farmers[0].health + MENDED);
  }
  state.round++;
  state.farmers = [newFarmer(0, health), newFarmer(1, FULL)];
  state.phase = 'aim';
  // Two players take it in turns to go first.
  state.turn = 0;
  if (state.twoPlayers && state.round % 2 === 1) {
    state.turn = 1;
  }
  prepareDuel(state, random);
}

function prepareDuel(state: State, random: Random): void {
  state.lobs = [];
  state.plan = null;
  state.winner = null;
  state.ground = makeHill(random);
  state.wind = (random() * 2 - 1) * mostWind(state);
  settleFarmers(state);
}

function mostWind(state: State): number {
  if (state.twoPlayers) {
    return 35;
  }
  return Math.min(55, 14 + state.round * 7);
}

function makeHill(random: Random): number[] {
  const left = 545 + random() * 40;
  const right = 545 + random() * 40;
  const top = 365 + random() * 95;
  const peak = 182 + random() * 36;
  const wobble = 5 + random() * 9;
  const shift = random() * 6;
  return Array.from({ length: WORLD.width + 1 }, (_, x) => {
    let from = left;
    let share = Math.min(1, Math.max(0, (x - 78) / (peak - 78)));
    if (x > peak) {
      from = right;
      share = Math.min(1, Math.max(0, (322 - x) / (322 - peak)));
    }
    const smooth = share * share * (3 - 2 * share);
    return from + (top - from) * smooth + Math.sin(x * 0.07 + shift) * wobble * Math.min(1, smooth * 4);
  });
}

export function groundAt(state: State, x: number): number {
  return state.ground[Math.min(WORLD.width, Math.max(0, Math.round(x)))];
}

function settleFarmers(state: State): void {
  for (const farmer of state.farmers) {
    farmer.y = (groundAt(state, farmer.x - 8) + groundAt(state, farmer.x) + groundAt(state, farmer.x + 8)) / 3;
  }
}

export function start(state: State, twoPlayers: boolean): void {
  if (state.phase === 'ready') {
    state.twoPlayers = twoPlayers;
    state.phase = 'aim';
  }
}

export function pick(state: State, vegetable: Vegetable): boolean {
  const farmer = state.farmers[state.turn];
  if (state.phase !== 'aim' || farmer.stock[vegetable] <= 0) {
    return false;
  }
  farmer.picked = vegetable;
  return true;
}

export function aim(state: State, angle: number, power: number): void {
  if (state.phase === 'aim') {
    const farmer = state.farmers[state.turn];
    farmer.angle = Math.min(ANGLE.most, Math.max(ANGLE.least, angle));
    farmer.power = Math.min(1, Math.max(0, power));
  }
}

export function fire(state: State): GameEvent[] {
  if (state.phase !== 'aim') {
    return [];
  }
  return lob(state);
}

function lob(state: State): GameEvent[] {
  const farmer = state.farmers[state.turn];
  const kind = farmer.picked;
  farmer.stock[kind]--;
  farmer.shots++;
  state.lobs = [newLob(farmer, state.turn, kind, farmer.angle, farmer.power)];
  state.phase = 'flight';
  if (farmer.stock[kind] <= 0) {
    farmer.picked = 'turnip';
  }
  return [{ type: 'lob', side: state.turn }];
}

function newLob(farmer: Farmer, side: Side, kind: Vegetable, angle: number, power: number): Lob {
  const way = side === 0 ? 1 : -1;
  const speed = SPEED.least + (SPEED.most - SPEED.least) * power;
  return {
    kind,
    x: farmer.x,
    y: farmer.y - 30,
    vx: way * Math.cos(angle) * speed,
    vy: -Math.sin(angle) * speed,
    age: 0,
    dug: -1,
    burst: false,
  };
}

/** The first part of the path, for the dotted line. */
export function hintPath(state: State, dots: number): { x: number; y: number }[] {
  const farmer = state.farmers[state.turn];
  const { x, y, vx, vy } = newLob(farmer, state.turn, 'turnip', farmer.angle, farmer.power);
  return Array.from({ length: dots }, (_, i) => {
    const t = (i + 1) * 0.055;
    return { x: x + vx * t + (state.wind * t * t) / 2, y: y + vy * t + (GRAVITY * t * t) / 2 };
  });
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'think') {
    think(state, random, events);
  } else if (state.phase === 'flight') {
    for (const each of state.lobs) {
      moveLob(state, each, events);
    }
    state.lobs = state.lobs.flatMap((each) => {
      if (each.kind === 'peas' && !each.burst && each.vy >= 0) {
        events.push({ type: 'burst', x: each.x, y: each.y });
        return openPod(each);
      }
      return [each];
    });
    state.lobs = state.lobs.filter((each) => each.age >= 0);
    if (state.lobs.length === 0) {
      state.phase = 'settle';
      state.wait = 0.9;
    }
  } else if (state.phase === 'settle') {
    state.wait -= STEP;
    if (state.wait <= 0) {
      endTurn(state, random, events);
    }
  }
  return events;
}

function openPod(pod: Lob): Lob[] {
  return Array.from({ length: PEAS }, (_, i) => ({ ...pod, vx: pod.vx + (i - (PEAS - 1) / 2) * 13, burst: true }));
}

/** A lob that has finished has an age below nought. */
function moveLob(state: State, each: Lob, events: GameEvent[]): void {
  each.age += STEP;
  if (each.dug >= 0) {
    const speed = Math.hypot(each.vx, each.vy) || 1;
    each.x += (each.vx / speed) * BURROW.speed * STEP;
    each.y += (each.vy / speed) * BURROW.speed * STEP;
    each.dug += BURROW.speed * STEP;
    const out = each.y < groundAt(state, each.x) - 2;
    if (out || each.dug > BURROW.far || each.y > FLOOR || hitFarmer(state, each)) {
      bang(state, each, events);
    }
    return;
  }
  each.vx += state.wind * STEP;
  each.vy += GRAVITY * STEP;
  each.x += each.vx * STEP;
  each.y += each.vy * STEP;
  if (hitFarmer(state, each)) {
    bang(state, each, events);
    return;
  }
  const outside = each.x < 0 || each.x > WORLD.width;
  if (outside) {
    if (each.y > groundAt(state, each.x) || Math.abs(each.x - WORLD.width / 2) > 420) {
      each.age = -1;
      events.push({ type: 'gone' });
    }
    return;
  }
  if (each.y >= groundAt(state, each.x)) {
    if (each.kind === 'carrot') {
      each.dug = 0;
      events.push({ type: 'dig', x: each.x, y: each.y });
    } else {
      bang(state, each, events);
    }
  }
}

/** Your own vegetable can't hit you until it has had time to leave. */
function hitFarmer(state: State, each: Lob): boolean {
  return state.farmers.some((farmer, side) => {
    const leaving = side === state.turn && each.age < 0.4;
    return !leaving && Math.hypot(each.x - farmer.x, each.y - (farmer.y - 13)) < REACH;
  });
}

function bang(state: State, each: Lob, events: GameEvent[]): void {
  const { blast, hurt } = KINDS[each.kind];
  each.age = -1;
  events.push({ type: 'bang', x: each.x, y: each.y, kind: each.kind, size: blast });
  state.farmers.forEach((farmer, i) => {
    const side = i as Side;
    const gap = Math.max(0, Math.hypot(each.x - farmer.x, each.y - (farmer.y - 13)) - REACH);
    const amount = Math.min(farmer.health, Math.round(hurt * Math.max(0, 1 - gap / blast)));
    if (amount > 0) {
      farmer.health -= amount;
      events.push({ type: 'hurt', side, amount });
      if (side === 1 && !state.twoPlayers && state.turn === 0) {
        state.score += amount * POINTS.hurt;
      }
    }
  });
  dig(state, each.x, each.y, blast);
  settleFarmers(state);
}

/** Takes a round bite out of the hill. What was above it drops into the hole. */
function dig(state: State, x: number, y: number, size: number): void {
  for (let at = Math.max(0, Math.ceil(x - size)); at <= Math.min(WORLD.width, x + size); at++) {
    const half = Math.sqrt(size * size - (at - x) ** 2);
    const top = y - half;
    const bottom = y + half;
    const now = state.ground[at];
    if (now < top) {
      state.ground[at] = Math.min(FLOOR, now + half * 2);
    } else if (now < bottom) {
      state.ground[at] = Math.min(FLOOR, bottom);
    }
  }
}

function endTurn(state: State, random: Random, events: GameEvent[]): void {
  const [left, right] = state.farmers;
  if (left.health <= 0 || right.health <= 0) {
    // If both go at once, whoever threw it has lost.
    let winner: Side = left.health <= 0 ? 1 : 0;
    if (left.health <= 0 && right.health <= 0) {
      winner = state.turn === 0 ? 1 : 0;
    }
    state.winner = winner;
    if (!state.twoPlayers && winner === 1) {
      state.phase = 'over';
      events.push({ type: 'over' });
      return;
    }
    let bonus = 0;
    if (!state.twoPlayers) {
      bonus = POINTS.win * (state.round + 1) + left.health * POINTS.left;
    }
    state.score += bonus;
    state.phase = 'cleared';
    events.push({ type: 'won', side: winner, bonus });
    return;
  }
  state.turn = state.turn === 0 ? 1 : 0;
  // It shifts a little, so the last shot is a good guide but not the whole answer.
  const most = mostWind(state);
  state.wind = Math.min(most, Math.max(-most, state.wind + (random() - 0.5) * most * 0.5));
  if (state.turn === 1 && !state.twoPlayers) {
    state.phase = 'think';
    state.wait = 1.3;
    state.plan = null;
  } else {
    state.phase = 'aim';
  }
  events.push({ type: 'turn', side: state.turn });
}

/** The computer makes up its mind, then swings the catapult round for all to see. */
function think(state: State, random: Random, events: GameEvent[]): void {
  const farmer = state.farmers[1];
  if (!state.plan) {
    state.plan = decide(state, random);
  }
  farmer.angle += (state.plan.angle - farmer.angle) * STEP * 6;
  farmer.power += (state.plan.power - farmer.power) * STEP * 6;
  state.wait -= STEP;
  if (state.wait <= 0) {
    farmer.angle = state.plan.angle;
    farmer.power = state.plan.power;
    state.plan = null;
    events.push(...lob(state));
  }
}

function decide(state: State, random: Random): { angle: number; power: number } {
  const farmer = state.farmers[1];
  const special = VEGETABLES[1 + Math.floor(random() * 3)];
  // Only a turnip in the first round, and more of the others as it goes on.
  if (farmer.stock[special] > 0 && random() < Math.min(0.5, state.round * 0.12)) {
    farmer.picked = special;
  }
  const best = bestShot(state, 1);
  // It gets its eye in as a duel goes on, and starts better every round.
  const out = (0.27 * 0.84 ** state.round + 0.02) * 0.86 ** farmer.shots;
  return {
    angle: Math.min(ANGLE.most, Math.max(ANGLE.least, best.angle + spread(random) * out)),
    power: Math.min(1, Math.max(0, best.power + spread(random) * out * 0.9)),
  };
}

/** Mostly near nought, and never beyond 1.5 either way. */
function spread(random: Random): number {
  return random() + random() + random() - 1.5;
}

/** Tries a spread of shots and gives the one that comes closest. */
export function bestShot(state: State, side: Side): { angle: number; power: number; miss: number } {
  let best = { angle: 1, power: 0.6, miss: Infinity };
  for (let angle = 0.65; angle <= 1.45; angle += 0.08) {
    for (let power = 0.2; power <= 1; power += 0.02) {
      const miss = missBy(state, side, angle, power);
      if (miss < best.miss) {
        best = { angle, power, miss };
      }
    }
  }
  return best;
}

/** How far from the other farmer a turnip would land. */
export function missBy(state: State, side: Side, angle: number, power: number): number {
  const target = state.farmers[1 - side];
  const each = newLob(state.farmers[side], side, 'turnip', angle, power);
  const seconds = 1 / 60;
  let gap = Infinity;
  for (let t = 0; t < 6; t += seconds) {
    each.vx += state.wind * seconds;
    each.vy += GRAVITY * seconds;
    each.x += each.vx * seconds;
    each.y += each.vy * seconds;
    gap = Math.hypot(each.x - target.x, each.y - (target.y - 13));
    if (gap < REACH || each.y > groundAt(state, each.x)) {
      break;
    }
  }
  return gap;
}
