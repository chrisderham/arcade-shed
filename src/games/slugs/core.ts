// The rules of Slugs Away!, with nothing about drawing, sound or touch, so they can be tested on their own.
// Garden pests march down in rows. You slide along the bottom with a hose.
// Distances are in world units: the garden is always 400 x 720. Times are in seconds.

import type { Wave } from './waves';
import { COLUMNS, WAVES } from './waves';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
const TOP = 56;

export const PLAYER_Y = 640;
const PLAYER_HALF_WIDTH = 13;
const PLAYER_HEIGHT = 30;
/** Pests that get this low have reached the vegetables. */
export const LINE_Y = 556;
/** They are pushed back this far when they do, at the cost of a life. */
const PUSHED_BACK = 130;

const CELL = { width: 40, height: 34 } as const;
const PEST_HALF = { width: 14, height: 11 } as const;
const EDGE = 20;
const DROP_DOWN = 13;

const SHOT_SPEED = 520;
const SHOT_EVERY = 0.34;
/** This much of the slime comes from whichever pest is most nearly above you, so it never pays to sit still. */
const AIMED = 0.35;
const BLOB_RADIUS = 5;
const START_LIVES = 3;
const MAX_LIVES = 5;
const HIT_SECONDS = 1;
const SAFE_SECONDS = 2;
const DIVE_SPEED = 190;
/** Below this a beetle stops turning towards you, so a dodge works. */
const DIVE_COMMITS = 440;
const PRIZE_SPEED = 120;
/** Prizes that change the hose are counted in squirts, not timed, so no run of luck clears a wave. */
export const SQUIRTS = { twin: 16, fan: 12, soap: 8 } as const;

const POINTS: Readonly<Record<PestKind, number>> = { slug: 10, caterpillar: 20, snail: 40, beetle: 50 };
const DIVING_BONUS = 2;
const GOLDEN_POINTS = 200;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'hit' | 'cleared' | 'over';
export type PestKind = 'slug' | 'caterpillar' | 'snail' | 'beetle';
export type Hose = keyof typeof SQUIRTS;
export type Prize = Hose | 'pots' | 'life';

const KINDS: Readonly<Record<string, PestKind>> = { s: 'slug', c: 'caterpillar', n: 'snail', b: 'beetle' };

export interface Pest {
  readonly kind: PestKind;
  readonly column: number;
  readonly row: number;
  hits: number;
  /** Where a beetle is while it is out of line. */
  dive: { x: number; y: number; vx: number } | null;
}

export interface Shot {
  x: number;
  y: number;
  readonly vx: number;
  /** Soapy water carries on through this many more pests. */
  through: number;
  /** Pests this shot has already hit. */
  readonly met: Pest[];
}

export interface Blob {
  x: number;
  y: number;
}

/** One chip of a flowerpot. */
export interface Chip {
  readonly pot: number;
  readonly x: number;
  readonly y: number;
}

export interface PrizeDrop {
  readonly kind: Prize;
  readonly x: number;
  y: number;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  wave: number;
  score: number;
  lives: number;
  x: number;
  safe: number;
  hitLeft: number;
  /** The hose only runs while you press, so you can shelter behind a pot without breaking it. */
  firing: boolean;
  hose: Hose | null;
  squirts: number;
  shotWait: number;
  /** Top left of the pests' ranks. */
  left: number;
  top: number;
  direction: -1 | 1;
  total: number;
  pests: Pest[];
  shots: Shot[];
  blobs: Blob[];
  blobWait: number;
  diveWait: number;
  chips: Chip[];
  golden: { x: number; readonly vx: number } | null;
  goldenWait: number;
  prizes: PrizeDrop[];
  /** Pests washed off without a miss. */
  streak: number;
}

export type GameEvent =
  | { readonly type: 'squirt' | 'march' | 'hit' | 'reached' | 'cleared' | 'over' }
  | { readonly type: 'washed' | 'shell'; readonly kind: PestKind; readonly x: number; readonly y: number; readonly points: number }
  | { readonly type: 'chip' | 'dive'; readonly x: number; readonly y: number }
  | { readonly type: 'golden'; readonly x: number; readonly y: number; readonly points: number }
  | { readonly type: 'prize'; readonly kind: Prize };

export const CHIP = { width: 8, height: 7 } as const;
const POT_SHAPE = ['111111', '111111', '.1111.', '.1111.', '.1..1.'] as const;
/** The gaps between pots are nearly as wide as the pots, so there is room to shoot between them. */
export const POT_X = [38, 130, 222, 314] as const;
const POT_Y = 572;
export const GOLDEN_Y = 78;

export function newGame(): State {
  const state: State = {
    phase: 'ready',
    wave: 0,
    score: 0,
    lives: START_LIVES,
    x: WORLD.width / 2,
    safe: 0,
    hitLeft: 0,
    firing: true,
    hose: null,
    squirts: 0,
    shotWait: 0,
    left: 0,
    top: 0,
    direction: 1,
    total: 0,
    pests: [],
    shots: [],
    blobs: [],
    blobWait: 0,
    diveWait: 0,
    chips: buildPots(),
    golden: null,
    goldenWait: 0,
    prizes: [],
    streak: 0,
  };
  prepareWave(state, 0);
  return state;
}

export function nextWave(state: State): void {
  prepareWave(state, state.wave + 1);
}

export function waveFor(wave: number): Wave {
  return WAVES[wave % WAVES.length];
}

function prepareWave(state: State, wave: number): void {
  state.phase = 'ready';
  state.wave = wave;
  state.pests = linePests(waveFor(wave).rows);
  state.total = state.pests.length;
  state.left = (WORLD.width - COLUMNS * CELL.width) / 2;
  state.top = 112 + Math.min(70, wave * 9);
  state.direction = 1;
  state.shots = [];
  state.blobs = [];
  state.prizes = [];
  // Prizes last for the wave they were won in.
  state.hose = null;
  state.squirts = 0;
  state.blobWait = 1.4;
  state.diveWait = 5;
  state.golden = null;
  state.goldenWait = 7;
  if (wave % 2 === 0) {
    state.chips = buildPots();
  }
}

export function linePests(rows: readonly string[]): Pest[] {
  return rows.flatMap((line, row) =>
    [...line].flatMap((letter, column) => {
      const kind = KINDS[letter];
      if (!kind) {
        return [];
      }
      return [{ kind, column, row, hits: kind === 'snail' ? 2 : 1, dive: null }];
    }),
  );
}

function buildPots(): Chip[] {
  return POT_X.flatMap((left, pot) =>
    POT_SHAPE.flatMap((line, row) =>
      [...line].flatMap((there, column) => {
        if (there !== '1') {
          return [];
        }
        return [{ pot, x: left + column * CHIP.width, y: POT_Y + row * CHIP.height }];
      }),
    ),
  );
}

export function pestX(state: State, pest: Pest): number {
  return pest.dive ? pest.dive.x : state.left + (pest.column + 0.5) * CELL.width;
}

export function pestY(state: State, pest: Pest): number {
  return pest.dive ? pest.dive.y : state.top + (pest.row + 0.5) * CELL.height;
}

/** The fewer there are, the faster they go. */
export function marchSpeed(state: State): number {
  const gone = 1 - state.pests.length / state.total;
  return Math.min(190, (17 + state.wave * 3.2) * (1 + 3.6 * Math.pow(gone, 1.6)));
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

export function movePlayer(state: State, x: number): void {
  if (state.phase === 'play' || state.phase === 'ready') {
    state.x = Math.min(WORLD.width - 18, Math.max(18, x));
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
  state.safe = Math.max(0, state.safe - STEP);
  squirt(state, events);
  march(state, events);
  sendDivers(state, random, events);
  moveShots(state, random, events);
  dropBlobs(state, random, events);
  moveGolden(state, random);
  catchPrizes(state, events);

  if (state.pests.length === 0) {
    state.phase = 'cleared';
    state.blobs = [];
    state.shots = [];
    events.push({ type: 'cleared' });
  } else if (state.phase === 'play') {
    guardLine(state, events);
  }
  return events;
}

function hurt(state: State, events: GameEvent[]): void {
  if (state.safe > 0 || state.phase !== 'play') {
    return;
  }
  state.phase = 'hit';
  state.hitLeft = HIT_SECONDS;
  events.push({ type: 'hit' });
}

function afterHit(state: State, events: GameEvent[]): void {
  state.lives--;
  state.blobs = [];
  state.shots = [];
  state.hose = null;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  state.phase = 'play';
  state.safe = SAFE_SECONDS;
}

/** If they reach the vegetables it costs a life, and they are swept back up. */
function guardLine(state: State, events: GameEvent[]): void {
  const lowest = Math.max(0, ...state.pests.filter((pest) => !pest.dive).map((pest) => pestY(state, pest)));
  if (lowest + PEST_HALF.height > LINE_Y) {
    state.top = Math.max(100, state.top - PUSHED_BACK);
    state.safe = 0;
    events.push({ type: 'reached' });
    hurt(state, events);
  }
}

function squirt(state: State, events: GameEvent[]): void {
  state.shotWait -= STEP;
  if (state.shotWait > 0 || !state.firing) {
    return;
  }
  state.shotWait = SHOT_EVERY;
  const y = PLAYER_Y - PLAYER_HEIGHT;
  const add = (dx: number, vx: number, through: number) => state.shots.push({ x: state.x + dx, y, vx, through, met: [] });
  if (state.hose === 'twin') {
    add(-9, 0, 0);
    add(9, 0, 0);
  } else if (state.hose === 'fan') {
    add(0, -95, 0);
    add(0, 0, 0);
    add(0, 95, 0);
  } else if (state.hose === 'soap') {
    add(0, 0, 2);
  } else {
    add(0, 0, 0);
  }
  if (state.hose) {
    state.squirts--;
    if (state.squirts <= 0) {
      state.hose = null;
    }
  }
  events.push({ type: 'squirt' });
}

function march(state: State, events: GameEvent[]): void {
  state.left += state.direction * marchSpeed(state) * STEP;
  const ranks = state.pests.filter((pest) => !pest.dive);
  if (ranks.length === 0) {
    return;
  }
  const xs = ranks.map((pest) => pestX(state, pest));
  const atRight = state.direction === 1 && Math.max(...xs) > WORLD.width - EDGE;
  const atLeft = state.direction === -1 && Math.min(...xs) < EDGE;
  if (atRight || atLeft) {
    state.direction = state.direction === 1 ? -1 : 1;
    state.top += DROP_DOWN;
    events.push({ type: 'march' });
  }
}

/** From the third wave, beetles take turns to fly down at you, then back round to their places. */
function sendDivers(state: State, random: Random, events: GameEvent[]): void {
  for (const pest of state.pests) {
    if (!pest.dive) {
      continue;
    }
    if (pest.dive.y < DIVE_COMMITS) {
      const pull = Math.sign(state.x - pest.dive.x) * 150;
      pest.dive.vx = Math.min(100, Math.max(-100, pest.dive.vx + pull * STEP));
    }
    pest.dive.x = Math.min(WORLD.width - 14, Math.max(14, pest.dive.x + pest.dive.vx * STEP));
    pest.dive.y += DIVE_SPEED * STEP;
    if (Math.abs(pest.dive.x - state.x) < PLAYER_HALF_WIDTH + 9 && Math.abs(pest.dive.y - (PLAYER_Y - 14)) < 22) {
      hurt(state, events);
    }
    if (pest.dive.y > WORLD.height + 20) {
      pest.dive = null;
    }
  }
  if (state.wave < 2) {
    return;
  }
  state.diveWait -= STEP;
  if (state.diveWait <= 0) {
    state.diveWait = Math.max(1.8, 4.6 - state.wave * 0.25) * (0.8 + random() * 0.4);
    const waiting = state.pests.filter((pest) => pest.kind === 'beetle' && !pest.dive);
    const next = waiting[Math.floor(random() * waiting.length)];
    if (next) {
      const x = pestX(state, next);
      const y = pestY(state, next);
      next.dive = { x, y, vx: 0 };
      events.push({ type: 'dive', x, y });
    }
  }
}

function moveShots(state: State, random: Random, events: GameEvent[]): void {
  state.shots = state.shots.filter((shot) => {
    shot.x += shot.vx * STEP;
    shot.y -= SHOT_SPEED * STEP;
    // Your own water wears the pots away too.
    const chip = state.chips.find(
      ({ x, y }) => shot.x >= x && shot.x < x + CHIP.width && shot.y > y && shot.y < y + CHIP.height,
    );
    if (chip) {
      state.chips = state.chips.filter((other) => other !== chip);
      events.push({ type: 'chip', x: shot.x, y: shot.y });
      return false;
    }
    const golden = state.golden;
    if (golden && Math.abs(shot.x - golden.x) < 18 && Math.abs(shot.y - GOLDEN_Y) < 12) {
      state.golden = null;
      state.score += GOLDEN_POINTS;
      state.prizes.push({ kind: pickPrize(state, random()), x: golden.x, y: GOLDEN_Y });
      events.push({ type: 'golden', x: golden.x, y: GOLDEN_Y, points: GOLDEN_POINTS });
      return false;
    }
    const pest = state.pests.find((each) => {
      const across = Math.abs(pestX(state, each) - shot.x) < PEST_HALF.width + 2;
      return across && Math.abs(pestY(state, each) - shot.y) < PEST_HALF.height + 4 && !shot.met.includes(each);
    });
    if (pest) {
      wash(state, pest, events);
      shot.met.push(pest);
      shot.through--;
      return shot.through >= 0;
    }
    if (shot.y < TOP) {
      state.streak = 0;
      return false;
    }
    return true;
  });
}

function wash(state: State, pest: Pest, events: GameEvent[]): void {
  const x = pestX(state, pest);
  const y = pestY(state, pest);
  pest.hits--;
  if (pest.hits > 0) {
    events.push({ type: 'shell', kind: pest.kind, x, y, points: 0 });
    return;
  }
  let points = POINTS[pest.kind];
  if (pest.dive) {
    points *= DIVING_BONUS;
  }
  state.streak++;
  state.score += points;
  state.pests = state.pests.filter((other) => other !== pest);
  events.push({ type: 'washed', kind: pest.kind, x, y, points });
}

function dropBlobs(state: State, random: Random, events: GameEvent[]): void {
  state.blobWait -= STEP;
  const most = Math.min(6, 2 + Math.floor(state.wave / 2));
  if (state.blobWait <= 0 && state.blobs.length < most) {
    state.blobWait = Math.max(0.45, 1.35 - state.wave * 0.09) * (0.6 + random() * 0.8);
    const front = frontRank(state);
    let from: Pest | undefined = front[Math.floor(random() * front.length)];
    if (random() < AIMED) {
      const away = (pest: Pest) => Math.abs(pestX(state, pest) - state.x);
      from = [...front].sort((a, b) => away(a) - away(b))[0];
    }
    if (from) {
      state.blobs.push({ x: pestX(state, from), y: pestY(state, from) + 10 });
    }
  }
  const speed = Math.min(300, 165 + state.wave * 11);
  state.blobs = state.blobs.filter((blob) => {
    blob.y += speed * STEP;
    const chip = state.chips.find(
      ({ x, y }) => blob.x > x - 3 && blob.x < x + CHIP.width + 3 && blob.y > y - 3 && blob.y < y + CHIP.height,
    );
    if (chip) {
      // A splat takes the chips next to it as well.
      state.chips = state.chips.filter(({ x, y }) => Math.abs(x - chip.x) > CHIP.width + 1 || Math.abs(y - chip.y) > CHIP.height - 1);
      events.push({ type: 'chip', x: blob.x, y: blob.y });
      return false;
    }
    const low = blob.y + BLOB_RADIUS > PLAYER_Y - PLAYER_HEIGHT + 6 && blob.y < PLAYER_Y;
    if (low && Math.abs(blob.x - state.x) < PLAYER_HALF_WIDTH + BLOB_RADIUS - 2) {
      hurt(state, events);
      return false;
    }
    return blob.y < WORLD.height;
  });
}

/** The lowest pest in each column. */
function frontRank(state: State): Pest[] {
  const front = new Map<number, Pest>();
  for (const pest of state.pests) {
    const best = front.get(pest.column);
    if (!pest.dive && (!best || pest.row > best.row)) {
      front.set(pest.column, pest);
    }
  }
  return [...front.values()];
}

function moveGolden(state: State, random: Random): void {
  if (state.golden) {
    state.golden.x += state.golden.vx * STEP;
    if (state.golden.x < -30 || state.golden.x > WORLD.width + 30) {
      state.golden = null;
    }
    return;
  }
  state.goldenWait -= STEP;
  if (state.goldenWait <= 0) {
    state.goldenWait = 13 + random() * 6;
    const fromLeft = random() < 0.5;
    state.golden = { x: fromLeft ? -24 : WORLD.width + 24, vx: fromLeft ? 62 : -62 };
  }
}

function pickPrize(state: State, roll: number): Prize {
  if (roll < 0.28) {
    return 'twin';
  }
  if (roll < 0.52) {
    return 'fan';
  }
  if (roll < 0.74) {
    return 'soap';
  }
  if (roll < 0.9 || state.lives >= MAX_LIVES) {
    return 'pots';
  }
  return 'life';
}

function catchPrizes(state: State, events: GameEvent[]): void {
  state.prizes = state.prizes.filter((prize) => {
    prize.y += PRIZE_SPEED * STEP;
    if (Math.abs(prize.x - state.x) < 30 && Math.abs(prize.y - (PLAYER_Y - 12)) < 20) {
      usePrize(state, prize.kind);
      events.push({ type: 'prize', kind: prize.kind });
      return false;
    }
    return prize.y < WORLD.height + 20;
  });
}

export function usePrize(state: State, kind: Prize): void {
  if (kind === 'pots') {
    state.chips = buildPots();
  } else if (kind === 'life') {
    state.lives = Math.min(MAX_LIVES, state.lives + 1);
  } else {
    state.hose = kind;
    state.squirts = SQUIRTS[kind];
  }
}

/** How much of the wave is gone, 0 to 1. */
export function progress(state: State): number {
  return 1 - state.pests.length / state.total;
}
