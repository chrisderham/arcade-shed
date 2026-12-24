// How the pests line up, one string per row, 8 across.
//   s  slug
//   c  caterpillar
//   n  snail: the first hit sends it into its shell, the second sees it off
//   b  beetle: from the third wave, breaks away and flies at you
//   .  a gap

export interface Wave {
  readonly name: string;
  readonly rows: readonly string[];
}

export const COLUMNS = 8;

export const WAVES: readonly Wave[] = [
  {
    name: 'The lettuce bed',
    rows: ['cccccccc', 'cccccccc', 'ssssssss', 'ssssssss'],
  },
  {
    name: 'The strawberry patch',
    rows: ['nn.nn.nn', 'cccccccc', 'ssssssss', 'ssssssss'],
  },
  {
    name: 'The bean rows',
    rows: ['.bb..bb.', 'cccccccc', 'cccccccc', 'ssssssss', 's.ss.ss.'],
  },
  {
    name: 'The cold frame',
    rows: ['bb....bb', 'nnnnnnnn', 'c.c..c.c', 'ssssssss', 'ssssssss'],
  },
  {
    name: 'The prize dahlias',
    rows: ['bbbbbbbb', 'nn.nn.nn', 'cccccccc', 'nssssssn', 'ssssssss'],
  },
];
