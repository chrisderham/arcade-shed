// The pinball table: where every wall, stall and post is. Distances are in world units, on a 400 x 720 table.

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Wall {
  readonly from: Point;
  readonly to: Point;
  /** The slings kick, and the cake stall counts what hits it. */
  readonly kind: 'wall' | 'sling' | 'cakes';
}

export const BALL_RADIUS = 8;
export const LEFT = 12;
export const RIGHT = 388;
/** The wall between the table and the launch lane. */
export const LANE_X = 360;
export const LANE_FLOOR = 700;
export const PLUNGER = { x: 374, y: LANE_FLOOR - BALL_RADIUS } as const;
export const ARCH = { x: 200, y: 250, radius: 188 } as const;
export const DRAIN_Y = 716;

/** Everything below the arch is the same on both sides of this line. */
export const MIDDLE = 186;
export const FLIPPER = { length: 62, y: 610, reach: 70, rest: 0.5, up: -0.55, thick: 9, tip: 5 } as const;

/** The coconut shy. */
export const COCONUTS: readonly Point[] = [
  { x: 128, y: 240 },
  { x: 244, y: 240 },
  { x: 186, y: 306 },
];
export const COCONUT_RADIUS = 20;

/** The cake stall stands against the right-hand wall. */
export const CAKES = { x: 350, top: 338, each: 38, count: 3 } as const;

export const TOMBOLA = { x: 186, y: 172, radius: 13 } as const;

/** The duck pond's channel runs up the left-hand wall. */
export const DUCKS = { x: 48, top: 296, bottom: 404, line: 350 } as const;

const line = (x1: number, y1: number, x2: number, y2: number, kind: Wall['kind'] = 'wall'): Wall => ({
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
  kind,
});

/** The same wall on the other side of the table. */
const mirror = ({ from, to, kind }: Wall): Wall => line(2 * MIDDLE - from.x, from.y, 2 * MIDDLE - to.x, to.y, kind);

function arch(): Wall[] {
  const pieces = 32;
  const at = (i: number): Point => {
    const angle = Math.PI + (Math.PI * i) / pieces;
    return { x: ARCH.x + Math.cos(angle) * ARCH.radius, y: ARCH.y + Math.sin(angle) * ARCH.radius };
  };
  return Array.from({ length: pieces }, (_, i) => ({ from: at(i), to: at(i + 1), kind: 'wall' as const }));
}

/** The slings and guides on the left; the right-hand side is a mirror image. */
const LEFT_SIDE: readonly Wall[] = [
  line(33, 490, 33, 562),
  line(33, 562, 110, 604),
  line(74, 486, 74, 545),
  line(74, 545, 112, 567),
  line(74, 486, 112, 567, 'sling'),
];

export const WALLS: readonly Wall[] = [
  ...arch(),
  line(LEFT, ARCH.y, LEFT, 740),
  line(RIGHT, ARCH.y, RIGHT, 740),
  line(LANE_X, 200, LANE_X, 740),
  line(LANE_X, LANE_FLOOR, RIGHT, LANE_FLOOR),
  line(DUCKS.x, DUCKS.top, DUCKS.x, DUCKS.bottom),
  // Turns a ball coming out of the pond away from the gutter.
  line(LEFT, 424, 30, 442),
  line(LANE_X, 314, CAKES.x, CAKES.top),
  line(CAKES.x, CAKES.top, CAKES.x, CAKES.top + CAKES.each * CAKES.count, 'cakes'),
  // The same on this side.
  line(CAKES.x, CAKES.top + CAKES.each * CAKES.count, 342, 468),
  line(342, 468, LANE_X, 480),
  ...LEFT_SIDE,
  ...LEFT_SIDE.map(mirror),
];

/** Shuts behind the ball once it has left the launch lane. It slopes, so nothing can rest on it. */
export const GATE: Wall = line(LANE_X, 200, 378, 184);
