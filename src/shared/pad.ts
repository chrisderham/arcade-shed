// On-screen buttons for thumbs, with keys that do the same on a computer. The buttons only show on a touch screen.

export interface PadButton<Id extends string> {
  readonly id: Id;
  /** Read out by a screen reader. */
  readonly label: string;
  /** An SVG path, drawn as a line in a 24 x 24 box. */
  readonly icon: string;
  readonly side: 'left' | 'right';
  /** Where it sits in its side's grid, counting from 1. */
  readonly column: number;
  readonly row: number;
  /** `KeyboardEvent.key` values; letters in lower case. */
  readonly keys: readonly string[];
}

export interface PadHandlers<Id extends string> {
  press(id: Id): void;
  release?(id: Id): void;
  /** A touch or click that isn't on a button, or Enter. */
  tap(): void;
  /** Escape or P. */
  pause(): void;
}

export interface Pad<Id extends string> {
  readonly held: (id: Id) => boolean;
}

export const ARROWS = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
} as const;

export function makePad<Id extends string>(stage: HTMLElement, buttons: readonly PadButton<Id>[], handlers: PadHandlers<Id>): Pad<Id> {
  /** What each finger or key is holding down. */
  const holding = new Map<string, Id>();
  const elements = new Map<Id, HTMLElement>();
  const held = (id: Id): boolean => [...holding.values()].includes(id);

  const hold = (source: string, id: Id | null) => {
    const before = holding.get(source);
    if (before === id || (before === undefined && id === null)) {
      return;
    }
    if (before !== undefined) {
      holding.delete(source);
      if (!held(before)) {
        elements.get(before)?.classList.remove('held');
        handlers.release?.(before);
      }
    }
    if (id !== null) {
      const already = held(id);
      holding.set(source, id);
      if (!already) {
        elements.get(id)?.classList.add('held');
        handlers.press(id);
      }
    }
  };

  for (const side of ['left', 'right'] as const) {
    const group = document.createElement('div');
    group.className = `pad ${side}`;
    for (const button of buttons.filter((each) => each.side === side)) {
      const element = document.createElement('div');
      element.dataset.pad = button.id;
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', button.label);
      element.style.gridColumn = String(button.column);
      element.style.gridRow = String(button.row);
      element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${button.icon}" /></svg>`;
      elements.set(button.id, element);
      group.append(element);
    }
    // Under the panel, so that it is covered while the game is paused.
    stage.insertBefore(group, stage.querySelector('#panel'));
  }

  const under = (event: PointerEvent): Id | null => {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-pad]');
    return buttons.find((button) => button.id === target?.dataset.pad)?.id ?? null;
  };

  window.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('button, a')) {
      return;
    }
    const id = under(event);
    if (id === null) {
      handlers.tap();
    } else {
      hold(`finger ${event.pointerId}`, id);
    }
  });
  window.addEventListener('pointermove', (event) => {
    const source = `finger ${event.pointerId}`;
    if (!holding.has(source)) {
      return;
    }
    // A thumb can slide from one button to the next. Between buttons it keeps the one it had.
    const id = under(event);
    if (id !== null) {
      hold(source, id);
    }
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    window.addEventListener(type, (event) => hold(`finger ${event.pointerId}`, null));
  }

  const keyName = (event: KeyboardEvent): string => (event.key.length === 1 ? event.key.toLowerCase() : event.key);
  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    const button = buttons.find((each) => each.keys.includes(key));
    if (event.target instanceof Element && event.target.closest('button, a') && (key === ' ' || key === 'Enter')) {
      return;
    }
    if (button) {
      event.preventDefault();
      if (!event.repeat) {
        hold(`key ${key}`, button.id);
      }
    } else if (event.repeat) {
      return;
    } else if (key === 'Enter') {
      handlers.tap();
    } else if (key === 'Escape' || key === 'p') {
      handlers.pause();
    }
  });
  window.addEventListener('keyup', (event) => hold(`key ${keyName(event)}`, null));
  window.addEventListener('blur', () => {
    for (const source of [...holding.keys()]) {
      hold(source, null);
    }
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  return { held };
}
