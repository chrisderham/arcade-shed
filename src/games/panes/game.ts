// Puts Smashing Panes together: the scene, the controls, the score line and the panels between plays.

import Phaser from 'phaser';
import { feelMusic, rewindMusic, setMusicOn, startMusic, stopMusic } from '../../shared/music';
import { playSound, setSoundOn, wakeSound } from '../../shared/sound';
import { steer } from '../../shared/steer';
import type { Switch } from '../../shared/store';
import { bestScore, isOn, offerScore, saveOn } from '../../shared/store';
import type { GameEvent, PowerKind, State } from './core';
import { levelName, moveBat, newGame, nextLevel, progress, serve, WORLD } from './core';
import { PanesScene } from './scene';

const GAME = 'panes';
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

type Panel = 'title' | 'paused' | 'cleared' | 'over' | null;

export function startPanes(): void {
  const stage = element('stage');
  const hud = element('hud');
  const hint = element('hint');
  const panel = element('panel');
  const mainButton = element('panel-main');
  const restartButton = element('panel-restart');
  const soundButton = element('panel-sound');
  const musicButton = element('panel-music');

  let state: State = newGame();
  let showing: Panel = 'title';
  /** The best score when this game began: it may be beaten, and saved, long before the game ends. */
  let bestBefore = bestScore(GAME);
  setSoundOn(isOn('sound'));
  setMusicOn(isOn('music'));

  function show(next: Panel, heading = '', words = '', button = ''): void {
    showing = next;
    panel.hidden = next === null;
    hud.hidden = next === 'title';
    restartButton.hidden = next !== 'paused';
    element('version').hidden = next !== 'title';
    if (next === null) {
      startMusic();
    } else {
      stopMusic();
      element('panel-title').textContent = heading;
      element('panel-text').textContent = words;
      mainButton.textContent = button;
      showHint('');
    }
  }

  function showHint(words: string): void {
    hint.textContent = words;
    hint.hidden = words === '';
  }

  function askToServe(): void {
    showHint(`${levelName(state.level)}\nDrag anywhere to move the bat.\nLift your finger to serve.`);
  }

  function showScore(): void {
    element('score').textContent = state.score.toLocaleString('en-GB');
    element('level').textContent = String(state.level + 1);
    element('lives').textContent = String(state.lives);
  }

  function play(): void {
    show(null);
    showScore();
    if (state.phase === 'serve') {
      askToServe();
    }
  }

  function restart(): void {
    offerScore(GAME, state.score);
    bestBefore = bestScore(GAME);
    state = newGame();
    rewindMusic();
    play();
  }

  function pause(): void {
    if (showing === null && (state.phase === 'serve' || state.phase === 'play')) {
      show('paused', 'Paused', `Score ${state.score.toLocaleString('en-GB')}`, 'Carry on');
    }
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'smash':
        playSound('smash', event.combo);
        break;
      case 'power':
        playSound('power');
        scene.shout(POWER_WORDS[event.kind]);
        break;
      case 'fire':
        playSound('fire');
        scene.shout('On fire!');
        break;
      case 'lost':
        playSound('lost');
        askToServe();
        break;
      case 'cleared':
        stopMusic();
        playSound('cleared');
        offerScore(GAME, state.score);
        // A moment to watch the last of it fall.
        window.setTimeout(() => {
          show('cleared', 'All smashed!', `${levelName(state.level)} is done.\nNext: ${levelName(state.level + 1)}`, 'Next window');
        }, 1300);
        break;
      case 'over': {
        stopMusic();
        playSound('over');
        const words = `Score ${state.score.toLocaleString('en-GB')}`;
        offerScore(GAME, state.score);
        if (state.score > bestBefore) {
          show('over', 'New best!', words, 'Play again');
        } else {
          show('over', 'Game over', `${words}\nBest ${bestScore(GAME).toLocaleString('en-GB')}`, 'Play again');
        }
        break;
      }
      default:
        playSound(event.type);
    }
    showScore();
  }

  function showSwitches(): void {
    soundButton.textContent = isOn('sound') ? 'Sounds: on' : 'Sounds: off';
    musicButton.textContent = isOn('music') ? 'Music: on' : 'Music: off';
  }

  function flip(name: Switch): void {
    saveOn(name, !isOn(name));
    setSoundOn(isOn('sound'));
    setMusicOn(isOn('music'));
    showSwitches();
  }

  mainButton.addEventListener('click', () => {
    wakeSound();
    if (showing === 'over') {
      restart();
      return;
    }
    if (showing === 'cleared') {
      nextLevel(state);
    }
    play();
  });
  restartButton.addEventListener('click', restart);
  element('pause').addEventListener('click', pause);
  soundButton.addEventListener('click', () => {
    flip('sound');
    wakeSound();
    playSound('power');
  });
  musicButton.addEventListener('click', () => flip('music'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
    }
  });

  const controls = steer(stage, WORLD.width, {
    slide: (dx) => {
      if (showing === null) {
        moveBat(state, state.batX + dx * FINGER_GAIN);
      }
    },
    point: (x) => {
      if (showing === null) {
        moveBat(state, x);
      }
    },
    fire: () => {
      if (showing === null && state.phase === 'serve') {
        wakeSound();
        showHint('');
        serve(state, Math.random);
      }
    },
    pause: () => {
      if (showing === 'paused') {
        play();
      } else {
        pause();
      }
    },
  });

  const best = bestScore(GAME);
  let welcome = 'You, a cricket ball and\nevery window in the village.';
  if (best > 0) {
    welcome += `\nBest ${best.toLocaleString('en-GB')}`;
  }
  element('version').textContent = `Arcade Shed ${__APP_VERSION__}`;
  showSwitches();
  show('title', 'Smashing Panes', welcome, 'Play');

  // Drawn at the screen's real pixels, up to 3 per world unit, and fitted to the stage by the stylesheet.
  const pixels = Math.min(3, Math.max(1, (stage.clientWidth / WORLD.width) * window.devicePixelRatio));
  const scene = new PanesScene(
    {
      state: () => state,
      running: () => showing === null,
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
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'canvas',
    width: Math.round(WORLD.width * pixels),
    height: Math.round(WORLD.height * pixels),
    backgroundColor: '#17162b',
    scale: { mode: Phaser.Scale.NONE },
    input: { mouse: false, touch: false, keyboard: false },
    audio: { noAudio: true },
    banner: false,
    scene,
  });

  if (import.meta.env.DEV) {
    // For trying things out from the browser's console.
    Object.assign(window, { panes: { state: () => state } });
  }
}

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) {
    throw new Error(`index.html has no #${id}`);
  }
  return found;
}
