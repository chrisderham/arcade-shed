// Puts Mind the Mushrooms together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State } from './core';
import { newGame, nextWave, progress, sendTo, start, WORLD } from './core';
import { MushroomsScene } from './scene';

/** World units a second with an arrow key held. */
const KEY_SPEED = 300;
/** On a touch screen the squirrel goes a little further than the finger, so a thumb can reach every corner. */
const FINGER_GAIN = 1.25;

export function startMushrooms(): void {
  let state: State = newGame(Math.random);
  let throws = 0;

  const shell = makeShell({
    id: 'mushrooms',
    title: 'Mind the Mushrooms',
    welcome: 'The ants have smelt your picnic.\nThrow acorns before they reach it.',
    levelWord: 'Wave',
    livesWord: 'Lives',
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
        shell.hint('Drag anywhere to move, any way.\nThe acorns throw themselves.\nHit a line in the middle and it splits.\nTap to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'throw':
        throws++;
        if (throws % 2 === 0) {
          playSound('squirt');
        }
        return;
      case 'chip':
        playSound('wall');
        return;
      case 'picked':
        playSound('stone');
        break;
      case 'ant':
        playSound('pop');
        break;
      case 'visitor':
      case 'stray':
        playSound('net');
        break;
      case 'seen-off':
      case 'life':
        playSound('power');
        break;
      case 'hit':
        playSound('lost');
        break;
      case 'cleared':
        shell.cleared('Picnic saved!', `Bonus ${event.bonus}.\nBut there are more ants on the way.`, 'Next wave');
        break;
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  const stage = element('stage');
  const scale = () => WORLD.width / stage.getBoundingClientRect().width;
  const held = new Set<string>();
  let finger: number | null = null;
  let lastX = 0;
  let lastY = 0;

  function begin(): void {
    if (shell.running() && state.phase === 'ready') {
      shell.hint('');
      start(state);
    }
  }

  window.addEventListener('pointerdown', (event) => {
    const onButton = event.target instanceof Element && event.target.closest('button, a') !== null;
    if (onButton || finger !== null) {
      return;
    }
    finger = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
  });
  window.addEventListener('pointermove', (event) => {
    if (!shell.running()) {
      return;
    }
    if (event.pointerType === 'mouse') {
      const box = stage.getBoundingClientRect();
      sendTo(state, (event.clientX - box.left) * scale(), (event.clientY - box.top) * scale());
    } else if (event.pointerId === finger) {
      const gain = scale() * FINGER_GAIN;
      sendTo(state, state.toX + (event.clientX - lastX) * gain, state.toY + (event.clientY - lastY) * gain);
      lastX = event.clientX;
      lastY = event.clientY;
    }
  });
  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === finger) {
      finger = null;
      begin();
    }
  });
  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === finger) {
      finger = null;
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      held.add(event.key);
    } else if (event.repeat) {
      return;
    } else if (event.key === ' ' && !(event.target instanceof Element && event.target.closest('button, a'))) {
      event.preventDefault();
      begin();
    } else if (event.key === 'Escape' || event.key === 'p') {
      shell.togglePause();
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.key));
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  function followKeys(seconds: number): void {
    const across = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
    const down = Number(held.has('ArrowDown')) - Number(held.has('ArrowUp'));
    if (across !== 0 || down !== 0) {
      sendTo(state, state.x + across * KEY_SPEED * seconds, state.y + down * KEY_SPEED * seconds);
    }
  }

  shell.launch(WORLD, '#17162b', (pixels) => {
    return new MushroomsScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          followKeys(seconds);
          feelMusic(progress(state), Math.min(8, state.wave + state.lines.length));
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
