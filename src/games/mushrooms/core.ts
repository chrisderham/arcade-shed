// The rules of Mind the Mushrooms, with nothing about drawing, sound or touch, so they can be tested on their own.
// Ants wind down through the mushrooms towards your picnic. You are a squirrel, throwing acorns up at them.
// Distances are in world units: the wood is always 400 x 720. Times are in seconds.

export const WORLD = { width: 400, height: 720 } as const;
export const STEP = 1 / 120;
const TOP = 60;
export const CELL = 20;
export const COLUMNS = 20;
export const ROWS = 32;
/** The squirrel can go as far up as this row, and ants that reach the bottom wander about below it. */
export const CLEARING = 25;

const PLAYER = { least: TOP + CLEARING * CELL + 12, most: TOP + ROWS * CELL - 10, margin: 13, speed: 760 } as const;
const PLAYER_REACH = 15;
/** One acorn at a time, so getting closer means throwing faster. */
const SHOT = { speed: 960, every: 0.16, most: 1 } as const;

const START_LIVES = 3;
const MAX_LIVES = 6;
const LIFE_EVERY = 12000;
const HIT_SECONDS = 1.1;
const SAFE_SECONDS = 2;

export const TOUGHNESS = 4;
const START_MUSHROOMS = 36;
const FEW_BELOW = 5;
const MOST_STRAYS = 4;

const POINTS = { ant: 10, leader: 100, mushroom: 1, mended: 5, wasp: 300, toad: 500, puffball: 200, wave: 250 } as const;

export type Random = () => number;
export type Phase = 'ready' | 'play' | 'hit' | 'cleared' | 'over';
export type VisitorKind = 'wasp' | 'toad' | 'puffball';

export interface Cell {
  readonly column: number;
  readonly row: number;
}

/** A line of ants. The first leads, and each of the others steps where the one in front has just been. */
export interface Line {
  cells: Cell[];
  before: Cell[];
  way: -1 | 1;
  /** Still working down the wood; otherwise climbing back up the clearing. */
  down: boolean;
  /** Has eaten a toadstool, and is running straight down. */
  dizzy: boolean;
}

export interface Mushroom {
  readonly column: number;
  readonly row: number;
  /** Hits left. */
  left: number;
  toadstool: boolean;
}

export interface Visitor {
  readonly kind: VisitorKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hits: number;
  /** Seconds until a wasp changes its mind. */
  turn: number;
}

export interface Shot {
  readonly x: number;
  y: number;
}

export interface State {
  phase: Phase;
  /** Counts from 0. */
  wave: number;
  score: number;
  lives: number;
  nextLife: number;
  x: number;
  y: number;
  /** Where the squirrel has been asked to go. */
  toX: number;
  toY: number;
  safe: number;
  hitLeft: number;
  shotWait: number;
  shots: Shot[];
  lines: Line[];
  /** 0 to 1: how far the ants are from one cell to the next. */
  stride: number;
  /** Ants in the wave to start with. */
  total: number;
  mushrooms: Map<number, Mushroom>;
  visitors: Visitor[];
  waits: Record<VisitorKind, number>;
  /** How long there have been ants in the clearing. */
  lingering: number;
  strays: number;
}

export type GameEvent =
  | { readonly type: 'throw' | 'hit' | 'over' | 'stray' | 'life' }
  | { readonly type: 'ant'; readonly x: number; readonly y: number; readonly points: number; readonly leader: boolean; readonly split: boolean }
  | { readonly type: 'chip' | 'picked'; readonly x: number; readonly y: number }
  | { readonly type: 'visitor'; readonly kind: VisitorKind; readonly x: number; readonly y: number }
  | { readonly type: 'seen-off'; readonly kind: VisitorKind; readonly x: number; readonly y: number; readonly points: number }
  | { readonly type: 'cleared'; readonly bonus: number };

export function cellX(column: number): number {
  return (column + 0.5) * CELL;
}

export function cellY(row: number): number {
  return TOP + (row + 0.5) * CELL;
}

export function keyOf(column: number, row: number): number {
  return row * 100 + column;
}

/** Seconds an ant takes to go from one cell to the next. */
export function strideSeconds(wave: number): number {
  return Math.max(0.07, 0.155 - wave * 0.008);
}

export function newGame(random: Random): State {
  const state: State = {
    phase: 'ready',
    wave: 0,
    score: 0,
    lives: START_LIVES,
    nextLife: LIFE_EVERY,
    x: WORLD.width / 2,
    y: 660,
    toX: WORLD.width / 2,
    toY: 660,
    safe: 0,
    hitLeft: 0,
    shotWait: 0,
    shots: [],
    lines: [],
    stride: 0,
    total: 0,
    mushrooms: new Map(),
    visitors: [],
    waits: { wasp: 0, toad: 0, puffball: 0 },
    lingering: 0,
    strays: 0,
  };
  grow(state, START_MUSHROOMS, random);
  prepareWave(state, 0, random);
  return state;
}

export function nextWave(state: State, random: Random): void {
  grow(state, 5, random);
  prepareWave(state, state.wave + 1, random);
}

function grow(state: State, count: number, random: Random): void {
  for (let i = 0; i < count; i++) {
    plant(state, Math.floor(random() * COLUMNS), 2 + Math.floor(random() * 25));
  }
}

function plant(state: State, column: number, row: number): void {
  const inside = column >= 0 && column < COLUMNS && row >= 1 && row < ROWS;
  if (inside && !state.mushrooms.has(keyOf(column, row))) {
    state.mushrooms.set(keyOf(column, row), { column, row, left: TOUGHNESS, toadstool: false });
  }
}

function prepareWave(state: State, wave: number, random: Random): void {
  state.phase = 'ready';
  state.wave = wave;
  state.total = Math.min(24, 12 + wave);
  state.waits = { wasp: 9 + random() * 5, toad: 14 + random() * 8, puffball: 10 };
  sendAnts(state, state.total, random);
}

/** From the third wave they come in two lines, one from each side. */
function sendAnts(state: State, count: number, random: Random): void {
  state.lines = [];
  state.shots = [];
  state.visitors = [];
  state.stride = 0;
  state.lingering = 0;
  state.strays = 0;
  if (state.wave >= 2 && count >= 6) {
    const second = Math.floor(count / 3);
    state.lines.push(newLine(count - second, 1, 0), newLine(second, -1, 0));
  } else {
    state.lines.push(newLine(count, random() < 0.5 ? 1 : -1, 0));
  }
}

function newLine(count: number, way: -1 | 1, row: number): Line {
  const from = way === 1 ? -1 : COLUMNS;
  const cells = Array.from({ length: count }, (_, i) => ({ column: from - way * i, row }));
  return { cells, before: cells, way, down: true, dizzy: false };
}

export function start(state: State): void {
  if (state.phase === 'ready') {
    state.phase = 'play';
  }
}

export function sendTo(state: State, x: number, y: number): void {
  state.toX = Math.min(WORLD.width - PLAYER.margin, Math.max(PLAYER.margin, x));
  state.toY = Math.min(PLAYER.most, Math.max(PLAYER.least, y));
}

/** Where an ant is just now, between one cell and the next. */
export function antAt(state: State, line: Line, which: number): { x: number; y: number } {
  const from = line.before[which];
  const to = line.cells[which];
  return {
    x: cellX(from.column + (to.column - from.column) * state.stride),
    y: cellY(from.row + (to.row - from.row) * state.stride),
  };
}

/** Moves the game on by one STEP and says what happened in it. */
export function step(state: State, random: Random): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.phase === 'hit') {
    state.hitLeft -= STEP;
    if (state.hitLeft <= 0) {
      afterHit(state, random, events);
    }
    return events;
  }
  if (state.phase !== 'play') {
    return events;
  }
  state.safe = Math.max(0, state.safe - STEP);
  movePlayer(state);
  throwAcorns(state, events);
  marchAnts(state);
  bringStrays(state, random, events);
  bringVisitors(state, random, events);
  moveVisitors(state, random);
  moveShots(state, events);
  touch(state, events);
  if (state.score >= state.nextLife) {
    state.nextLife += LIFE_EVERY;
    if (state.lives < MAX_LIVES) {
      state.lives++;
      events.push({ type: 'life' });
    }
  }
  if (state.phase === 'play' && state.lines.length === 0) {
    const bonus = POINTS.wave * (state.wave + 1);
    state.score += bonus;
    state.phase = 'cleared';
    state.visitors = [];
    state.shots = [];
    events.push({ type: 'cleared', bonus });
  }
  return events;
}

function movePlayer(state: State): void {
  const dx = state.toX - state.x;
  const dy = state.toY - state.y;
  const distance = Math.hypot(dx, dy);
  const reach = PLAYER.speed * STEP;
  if (distance <= reach) {
    state.x = state.toX;
    state.y = state.toY;
  } else {
    state.x += (dx / distance) * reach;
    state.y += (dy / distance) * reach;
  }
}

function throwAcorns(state: State, events: GameEvent[]): void {
  state.shotWait -= STEP;
  if (state.shotWait <= 0 && state.shots.length < SHOT.most) {
    state.shotWait = SHOT.every;
    state.shots.push({ x: state.x, y: state.y - 18 });
    events.push({ type: 'throw' });
  }
}

function marchAnts(state: State): void {
  state.stride += STEP / strideSeconds(state.wave);
  if (state.stride < 1) {
    return;
  }
  state.stride -= 1;
  for (const line of state.lines) {
    line.before = line.cells;
    line.cells = [nextCell(state, line), ...line.cells.slice(0, -1)];
  }
}

function nextCell(state: State, line: Line): Cell {
  const { column, row } = line.cells[0];
  if (line.dizzy) {
    if (row + 1 < ROWS) {
      return { column, row: row + 1 };
    }
    line.dizzy = false;
    line.down = false;
  }
  const ahead = column + line.way;
  const entering = column < 0 || column >= COLUMNS;
  const wall = !entering && (ahead < 0 || ahead >= COLUMNS);
  const mushroom = state.mushrooms.get(keyOf(ahead, row));
  if (!wall && !mushroom) {
    return { column: ahead, row };
  }
  if (mushroom?.toadstool) {
    line.dizzy = true;
  }
  line.way = line.way === 1 ? -1 : 1;
  if (line.down && row + 1 >= ROWS) {
    line.down = false;
  } else if (!line.down && row <= CLEARING) {
    line.down = true;
  }
  return { column, row: line.down ? row + 1 : row - 1 };
}

/** If ants are left to wander in the clearing, others come to join them. */
function bringStrays(state: State, random: Random, events: GameEvent[]): void {
  if (!state.lines.some((line) => line.cells[0].row >= CLEARING)) {
    state.lingering = 0;
    return;
  }
  state.lingering += STEP;
  if (state.lingering > 7 && state.strays < MOST_STRAYS) {
    state.lingering = 0;
    state.strays++;
    state.lines.push(newLine(1, random() < 0.5 ? 1 : -1, CLEARING));
    events.push({ type: 'stray' });
  }
}

function bringVisitors(state: State, random: Random, events: GameEvent[]): void {
  const come = (kind: VisitorKind, x: number, y: number, vx: number, vy: number, hits: number) => {
    state.visitors.push({ kind, x, y, vx, vy, hits, turn: 0.6 });
    events.push({ type: 'visitor', kind, x, y });
  };
  const here = (kind: VisitorKind) => state.visitors.some((visitor) => visitor.kind === kind);
  const due = (kind: VisitorKind): boolean => {
    if (!here(kind)) {
      state.waits[kind] -= STEP;
    }
    return state.waits[kind] <= 0;
  };
  const way = random() < 0.5 ? 1 : -1;
  const side = way === 1 ? -14 : WORLD.width + 14;
  if (due('wasp')) {
    state.waits.wasp = Math.max(5, 13 - state.wave * 0.7) * (0.7 + random() * 0.6);
    const speed = Math.min(190, 105 + state.wave * 9);
    come('wasp', side, 570 + random() * 40, way * speed, speed * 0.9, 1);
  }
  if (state.wave >= 1 && due('toad')) {
    state.waits.toad = 15 + random() * 10;
    come('toad', side, cellY(4 + Math.floor(random() * 14)), way * Math.min(130, 68 + state.wave * 6), 0, 1);
  }
  if (state.wave >= 1 && due('puffball')) {
    state.waits.puffball = 5 + random() * 4;
    const below = [...state.mushrooms.values()].filter(({ row }) => row >= CLEARING - 4).length;
    if (below < FEW_BELOW) {
      come('puffball', cellX(Math.floor(random() * COLUMNS)), TOP, 0, 210, 2);
    }
  }
}

function moveVisitors(state: State, random: Random): void {
  state.visitors = state.visitors.filter((visitor) => {
    const rowBefore = Math.floor((visitor.y - TOP) / CELL);
    visitor.x += visitor.vx * STEP;
    visitor.y += visitor.vy * STEP;
    const column = Math.floor(visitor.x / CELL);
    const row = Math.floor((visitor.y - TOP) / CELL);
    if (visitor.kind === 'wasp') {
      visitor.turn -= STEP;
      if (visitor.y < 540 || visitor.y > PLAYER.most) {
        visitor.vy = -visitor.vy;
        visitor.y = Math.min(PLAYER.most, Math.max(540, visitor.y));
      } else if (visitor.turn <= 0) {
        visitor.turn = 0.5 + random() * 0.8;
        // It would rather go for the squirrel than not, so it doesn't pay to sit still.
        const towards = Math.sign(state.y - visitor.y) || 1;
        visitor.vy = Math.abs(visitor.vy) * towards;
        if (random() < 0.3) {
          visitor.vy = -visitor.vy;
        }
      }
      state.mushrooms.delete(keyOf(column, row));
    } else if (visitor.kind === 'toad') {
      const under = state.mushrooms.get(keyOf(column, row));
      if (under) {
        under.toadstool = true;
      }
    } else if (row !== rowBefore && row > 2 && random() < 0.4) {
      plant(state, column, row);
    }
    return visitor.x > -20 && visitor.x < WORLD.width + 20 && visitor.y < WORLD.height;
  });
}

function moveShots(state: State, events: GameEvent[]): void {
  state.shots = state.shots.filter((shot) => {
    shot.y -= SHOT.speed * STEP;
    return shot.y > TOP - 6 && !hitVisitor(state, shot, events) && !hitAnt(state, shot, events) && !hitMushroom(state, shot, events);
  });
}

function hitVisitor(state: State, shot: Shot, events: GameEvent[]): boolean {
  const visitor = state.visitors.find(({ x, y }) => Math.abs(x - shot.x) < 15 && Math.abs(y - shot.y) < 14);
  if (!visitor) {
    return false;
  }
  visitor.hits--;
  if (visitor.hits <= 0) {
    let points: number = POINTS[visitor.kind];
    if (visitor.kind === 'wasp' && state.y - visitor.y < 90) {
      // Braver, so worth more.
      points *= 2;
    }
    state.score += points;
    state.visitors = state.visitors.filter((other) => other !== visitor);
    events.push({ type: 'seen-off', kind: visitor.kind, x: visitor.x, y: visitor.y, points });
  }
  return true;
}

function hitAnt(state: State, shot: Shot, events: GameEvent[]): boolean {
  for (const line of state.lines) {
    for (let i = 0; i < line.cells.length; i++) {
      const at = antAt(state, line, i);
      if (Math.abs(at.x - shot.x) < 12 && Math.abs(at.y - shot.y) < 11) {
        breakLine(state, line, i, at, events);
        return true;
      }
    }
  }
  return false;
}

/** The ant turns into a mushroom, and the ones behind it become a line of their own. */
function breakLine(state: State, line: Line, which: number, at: { x: number; y: number }, events: GameEvent[]): void {
  const leader = which === 0;
  const points = leader ? POINTS.leader : POINTS.ant;
  state.score += points;
  const { column, row } = line.cells[which];
  const rear: Line = {
    cells: line.cells.slice(which + 1),
    before: line.before.slice(which + 1),
    way: line.way,
    down: line.down,
    dizzy: false,
  };
  if (rear.cells.length > 0) {
    // It may still be on the row above, going the other way.
    const towards = Math.sign(column - rear.cells[0].column);
    if (towards !== 0) {
      rear.way = towards as -1 | 1;
    }
  }
  line.cells = line.cells.slice(0, which);
  line.before = line.before.slice(0, which);
  state.lines = [...state.lines, rear].filter((each) => each.cells.length > 0);
  plant(state, column, row);
  events.push({ type: 'ant', x: at.x, y: at.y, points, leader, split: !leader && rear.cells.length > 0 });
}

function hitMushroom(state: State, shot: Shot, events: GameEvent[]): boolean {
  const key = keyOf(Math.floor(shot.x / CELL), Math.floor((shot.y - TOP) / CELL));
  const mushroom = state.mushrooms.get(key);
  if (!mushroom) {
    return false;
  }
  mushroom.left--;
  const at = { x: cellX(mushroom.column), y: cellY(mushroom.row) };
  if (mushroom.left > 0) {
    events.push({ type: 'chip', ...at });
  } else {
    state.mushrooms.delete(key);
    state.score += POINTS.mushroom;
    events.push({ type: 'picked', ...at });
  }
  return true;
}

function touch(state: State, events: GameEvent[]): void {
  if (state.safe > 0) {
    return;
  }
  const near = (x: number, y: number) => Math.hypot(x - state.x, y - state.y) < PLAYER_REACH;
  const ant = state.lines.some((line) =>
    line.cells.some((_, i) => {
      const at = antAt(state, line, i);
      return near(at.x, at.y);
    }),
  );
  if (ant || state.visitors.some((visitor) => near(visitor.x, visitor.y))) {
    state.phase = 'hit';
    state.hitLeft = HIT_SECONDS;
    events.push({ type: 'hit' });
  }
}

function afterHit(state: State, random: Random, events: GameEvent[]): void {
  state.lives--;
  if (state.lives <= 0) {
    state.phase = 'over';
    events.push({ type: 'over' });
    return;
  }
  // Damaged mushrooms grow back, and the ants that are left start again from the top.
  for (const mushroom of state.mushrooms.values()) {
    if (mushroom.left < TOUGHNESS || mushroom.toadstool) {
      mushroom.left = TOUGHNESS;
      mushroom.toadstool = false;
      state.score += POINTS.mended;
    }
  }
  const left = state.lines.reduce((sum, line) => sum + line.cells.length, 0);
  sendAnts(state, Math.min(state.total, Math.max(3, left)), random);
  state.x = WORLD.width / 2;
  state.y = 660;
  sendTo(state, state.x, state.y);
  state.safe = SAFE_SECONDS;
  state.phase = 'play';
}

/** How much of the wave is gone, 0 to 1. */
export function progress(state: State): number {
  const left = state.lines.reduce((sum, line) => sum + line.cells.length, 0);
  return Math.max(0, 1 - left / state.total);
}
