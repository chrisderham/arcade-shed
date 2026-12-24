// Puts Bale Out together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import { listenForSwipes } from '../../shared/swipe';
import type { GameEvent, State } from './core';
import { barnFor, bonusPoints, climb, jump, newGame, nextLevel, progress, start, turn, WORLD } from './core';
import { BalesScene } from './scene';

export function startBales(): void {
  let state: State = newGame(Math.random);
  /** Bales jumped in a row without being hit, for the music. */
  let streak = 0;

  const shell = makeShell({
    id: 'bales',
    title: 'Bale Out',
    welcome: 'The goat has your lunch.\nClimb the barn and get it back.',
    levelWord: 'Barn',
    livesWord: 'Lives',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase === 'ready' || state.phase === 'play' || state.phase === 'hit',
    restart: () => {
      state = newGame(Math.random);
      streak = 0;
    },
    nextLevel: () => nextLevel(state, Math.random),
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint(`${barnFor(state.level).name}\nTap to jump. Swipe left or right to turn.\nSwipe up to take the next ladder.\nTap to start.`);
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'jump':
        playSound('jump');
        break;
      case 'kick':
        playSound('goat');
        break;
      case 'over-bale':
        streak++;
        playSound('pop');
        break;
      case 'burst':
        playSound('smash', 3);
        break;
      case 'climb':
        playSound('wall');
        break;
      case 'item':
        if (event.item.kind === 'egg') {
          playSound('egg');
        } else {
          playSound('power');
        }
        break;
      case 'hit':
        streak = 0;
        playSound('lost');
        break;
      case 'cleared':
        shell.cleared(
          'Lunch is saved!',
          `Time bonus ${bonusPoints(state)}.\nBut the goat has run off with your tea.\nNext: ${barnFor(state.level + 1).name}`,
          'After him!',
        );
        break;
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  listenForSwipes({
    tap: () => {
      if (!shell.running()) {
        return;
      }
      if (state.phase === 'ready') {
        shell.hint('');
        start(state);
      } else {
        jump(state);
      }
    },
    swipe: (direction) => {
      if (!shell.running()) {
        return;
      }
      if (direction === 'left') {
        turn(state, -1);
      } else if (direction === 'right') {
        turn(state, 1);
      } else {
        climb(state, direction === 'up');
      }
    },
    pause: () => shell.togglePause(),
  });

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new BalesScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: () => feelMusic(progress(state), Math.min(8, streak)),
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
