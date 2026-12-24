// Puts Village Fête together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, Side, State } from './core';
import { drawPlunger, letGo, newGame, progress, setFlipper, start, WORLD } from './core';
import { FeteScene } from './scene';

const KEYS: Readonly<Record<string, Side>> = { ArrowLeft: 0, z: 0, ArrowRight: 1, '/': 1 };
/** These only work the plunger. */
const LAUNCH_KEYS: readonly string[] = [' ', 'ArrowDown', 'Enter'];

/** Letters in lower case, so that Caps Lock doesn't matter. */
function keyName(event: KeyboardEvent): string {
  if (event.key.length === 1) {
    return event.key.toLowerCase();
  }
  return event.key;
}

export function startFete(): void {
  let state: State = newGame();
  let coconuts = 0;

  const shell = makeShell({
    id: 'fete',
    title: 'Village Fête',
    welcome: 'Pinball on the green.\nVisit all three stalls, then win the tombola.',
    levelWord: 'Round',
    livesWord: 'Balls',
    standing: () => ({ score: state.score, level: state.round + 1, lives: state.balls }),
    canPause: () => state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => undefined,
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Left side of the screen: left flipper.\nRight side: right flipper.\nHold, then let go, to launch the ball.\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'coconut':
        coconuts++;
        playSound('bat');
        break;
      case 'sling':
        playSound('wall');
        break;
      case 'cake':
        playSound('pop');
        break;
      case 'duck':
        playSound('egg');
        break;
      case 'goal':
      case 'tombola':
        playSound('power');
        break;
      case 'round':
        playSound('cleared');
        break;
      case 'saved':
        playSound('jump');
        break;
      case 'drained':
        coconuts = 0;
        if (state.balls > 0) {
          playSound('lost');
        }
        break;
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  /** What each finger and key is holding up. */
  const holding = new Map<string, Side>();

  function hold(source: string, side: Side): void {
    if (state.phase === 'ready') {
      shell.hint('');
      start(state);
      return;
    }
    holding.set(source, side);
    if (!state.flippers[side].held) {
      setFlipper(state, side, true);
      playSound('hop');
    }
    drawPlunger(state);
  }

  function release(source: string): void {
    const side = holding.get(source);
    if (side === undefined) {
      return;
    }
    holding.delete(source);
    if (![...holding.values()].includes(side)) {
      setFlipper(state, side, false);
    }
    launch();
  }

  function launch(): void {
    if (letGo(state)) {
      playSound('launch');
    }
  }

  function releaseAll(): void {
    holding.clear();
    setFlipper(state, 0, false);
    setFlipper(state, 1, false);
  }

  window.addEventListener('pointerdown', (event) => {
    const onButton = event.target instanceof Element && event.target.closest('button, a') !== null;
    if (onButton || !shell.running()) {
      return;
    }
    const box = element('stage').getBoundingClientRect();
    const side: Side = event.clientX < box.left + box.width / 2 ? 0 : 1;
    hold(`finger ${event.pointerId}`, side);
  });
  window.addEventListener('pointerup', (event) => release(`finger ${event.pointerId}`));
  window.addEventListener('pointercancel', (event) => release(`finger ${event.pointerId}`));
  window.addEventListener('keydown', (event) => {
    const key = keyName(event);
    const side = KEYS[key];
    if (key === 'Escape' || key === 'p') {
      if (!event.repeat) {
        releaseAll();
        shell.togglePause();
      }
      return;
    }
    if (!shell.running() || (side === undefined && !LAUNCH_KEYS.includes(key))) {
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    if (side !== undefined) {
      hold(`key ${key}`, side);
    } else if (state.phase === 'ready') {
      hold(`key ${key}`, 0);
    } else {
      drawPlunger(state);
    }
  });
  window.addEventListener('keyup', (event) => {
    const key = keyName(event);
    release(`key ${key}`);
    if (LAUNCH_KEYS.includes(key)) {
      launch();
    }
  });
  window.addEventListener('blur', releaseAll);
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new FeteScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => feelMusic(progress(state), Math.min(8, coconuts / 2)),
        onEvent,
      },
      pixels,
    );
  });

  if (import.meta.env.DEV) {
    // For trying things out from the browser's console.
    Object.assign(window, { game: { state: () => state } });
  }
}
