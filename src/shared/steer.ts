// Side-to-side control for the whole page: drag a finger anywhere, move the mouse, or hold the arrow keys.

export interface SteerHandlers {
  /** A finger moved this many world units sideways. */
  slide(dx: number): void;
  /** The mouse is at this world x. */
  point(x: number): void;
  /** A finger lifted, the mouse clicked, or Space was pressed. */
  fire(): void;
  /** Escape or P. */
  pause(): void;
}

export interface Steer {
  /** -1, 0 or 1: the arrow key being held. */
  readonly keys: () => number;
  /** True while a finger, the mouse button or Space is down. */
  readonly pressing: () => boolean;
}

export function steer(stage: HTMLElement, worldWidth: number, handlers: SteerHandlers): Steer {
  let finger: number | null = null;
  let lastX = 0;
  const held = new Set<string>();
  const scale = () => worldWidth / stage.getBoundingClientRect().width;

  window.addEventListener('pointerdown', (event) => {
    if (onButton(event) || finger !== null) {
      return;
    }
    finger = event.pointerId;
    lastX = event.clientX;
  });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      handlers.point((event.clientX - stage.getBoundingClientRect().left) * scale());
    } else if (event.pointerId === finger) {
      handlers.slide((event.clientX - lastX) * scale());
      lastX = event.clientX;
    }
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === finger) {
      finger = null;
      handlers.fire();
    }
  });

  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === finger) {
      finger = null;
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      held.add(event.key);
      event.preventDefault();
    } else if (event.repeat) {
      return;
    } else if (event.key === ' ' && !onButton(event)) {
      event.preventDefault();
      held.add(event.key);
      handlers.fire();
    } else if (event.key === 'Escape' || event.key === 'p') {
      handlers.pause();
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.key));
  window.addEventListener('blur', () => {
    held.clear();
    finger = null;
  });
  // Stops the long-press menu on a finger that rests on the screen.
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    keys: () => Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft')),
    pressing: () => finger !== null || held.has(' '),
  };
}

function onButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button, a') !== null;
}
