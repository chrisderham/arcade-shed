// Puts Pop Goes the Pumpkin together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { ARROWS, makePad } from '../../shared/pad';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State, Way } from './core';
import { drop, gardenFor, newGame, nextGarden, progress, start, walk, WAYS, WORLD } from './core';
import { PumpkinsScene } from './scene';

const PUMPKIN = 'M12 8c-2-2-8-1-8 5s5 8 8 7c3 1 8-1 8-7s-6-7-8-5zM12 8c0-2 1-4 3-4M12 8v12';

function isWay(id: string): id is Way {
  return (WAYS as readonly string[]).includes(id);
}

export function startPumpkins(): void {
  let state: State = newGame(Math.random);
  /** The ways being held, the latest last. */
  let held: Way[] = [];

  const shell = makeShell({
    id: 'pumpkins',
    title: 'Pop Goes the Pumpkin',
    welcome: 'Leave a pumpkin, stand well back, pop!\nClear the pests, then find the gate.',
    levelWord: 'Garden',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame(Math.random);
    },
    nextLevel: () => {
      nextGarden(state, Math.random);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint(`${gardenFor(state.level).name}\nLeave a pumpkin (or press Space),\nthen get round a corner before it pops.\nThe gate is hidden under a crate.\nPress any button to start.`);
      }
    },
  });

  function begin(): void {
    if (state.phase === 'ready' && shell.running()) {
      shell.hint('');
      start(state);
    }
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'drop':
        playSound('stone');
        break;
      case 'pop':
        playSound('boom');
        break;
      case 'crate':
        playSound('crack');
        break;
      case 'pest':
        playSound('pop');
        break;
      case 'prize':
      case 'gate':
        playSound('power');
        break;
      case 'hurt':
        playSound('lost');
        break;
      case 'cleared': {
        let words = `Gate bonus: ${event.bonus}.\nNext: ${gardenFor(state.level + 1).name.toLowerCase()}.`;
        if ((state.level + 1) % 3 === 0) {
          words = `An extra life! ${words}`;
        }
        shell.cleared('Out through the gate!', words, 'Next garden');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  makePad(
    element('stage'),
    [
      { id: 'up', label: 'Up', icon: ARROWS.up, side: 'left', column: 2, row: 1, keys: ['ArrowUp', 'w'] },
      { id: 'left', label: 'Left', icon: ARROWS.left, side: 'left', column: 1, row: 2, keys: ['ArrowLeft', 'a'] },
      { id: 'down', label: 'Down', icon: ARROWS.down, side: 'left', column: 2, row: 2, keys: ['ArrowDown', 's'] },
      { id: 'right', label: 'Right', icon: ARROWS.right, side: 'left', column: 3, row: 2, keys: ['ArrowRight', 'd'] },
      { id: 'drop', label: 'Leave a pumpkin', icon: PUMPKIN, side: 'right', column: 1, row: 1, keys: [' '] },
    ],
    {
      press: (id) => {
        if (isWay(id)) {
          held = [...held.filter((way) => way !== id), id];
        }
        const wasReady = state.phase === 'ready';
        begin();
        if (id === 'drop' && !wasReady && shell.running()) {
          drop(state);
        }
      },
      release: (id) => {
        held = held.filter((way) => way !== id);
      },
      tap: begin,
      pause: () => shell.togglePause(),
    },
  );

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new PumpkinsScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => {
          walk(state, held[held.length - 1] ?? null);
          feelMusic(progress(state), state.pumpkins.length * 2);
        },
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
