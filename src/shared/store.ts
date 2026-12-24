// What is remembered between visits, on this device only.

const PREFIX = 'arcade-shed.';

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // Storage is full or switched off: the game still plays, it just won't remember.
  }
}

export function bestScore(game: string): number {
  const value = Number(read(`${game}.best`));
  return Number.isFinite(value) ? value : 0;
}

/** Keeps the score if it beats the best, and says whether it did. */
export function offerScore(game: string, score: number): boolean {
  if (score <= bestScore(game)) {
    return false;
  }
  write(`${game}.best`, String(score));
  return true;
}

export type Switch = 'sound' | 'music';

/** Both start switched on. */
export function isOn(name: Switch): boolean {
  return read(name) !== 'off';
}

export function saveOn(name: Switch, on: boolean): void {
  write(name, on ? 'on' : 'off');
}
