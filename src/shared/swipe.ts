// Tap and swipe control for the whole page, with arrow keys and Space for a computer.

export type Direction = 'left' | 'right' | 'up' | 'down';

export interface SwipeHandlers {
  tap(): void;
  swipe(direction: Direction): void;
  /** Escape or P. */
  pause(): void;
}

/** How far a finger must travel to be a swipe, in CSS pixels. */
const SWIPE_DISTANCE = 22;
/** A finger that has hardly moved for this long is a tap: waiting for it to lift would make jumps feel late. */
const TAP_AFTER_MS = 85;
const TAP_WOBBLE = 9;

const KEYS: Readonly<Record<string, Direction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

export function listenForSwipes(handlers: SwipeHandlers): void {
  let finger: number | null = null;
  let startX = 0;
  let startY = 0;
  let moved = 0;
  let done = false;
  let timer = 0;

  const tap = () => {
    if (!done) {
      done = true;
      handlers.tap();
    }
  };

  window.addEventListener('pointerdown', (event) => {
    if (onButton(event)) {
      return;
    }
    // A second finger takes over, so you can jump with one thumb while the other is still down.
    finger = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    moved = 0;
    done = false;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (moved < TAP_WOBBLE) {
        tap();
      }
    }, TAP_AFTER_MS);
  });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerId !== finger) {
      return;
    }
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) {
      return;
    }
    done = true;
    handlers.swipe(directionOf(dx, dy));
    // Carry on from here, so one long stroke can go up and then across.
    startX = event.clientX;
    startY = event.clientY;
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === finger) {
      finger = null;
      window.clearTimeout(timer);
      tap();
    }
  });

  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === finger) {
      finger = null;
      window.clearTimeout(timer);
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      return;
    }
    const direction = KEYS[event.key];
    if (direction) {
      event.preventDefault();
      handlers.swipe(direction);
    } else if (event.key === ' ' && !onButton(event)) {
      event.preventDefault();
      handlers.tap();
    } else if (event.key === 'Escape' || event.key === 'p') {
      handlers.pause();
    }
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
}

function directionOf(dx: number, dy: number): Direction {
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx < 0 ? 'left' : 'right';
  }
  return dy < 0 ? 'up' : 'down';
}

function onButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button, a') !== null;
}
