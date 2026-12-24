// Puts Slugs Away! together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { steer } from '../../shared/steer';
import type { GameEvent, State } from './core';
import { movePlayer, newGame, nextWave, progress, start, waveFor, WORLD } from './core';
import { SlugsScene } from './scene';

/** World units a second with an arrow key held. */
const KEY_SPEED = 330;

export function startSlugs(): void {
  let state: State = newGame();

  const shell = makeShell({
    id: 'slugs',
    title: 'Slugs Away!',
    welcome: 'They come out at night,\nand they are after your lettuces.',
    levelWord: 'Wave',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.wave + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => {
      nextWave(state);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Drag to move and squirt.\nLift off to stop, and hide behind a pot.\nWith a mouse, hold the button to squirt.\nHit the golden snail for a prize.\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'squirt':
        playSound('squirt');
        break;
      case 'washed':
        playSound('pop');
        break;
      case 'shell':
        playSound('stone');
        break;
      case 'chip':
        playSound('wall');
        break;
      case 'dive':
        playSound('net');
        break;
      case 'golden':
      case 'prize':
        playSound('power');
        break;
      case 'hit':
        playSound('lost');
        break;
      case 'cleared':
        shell.cleared(`${waveFor(state.wave).name} is safe!`, `Next: ${waveFor(state.wave + 1).name.toLowerCase()}.`, 'Next wave');
        break;
      case 'over':
        shell.over();
        break;
    }
    if (event.type !== 'squirt' && event.type !== 'march') {
      shell.showStanding();
    }
  }

  const controls = steer(element('stage'), WORLD.width, {
    slide: (dx) => {
      if (shell.running()) {
        movePlayer(state, state.x + dx);
      }
    },
    point: (x) => {
      if (shell.running()) {
        movePlayer(state, x);
      }
    },
    fire: () => {
      if (shell.running() && state.phase === 'ready') {
        shell.hint('');
        start(state);
      }
    },
    pause: () => shell.togglePause(),
  });

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new SlugsScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          state.firing = controls.pressing();
          const keys = controls.keys();
          if (keys !== 0) {
            movePlayer(state, state.x + keys * KEY_SPEED * seconds);
          }
          feelMusic(progress(state), Math.min(8, state.streak / 2));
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
