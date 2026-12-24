import { describe, expect, it } from 'vitest';
import { QR_QUIET, QR_ROWS, SHARE_URL, qrSvg } from './share';

const SIZE = 29;

/** The eight patterns a QR code can be drawn over, by number. */
const MASKS: readonly ((row: number, col: number) => boolean)[] = [
  (row, col) => (row + col) % 2 === 0,
  (row) => row % 2 === 0,
  (_row, col) => col % 3 === 0,
  (row, col) => (row + col) % 3 === 0,
  (row, col) => (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0,
  (row, col) => ((row * col) % 2) + ((row * col) % 3) === 0,
  (row, col) => (((row * col) % 2) + ((row * col) % 3)) % 2 === 0,
  (row, col) => (((row + col) % 2) + ((row * col) % 3)) % 2 === 0,
];

/** Squares of a version 3 code that hold no data: the corner squares, the timing lines and the small square. */
function isFixed(row: number, col: number): boolean {
  const corner = (row <= 8 && (col <= 8 || col >= SIZE - 8)) || (row >= SIZE - 8 && col <= 8);
  const small = row >= 20 && row <= 24 && col >= 20 && col <= 24;
  return corner || small || row === 6 || col === 6;
}

/** Reads the text out of a clean version 3 code (no damage, so the error correction isn't needed). */
function readCode(rows: readonly string[]): string {
  const dark = (row: number, col: number): boolean => rows[row][col] === '#';
  // Beside the top left corner: which mask was used, itself hidden under a fixed pattern (101).
  const mask = (Number(dark(8, 2)) * 4 + Number(dark(8, 3)) * 2 + Number(dark(8, 4))) ^ 0b101;
  let bits = '';
  let upwards = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) {
      right -= 1;
    }
    for (let step = 0; step < SIZE; step++) {
      let row = step;
      if (upwards) {
        row = SIZE - 1 - step;
      }
      for (const col of [right, right - 1]) {
        if (!isFixed(row, col)) {
          bits += Number(dark(row, col) !== MASKS[mask](row, col));
        }
      }
    }
    upwards = !upwards;
  }
  // Plain bytes (0100), then how many, then the bytes.
  expect(bits.slice(0, 4)).toBe('0100');
  const length = parseInt(bits.slice(4, 12), 2);
  let text = '';
  for (let index = 0; index < length; index++) {
    text += String.fromCharCode(parseInt(bits.slice(12 + index * 8, 20 + index * 8), 2));
  }
  return text;
}

describe('the Share page’s QR code', () => {
  it('is a whole square', () => {
    expect(QR_ROWS).toHaveLength(SIZE);
    for (const line of QR_ROWS) {
      expect(line).toMatch(/^[.#]{29}$/);
    }
  });

  it('holds the app’s address', () => {
    expect(readCode(QR_ROWS)).toBe(SHARE_URL);
  });

  it('is drawn square for square, with the white margin round it', () => {
    const drawn = QR_ROWS.map(() => Array<string>(SIZE).fill('.'));
    for (const run of qrSvg().matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
      const [col, row, width] = [Number(run[1]), Number(run[2]), Number(run[3])];
      drawn[row - QR_QUIET].fill('#', col - QR_QUIET, col - QR_QUIET + width);
    }
    expect(drawn.map((line) => line.join(''))).toEqual(QR_ROWS);
    expect(qrSvg()).toContain('viewBox="0 0 37 37"');
  });
});
