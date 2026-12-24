// The windows to smash, one string per row, 10 panes across.
//   a-e  coloured glass, one hit
//   T    toughened glass: cracks first, then smashes
//   *    a box of fireworks: blows up everything next to it, stone too
//   #    stone: only fireworks break it
//   .    a gap

export interface Level {
  readonly name: string;
  readonly rows: readonly string[];
}

export const COLUMNS = 10;

export const LEVELS: readonly Level[] = [
  {
    name: 'The kitchen window',
    rows: [
      'aaaaaaaaaa',
      'bbbbbbbbbb',
      'cc*cccc*cc',
      'dddddddddd',
      'eeeeeeeeee',
    ],
  },
  {
    name: 'The greenhouse',
    rows: [
      '....cc....',
      '...cddc...',
      '..cd..dc..',
      '.cd.**.dc.',
      'cdcdccdcdc',
      'c.dcddcd.c',
      'cdcdccdcdc',
      'c.*cddc*.c',
    ],
  },
  {
    name: 'The corner shop',
    rows: [
      'aTaTaTaTaT',
      '..........',
      'bbbb..bbbb',
      'bccb..bccb',
      'b*cb..bc*b',
      'bbbb..bbbb',
      '..........',
      '##.TTTT.##',
    ],
  },
  {
    name: 'The village church',
    rows: [
      '....ee....',
      '...eaae...',
      '..eabbae..',
      '.#abccba#.',
      '.#b*TT*b#.',
      '.#cdTTdc#.',
      '.#ded*ed#.',
      '.#eaeeae#.',
    ],
  },
  {
    name: 'The cricket pavilion',
    rows: [
      'dddddddddd',
      'dTTd**dTTd',
      '..........',
      'a#a#aa#a#a',
      '*.b.bb.b.*',
      'c.c.cc.c.c',
      '..........',
      'TeeTeeTeeT',
    ],
  },
  {
    name: 'The big house',
    rows: [
      'aaT*TT*Taa',
      'a#bb##bb#a',
      'a.bb..bb.a',
      'c*cc..cc*c',
      'TddT..TddT',
      '#..e**e..#',
      'aaTTbbTTaa',
      'cc.dddd.cc',
    ],
  },
];
