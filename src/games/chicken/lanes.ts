// The lanes the hen has to cross, for each farm. Speeds are world units a second; minus is right to left.
// `at` is where each vehicle or float starts, measured along the lane's loop (see LOOP in core.ts).

export type Vehicle = 'tractor' | 'car' | 'quad' | 'combine' | 'lorry';
export type Float = 'log' | 'ducks';

export interface Lane {
  readonly kind: Vehicle | Float;
  readonly speed: number;
  readonly width: number;
  readonly at: readonly number[];
  /** Which of the ducks dive, by their place in `at`. */
  readonly dives?: readonly number[];
}

export interface Farm {
  readonly name: string;
  /** Five lanes, nearest first. */
  readonly road: readonly Lane[];
  /** Five lanes, nearest first. */
  readonly stream: readonly Lane[];
}

export const FARMS: readonly Farm[] = [
  {
    name: 'Mill Lane',
    road: [
      { kind: 'tractor', speed: -34, width: 56, at: [0, 210, 420] },
      { kind: 'car', speed: 52, width: 46, at: [40, 250, 440] },
      { kind: 'quad', speed: -78, width: 34, at: [0, 300] },
      { kind: 'tractor', speed: 42, width: 56, at: [60, 330] },
      { kind: 'lorry', speed: -56, width: 98, at: [0, 310] },
    ],
    stream: [
      { kind: 'ducks', speed: -36, width: 102, at: [0, 200, 400] },
      { kind: 'log', speed: 34, width: 110, at: [30, 230, 430] },
      { kind: 'log', speed: 56, width: 170, at: [0, 300] },
      { kind: 'ducks', speed: -44, width: 102, at: [60, 260, 460], dives: [1] },
      { kind: 'log', speed: 42, width: 130, at: [0, 210, 410] },
    ],
  },
  {
    name: 'Market Day',
    road: [
      { kind: 'car', speed: -52, width: 46, at: [0, 140, 390] },
      { kind: 'quad', speed: 84, width: 34, at: [20, 130, 400] },
      { kind: 'lorry', speed: -48, width: 98, at: [0, 280] },
      { kind: 'car', speed: 66, width: 46, at: [60, 220, 420] },
      { kind: 'tractor', speed: -38, width: 56, at: [0, 170, 400] },
    ],
    stream: [
      { kind: 'log', speed: 40, width: 120, at: [0, 210, 410] },
      { kind: 'ducks', speed: -46, width: 102, at: [40, 240, 440], dives: [0] },
      { kind: 'log', speed: 60, width: 150, at: [0, 290] },
      { kind: 'log', speed: -38, width: 110, at: [20, 220, 420] },
      { kind: 'ducks', speed: 44, width: 102, at: [0, 170, 370], dives: [2] },
    ],
  },
  {
    name: 'Harvest Time',
    road: [
      { kind: 'combine', speed: 32, width: 84, at: [0, 290] },
      { kind: 'tractor', speed: -46, width: 56, at: [20, 150, 380] },
      { kind: 'combine', speed: 40, width: 84, at: [80, 340] },
      { kind: 'quad', speed: -92, width: 34, at: [0, 190, 380] },
      { kind: 'lorry', speed: 54, width: 98, at: [30, 320] },
    ],
    stream: [
      { kind: 'ducks', speed: 40, width: 102, at: [0, 190, 390], dives: [1] },
      { kind: 'log', speed: -44, width: 120, at: [30, 230, 430] },
      { kind: 'ducks', speed: 52, width: 102, at: [0, 160, 380], dives: [0] },
      { kind: 'log', speed: -62, width: 160, at: [40, 330] },
      { kind: 'log', speed: 40, width: 110, at: [0, 200, 400] },
    ],
  },
  {
    name: 'The Rush Home',
    road: [
      { kind: 'car', speed: 60, width: 46, at: [0, 130, 320, 460] },
      { kind: 'car', speed: -68, width: 46, at: [30, 220, 410] },
      { kind: 'lorry', speed: 50, width: 98, at: [0, 270] },
      { kind: 'quad', speed: -96, width: 34, at: [40, 150, 390] },
      { kind: 'car', speed: 74, width: 46, at: [0, 200, 400] },
    ],
    stream: [
      { kind: 'log', speed: -42, width: 100, at: [0, 190, 390] },
      { kind: 'ducks', speed: 48, width: 102, at: [20, 220, 420], dives: [0, 2] },
      { kind: 'log', speed: -66, width: 150, at: [0, 290] },
      { kind: 'log', speed: 50, width: 110, at: [40, 240, 430] },
      { kind: 'ducks', speed: -40, width: 102, at: [0, 180, 380], dives: [1] },
    ],
  },
];
