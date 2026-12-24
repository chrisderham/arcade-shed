// The rules of While the Cat's Away, with nothing about drawing, sound or touch, so they can be tested on their own.
// A mouse gathers every crumb in a room while four cats, each with its own habits, try to catch it.
// Places are in squares: 15 across and 23 down. Speeds are squares a second. Times are in seconds.

import type { Room } from './rooms';
import { ROOMS } from './rooms';

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
export const SQUARE = 26;
export const COLUMNS = 15;
export const ROWS = 23;
export const LEFT = (WORLD.width - COLUMNS * SQUARE) / 2;
export const TOP = 68;

export type Way = 'up' | 'right' | 'down' | 'left';
export const WAYS: readonly Way[] = ['up', 'right', 'down', 'left'];
const MOVES: Readonly<Record<Way, readonly [number, number]>> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const BACK: Readonly<Record<Way, Way>> = { up: 'down', right: 'left', down: 'up', left: 'right' };

const MOUSE_SPEED = 5;
const START_LIVES = 4;
const MAX_LIVES = 5;
/** An extra life after every third room. */
const LIFE_EVERY = 3;
const CAUGHT_SECONDS = 1.2;
const TOUCH = 0.62;
/** A turn asked for just after passing a corner still counts. */
const LATE_TURN = 0.22;
const SLEEP_AFTER_NIP = 3.5;
const TART_SECONDS = 9;
const SPOT_RANGE = 6;

const POINTS = { crumb: 10, cheese: 50, nip: 200, room: 250 } as const;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'caught' | 'cleared' | 'over';
/**
 * Marmalade goes straight for the mouse. Soot heads for where it is going. Duchess guards the cheese and only gives
 * chase from nearby. Scamp wanders, but sprints when it can see the mouse along a passage.
 */
export type CatName = 'marmalade' | 'soot' | 'duchess' | 'scamp';
export const CAT_NAMES: readonly CatName[] = ['marmalade', 'soot', 'duchess', 'scamp'];
/** `fleeing` cats have been nipped and are running back to the basket. */
export type CatMood = 'asleep' | 'prowling' | 'bolting' | 'fleeing';

export interface Mover {
  column: number;
  row: number;
  way: Way;
  moving: boolean;
  /** How far towards the next square, 0 to 1. */
  along: number;
}

export interface Cat extends Mover {
  readonly name: CatName;
  mood: CatMood;
  sleepLeft: number;
  sprinting: boolean;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  level: number;
  score: number;
  lives: number;
  clock: number;
  /** One letter a square: '#', '.', 'o' or ' ', and '-' for a mouse hole. */
  squares: string[][];
  crumbsLeft: number;
  crumbsAtStart: number;
  mouse: Mover;
  /** The turn to take as soon as there is one. */
  wanted: Way | null;
  cats: Cat[];
  /** How long the cats go on bolting. */
  cheeseLeft: number;
  /** Cats nipped on this cheese. */
  nips: number;
  /** Cats leave the mouse alone for a moment now and then. */
  lull: boolean;
  lullChange: number;
  tart: { readonly column: number; readonly row: number; left: number } | null;
  tartsGiven: number;
  caughtLeft: number;
}

export type GameEvent =
  | { readonly type: 'crumb' | 'caught' | 'cleared' | 'over' | 'hole' }
  | { readonly type: 'cheese' | 'tart' | 'nip'; readonly column: number; readonly row: number; readonly points: number };

export function roomFor(level: number): Room {
  return ROOMS[level % ROOMS.length];
}

export function find(room: Room, letter: string): readonly [number, number] {
  const row = room.rows.findIndex((line) => line.includes(letter));
  return [room.rows[row].indexOf(letter), row];
}

export function catSpeed(level: number): number {
  return Math.min(5.3, 3.35 + level * 0.16);
}

export function cheeseSeconds(level: number): number {
  return Math.max(2.2, 6 - level * 0.45);
}

/** How often a cat takes any old turning. */
function daydream(level: number): number {
  return Math.max(0.04, 0.3 - level * 0.035);
}

function mover(column: number, row: number, way: Way): Mover {
  return { column, row, way, moving: false, along: 0 };
}

export function newGame(): State {
  const state: State = {
    phase: 'ready',
    level: 0,
    score: 0,
    lives: START_LIVES,
    clock: 0,
    squares: [],
    crumbsLeft: 0,
    crumbsAtStart: 0,
    mouse: mover(0, 0, 'left'),
    wanted: null,
    cats: [],
    cheeseLeft: 0,
    nips: 0,
    lull: true,
    lullChange: 0,
    tart: null,
    tartsGiven: 0,
    caughtLeft: 0,
  };
  prepareRoom(state, 0);
  return state;
}

export function nextRoom(state: State): void {
  prepareRoom(state, state.level + 1);
}

function prepareRoom(state: State, level: number): void {
  const room = roomFor(level);
  state.phase = 'ready';
  state.level = level;
  state.squares = room.rows.map((line) => [...line.replace(/[BM]/g, ' ')]);
  state.crumbsLeft = state.squares.flat().filter((square) => square === '.' || square === 'o').length;
  state.crumbsAtStart = state.crumbsLeft;
  state.tart = null;
  state.tartsGiven = 0;
  takePlaces(state);
}

function takePlaces(state: State): void {
  const room = roomFor(state.level);
  const [mouseColumn, mouseRow] = find(room, 'M');
  const [basketColumn, basketRow] = find(room, 'B');
  state.mouse = mover(mouseColumn, mouseRow, 'left');
  state.wanted = null;
  const gap = Math.max(1, 4 - state.level * 0.35);
  state.cats = CAT_NAMES.map((name, i) => ({
    ...mover(basketColumn, basketRow, 'up'),
    name,
    mood: 'asleep',
    sleepLeft: 0.6 + i * gap,
    sprinting: false,
  }));
  state.cheeseLeft = 0;
  state.nips = 0;
  state.lull = true;
  state.lullChange = 4;
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
    if (!state.wanted) {
      state.wanted = WAYS.find((way) => isOpen(state, state.mouse, way, true) && way !== 'up') ?? 'up';
    }
  }
}

/** Asks for a turn, which is remembered until there is somewhere to make it. */
export function turn(state: State, way: Way): void {
  if (state.phase === 'play' || state.phase === 'ready') {
    state.wanted = way;
  }
}

/** The square next door. Off one side is on at the other, through the mouse hole. */
export function nextTo(column: number, row: number, way: Way): readonly [number, number] {
  const [across, down] = MOVES[way];
  return [(column + across + COLUMNS) % COLUMNS, row + down];
}

function isOpen(state: State, from: { readonly column: number; readonly row: number }, way: Way, isMouse: boolean): boolean {
  const [column, row] = nextTo(from.column, from.row, way);
  const square = state.squares[row]?.[column] ?? '#';
  return square !== '#' && (isMouse || square !== '-');
}

export function waysFrom(state: State, column: number, row: number, isMouse: boolean): Way[] {
  return WAYS.filter((way) => isOpen(state, { column, row }, way, isMouse));
}

/** Where something is, part squares included. Through the mouse hole this can be just off either side. */
export function placeOf({ column, row, way, moving, along }: Mover): readonly [number, number] {
  if (!moving) {
    return [column, row];
  }
  const [across, down] = MOVES[way];
  return [column + across * along, row + down * along];
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'caught') {
    state.caughtLeft -= STEP;
    if (state.caughtLeft <= 0) {
      afterCaught(state, events);
    }
    return events;
  }
  if (state.phase !== 'play') {
    return events;
  }
  state.clock += STEP;
  changeMoods(state);
  moveMouse(state, events);
  for (const cat of state.cats) {
    moveCat(state, cat, random);
  }
  meetCats(state, events);
  offerTart(state, events);
  if (state.crumbsLeft === 0 && state.phase === 'play') {
    state.phase = 'cleared';
    state.score += POINTS.room;
    if ((state.level + 1) % LIFE_EVERY === 0) {
      state.lives = Math.min(MAX_LIVES, state.lives + 1);
    }
    events.push({ type: 'cleared' });
  }
  return events;
}

function afterCaught(state: State, events: GameEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  takePlaces(state);
  state.phase = 'play';
}

function changeMoods(state: State): void {
  if (state.cheeseLeft > 0) {
    state.cheeseLeft -= STEP;
    if (state.cheeseLeft <= 0) {
      for (const cat of state.cats) {
        if (cat.mood === 'bolting') {
          cat.mood = 'prowling';
        }
      }
    }
    return;
  }
  state.lullChange -= STEP;
  if (state.lullChange <= 0) {
    state.lull = !state.lull;
    state.lullChange = state.lull ? Math.max(0.8, 4 - state.level * 0.4) : 15 + state.level;
  }
}

function moveMouse(state: State, events: GameEvent[]): void {
  const { mouse } = state;
  const { wanted } = state;
  if (wanted && mouse.moving && wanted === BACK[mouse.way]) {
    turnBack(mouse);
  } else if (wanted && mouse.moving && wanted !== mouse.way && mouse.along < LATE_TURN && isOpen(state, mouse, wanted, true)) {
    mouse.way = wanted;
  }
  if (!mouse.moving) {
    chooseMouseWay(state);
  }
  if (!mouse.moving) {
    return;
  }
  mouse.along += MOUSE_SPEED * STEP;
  if (mouse.along < 1) {
    return;
  }
  const over = mouse.along - 1;
  if (mouse.column === 0 && mouse.way === 'left') {
    events.push({ type: 'hole' });
  } else if (mouse.column === COLUMNS - 1 && mouse.way === 'right') {
    events.push({ type: 'hole' });
  }
  arrive(mouse);
  eat(state, events);
  chooseMouseWay(state);
  if (mouse.moving) {
    mouse.along = over;
  }
}

function chooseMouseWay(state: State): void {
  const { mouse, wanted } = state;
  if (wanted && isOpen(state, mouse, wanted, true)) {
    mouse.way = wanted;
    mouse.moving = true;
  } else {
    mouse.moving = isOpen(state, mouse, mouse.way, true) && wanted !== null;
  }
}

function arrive(who: Mover): void {
  const [column, row] = nextTo(who.column, who.row, who.way);
  who.column = column;
  who.row = row;
  who.along = 0;
  who.moving = false;
}

function turnBack(who: Mover): void {
  const [column, row] = nextTo(who.column, who.row, who.way);
  who.column = column;
  who.row = row;
  who.way = BACK[who.way];
  who.along = 1 - who.along;
}

function eat(state: State, events: GameEvent[]): void {
  const { column, row } = state.mouse;
  const square = state.squares[row][column];
  if (square !== '.' && square !== 'o') {
    return;
  }
  state.squares[row][column] = ' ';
  state.crumbsLeft--;
  if (square === '.') {
    state.score += POINTS.crumb;
    events.push({ type: 'crumb' });
    return;
  }
  state.score += POINTS.cheese;
  state.cheeseLeft = cheeseSeconds(state.level);
  state.nips = 0;
  for (const cat of state.cats) {
    if (cat.mood === 'prowling') {
      cat.mood = 'bolting';
      cat.sprinting = false;
      if (cat.moving) {
        turnBack(cat);
      }
    }
  }
  events.push({ type: 'cheese', column, row, points: POINTS.cheese });
}

function speedOf(state: State, cat: Cat): number {
  if (cat.mood === 'fleeing') {
    return 11;
  }
  const speed = catSpeed(state.level);
  if (cat.mood === 'bolting') {
    return speed * 0.6;
  }
  if (cat.sprinting) {
    return speed * 1.18;
  }
  // Marmalade gets impatient when there is little left to steal.
  if (cat.name === 'marmalade' && state.crumbsLeft < state.crumbsAtStart * 0.2) {
    return speed * 1.08;
  }
  return speed;
}

function moveCat(state: State, cat: Cat, random: Random): void {
  if (cat.mood === 'asleep') {
    cat.sleepLeft -= STEP;
    if (cat.sleepLeft <= 0) {
      cat.mood = 'prowling';
    }
    return;
  }
  if (!cat.moving) {
    chooseCatWay(state, cat, random);
  }
  cat.along += speedOf(state, cat) * STEP;
  if (cat.along < 1) {
    return;
  }
  const over = cat.along - 1;
  arrive(cat);
  const [basketColumn, basketRow] = find(roomFor(state.level), 'B');
  if (cat.mood === 'fleeing' && cat.column === basketColumn && cat.row === basketRow) {
    cat.mood = 'asleep';
    cat.sleepLeft = SLEEP_AFTER_NIP;
    return;
  }
  chooseCatWay(state, cat, random);
  cat.along = over;
}

function chooseCatWay(state: State, cat: Cat, random: Random): void {
  const ways = waysFrom(state, cat.column, cat.row, false);
  // Cats don't turn round in a passage, so you can tell where one is going.
  const onward = cat.along === 0 && !cat.moving ? ways.filter((way) => way !== BACK[cat.way]) : ways;
  const options = onward.length > 0 ? onward : ways;
  cat.moving = true;
  cat.sprinting = cat.name === 'scamp' && cat.mood === 'prowling' && seesMouse(state, cat);
  if (options.length === 1) {
    cat.way = options[0];
    return;
  }
  const wanders = cat.name === 'scamp' && !cat.sprinting;
  if (cat.mood === 'prowling' && (wanders || random() < daydream(state.level))) {
    cat.way = options[Math.floor(random() * options.length)];
    return;
  }
  const [column, row] = targetOf(state, cat);
  const far = distancesTo(state, column, row);
  const away = cat.mood === 'bolting';
  let best = options[0];
  let bestScore = Infinity;
  for (const way of options) {
    const [c, r] = nextTo(cat.column, cat.row, way);
    const steps = far[r * COLUMNS + c];
    const score = away ? -steps : steps;
    if (score < bestScore) {
      bestScore = score;
      best = way;
    }
  }
  cat.way = best;
}

const CORNERS: Readonly<Record<CatName, readonly [number, number]>> = {
  marmalade: [13, 1],
  soot: [1, 1],
  duchess: [13, 21],
  scamp: [1, 21],
};

/** Where a cat is making for. */
export function targetOf(state: State, cat: Cat): readonly [number, number] {
  const { mouse } = state;
  const here: readonly [number, number] = [mouse.column, mouse.row];
  if (cat.mood === 'fleeing') {
    return find(roomFor(state.level), 'B');
  }
  if (cat.mood === 'bolting') {
    return here;
  }
  if (state.lull) {
    return CORNERS[cat.name];
  }
  if (cat.name === 'soot') {
    return aheadOf(state, 5);
  }
  if (cat.name === 'duchess') {
    const near = Math.abs(cat.column - mouse.column) + Math.abs(cat.row - mouse.row) <= SPOT_RANGE;
    return near ? here : cheeseToGuard(state) ?? here;
  }
  return here;
}

/** The square the mouse will get to if it carries straight on, up to so many squares away. */
function aheadOf(state: State, squares: number): readonly [number, number] {
  let at = { column: state.mouse.column, row: state.mouse.row };
  for (let i = 0; i < squares && isOpen(state, at, state.mouse.way, false); i++) {
    const [column, row] = nextTo(at.column, at.row, state.mouse.way);
    at = { column, row };
  }
  return [at.column, at.row];
}

/** The cheese nearest to the mouse, if there is any left. */
function cheeseToGuard(state: State): readonly [number, number] | null {
  let best: readonly [number, number] | null = null;
  let least = Infinity;
  state.squares.forEach((line, row) =>
    line.forEach((square, column) => {
      const far = Math.abs(column - state.mouse.column) + Math.abs(row - state.mouse.row);
      if (square === 'o' && far < least) {
        least = far;
        best = [column, row];
      }
    }),
  );
  return best;
}

function seesMouse(state: State, cat: Cat): boolean {
  if (state.lull) {
    return false;
  }
  return WAYS.some((way) => {
    if (way === BACK[cat.way]) {
      return false;
    }
    let at = { column: cat.column, row: cat.row };
    for (let i = 0; i < 8 && isOpen(state, at, way, false); i++) {
      const [column, row] = nextTo(at.column, at.row, way);
      at = { column, row };
      if (column === state.mouse.column && row === state.mouse.row) {
        cat.way = way;
        return true;
      }
    }
    return false;
  });
}

/** How many squares a cat must run from anywhere to one place. */
export function distancesTo(state: State, column: number, row: number, isMouse = false): number[] {
  const far = Array<number>(COLUMNS * ROWS).fill(Infinity);
  let from: readonly [number, number] = [column, row];
  if (!isMouse && column === 0) {
    from = [1, row];
  } else if (!isMouse && column === COLUMNS - 1) {
    from = [COLUMNS - 2, row];
  }
  far[from[1] * COLUMNS + from[0]] = 0;
  const queue = [from];
  for (const [c, r] of queue) {
    for (const way of WAYS) {
      if (!isOpen(state, { column: c, row: r }, way, isMouse)) {
        continue;
      }
      const [nc, nr] = nextTo(c, r, way);
      if (far[nr * COLUMNS + nc] === Infinity) {
        far[nr * COLUMNS + nc] = far[r * COLUMNS + c] + 1;
        queue.push([nc, nr]);
      }
    }
  }
  return far;
}

function meetCats(state: State, events: GameEvent[]): void {
  const [x, y] = placeOf(state.mouse);
  for (const cat of state.cats) {
    if (cat.mood === 'asleep' || cat.mood === 'fleeing') {
      continue;
    }
    const [catX, catY] = placeOf(cat);
    if (Math.abs(catX - x) + Math.abs(catY - y) > TOUCH) {
      continue;
    }
    if (cat.mood === 'bolting') {
      const points = POINTS.nip * 2 ** state.nips;
      state.nips++;
      state.score += points;
      cat.mood = 'fleeing';
      events.push({ type: 'nip', column: catX, row: catY, points });
    } else {
      state.phase = 'caught';
      state.caughtLeft = CAUGHT_SECONDS;
      events.push({ type: 'caught' });
      return;
    }
  }
}

/** Twice a room, a jam tart cools by the basket for a while. */
function offerTart(state: State, events: GameEvent[]): void {
  const { tart, mouse } = state;
  if (tart) {
    tart.left -= STEP;
    if (mouse.column === tart.column && mouse.row === tart.row) {
      const points = 100 * Math.min(10, state.level + 1);
      state.score += points;
      state.tart = null;
      events.push({ type: 'tart', column: tart.column, row: tart.row, points });
    } else if (tart.left <= 0) {
      state.tart = null;
    }
    return;
  }
  const gone = progress(state);
  if ((state.tartsGiven === 0 && gone > 0.3) || (state.tartsGiven === 1 && gone > 0.7)) {
    const [column, row] = find(roomFor(state.level), 'B');
    state.tartsGiven++;
    state.tart = { column, row, left: TART_SECONDS };
  }
}

/** How much of the room has been cleared, 0 to 1. */
export function progress(state: State): number {
  return 1 - state.crumbsLeft / state.crumbsAtStart;
}
