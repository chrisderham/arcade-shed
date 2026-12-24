// The barns to climb. Floor 0 is the ground and floor 5 is the hayloft, where the goat is.

export interface Barn {
  readonly name: string;
  /** Seconds between bales. */
  readonly every: number;
  /** How fast bales roll. */
  readonly speed: number;
  /** How many bales in a hundred are the bouncing sort. */
  readonly bouncy: number;
  /** For each floor from the ground up, where its ladders to the next floor stand. */
  readonly ladders: readonly (readonly number[])[];
  /** Trapdoors that a bale sometimes drops through. */
  readonly hatches: readonly { readonly floor: number; readonly x: number }[];
}

export const BARNS: readonly Barn[] = [
  {
    name: 'The old barn',
    every: 2.7,
    speed: 134,
    bouncy: 0,
    ladders: [[300], [95], [305], [95], [300]],
    hatches: [],
  },
  {
    name: 'The cowshed',
    every: 2.5,
    speed: 144,
    bouncy: 0,
    ladders: [[320], [120], [310], [90, 200], [310]],
    hatches: [{ floor: 4, x: 150 }, { floor: 2, x: 250 }],
  },
  {
    name: 'The dairy',
    every: 2.4,
    speed: 150,
    bouncy: 18,
    ladders: [[310], [180], [320], [150], [310]],
    hatches: [{ floor: 3, x: 230 }],
  },
  {
    name: 'The grain store',
    every: 2.2,
    speed: 156,
    bouncy: 18,
    ladders: [[320], [90], [210], [90], [300]],
    hatches: [{ floor: 4, x: 250 }, { floor: 3, x: 140 }, { floor: 1, x: 130 }],
  },
  {
    name: 'The big hay barn',
    every: 2.0,
    speed: 164,
    bouncy: 28,
    ladders: [[320], [80], [320], [80], [320]],
    hatches: [{ floor: 4, x: 200 }, { floor: 2, x: 200 }],
  },
];
