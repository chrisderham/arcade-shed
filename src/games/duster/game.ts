// Puts Cloudbuster together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { ARROWS, makePad } from '../../shared/pad';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State } from './core';
import { newGame, nextWave, progress, start, stormyChance, WORLD } from './core';
import { DusterScene } from './scene';

type Button = 'left' | 'right' | 'thrust' | 'fire';

const DROP = 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z';
/** How long a good hit keeps the music lifted. */
const LIFT_SECONDS = 3;

export function startDuster(): void {
  let state: State = newGame(Math.random);
  let lift = 0;

  const shell = makeShell({
    id: 'duster',
    title: 'Cloudbuster',
    welcome: 'Rain is forecast for the fête.\nGo up and do something about it.',
    levelWord: 'Wave',
    livesWord: 'Planes',
    standing: () => ({ score: state.score, level: state.wave + 1, lives: state.lives }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame(Math.random);
    },
    nextLevel: () => {
      nextWave(state, Math.random);
      start(state);
    },
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Turn, thrust and spray.\nKeys: arrows, and Space to spray.\nThe edges of the sky join up.\nTap to start.');
      }
    },
  });

  function begin(): boolean {
    if (!shell.running()) {
      return false;
    }
    if (state.phase === 'ready') {
      shell.hint('');
      start(state);
    }
    return true;
  }

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'puff':
        playSound('squirt');
        break;
      case 'broken':
        lift = LIFT_SECONDS;
        if (event.size === 3) {
          playSound('boom');
        } else {
          playSound('pop');
        }
        break;
      case 'bolt':
        playSound('crack');
        break;
      case 'rival':
        playSound('bang');
        break;
      case 'prize':
      case 'saved':
      case 'life':
        playSound('power');
        break;
      case 'lost':
        playSound('lost');
        break;
      case 'cleared': {
        let words = 'More clouds are blowing in.';
        if (stormyChance(state.wave) === 0 && stormyChance(state.wave + 1) > 0) {
          words = 'Dark clouds next.\nThe little ones throw lightning.';
        }
        shell.cleared('Blue skies!', words, 'Next wave');
        break;
      }
      case 'over':
        shell.over();
        break;
    }
    if (event.type !== 'puff') {
      shell.showStanding();
    }
  }

  const pad = makePad<Button>(
    element('stage'),
    [
      { id: 'left', label: 'Turn left', icon: ARROWS.left, side: 'left', column: 1, row: 1, keys: ['ArrowLeft', 'a'] },
      { id: 'right', label: 'Turn right', icon: ARROWS.right, side: 'left', column: 2, row: 1, keys: ['ArrowRight', 'd'] },
      { id: 'thrust', label: 'Thrust', icon: ARROWS.up, side: 'right', column: 1, row: 1, keys: ['ArrowUp', 'w'] },
      { id: 'fire', label: 'Spray', icon: DROP, side: 'right', column: 2, row: 1, keys: [' '] },
    ],
    {
      press: () => {
        begin();
      },
      tap: () => {
        begin();
      },
      pause: () => shell.togglePause(),
    },
  );

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new DusterScene(
      {
        state: () => state,
        running: () => shell.running(),
        controls: () => ({ turn: Number(pad.held('right')) - Number(pad.held('left')), thrust: pad.held('thrust'), fire: pad.held('fire') }),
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
