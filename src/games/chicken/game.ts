// Puts Why Did the Chicken? together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { listenForSwipes } from '../../shared/swipe';
import type { GameEvent, State } from './core';
import { farmFor, hop, HURRY, newGame, nextFarm, progress, start, WORLD } from './core';
import { ChickenScene } from './scene';

export function startChicken(): void {
  let state: State = newGame();

  const shell = makeShell({
    id: 'chicken',
    title: 'Why Did the Chicken?',
    welcome: 'To get to the other side.\nHelp five hens home to their nests.',
    levelWord: 'Farm',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => {
      nextFarm(state);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Tap to hop forward.\nSwipe to hop any other way.\nMind the traffic. Stay out of the water.\nThe golden ducks dive!\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'hop':
        playSound('hop');
        break;
      case 'bump':
        playSound('wall');
        break;
      case 'chick':
        playSound('egg');
        break;
      case 'nest':
        playSound('power');
        break;
      case 'mishap':
        if (event.why === 'splash' || event.why === 'swept') {
          playSound('splash');
        }
        playSound('lost');
        break;
      case 'cleared': {
        let words = `Next: ${farmFor(state.level + 1).name}.`;
        if ((state.level + 1) % 3 === 0) {
          words = `An extra life!\n${words}`;
        }
        shell.cleared('All home!', words, 'Next farm');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  listenForSwipes(
    {
      tap: () => {
        if (!shell.running()) {
          return;
        }
        if (state.phase === 'ready') {
          shell.hint('');
          start(state);
        } else {
          hop(state, 'up');
        }
      },
      swipe: (direction) => {
        if (shell.running()) {
          hop(state, direction);
        }
      },
      pause: () => shell.togglePause(),
    },
    { oneMoveATouch: true },
  );

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new ChickenScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => feelMusic(progress(state), state.timeLeft < HURRY ? 8 : state.hen.row / 3),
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
