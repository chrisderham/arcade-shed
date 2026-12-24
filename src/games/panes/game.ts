// Puts Smashing Panes together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound, wakeSound } from '../../shared/sound';
import { steer } from '../../shared/steer';
import type { GameEvent, PowerKind, State } from './core';
import { levelName, moveBat, newGame, nextLevel, progress, serve, WORLD } from './core';
import { PanesScene } from './scene';

/** The bat goes a little further than the finger, so a thumb can cover the whole yard. */
const FINGER_GAIN = 1.25;
const KEY_SPEED = 520;

const POWER_WORDS: Readonly<Record<PowerKind, string>> = {
  wide: 'Wide bat',
  multi: 'Three balls',
  slow: 'Slow ball',
  life: 'Extra ball',
  heavy: 'Fireball!',
  gun: 'Bowling machine!',
  net: 'Safety net',
};

export function startPanes(): void {
  let state: State = newGame();
  let scene: PanesScene | null = null;

  const shell = makeShell({
    id: 'panes',
    title: 'Smashing Panes',
    welcome: 'You, a cricket ball and\nevery window in the village.',
    levelWord: 'Level',
    livesWord: 'Balls',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase === 'serve' || state.phase === 'play',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => nextLevel(state),
    resumed: askToServe,
  });

  function askToServe(): void {
    if (state.phase === 'serve') {
      shell.hint(`${levelName(state.level)}\nDrag anywhere to move the bat.\nLift your finger to serve.`);
    }
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'smash':
        playSound('smash', event.combo);
        break;
      case 'power':
        playSound('power');
        scene?.shout(POWER_WORDS[event.kind]);
        break;
      case 'fire':
        playSound('fire');
        scene?.shout('On fire!');
        break;
      case 'lost':
        playSound('lost');
        askToServe();
        break;
      case 'cleared':
        shell.cleared('All smashed!', `${levelName(state.level)} is done.\nNext: ${levelName(state.level + 1)}`, 'Next window');
        break;
      case 'over':
        shell.over();
        break;
      default:
        playSound(event.type);
    }
    shell.showStanding();
  }

  const controls = steer(element('stage'), WORLD.width, {
    slide: (dx) => {
      if (shell.running()) {
        moveBat(state, state.batX + dx * FINGER_GAIN);
      }
    },
    point: (x) => {
      if (shell.running()) {
        moveBat(state, x);
      }
    },
    fire: () => {
      if (shell.running() && state.phase === 'serve') {
        wakeSound();
        shell.hint('');
        serve(state, Math.random);
      }
    },
    pause: () => shell.togglePause(),
  });

  shell.launch(WORLD, '#17162b', (pixels) => {
    scene = new PanesScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          feelMusic(progress(state), state.combo);
          const direction = controls.keys();
          if (direction !== 0) {
            moveBat(state, state.batX + direction * KEY_SPEED * seconds);
          }
        },
        onEvent,
      },
      pixels,
    );
    return scene;
  });

  if (import.meta.env.DEV) {
    // For trying things out from the browser's console.
    Object.assign(window, { game: { state: () => state } });
  }
}
