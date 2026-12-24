// What every game has round it: the score line, the panels between plays, the switches, pausing, and the best score.

import Phaser from 'phaser';
import { rewindMusic, setMusicOn, startMusic, stopMusic } from './music';
import { element, number } from './page';
import { playSound, setSoundOn, wakeSound } from './sound';
import type { Switch } from './store';
import { bestScore, isOn, offerScore, saveOn } from './store';

export type Panel = 'title' | 'paused' | 'cleared' | 'over' | null;

export interface Standing {
  readonly score: number;
  readonly level: number;
  readonly lives: number;
}

export interface ShellOptions {
  /** Names the best score in storage, so it must never change. */
  readonly id: string;
  readonly title: string;
  readonly welcome: string;
  readonly levelWord: string;
  readonly livesWord: string;
  standing(): Standing;
  /** False when the game is between plays, for instance while the last pane falls. */
  canPause(): boolean;
  /** A fresh game, from the first level. */
  restart(): void;
  nextLevel(): void;
  /** The panel has just gone away. */
  resumed(): void;
}

export interface Shell {
  running(): boolean;
  hint(words: string): void;
  showStanding(): void;
  /** The level is done: celebrates for a moment, then offers the next. */
  cleared(title: string, words: string, button: string): void;
  over(): void;
  /** Escape or P. */
  togglePause(): void;
  /** Starts Phaser, drawing at the screen's real pixels. */
  launch(world: { width: number; height: number }, background: string, makeScene: (pixels: number) => Phaser.Scene): void;
}

const CELEBRATION_MS = 1300;

export function makeShell(options: ShellOptions): Shell {
  const stage = element('stage');
  const panel = element('panel');
  const mainButton = element('panel-main');
  const restartButton = element('panel-restart');
  const soundButton = element('panel-sound');
  const musicButton = element('panel-music');

  let showing: Panel = 'title';
  /** The best score when this game began: it may be beaten, and saved, long before the game ends. */
  let bestBefore = bestScore(options.id);

  function show(next: Panel, heading = '', words = '', button = ''): void {
    showing = next;
    panel.hidden = next === null;
    element('hud').hidden = next === 'title';
    restartButton.hidden = next !== 'paused';
    if (next === null) {
      startMusic();
      showStanding();
      options.resumed();
    } else {
      stopMusic();
      element('panel-title').textContent = heading;
      element('panel-text').textContent = words;
      mainButton.textContent = button;
      hint('');
    }
  }

  function hint(words: string): void {
    const place = element('hint');
    place.textContent = words;
    place.hidden = words === '';
  }

  function showStanding(): void {
    const { score, level, lives } = options.standing();
    element('score').textContent = number(score);
    element('level').textContent = String(level);
    element('lives').textContent = String(lives);
  }

  function pause(): void {
    if (showing === null && options.canPause()) {
      show('paused', 'Paused', `Score ${number(options.standing().score)}`, 'Carry on');
    }
  }

  function restart(): void {
    offerScore(options.id, options.standing().score);
    bestBefore = bestScore(options.id);
    options.restart();
    rewindMusic();
    show(null);
  }

  function showSwitches(): void {
    soundButton.textContent = isOn('sound') ? 'Sounds: on' : 'Sounds: off';
    musicButton.textContent = isOn('music') ? 'Music: on' : 'Music: off';
    setSoundOn(isOn('sound'));
    setMusicOn(isOn('music'));
  }

  function flip(name: Switch): void {
    saveOn(name, !isOn(name));
    showSwitches();
  }

  mainButton.addEventListener('click', () => {
    wakeSound();
    if (showing === 'over') {
      restart();
      return;
    }
    if (showing === 'cleared') {
      options.nextLevel();
    }
    show(null);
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
  // Leaving for the picker, or closing the app, must not lose a best score.
  window.addEventListener('pagehide', () => offerScore(options.id, options.standing().score));

  element('level-word').textContent = options.levelWord;
  element('lives-word').textContent = options.livesWord;
  document.title = `${options.title} · Arcade Shed`;
  showSwitches();
  let welcome = options.welcome;
  if (bestBefore > 0) {
    welcome += `\nBest ${number(bestBefore)}`;
  }
  stage.hidden = false;
  show('title', options.title, welcome, 'Play');

  return {
    running: () => showing === null,
    hint,
    showStanding,
    cleared(title, words, button) {
      stopMusic();
      playSound('cleared');
      offerScore(options.id, options.standing().score);
      window.setTimeout(() => show('cleared', title, words, button), CELEBRATION_MS);
    },
    over() {
      stopMusic();
      playSound('over');
      const { score } = options.standing();
      offerScore(options.id, score);
      if (score > bestBefore) {
        show('over', 'New best!', `Score ${number(score)}`, 'Play again');
      } else {
        show('over', 'Game over', `Score ${number(score)}\nBest ${number(bestBefore)}`, 'Play again');
      }
    },
    togglePause() {
      if (showing === 'paused') {
        show(null);
      } else {
        pause();
      }
    },
    launch(world, background, makeScene) {
      // Up to 3 pixels per world unit, fitted to the stage by the stylesheet.
      const pixels = Math.min(3, Math.max(1, (stage.clientWidth / world.width) * window.devicePixelRatio));
      new Phaser.Game({
        type: Phaser.AUTO,
        parent: 'canvas',
        width: Math.round(world.width * pixels),
        height: Math.round(world.height * pixels),
        backgroundColor: background,
        scale: { mode: Phaser.Scale.NONE },
        input: { mouse: false, touch: false, keyboard: false },
        audio: { noAudio: true },
        banner: false,
        scene: makeScene(pixels),
      });
    },
  };
}
