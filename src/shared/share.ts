// Sharing the app: its address, and the QR code of that address that the Share page shows for another
// phone or tablet to scan. The code is kept here ready-made, so it needs no library and works offline.
// share.test.ts reads it back, so it can't drift from the address. To change the address, make a new
// code (any QR maker, level M) and put its squares here.

/** Where the app lives. Not taken from the page: a copy being tried out at another address still shares this one. */
export const SHARE_URL = 'https://chrisderham.github.io/arcade-shed/';

/** A short address that forwards to SHARE_URL, for reading out or typing in. The code doesn't rely on it. */
export const SHARE_ADDRESS = 'arcade.derham.me.uk';

/** The QR code of SHARE_URL, one character a square: '#' is dark. */
export const QR_ROWS: readonly string[] = [
  '#######..###.#.....##.#######',
  '#.....#.......###...#.#.....#',
  '#.###.#.#...#.###.#...#.###.#',
  '#.###.#.########.#.#..#.###.#',
  '#.###.#.#.###.#.#####.#.###.#',
  '#.....#.##.#.#.#..#.#.#.....#',
  '#######.#.#.#.#.#.#.#.#######',
  '........##.#..###.###........',
  '#.#####..#...###.#....#####..',
  '#.##...##..#.#..#..##.###...#',
  '.#######.##.#..##....#.##....',
  '######.####....#...##.#..#.#.',
  '..###.#..###.###.#.#.....##..',
  '..#.##.#.####...#.##.####...#',
  '##....##......#####.#....##..',
  '###.#...#.....#...#.##..#..#.',
  '.#..#.#...#..###.###...#.##..',
  '#..#.....##.#...#########.#.#',
  '#.###.#..##.#.##.#..#...#.#..',
  '#...#..##...#.....#........#.',
  '#....###...###.###..#####.###',
  '........#..###..###.#...#####',
  '#######..#.#.####.###.#.###..',
  '#.....#.#####.##...##...#..##',
  '#.###.#.#.#....#.#..#####.###',
  '#.###.#.####....###......####',
  '#.###.#.#......###..#.######.',
  '#.....#..####.#.#...##.#.#.#.',
  '#######.#..####..###.##.#.#..',
];

/** The white margin a QR code needs round it, in squares. */
export const QR_QUIET = 4;

/** The QR code as a picture that scales to any size. */
export function qrSvg(): string {
  const size = QR_ROWS.length + 2 * QR_QUIET;
  let path = '';
  QR_ROWS.forEach((line, row) => {
    // One rectangle for each run of dark squares, so no hairline shows between neighbours.
    for (const run of line.matchAll(/#+/g)) {
      const width = run[0].length;
      path += `M${run.index + QR_QUIET} ${row + QR_QUIET}h${width}v1h-${width}z`;
    }
  });
  return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#17162b"/></svg>`;
}
