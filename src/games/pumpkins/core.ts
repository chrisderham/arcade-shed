// The rules of Pop Goes the Pumpkin, with nothing about drawing, sound or touch, so they can be tested on their own.
// Leave a lit pumpkin, get out of the way, and it goes pop in a cross. Clear the pests, find the gate, and leave.
// Places are in squares, with whole numbers at their middles. Speeds are squares a second. Times are in seconds.

import type { Garden, PestKind } from './gardens';
import { GARDENS } from './gardens';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
export const COLUMNS = 11;
export const ROWS = 15;

export const FUSE = 2.1;
/** A pop that reaches another pumpkin sets it off this soon after. */
const CHAIN = 0.09;
export const PULP_SECONDS = 0.42;
const START_LIVES = 4;
const MAX_LIVES = 6;
/** An extra life after every third garden. */
const LIFE_EVERY = 3;
const HURT_SECONDS = 1.1;
const SAFE_SECONDS = 2;
const TOUCH = 0.58;
/** Being just clipped by the edge of a pop doesn't count for you, but it does for pests. */
const PULP_REACH = { you: 0.5, pest: 0.62 } as const;
export const BONUS_TIME = 120;

/** What you begin with, and the most you can have. Prizes stop once you are at the top. */
export const LEAST = { pumpkins: 1, reach: 2, speed: 0 } as const;
export const MOST = { pumpkins: 4, reach: 5, speed: 3 } as const;
const PRIZES_A_GARDEN = 3;

const POINTS: Readonly<Record<PestKind, number>> = { snail: 100, rabbit: 200, mole: 300, crow: 400 };
const PEST_SPEED: Readonly<Record<PestKind, number>> = { snail: 1, rabbit: 2, mole: 1.3, crow: 1.8 };
const CRATE_POINTS = 10;
const PRIZE_POINTS = 50;
const GARDEN_POINTS = 300;
/** How far a crow notices you from, in steps. */
const CROW_SIGHT = 9;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'hurt' | 'cleared' | 'over';
export type Way = 'up' | 'right' | 'down' | 'left';
export type Prize = 'pumpkins' | 'reach' | 'speed';
export const WAYS: readonly Way[] = ['up', 'right', 'down', 'left'];
export const MOVES: Readonly<Record<Way, readonly [number, number]>> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const BACK: Readonly<Record<Way, Way>> = { up: 'down', right: 'left', down: 'up', left: 'right' };

export interface Pest {
  readonly kind: PestKind;
  column: number;
  row: number;
  way: Way | null;
  along: number;
}

export interface Pumpkin {
  readonly column: number;
  readonly row: number;
  readonly reach: number;
  fuse: number;
  /** You can walk off a pumpkin you have just put down, but not back on. */
  underfoot: boolean;
}

/** One square of flying pumpkin. */
export interface Pulp {
  readonly column: number;
  readonly row: number;
  left: number;
}

export interface Found {
  readonly column: number;
  readonly row: number;
  readonly prize: Prize;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  level: number;
  score: number;
  lives: number;
  clock: number;
  /** '#' wall, '+' crate, ' ' clear. */
  squares: string[][];
  /** Under a crate until that is popped. */
  gate: { readonly column: number; readonly row: number };
  hidden: Found[];
  prizes: Found[];
  x: number;
  y: number;
  facing: Way;
  /** The way being held, if any. */
  going: Way | null;
  dropping: boolean;
  has: { pumpkins: number; reach: number; speed: number };
  safe: number;
  hurtLeft: number;
  pests: Pest[];
  pumpkins: Pumpkin[];
  pulp: Pulp[];
}

export type GameEvent =
  | { readonly type: 'drop' | 'hurt' | 'over' | 'gate' }
  | { readonly type: 'cleared'; readonly bonus: number }
  | { readonly type: 'pop' | 'crate'; readonly column: number; readonly row: number }
  | { readonly type: 'pest'; readonly kind: PestKind; readonly column: number; readonly row: number; readonly points: number }
  | { readonly type: 'prize'; readonly prize: Prize };

export function gardenFor(level: number): Garden {
  return GARDENS[level % GARDENS.length];
}

/** Second time round the gardens, everything is quicker. */
export function pestSpeed(state: State, pest: Pest): number {
  return PEST_SPEED[pest.kind] * Math.min(1.6, 1 + state.level * 0.035);
}

export function walkSpeed(state: State): number {
  return 3.3 + state.has.speed * 0.4;
}

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    clock: 0,
    squares: [],
    gate: { column: 1, row: 1 },
    hidden: [],
    prizes: [],
    x: 1,
    y: 1,
    facing: 'down',
    going: null,
    dropping: false,
    has: { ...LEAST },
    safe: 0,
    hurtLeft: 0,
    pests: [],
    pumpkins: [],
    pulp: [],
  };
  prepareGarden(state, 0, random);
  return state;
}

export function nextGarden(state: State, random: Random): void {
  prepareGarden(state, state.level + 1, random);
}

function shuffled<T>(list: readonly T[], random: Random): T[] {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function prepareGarden(state: State, level: number, random: Random): void {
  const garden = gardenFor(level);
  state.phase = 'ready';
  state.level = level;
  state.clock = 0;
  state.x = 1;
  state.y = 1;
  state.facing = 'down';
  state.dropping = false;
  state.safe = 0;
  state.pumpkins = [];
  state.pulp = [];
  state.prizes = [];
  state.squares = garden.rows.map((line) => [...line.replace(/[.S]/g, ' ')]);
  const earth = garden.rows.flatMap((line, row) => [...line].flatMap((letter, column) => (letter === '.' ? [{ column, row }] : [])));
  const mixed = shuffled(earth, random);
  // Pests start well away from you, on squares that are kept clear.
  const far = mixed.filter(({ column, row }) => column + row >= 9);
  const kinds = (Object.keys(PEST_SPEED) as PestKind[]).flatMap((kind) => Array<PestKind>(garden.pests[kind] ?? 0).fill(kind));
  state.pests = kinds.map((kind, i) => ({ kind, ...far[i], way: null, along: 0 }));
  const taken = new Set(state.pests.map(({ column, row }) => `${column},${row}`));
  const room = mixed.filter(({ column, row }) => !taken.has(`${column},${row}`));
  const crates = room.slice(0, Math.round(room.length * garden.crates));
  for (const { column, row } of crates) {
    state.squares[row][column] = '+';
  }
  state.gate = crates.find(({ column, row }) => column + row >= 9) ?? crates[0];
  const others = crates.filter((crate) => crate !== state.gate);
  state.hidden = pickPrizes(state, random).map((prize, i) => ({ ...others[i], prize }));
}

/** Only prizes there is still room for, so nothing is wasted and nothing goes past the top. */
function pickPrizes(state: State, random: Random): Prize[] {
  const wanted = (Object.keys(MOST) as Prize[]).flatMap((prize) => Array<Prize>(MOST[prize] - state.has[prize]).fill(prize));
  return shuffled(wanted, random).slice(0, PRIZES_A_GARDEN);
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

/** Says which way is being held, or none. */
export function walk(state: State, way: Way | null): void {
  state.going = way;
}

export function drop(state: State): void {
  if (state.phase === 'play') {
    state.dropping = true;
  }
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'hurt') {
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
  if (state.dropping) {
    state.dropping = false;
    putDown(state, events);
  }
  moveYou(state);
  burnFuses(state, events);
  for (const pest of state.pests) {
    movePest(state, pest, random);
  }
  spreadPulp(state, events);
  pickUp(state, events);
  meetPests(state, events);
  return events;
}

function putDown(state: State, events: GameEvent[]): void {
  const column = Math.round(state.x);
  const row = Math.round(state.y);
  if (state.pumpkins.length >= state.has.pumpkins || pumpkinAt(state, column, row)) {
    return;
  }
  state.pumpkins.push({ column, row, reach: state.has.reach, fuse: FUSE, underfoot: true });
  events.push({ type: 'drop' });
}

function pumpkinAt(state: State, column: number, row: number): Pumpkin | undefined {
  return state.pumpkins.find((each) => each.column === column && each.row === row);
}

function canWalk(state: State, column: number, row: number): boolean {
  return state.squares[row]?.[column] === ' ' && !(pumpkinAt(state, column, row)?.underfoot === false);
}

function toward(from: number, to: number, most: number): number {
  return Math.abs(to - from) <= most ? to : from + Math.sign(to - from) * most;
}

function moveYou(state: State): void {
  const { going } = state;
  if (going) {
    state.facing = going;
    const [across, down] = MOVES[going];
    let left = walkSpeed(state) * STEP;
    const column = Math.round(state.x);
    const row = Math.round(state.y);
    const open = canWalk(state, column + across, row + down);
    // How far off the middle of the passage you are, the other way about.
    const off = across !== 0 ? state.y - row : state.x - column;
    if (open && off !== 0) {
      // Straightens up on the way round a corner, so it needn't be exact.
      const before = Math.abs(off);
      if (across !== 0) {
        state.y = toward(state.y, row, left);
      } else {
        state.x = toward(state.x, column, left);
      }
      left = Math.max(0, left - before);
    } else if (!open && Math.abs(off) > 0.12) {
      // There is a wall ahead but an opening just to one side: slides over to it.
      const side = Math.sign(off);
      const sideColumn = across !== 0 ? column : column + side;
      const sideRow = across !== 0 ? row + side : row;
      if (canWalk(state, sideColumn, sideRow) && canWalk(state, sideColumn + across, sideRow + down)) {
        state.x = across !== 0 ? state.x : toward(state.x, sideColumn, left);
        state.y = across !== 0 ? toward(state.y, sideRow, left) : state.y;
        left = 0;
      }
    }
    if (left > 0) {
      const next = across !== 0 ? state.x + across * left : state.y + down * left;
      const middle = across !== 0 ? column : row;
      const past = (next - middle) * (across + down) > 0;
      const stop = !open && past;
      if (across !== 0) {
        state.x = stop ? middle : next;
      } else {
        state.y = stop ? middle : next;
      }
    }
  }
  for (const pumpkin of state.pumpkins) {
    if (Math.abs(pumpkin.column - state.x) >= 0.75 || Math.abs(pumpkin.row - state.y) >= 0.75) {
      pumpkin.underfoot = false;
    }
  }
}

/** The squares a pop would cover, stopping at walls and at the first crate each way. */
export function splash(state: State, column: number, row: number, reach: number): (readonly [number, number])[] {
  const covered: (readonly [number, number])[] = [[column, row]];
  for (const way of WAYS) {
    const [across, down] = MOVES[way];
    for (let i = 1; i <= reach; i++) {
      const c = column + across * i;
      const r = row + down * i;
      const square = state.squares[r]?.[c] ?? '#';
      if (square === '#') {
        break;
      }
      covered.push([c, r]);
      if (square === '+') {
        break;
      }
    }
  }
  return covered;
}

function burnFuses(state: State, events: GameEvent[]): void {
  for (const pumpkin of state.pumpkins) {
    pumpkin.fuse -= STEP;
  }
  const ready = state.pumpkins.filter((pumpkin) => pumpkin.fuse <= 0);
  if (ready.length === 0) {
    return;
  }
  state.pumpkins = state.pumpkins.filter((pumpkin) => pumpkin.fuse > 0);
  const broken: (readonly [number, number])[] = [];
  for (const { column, row, reach } of ready) {
    events.push({ type: 'pop', column, row });
    for (const [c, r] of splash(state, column, row, reach)) {
      state.pulp.push({ column: c, row: r, left: PULP_SECONDS });
      const other = pumpkinAt(state, c, r);
      if (other) {
        other.fuse = Math.min(other.fuse, CHAIN);
      }
      if (state.squares[r][c] === '+') {
        broken.push([c, r]);
      }
    }
  }
  for (const [column, row] of broken) {
    if (state.squares[row][column] === '+') {
      breakCrate(state, column, row, events);
    }
  }
}

function breakCrate(state: State, column: number, row: number, events: GameEvent[]): void {
  state.squares[row][column] = ' ';
  state.score += CRATE_POINTS;
  events.push({ type: 'crate', column, row });
  const found = state.hidden.find((each) => each.column === column && each.row === row);
  if (found) {
    state.hidden = state.hidden.filter((each) => each !== found);
    state.prizes.push(found);
  }
  if (state.gate.column === column && state.gate.row === row) {
    events.push({ type: 'gate' });
  }
}

export function gateFound(state: State): boolean {
  return state.squares[state.gate.row][state.gate.column] === ' ';
}

function spreadPulp(state: State, events: GameEvent[]): void {
  for (const pulp of state.pulp) {
    pulp.left -= STEP;
  }
  state.pulp = state.pulp.filter((pulp) => pulp.left > 0);
  if (state.pulp.length === 0) {
    return;
  }
  const hit = (x: number, y: number, reach: number) => state.pulp.some((pulp) => Math.abs(pulp.column - x) < reach && Math.abs(pulp.row - y) < reach);
  state.pests = state.pests.filter((pest) => {
    const [x, y] = placeOf(pest);
    if (!hit(x, y, PULP_REACH.pest)) {
      return true;
    }
    state.score += POINTS[pest.kind];
    events.push({ type: 'pest', kind: pest.kind, column: x, row: y, points: POINTS[pest.kind] });
    return false;
  });
  if (hit(state.x, state.y, PULP_REACH.you)) {
    hurt(state, events);
  }
}

function hurt(state: State, events: GameEvent[]): void {
  if (state.safe > 0 || state.phase !== 'play') {
    return;
  }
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
  // Back to the start of the garden, a little poorer.
  for (const prize of Object.keys(LEAST) as Prize[]) {
    state.has[prize] = Math.max(LEAST[prize], state.has[prize] - 1);
  }
  state.x = 1;
  state.y = 1;
  state.pumpkins = [];
  state.pulp = [];
  state.dropping = false;
  state.safe = SAFE_SECONDS;
  state.phase = 'play';
}

/** Where a pest is, part squares included. */
export function placeOf({ column, row, way, along }: Pest): readonly [number, number] {
  if (!way) {
    return [column, row];
  }
  const [across, down] = MOVES[way];
  return [column + across * along, row + down * along];
}

/** Moles go under crates; nothing goes through a pumpkin. */
function canCrawl(state: State, pest: Pest, column: number, row: number): boolean {
  const square = state.squares[row]?.[column] ?? '#';
  const clear = square === ' ' || (square === '+' && pest.kind === 'mole');
  return clear && !pumpkinAt(state, column, row);
}

function movePest(state: State, pest: Pest, random: Random): void {
  if (!pest.way) {
    pest.way = choosePestWay(state, pest, random);
    if (!pest.way) {
      return;
    }
  }
  const [across, down] = MOVES[pest.way];
  // Somebody put a pumpkin in the way: back it goes.
  if (pest.along < 0.5 && pumpkinAt(state, pest.column + across, pest.row + down)) {
    pest.column += across;
    pest.row += down;
    pest.way = BACK[pest.way];
    pest.along = 1 - pest.along;
  }
  pest.along += pestSpeed(state, pest) * STEP;
  if (pest.along >= 1) {
    const [dx, dy] = MOVES[pest.way];
    pest.column += dx;
    pest.row += dy;
    const over = pest.along - 1;
    const before = pest.way;
    pest.way = choosePestWay(state, pest, random, before);
    pest.along = pest.way ? over : 0;
  }
}

function choosePestWay(state: State, pest: Pest, random: Random, before?: Way): Way | null {
  const ways = WAYS.filter((way) => canCrawl(state, pest, pest.column + MOVES[way][0], pest.row + MOVES[way][1]));
  if (ways.length === 0) {
    return null;
  }
  if (pest.kind === 'crow') {
    const chase = wayToYou(state, pest);
    if (chase && ways.includes(chase) && random() < 0.85) {
      return chase;
    }
  }
  const onward = ways.filter((way) => before === undefined || way !== BACK[before]);
  if (before && onward.includes(before) && random() < (pest.kind === 'snail' ? 0.75 : 0.5)) {
    return before;
  }
  const options = onward.length > 0 ? onward : ways;
  return options[Math.floor(random() * options.length)];
}

function wayToYou(state: State, pest: Pest): Way | null {
  const seen = new Set<number>([pest.row * COLUMNS + pest.column]);
  const queue: { column: number; row: number; first: Way | null; steps: number }[] = [{ column: pest.column, row: pest.row, first: null, steps: 0 }];
  const column = Math.round(state.x);
  const row = Math.round(state.y);
  for (const at of queue) {
    if (at.column === column && at.row === row) {
      return at.first;
    }
    if (at.steps >= CROW_SIGHT) {
      continue;
    }
    for (const way of WAYS) {
      const c = at.column + MOVES[way][0];
      const r = at.row + MOVES[way][1];
      if (!seen.has(r * COLUMNS + c) && canCrawl(state, pest, c, r)) {
        seen.add(r * COLUMNS + c);
        queue.push({ column: c, row: r, first: at.first ?? way, steps: at.steps + 1 });
      }
    }
  }
  return null;
}

function meetPests(state: State, events: GameEvent[]): void {
  const caught = state.pests.some((pest) => {
    const [x, y] = placeOf(pest);
    return Math.abs(x - state.x) + Math.abs(y - state.y) < TOUCH;
  });
  if (caught) {
    hurt(state, events);
  }
}

function pickUp(state: State, events: GameEvent[]): void {
  const near = (place: { readonly column: number; readonly row: number }) => Math.abs(place.column - state.x) + Math.abs(place.row - state.y) < 0.5;
  const found = state.prizes.find(near);
  if (found) {
    state.prizes = state.prizes.filter((each) => each !== found);
    state.has[found.prize] = Math.min(MOST[found.prize], state.has[found.prize] + 1);
    state.score += PRIZE_POINTS;
    events.push({ type: 'prize', prize: found.prize });
  }
  if (state.phase === 'play' && state.pests.length === 0 && gateFound(state) && near(state.gate)) {
    const bonus = GARDEN_POINTS + Math.max(0, Math.ceil(BONUS_TIME - state.clock)) * 5;
    state.phase = 'cleared';
    state.score += bonus;
    if ((state.level + 1) % LIFE_EVERY === 0) {
      state.lives = Math.min(MAX_LIVES, state.lives + 1);
    }
    events.push({ type: 'cleared', bonus });
  }
}

/** How many of the pests are gone, 0 to 1. */
export function progress(state: State): number {
  const total = Object.values(gardenFor(state.level).pests).reduce((sum, count) => sum + count, 0);
  return 1 - state.pests.length / total;
}
