// Puts Shoo! together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { listenForTaps } from '../../shared/taps';
import type { GameEvent, State } from './core';
import { fire, newGame, nextWave, progress, start, WORLD } from './core';
import { ShooScene } from './scene';

/** How long a good catch keeps the music lifted. */
const LIFT_SECONDS = 3;

export function startShoo(): void {
  let state: State = newGame(Math.random);
  let lift = 0;

  const shell = makeShell({
    id: 'shoo',
    title: 'Shoo!',
    welcome: 'The village show is tomorrow.\nKeep the birds off your vegetables.',
    levelWord: 'Wave',
    livesWord: 'Veg',
    standing: () => ({ score: state.score, level: state.wave + 1, lives: state.veg.filter(Boolean).length }),
    canPause: () => state.phase === 'ready' || state.phase === 'play',
    restart: () => {
      state = newGame(Math.random);
    },
    nextLevel: () => {
      nextWave(state, Math.random);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Tap the sky to send up a rocket.\nIts burst scares every bird it touches.\nAim a little ahead of them.\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'burst':
        playSound('bang');
        break;
      case 'scare':
        lift = LIFT_SECONDS;
        if (event.count > 1) {
          playSound('pop');
        } else {
          playSound('caw');
        }
        break;
      case 'eaten':
      case 'knocked':
        playSound('lost');
        break;
      case 'saved':
      case 'prize':
        playSound('power');
        break;
      case 'cleared': {
        let words = `Vegetables ${event.veg}, rockets left ${event.rockets}.\nBonus ${event.bonus}.`;
        if (event.regrown) {
          words += '\nA vegetable has grown back!';
        }
        shell.cleared(`Wave ${state.wave + 1} seen off!`, words, 'Next wave');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  listenForTaps(element('stage'), WORLD.width, {
    tap: (x, y) => {
      if (!shell.running()) {
        return;
      }
      if (state.phase === 'ready') {
        shell.hint('');
        start(state);
      } else if (fire(state, x, y)) {
        playSound('launch');
      } else if (state.phase === 'play') {
        playSound('wall');
      }
    },
    pause: () => shell.togglePause(),
  });

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new ShooScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          lift = Math.max(0, lift - seconds);
          feelMusic(progress(state), lift > 0 ? 4 : 0);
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
