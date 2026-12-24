// The places to land in. Distances are in world units, with y downwards as in the picture.
//   ground   points along the ground, left to right; it is straight between them
//   fields   where to land: the middle and the width. The ground must be flat there.
//   things   what to keep clear of; `h` is how tall. Wires run between one pylon and the next.
//   winds    how fast the air moves in each layer, from the top of the sky down to `to`. Minus blows left.
//   geese    a skein that crosses at this height again and again

export interface Field {
  readonly x: number;
  readonly width: number;
}

export type ThingKind = 'tree' | 'pylon' | 'barn' | 'church';

export interface Thing {
  readonly kind: ThingKind;
  readonly x: number;
  readonly h: number;
}

export interface Wind {
  readonly to: number;
  readonly speed: number;
}

export interface Place {
  readonly name: string;
  readonly start: number;
  readonly ground: readonly (readonly [number, number])[];
  readonly fields: readonly Field[];
  readonly things: readonly Thing[];
  readonly winds: readonly Wind[];
  readonly geese?: { readonly y: number; readonly speed: number };
}

/** The bottom layer of wind reaches the ground. */
export const GROUND = 720;

export const PLACES: readonly Place[] = [
  {
    name: 'Long Meadow',
    start: 70,
    ground: [[0, 590], [400, 590]],
    fields: [{ x: 200, width: 100 }, { x: 335, width: 80 }],
    things: [{ kind: 'tree', x: 118, h: 60 }, { kind: 'tree', x: 268, h: 72 }],
    winds: [{ to: 300, speed: 8 }, { to: GROUND, speed: 0 }],
  },
  {
    name: 'Mill Hill',
    start: 330,
    ground: [[0, 600], [120, 600], [170, 530], [260, 530], [310, 600], [400, 600]],
    fields: [{ x: 215, width: 74 }, { x: 60, width: 84 }, { x: 352, width: 70 }],
    things: [{ kind: 'tree', x: 128, h: 58 }, { kind: 'tree', x: 300, h: 46 }],
    winds: [{ to: 260, speed: -20 }, { to: GROUND, speed: 9 }],
  },
  {
    name: 'Church Green',
    start: 60,
    ground: [[0, 580], [160, 580], [200, 605], [400, 605]],
    fields: [{ x: 60, width: 76 }, { x: 262, width: 62 }, { x: 356, width: 64 }],
    things: [{ kind: 'church', x: 160, h: 120 }, { kind: 'tree', x: 309, h: 74 }],
    winds: [{ to: 230, speed: 22 }, { to: 400, speed: -16 }, { to: GROUND, speed: 0 }],
  },
  {
    name: 'Pylon Valley',
    start: 200,
    ground: [[0, 540], [90, 540], [140, 605], [270, 605], [320, 540], [400, 540]],
    fields: [{ x: 46, width: 64 }, { x: 205, width: 58 }, { x: 358, width: 58 }],
    things: [{ kind: 'pylon', x: 100, h: 105 }, { kind: 'pylon', x: 150, h: 130 }, { kind: 'barn', x: 262, h: 48 }, { kind: 'tree', x: 312, h: 66 }],
    winds: [{ to: 240, speed: -26 }, { to: 420, speed: 18 }, { to: GROUND, speed: -6 }],
  },
  {
    name: 'Goose Fair',
    start: 340,
    ground: [[0, 600], [150, 600], [190, 560], [300, 560], [330, 600], [400, 600]],
    fields: [{ x: 46, width: 62 }, { x: 246, width: 54 }, { x: 364, width: 56 }],
    things: [{ kind: 'barn', x: 118, h: 52 }, { kind: 'tree', x: 188, h: 58 }, { kind: 'tree', x: 312, h: 72 }],
    winds: [{ to: 220, speed: 26 }, { to: 380, speed: -24 }, { to: GROUND, speed: 8 }],
    geese: { y: 270, speed: 62 },
  },
  {
    name: 'Power Lines',
    start: 50,
    ground: [[0, 590], [130, 590], [170, 610], [400, 610]],
    fields: [{ x: 55, width: 54 }, { x: 206, width: 52 }, { x: 354, width: 48 }],
    things: [{ kind: 'church', x: 108, h: 108 }, { kind: 'tree', x: 157, h: 70 }, { kind: 'pylon', x: 256, h: 128 }, { kind: 'pylon', x: 306, h: 128 }],
    winds: [{ to: 230, speed: 30 }, { to: 390, speed: -26 }, { to: GROUND, speed: 10 }],
  },
  {
    name: 'The Gorge',
    start: 60,
    ground: [[0, 500], [100, 500], [142, 612], [258, 612], [300, 500], [400, 500]],
    fields: [{ x: 48, width: 50 }, { x: 200, width: 48 }, { x: 352, width: 46 }],
    things: [{ kind: 'tree', x: 100, h: 56 }, { kind: 'church', x: 304, h: 104 }],
    winds: [{ to: 220, speed: -30 }, { to: 370, speed: 30 }, { to: GROUND, speed: -12 }],
    geese: { y: 250, speed: -74 },
  },
  {
    name: 'Home Farm',
    start: 340,
    ground: [[0, 605], [110, 605], [150, 550], [240, 550], [280, 605], [400, 605]],
    fields: [{ x: 40, width: 48 }, { x: 194, width: 44 }, { x: 352, width: 42 }],
    things: [{ kind: 'barn', x: 104, h: 56 }, { kind: 'church', x: 148, h: 98 }, { kind: 'tree', x: 243, h: 88 }, { kind: 'tree', x: 300, h: 84 }],
    winds: [{ to: 210, speed: 34 }, { to: 350, speed: -32 }, { to: GROUND, speed: 12 }],
    geese: { y: 240, speed: 80 },
  },
];
