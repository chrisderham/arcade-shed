// The rules of Shoo!, with nothing about drawing, sound or touch, so they can be tested on their own.
// Birds dive on six prize vegetables. A tap sends up a rocket, and its burst frightens off every bird it touches.
// Distances are in world units: the garden is always 400 x 720. Times are in seconds.

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
export const GROUND_Y = 652;
/** Rockets can't be aimed lower than this: it would frighten the vegetables. */
export const LOWEST_AIM = 585;
const HIGHEST_AIM = 76;
const SKY_TOP = 56;

export const BOTTLES_X = [28, 200, 372] as const;
export const VEG_X = [72, 114, 156, 244, 286, 328] as const;
export const ROCKETS = 10;
const ROCKET_SPEED = 640;

const BURST = { radius: 34, bigRadius: 56, grow: 0.22, hold: 0.45, fade: 0.28 } as const;
export const BURST_SECONDS = BURST.grow + BURST.hold + BURST.fade;
const BIRD_RADIUS = 6;

const POINTS: Readonly<Record<BirdKind, number>> = { rook: 25, flock: 25, gull: 50, magpie: 100, thief: 50 };
const BIG_ROCKETS = 4;
const RELOAD = 4;
const VEG_BONUS = 100;
const ROCKET_BONUS = 10;
/** Each wave brings more birds, closer together and faster, up to these limits. */
const MOST_BIRDS = 40;
const MORE_BIRDS = 2;
const SHORTEST_GAP = 1;
const FASTEST = 170;
const FASTER = 9;
/** A vegetable grows back after every third wave. */
const REGROW_EVERY = 3;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'cleared' | 'over';
/** A flock splits in three, a gull is fast, a magpie crosses and drops rooks, and a thief carries a stolen rocket. */
export type BirdKind = 'rook' | 'flock' | 'gull' | 'magpie' | 'thief';
export type Prize = 'big' | 'reload' | 'scarecrow';

export interface Bird {
  readonly kind: BirdKind;
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  /** Where it set out from, for its trail. */
  readonly fromX: number;
  readonly fromY: number;
  /** A number into the spots: 0 to 5 are vegetables, 6 to 8 are bottles. -1 for a magpie. */
  readonly target: number;
  /** The height where a flock splits, or the x where a magpie drops its next rook. */
  next: number;
}

export interface Rocket {
  x: number;
  y: number;
  readonly toX: number;
  readonly toY: number;
  readonly vx: number;
  readonly vy: number;
  readonly big: boolean;
  readonly colour: number;
}

export interface Burst {
  readonly x: number;
  readonly y: number;
  readonly big: boolean;
  readonly colour: number;
  age: number;
  /** Birds frightened by this burst and any that led to it. */
  caught: number;
}

export interface Parcel {
  x: number;
  y: number;
  readonly vx: number;
}

export interface Arrival {
  readonly at: number;
  readonly kind: BirdKind;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  wave: number;
  score: number;
  veg: boolean[];
  /** Rockets left in each crate of bottles. */
  rockets: number[];
  /** False when a bird has knocked the crate over, until the next wave. */
  bottles: boolean[];
  /** The next few rockets make bigger bursts. */
  big: number;
  /** A scarecrow sees off the next bird that lands. */
  scarecrow: boolean;
  clock: number;
  arrivals: Arrival[];
  waveBirds: number;
  parcelAt: number;
  parcel: Parcel | null;
  birds: Bird[];
  flying: Rocket[];
  bursts: Burst[];
  fired: number;
}

export type GameEvent =
  | { readonly type: 'arrive' | 'split' | 'over' }
  | { readonly type: 'burst'; readonly x: number; readonly y: number; readonly big: boolean; readonly colour: number }
  | { readonly type: 'scare'; readonly bird: Bird; readonly points: number; readonly count: number }
  | { readonly type: 'eaten' | 'knocked' | 'saved'; readonly x: number }
  | { readonly type: 'prize'; readonly prize: Prize; readonly x: number; readonly y: number }
  | { readonly type: 'cleared'; readonly veg: number; readonly rockets: number; readonly bonus: number; readonly regrown: boolean };

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    wave: 0,
    score: 0,
    veg: VEG_X.map(() => true),
    rockets: [],
    bottles: [],
    big: 0,
    scarecrow: false,
    clock: 0,
    arrivals: [],
    waveBirds: 0,
    parcelAt: Infinity,
    parcel: null,
    birds: [],
    flying: [],
    bursts: [],
    fired: 0,
  };
  prepareWave(state, 0, random);
  return state;
}

export function nextWave(state: State, random: Random): void {
  prepareWave(state, state.wave + 1, random);
}

function prepareWave(state: State, wave: number, random: Random): void {
  state.phase = 'ready';
  state.wave = wave;
  state.rockets = BOTTLES_X.map(() => ROCKETS);
  state.bottles = BOTTLES_X.map(() => true);
  state.clock = 0;
  state.arrivals = planWave(wave, random);
  state.waveBirds = state.arrivals.length;
  state.parcel = null;
  state.parcelAt = Infinity;
  if (wave > 0 && random() < 0.75) {
    state.parcelAt = 4 + random() * 7;
  }
  state.birds = [];
  state.flying = [];
  state.bursts = [];
}

/** Birds come in groups of two to four, with a breath between groups. */
export function planWave(wave: number, random: Random): Arrival[] {
  const count = Math.min(MOST_BIRDS, 9 + Math.round(wave * MORE_BIRDS));
  const arrivals: Arrival[] = [];
  let at = 0.4;
  while (arrivals.length < count) {
    const group = Math.min(count - arrivals.length, 2 + Math.floor(random() * 3));
    for (let i = 0; i < group; i++) {
      arrivals.push({ at: at + i * 0.35, kind: pickKind(wave, random()) });
    }
    at += Math.max(SHORTEST_GAP, 3.4 - wave * 0.24) * (0.8 + random() * 0.4);
  }
  return arrivals;
}

function pickKind(wave: number, roll: number): BirdKind {
  const chances: readonly (readonly [BirdKind, number])[] = [
    ['thief', wave >= 1 ? 0.12 : 0],
    ['flock', wave >= 2 ? Math.min(0.2, 0.06 + wave * 0.02) : 0],
    ['magpie', wave >= 3 ? 0.08 : 0],
    ['gull', wave >= 4 ? Math.min(0.28, 0.06 + wave * 0.02) : 0],
  ];
  let left = roll;
  for (const [kind, chance] of chances) {
    left -= chance;
    if (left < 0) {
      return kind;
    }
  }
  return 'rook';
}

export function birdSpeed(wave: number): number {
  return Math.min(FASTEST, 50 + wave * FASTER);
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

/** Sends a rocket to a point from the nearest crate that has one. False if there are none left. */
export function fire(state: State, x: number, y: number): boolean {
  if (state.phase !== 'play') {
    return false;
  }
  let from = -1;
  for (let i = 0; i < BOTTLES_X.length; i++) {
    const ready = state.bottles[i] && state.rockets[i] > 0;
    if (ready && (from < 0 || Math.abs(BOTTLES_X[i] - x) < Math.abs(BOTTLES_X[from] - x))) {
      from = i;
    }
  }
  if (from < 0) {
    return false;
  }
  const toX = Math.min(WORLD.width - 4, Math.max(4, x));
  const toY = Math.min(LOWEST_AIM, Math.max(HIGHEST_AIM, y));
  const startX = BOTTLES_X[from];
  const startY = GROUND_Y - 26;
  const distance = Math.hypot(toX - startX, toY - startY) || 1;
  state.rockets[from]--;
  const big = state.big > 0;
  if (big) {
    state.big--;
  }
  state.flying.push({
    x: startX,
    y: startY,
    toX,
    toY,
    vx: ((toX - startX) / distance) * ROCKET_SPEED,
    vy: ((toY - startY) / distance) * ROCKET_SPEED,
    big,
    colour: state.fired,
  });
  state.fired++;
  return true;
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase !== 'play') {
    return events;
  }
  state.clock += STEP;
  while (state.arrivals.length > 0 && state.arrivals[0].at <= state.clock) {
    const { kind } = state.arrivals.shift()!;
    arrive(state, kind, random);
    events.push({ type: 'arrive' });
  }
  moveParcel(state);
  moveRockets(state, events);
  moveBirds(state, random, events);
  growBursts(state, random, events);

  if (!state.veg.includes(true)) {
    state.phase = 'over';
    events.push({ type: 'over' });
  } else if (state.arrivals.length + state.birds.length + state.flying.length + state.bursts.length === 0) {
    finishWave(state, events);
  }
  return events;
}

function finishWave(state: State, events: GameEvent[]): void {
  state.phase = 'cleared';
  state.parcel = null;
  const veg = state.veg.filter(Boolean).length;
  const rockets = state.rockets.reduce((sum, left, i) => (state.bottles[i] ? sum + left : sum), 0);
  const bonus = veg * VEG_BONUS + rockets * ROCKET_BONUS;
  state.score += bonus;
  const lost = state.veg.indexOf(false);
  const regrown = lost >= 0 && (state.wave + 1) % REGROW_EVERY === 0;
  if (regrown) {
    state.veg[lost] = true;
  }
  events.push({ type: 'cleared', veg, rockets, bonus, regrown });
}

function arrive(state: State, kind: BirdKind, random: Random): void {
  if (kind === 'magpie') {
    const fromLeft = random() < 0.5;
    const x = fromLeft ? -14 : WORLD.width + 14;
    const y = 120 + random() * 110;
    const speed = birdSpeed(state.wave) * 1.1;
    const next = 80 + random() * 240;
    state.birds.push({ kind, x, y, vx: fromLeft ? speed : -speed, vy: 0, fromX: x, fromY: y, target: -1, next });
    return;
  }
  dive(state, kind, 16 + random() * (WORLD.width - 32), SKY_TOP - 8, random);
}

function dive(state: State, kind: BirdKind, x: number, y: number, random: Random): void {
  const target = pickTarget(state, random);
  const toX = spotX(target);
  const toY = GROUND_Y - 14;
  let speed = birdSpeed(state.wave) * (0.88 + random() * 0.24);
  if (kind === 'gull') {
    speed *= 1.6;
  }
  const distance = Math.hypot(toX - x, toY - y);
  state.birds.push({
    kind,
    x,
    y,
    vx: ((toX - x) / distance) * speed,
    vy: ((toY - y) / distance) * speed,
    fromX: x,
    fromY: y,
    target,
    next: 210 + random() * 120,
  });
}

export function spotX(spot: number): number {
  return spot < VEG_X.length ? VEG_X[spot] : BOTTLES_X[spot - VEG_X.length];
}

/** Mostly vegetables that are still there. From the third wave some go for the bottles. */
function pickTarget(state: State, random: Random): number {
  const standing = state.bottles.flatMap((up, i) => (up ? [VEG_X.length + i] : []));
  if (state.wave >= 2 && standing.length > 0 && random() < 0.16) {
    return standing[Math.floor(random() * standing.length)];
  }
  const growing = state.veg.flatMap((there, i) => (there ? [i] : []));
  return growing[Math.floor(random() * growing.length)] ?? 0;
}

function moveParcel(state: State): void {
  if (state.parcel) {
    state.parcel.x += state.parcel.vx * STEP;
    state.parcel.y = 300 + Math.sin(state.parcel.x / 30) * 14;
    if (state.parcel.x < -40 || state.parcel.x > WORLD.width + 40) {
      state.parcel = null;
    }
  } else if (state.clock >= state.parcelAt) {
    state.parcelAt = Infinity;
    const fromLeft = state.fired % 2 === 0;
    state.parcel = { x: fromLeft ? -24 : WORLD.width + 24, y: 300, vx: fromLeft ? 48 : -48 };
  }
}

function moveRockets(state: State, events: GameEvent[]): void {
  state.flying = state.flying.filter((rocket) => {
    rocket.x += rocket.vx * STEP;
    rocket.y += rocket.vy * STEP;
    const passed = (rocket.toX - rocket.x) * rocket.vx + (rocket.toY - rocket.y) * rocket.vy <= 0;
    if (passed) {
      burst(state, rocket.toX, rocket.toY, rocket.big, rocket.colour, 0, events);
    }
    return !passed;
  });
}

function burst(state: State, x: number, y: number, big: boolean, colour: number, caught: number, events: GameEvent[]): void {
  state.bursts.push({ x, y, big, colour, age: 0, caught });
  events.push({ type: 'burst', x, y, big, colour });
}

export function burstRadius(blast: Burst): number {
  const full = blast.big ? BURST.bigRadius : BURST.radius;
  if (blast.age < BURST.grow) {
    return full * Math.sqrt(blast.age / BURST.grow);
  }
  if (blast.age < BURST.grow + BURST.hold) {
    return full;
  }
  return full * Math.max(0, 1 - (blast.age - BURST.grow - BURST.hold) / BURST.fade);
}

function moveBirds(state: State, random: Random, events: GameEvent[]): void {
  for (const bird of [...state.birds]) {
    const before = bird.x;
    bird.x += bird.vx * STEP;
    bird.y += bird.vy * STEP;
    if (bird.kind === 'magpie') {
      if (Math.min(before, bird.x) < bird.next && Math.max(before, bird.x) >= bird.next) {
        dive(state, 'rook', bird.x, bird.y, random);
        events.push({ type: 'split' });
      }
      if (bird.x < -20 || bird.x > WORLD.width + 20) {
        remove(state, bird);
      }
    } else if (bird.kind === 'flock' && bird.y >= bird.next) {
      remove(state, bird);
      for (let i = 0; i < 3; i++) {
        dive(state, 'rook', bird.x, bird.y, random);
      }
      events.push({ type: 'split' });
    } else if (bird.y >= GROUND_Y - 14) {
      remove(state, bird);
      land(state, bird, events);
    }
  }
}

function remove(state: State, bird: Bird): void {
  state.birds = state.birds.filter((other) => other !== bird);
}

function land(state: State, bird: Bird, events: GameEvent[]): void {
  const x = spotX(bird.target);
  if (state.scarecrow) {
    state.scarecrow = false;
    events.push({ type: 'saved', x });
  } else if (bird.target < VEG_X.length) {
    if (state.veg[bird.target]) {
      state.veg[bird.target] = false;
      events.push({ type: 'eaten', x });
    }
  } else if (state.bottles[bird.target - VEG_X.length]) {
    state.bottles[bird.target - VEG_X.length] = false;
    events.push({ type: 'knocked', x });
  }
}

function growBursts(state: State, random: Random, events: GameEvent[]): void {
  for (const blast of [...state.bursts]) {
    blast.age += STEP;
    const reach = burstRadius(blast) + BIRD_RADIUS;
    for (const bird of [...state.birds]) {
      if (Math.hypot(bird.x - blast.x, bird.y - blast.y) < reach) {
        scare(state, blast, bird, events);
      }
    }
    const parcel = state.parcel;
    if (parcel && Math.hypot(parcel.x - blast.x, parcel.y - blast.y) < reach + 8) {
      state.parcel = null;
      const prize = pickPrize(random());
      usePrize(state, prize);
      events.push({ type: 'prize', prize, x: parcel.x, y: parcel.y });
    }
  }
  state.bursts = state.bursts.filter((blast) => blast.age < BURST_SECONDS);
}

function scare(state: State, blast: Burst, bird: Bird, events: GameEvent[]): void {
  remove(state, bird);
  blast.caught++;
  const points = POINTS[bird.kind] * blast.caught;
  state.score += points;
  events.push({ type: 'scare', bird, points, count: blast.caught });
  if (bird.kind === 'thief') {
    // The rocket it stole goes off too, and carries on the count.
    burst(state, bird.x, bird.y, false, state.fired + blast.caught, blast.caught, events);
  }
}

function pickPrize(roll: number): Prize {
  if (roll < 0.4) {
    return 'big';
  }
  if (roll < 0.7) {
    return 'reload';
  }
  return 'scarecrow';
}

export function usePrize(state: State, prize: Prize): void {
  if (prize === 'big') {
    state.big = BIG_ROCKETS;
  } else if (prize === 'scarecrow') {
    state.scarecrow = true;
  } else {
    state.rockets = state.rockets.map((left) => Math.min(ROCKETS, left + RELOAD));
  }
}

/** How much of the wave has arrived, 0 to 1. */
export function progress(state: State): number {
  return 1 - state.arrivals.length / state.waveBirds;
}
