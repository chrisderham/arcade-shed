// Puts Pig in a Hurry together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { ARROWS, makePad } from '../../shared/pad';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State } from './core';
import { jump, letGo, levelFor, newGame, nextLevel, progress, run, start, WORLD } from './core';
import { PigScene } from './scene';

const LEAP = 'M4 19c1-9 5-13 9-13M9 5l5 1-2 5M13 19h7';

/** A word or two about what is new in each stretch. */
const TIPS = [
  'Hold jump to go higher.',
  'Geese hiss. Jump over them.',
  'Mattresses are bouncy.',
  'Rotten planks won’t hold you for long.',
  'Wasps keep to their own patch.',
  'Pigs go faster in mud, and jump further.',
  'Hay carts come back round: wait for one.',
  'Up, over and down again.',
  'Nearly there: the best truffles of all.',
] as const;

export function startPig(): void {
  let state: State = newGame();

  const shell = makeShell({
    id: 'pig',
    title: 'Pig in a Hurry',
    welcome: 'There are truffles at the far side of the farm.\nRun, jump, and don’t be late.',
    levelWord: 'Stretch',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => {
      nextLevel(state);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint(`${levelFor(state.level).name}\nRun with left and right, and jump with\nthe other button, or Space.\n${TIPS[0]}\nPress any button to start.`);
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
      case 'jump':
        playSound('jump');
        break;
      case 'spring':
        playSound('launch');
        break;
      case 'apple':
        playSound('egg');
        break;
      case 'crumble':
        playSound('crack');
        break;
      case 'trough':
        playSound('splash');
        break;
      case 'life':
        playSound('power');
        break;
      case 'hurt':
        playSound('lost');
        break;
      case 'cleared': {
        const next = state.level + 1;
        shell.cleared('Truffles!', `Bonus: ${event.bonus}.\nNext: ${levelFor(next).name}.\n${TIPS[next % TIPS.length]}`, 'Next stretch');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  const pad = makePad(
    element('stage'),
    [
      { id: 'left', label: 'Left', icon: ARROWS.left, side: 'left', column: 1, row: 1, keys: ['ArrowLeft', 'a'] },
      { id: 'right', label: 'Right', icon: ARROWS.right, side: 'left', column: 2, row: 1, keys: ['ArrowRight', 'd'] },
      { id: 'jump', label: 'Jump', icon: LEAP, side: 'right', column: 1, row: 1, keys: [' ', 'ArrowUp', 'w', 'z'] },
    ],
    {
      press: (id) => {
        const wasReady = state.phase === 'ready';
        begin();
        if (id === 'jump' && !wasReady && shell.running()) {
          jump(state);
        }
      },
      release: (id) => {
        if (id === 'jump') {
          letGo(state);
        }
      },
      tap: begin,
      pause: () => shell.togglePause(),
    },
  );

  function way(): -1 | 0 | 1 {
    const left = pad.held('left');
    const right = pad.held('right');
    if (left === right) {
      return 0;
    }
    return left ? -1 : 1;
  }

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new PigScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => {
          run(state, way());
          feelMusic(progress(state), Math.min(8, Math.abs(state.pig.vx)));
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
