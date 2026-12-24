// The rules of Up the Beanstalk, with nothing about drawing, sound or touch, so they can be tested on their own.
// A hen bounces from leaf to leaf up a beanstalk that never ends. You only steer; the bouncing looks after itself.
// Distances are in world units: the picture is always 400 x 720. Times are in seconds.
// Heights go up from the ground, so a bigger `h` is higher. `view` is the height at the bottom of the picture.

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;

const GRAVITY = 1050;
const BOUNCE = 620;
const BUD_BOUNCE = 930;
const CROW_BOUNCE = 700;
/** How fast she can go sideways, however quickly a finger moves. */
const SIDE_SPEED = 600;
export const HEN_HALF = 13;
/** She keeps below this much of the picture; when she goes higher, the picture goes up with her. */
const LEAD = 370;
/** Nothing below this can be landed on: it is under the bottom of the picture. */
const FLOOR = 8;

/** The least and most distance up to the next good leaf, at the bottom and by the time it is hardest. */
const GAP = { least: 58, most: 88, leastLate: 88, mostLate: 138 } as const;
const LEAF_WIDTH = { early: 74, late: 45 } as const;
/** Height at which it stops getting harder. */
const HARDEST = 14000;
/** The next good leaf is never further to the side than this, which the slowest way of steering can manage. */
export const FURTHEST_ACROSS = 170;
export const WILT_SECONDS = 0.35;
/** A wilted leaf grows back after this long, so that falling back below one never leaves her stuck. */
const REGROW_SECONDS = 2.2;

const START_LIVES = 3;
const LOST_SECONDS = 1;
const SAFE_SECONDS = 2.5;

const POINTS = { corn: 50, crow: 100 } as const;
/** Ten world units to a foot. */
export const FOOT = 10;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'lost' | 'over';
/** A wilting leaf takes one bounce, a drifting one slides, and a dead one gives way at once. */
export type LeafKind = 'leaf' | 'wilt' | 'drift' | 'dead';

export interface Leaf {
  readonly kind: LeafKind;
  /** The middle. A drifting leaf swings either side of `home`. */
  x: number;
  readonly home: number;
  readonly swing: number;
  readonly pace: number;
  readonly h: number;
  readonly width: number;
  /** Where a springy bud grows, measured from the middle, or null. */
  readonly bud: number | null;
  /** Counts down once it has been landed on and is falling away; below 0 it has gone, and a wilted one is growing back. */
  going: number | null;
  /** Part of the way up that can always be climbed. */
  readonly path: boolean;
}

export interface Crow {
  x: number;
  readonly h: number;
  vx: number;
}

export interface Corn {
  readonly x: number;
  readonly h: number;
}

export interface State {
  phase: Phase;
  score: number;
  lives: number;
  clock: number;
  x: number;
  h: number;
  vh: number;
  /** Where she is being steered to. */
  goal: number;
  /** -1 or 1: the way she faces. */
  side: -1 | 1;
  best: number;
  view: number;
  safe: number;
  lostLeft: number;
  leaves: Leaf[];
  crows: Crow[];
  corn: Corn[];
  /** The top of what has been grown so far. */
  grown: { x: number; h: number };
  lastKind: LeafKind;
}

export type GameEvent =
  | { readonly type: 'bounce' | 'bud' | 'snap' | 'wilt'; readonly x: number; readonly h: number }
  | { readonly type: 'corn' | 'crow'; readonly x: number; readonly h: number; readonly points: number }
  | { readonly type: 'lost'; readonly why: 'crow' | 'fall'; readonly x: number; readonly h: number }
  | { readonly type: 'mark'; readonly feet: number }
  | { readonly type: 'back' | 'over' };

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    score: 0,
    lives: START_LIVES,
    clock: 0,
    x: WORLD.width / 2,
    h: 130,
    vh: 0,
    goal: WORLD.width / 2,
    side: 1,
    best: 130,
    view: 0,
    safe: 0,
    lostLeft: 0,
    leaves: [{ kind: 'leaf', x: 200, home: 200, swing: 0, pace: 0, h: 130, width: 130, bud: null, going: null, path: true }],
    crows: [],
    corn: [],
    grown: { x: 200, h: 130 },
    lastKind: 'leaf',
  };
  grow(state, random);
  return state;
}

/** 0 at the ground to 1 at its hardest. */
export function hardness(h: number): number {
  return Math.min(1, Math.max(0, h / HARDEST));
}

function between(low: number, high: number, at: number): number {
  return low + (high - low) * at;
}

/** Grows leaves to well above the top of the picture. */
function grow(state: State, random: Random): void {
  while (state.grown.h < state.view + WORLD.height + 200) {
    const hard = hardness(state.grown.h);
    const gap = between(between(GAP.least, GAP.leastLate, hard), between(GAP.most, GAP.mostLate, hard), random());
    const h = state.grown.h + gap;
    const width = between(LEAF_WIDTH.early, LEAF_WIDTH.late, hard) * (0.92 + random() * 0.16);
    const kind = pickKind(state.lastKind, hard, random());
    let swing = 0;
    if (kind === 'drift') {
      swing = 30 + random() * 30;
    }
    const edge = width / 2 + swing + 6;
    // Anywhere in the picture that she can get to, so that the way up doesn't cling to one side.
    const reach = FURTHEST_ACROSS - swing;
    const x = between(Math.max(edge, state.grown.x - reach), Math.min(WORLD.width - edge, state.grown.x + reach), random());
    let bud: number | null = null;
    if (kind === 'leaf' && random() < 0.07) {
      bud = (random() - 0.5) * (width - 34);
    }
    state.leaves.push(makeLeaf(kind, x, swing, h, width, bud, true, random));
    addSideshow(state, x, h, gap, hard, random);
    state.grown = { x, h };
    state.lastKind = kind;
  }
}

function makeLeaf(kind: LeafKind, x: number, swing: number, h: number, width: number, bud: number | null, path: boolean, random: Random): Leaf {
  return { kind, x, home: x, swing, pace: 0.9 + random() * 0.7, h, width, bud, going: null, path };
}

function pickKind(last: LeafKind, hard: number, roll: number): LeafKind {
  // Never two awkward ones running.
  if (last !== 'leaf') {
    return 'leaf';
  }
  const wilt = between(0.05, 0.4, hard);
  const drift = between(0.08, 0.4, hard);
  if (roll < wilt) {
    return 'wilt';
  }
  if (roll < wilt + drift) {
    return 'drift';
  }
  return 'leaf';
}

/** Extra leaves, dead ones that fool you, corn and crows, all beside the way up. */
function addSideshow(state: State, x: number, h: number, gap: number, hard: number, random: Random): void {
  const from = x < WORLD.width / 2 ? 250 : 40;
  const far = from + random() * 110;
  const roll = random();
  if (roll < between(0.4, 0.1, hard)) {
    state.leaves.push(makeLeaf('leaf', far, 0, h - gap * 0.4, 58, null, false, random));
  } else if (h > 900 && roll > between(0.92, 0.72, hard)) {
    state.leaves.push(makeLeaf('dead', far, 0, h - gap * 0.4, 56, null, false, random));
  }
  if (random() < 0.16) {
    state.corn.push({ x: Math.min(370, Math.max(30, x + (random() - 0.5) * 200)), h: h + 60 });
  }
  const near = state.crows.some((crow) => h - crow.h < 520);
  if (h > 1600 && !near && random() < between(0.06, 0.17, hard)) {
    state.crows.push({ x: far, h: h + gap * 0.5, vx: (random() < 0.5 ? -1 : 1) * between(35, 75, hard) });
  }
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
    state.vh = BOUNCE;
  }
}

export function steerTo(state: State, x: number): void {
  if (state.phase === 'play') {
    state.goal = Math.min(WORLD.width - HEN_HALF, Math.max(HEN_HALF, x));
  }
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'ready' || state.phase === 'over') {
    return events;
  }
  state.clock += STEP;
  moveOthers(state);
  if (state.phase === 'lost') {
    state.lostLeft -= STEP;
    if (state.lostLeft <= 0) {
      afterLoss(state, events);
    }
    return events;
  }
  state.safe = Math.max(0, state.safe - STEP);
  const before = state.h;
  const across = Math.min(SIDE_SPEED * STEP, Math.max(-SIDE_SPEED * STEP, state.goal - state.x));
  if (Math.abs(across) > 0.4) {
    state.side = across < 0 ? -1 : 1;
  }
  state.x += across;
  state.vh -= GRAVITY * STEP;
  state.h += state.vh * STEP;

  meetCrows(state, before, events);
  if (state.phase !== 'play') {
    return events;
  }
  if (state.vh < 0) {
    landOnLeaf(state, before, events);
  }
  pickCorn(state, events);
  climb(state, events);
  grow(state, random);
  tidy(state);
  if (state.h < state.view - 20) {
    lose(state, 'fall', events);
  }
  return events;
}

function moveOthers(state: State): void {
  for (const leaf of state.leaves) {
    if (leaf.kind === 'drift') {
      leaf.x = leaf.home + Math.sin(state.clock * leaf.pace + leaf.h) * leaf.swing;
    }
    if (leaf.going !== null) {
      leaf.going -= STEP;
      if (leaf.going < -REGROW_SECONDS) {
        leaf.going = null;
      }
    }
  }
  state.leaves = state.leaves.filter((leaf) => leaf.kind !== 'dead' || leaf.going === null || leaf.going > 0);
  for (const crow of state.crows) {
    crow.x += crow.vx * STEP;
    if ((crow.x < 20 && crow.vx < 0) || (crow.x > WORLD.width - 20 && crow.vx > 0)) {
      crow.vx = -crow.vx;
    }
  }
}

function landOnLeaf(state: State, before: number, events: GameEvent[]): void {
  const under = state.leaves.filter((leaf) => {
    const crossed = before >= leaf.h && state.h < leaf.h && leaf.h > state.view + FLOOR;
    return crossed && leaf.going === null && Math.abs(leaf.x - state.x) < leaf.width / 2 + HEN_HALF * 0.6;
  });
  const leaf = under.find(({ kind }) => kind !== 'dead') ?? under[0];
  if (!leaf) {
    return;
  }
  const at = { x: leaf.x, h: leaf.h } as const;
  if (leaf.kind === 'dead') {
    leaf.going = WILT_SECONDS;
    events.push({ type: 'snap', ...at });
    return;
  }
  state.h = leaf.h;
  if (leaf.bud !== null && Math.abs(leaf.x + leaf.bud - state.x) < 22) {
    state.vh = BUD_BOUNCE;
    events.push({ type: 'bud', ...at });
  } else {
    state.vh = BOUNCE;
    events.push({ type: 'bounce', ...at });
  }
  if (leaf.kind === 'wilt') {
    leaf.going = WILT_SECONDS;
    events.push({ type: 'wilt', ...at });
  }
}

function meetCrows(state: State, before: number, events: GameEvent[]): void {
  const crow = state.crows.find((each) => Math.abs(each.x - state.x) < 25 && state.h < each.h + 12 && state.h + 26 > each.h - 6);
  if (!crow) {
    return;
  }
  // From above she bounces off its back. From anywhere else it knocks her off.
  if (state.vh < 0 && before >= crow.h - 2) {
    state.crows = state.crows.filter((each) => each !== crow);
    state.vh = CROW_BOUNCE;
    state.score += POINTS.crow;
    events.push({ type: 'crow', x: crow.x, h: crow.h, points: POINTS.crow });
  } else if (state.safe <= 0) {
    lose(state, 'crow', events);
  }
}

function pickCorn(state: State, events: GameEvent[]): void {
  state.corn = state.corn.filter((corn) => {
    if (Math.abs(corn.x - state.x) < 24 && Math.abs(corn.h - state.h - 14) < 26) {
      state.score += POINTS.corn;
      events.push({ type: 'corn', x: corn.x, h: corn.h, points: POINTS.corn });
      return false;
    }
    return true;
  });
}

function climb(state: State, events: GameEvent[]): void {
  if (state.h > state.best) {
    const feet = Math.floor(state.best / FOOT);
    const now = Math.floor(state.h / FOOT);
    state.score += now - feet;
    if (Math.floor(now / 250) > Math.floor(feet / 250)) {
      events.push({ type: 'mark', feet: Math.floor(now / 250) * 250 });
    }
    state.best = state.h;
  }
  state.view = Math.max(state.view, state.h - LEAD);
}

function tidy(state: State): void {
  const low = state.view - 60;
  if (state.leaves[0] && state.leaves[0].h < low) {
    state.leaves = state.leaves.filter(({ h }) => h >= low);
  }
  state.crows = state.crows.filter(({ h }) => h >= low);
  state.corn = state.corn.filter(({ h }) => h >= low);
}

function lose(state: State, why: 'crow' | 'fall', events: GameEvent[]): void {
  state.phase = 'lost';
  state.lives--;
  state.lostLeft = LOST_SECONDS;
  events.push({ type: 'lost', why, x: state.x, h: Math.max(state.h, state.view + 20) });
}

function afterLoss(state: State, events: GameEvent[]): void {
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  // She starts again from a sound new leaf low in the picture, which leads on to the ones above.
  const h = state.view + 110;
  const next = state.leaves.filter((leaf) => leaf.path && leaf.h > h + 20).sort((a, b) => a.h - b.h)[0];
  const x = Math.min(330, Math.max(70, next?.home ?? WORLD.width / 2));
  state.leaves = state.leaves.filter((leaf) => Math.abs(leaf.h - h) > 20 || Math.abs(leaf.x - x) > 90);
  state.leaves.unshift({ kind: 'leaf', x, home: x, swing: 0, pace: 0, h, width: 110, bud: null, going: null, path: true });
  state.crows = state.crows.filter((crow) => crow.h > state.view + 420);
  state.x = x;
  state.goal = x;
  state.h = h;
  state.vh = BOUNCE;
  state.safe = SAFE_SECONDS;
  state.phase = 'play';
  events.push({ type: 'back' });
}

/** How high she has been, in feet. */
export function feet(state: State): number {
  return Math.floor((state.best - 130) / FOOT);
}

/** How high an ordinary bounce takes her, and how long she is in the air before coming down onto a leaf this much higher. */
export const BOUNCE_HEIGHT = (BOUNCE * BOUNCE) / (2 * GRAVITY);

export function airTime(up: number): number {
  return (BOUNCE + Math.sqrt(Math.max(0, BOUNCE * BOUNCE - 2 * GRAVITY * up))) / GRAVITY;
}
