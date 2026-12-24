// Tap control: says where on the stage each finger lands, the moment it lands.

export interface TapHandlers {
  /** In world units, from the top left of the stage. */
  tap(x: number, y: number): void;
  /** Escape or P. */
  pause(): void;
}

export function listenForTaps(stage: HTMLElement, worldWidth: number, handlers: TapHandlers): void {
  window.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('button, a')) {
      return;
    }
    const box = stage.getBoundingClientRect();
    const scale = worldWidth / box.width;
    handlers.tap((event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
  });
  window.addEventListener('keydown', (event) => {
    if (!event.repeat && (event.key === 'Escape' || event.key === 'p')) {
      handlers.pause();
    }
  });
  window.addEventListener('contextmenu', (event) => event.preventDefault());
}
