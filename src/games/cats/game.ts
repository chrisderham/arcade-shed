// Puts While the Cat's Away together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { listenForSwipes } from '../../shared/swipe';
import type { GameEvent, State } from './core';
import { newGame, nextRoom, progress, roomFor, start, turn, WORLD } from './core';
import { CatsScene } from './scene';

export function startCats(): void {
  let state: State = newGame();

  const shell = makeShell({
    id: 'cats',
    title: 'While the Cat’s Away',
    welcome: 'The mouse will play.\nGather every crumb. Mind the four cats.',
    levelWord: 'Room',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => {
      nextRoom(state);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint(`${roomFor(state.level).name}\nSwipe the way you want to go. You can\nswipe before you reach the turning.\nCheese makes the cats bolt: nip them!\nSwipe or tap to start.`);
      }
    },
  });

  function begin(): void {
    shell.hint('');
    start(state);
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'crumb':
        playSound('hop');
        break;
      case 'cheese':
      case 'tart':
        playSound('power');
        break;
      case 'nip':
        playSound('goat');
        break;
      case 'hole':
        playSound('net');
        break;
      case 'caught':
        playSound('lost');
        break;
      case 'cleared': {
        let words = `Next: ${roomFor(state.level + 1).name.toLowerCase()}.`;
        if ((state.level + 1) % 3 === 0) {
          words = `An extra life!\n${words}`;
        }
        shell.cleared('Not a crumb left!', words, 'Next room');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  listenForSwipes({
    tap: () => {
      if (shell.running() && state.phase === 'ready') {
        begin();
      }
    },
    swipe: (direction) => {
      if (!shell.running()) {
        return;
      }
      turn(state, direction);
      if (state.phase === 'ready') {
        begin();
      }
    },
    pause: () => shell.togglePause(),
  });

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new CatsScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => feelMusic(progress(state), state.cheeseLeft > 0 ? 8 : 1),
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
