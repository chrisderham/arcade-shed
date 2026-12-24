import { describe, expect, it } from 'vitest';
import type { Part } from './music';
import { BARS, intensityFor, notesAt, STEPS_PER_BAR, tempoFor, TOP_INTENSITY } from './music';

function partsAt(intensity: number): Set<Part> {
  const parts = new Set<Part>();
  for (let i = 0; i < BARS * STEPS_PER_BAR; i++) {
    for (const note of notesAt(i, intensity)) {
      parts.add(note.part);
    }
  }
  return parts;
}

describe('the music', () => {
  it('adds one part at each step up', () => {
    expect([0, 1, 2, 3, 4].map((intensity) => partsAt(intensity).size)).toEqual([2, 3, 4, 5, 6]);
  });

  it('keeps every tune note inside its bar and in range', () => {
    for (let i = 0; i < BARS * STEPS_PER_BAR; i++) {
      for (const note of notesAt(i, TOP_INTENSITY)) {
        expect((i % STEPS_PER_BAR) + note.length).toBeLessThanOrEqual(STEPS_PER_BAR);
        if (note.pitch !== 0) {
          expect(note.pitch).toBeGreaterThanOrEqual(28);
          expect(note.pitch).toBeLessThanOrEqual(90);
        }
      }
    }
  });

  it('builds with the level and with the combo, and gets faster', () => {
    expect(intensityFor(0, 0)).toBe(0);
    expect(intensityFor(0, 8)).toBe(2);
    expect(intensityFor(0.95, 0)).toBe(3);
    expect(intensityFor(1, 8)).toBe(TOP_INTENSITY);
    expect(tempoFor(1)).toBeGreaterThan(tempoFor(0));
  });
});
