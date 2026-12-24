// Puts Soft Landing together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { ARROWS, makePad } from '../../shared/pad';
import { element, number } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State } from './core';
import { newGame, nextPlace, placeFor, progress, start, WORLD } from './core';
import { BalloonScene } from './scene';

type Button = 'left' | 'right' | 'burn';

const FLAME = 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 1 2 2 2 2 2 0-3 0-5 2-8z';

export function startBalloon(): void {
  let state: State = newGame();
  let wasBurning = false;

  const shell = makeShell({
    id: 'balloon',
    title: 'Soft Landing',
    welcome: 'A balloon, a basket and the parish’s\nyellow landing strips. Mind the trees.',
    levelWord: 'Place',
    livesWord: 'Balloons',
    standing: () => ({ score: state.score, level: state.level + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame();
    },
    nextLevel: () => {
      nextPlace(state);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Land gently on every striped strip.\nHold the burner to rise, let go to sink.\nLittle fans push you left and right.\nKeys: up or Space, left, right.\nTap to start.');
      }
    },
  });

  function begin(): void {
    if (shell.running() && state.phase === 'ready') {
      shell.hint('');
      start(state);
    }
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'landed':
        playSound('power');
        break;
      case 'touch':
        playSound('wall');
        break;
      case 'low':
        playSound('bang');
        break;
      case 'mishap':
        if (event.why === 'geese') {
          playSound('caw');
        }
        playSound('lost');
        break;
      case 'cleared': {
        let words = `Gas left over: ${number(event.bonus)}.\nNext: ${placeFor(state.level + 1).name}.`;
        if (event.life) {
          words += '\nAnd a spare balloon!';
        }
        shell.cleared('All landed!', words, 'Next place');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  const pad = makePad<Button>(
    element('stage'),
    [
      { id: 'left', label: 'Fan left', icon: ARROWS.left, side: 'left', column: 1, row: 1, keys: ['ArrowLeft', 'a'] },
      { id: 'right', label: 'Fan right', icon: ARROWS.right, side: 'left', column: 2, row: 1, keys: ['ArrowRight', 'd'] },
      { id: 'burn', label: 'Burner', icon: FLAME, side: 'right', column: 1, row: 1, keys: ['ArrowUp', 'w', ' '] },
    ],
    { press: begin, tap: begin, pause: () => shell.togglePause() },
  );

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new BalloonScene(
      {
        state: () => state,
        running: () => shell.running(),
        controls: () => ({ burn: pad.held('burn'), fan: Number(pad.held('right')) - Number(pad.held('left')) }),
        beforeFrame: () => {
          if (state.burning && !wasBurning) {
            playSound('fire');
          }
          wasBurning = state.burning;
          feelMusic(progress(state), 0);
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
