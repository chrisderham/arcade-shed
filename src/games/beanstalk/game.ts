// Puts Up the Beanstalk together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { steer } from '../../shared/steer';
import type { GameEvent, State } from './core';
import { feet, hardness, newGame, start, steerTo, WORLD } from './core';
import { BeanstalkScene } from './scene';

/** World units a second with an arrow key held. */
const KEY_SPEED = 330;
/** A finger's slide moves her a little further than itself, so a thumb can cross the picture. */
const REACH = 1.35;

export function startBeanstalk(): void {
  let state: State = newGame(Math.random);
  /** How long since the last big bounce, for the music. */
  let lift = 0;

  const shell = makeShell({
    id: 'beanstalk',
    title: 'Up the Beanstalk',
    welcome: 'There’s a giant at the top, they say.\nHow high can you bounce?',
    levelWord: 'Feet',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: feet(state), lives: state.lives }),
    canPause: () => state.phase !== 'over',
    restart: () => {
      state = newGame(Math.random);
    },
    // There is only the one beanstalk.
    nextLevel: () => undefined,
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Drag left and right to steer.\nYellow leaves take one bounce.\nBrown ones take none!\nLand on crows, or keep well away.\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'bounce':
        playSound('hop');
        break;
      case 'bud':
        lift = 3;
        playSound('jump');
        break;
      case 'snap':
      case 'wilt':
        playSound('crack');
        break;
      case 'corn':
        playSound('egg');
        break;
      case 'crow':
        lift = 3;
        playSound('caw');
        break;
      case 'mark':
        lift = 5;
        playSound('power');
        break;
      case 'lost':
        playSound('lost');
        break;
      case 'over':
        shell.over();
        break;
    }
  }

  const controls = steer(element('stage'), WORLD.width, {
    slide: (dx) => {
      if (shell.running()) {
        steerTo(state, state.goal + dx * REACH);
      }
    },
    point: (x) => {
      if (shell.running()) {
        steerTo(state, x);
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
    return new BeanstalkScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          const keys = controls.keys();
          if (keys !== 0) {
            steerTo(state, state.x + keys * KEY_SPEED * seconds);
          }
          lift = Math.max(0, lift - seconds);
          feelMusic(hardness(state.best), lift > 0 ? 5 : 1);
          shell.showStanding();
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
