// Small helpers for the page, kept apart so the picker can use them without loading the game engine.

export function number(value: number): string {
  return value.toLocaleString('en-GB');
}

export function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`index.html has no #${id}`);
  }
  return found;
}
