// Puts Turnip for the Books together: the scene, the controls and the words.

import { feelMusic } from '../../shared/music';
import { element } from '../../shared/page';
import { makeShell } from '../../shared/shell';
import { playSound } from '../../shared/sound';
import type { GameEvent, State } from './core';
import { aim, fire, newGame, nextDuel, pick, start, TRAY, VEGETABLES, WORLD } from './core';
import { SIGNS, TurnipsScene } from './scene';

/** World units to pull back for a full-strength lob, and the least that counts as a pull. */
const PULL = { most: 170, least: 14 } as const;
const KEY_TURN = 0.6;
const KEY_POWER = 0.35;

export function startTurnips(): void {
  let state: State = newGame(Math.random);
  let scene: TurnipsScene | null = null;

  const shell = makeShell({
    id: 'turnips',
    title: 'Turnip for the Books',
    welcome: 'Two farms, one hill, no hard feelings.\nPlay the computer, or pass it to a friend.',
    levelWord: 'Round',
    livesWord: 'Health',
    standing: () => ({ score: state.score, level: state.round + 1, lives: state.farmers[0].health }),
    canPause: () => state.phase !== 'cleared' && state.phase !== 'over',
    restart: () => {
      state = newGame(Math.random);
    },
    nextLevel: () => nextDuel(state, Math.random),
    resumed: () => {
      if (state.phase === 'ready') {
        shell.hint('Pull back anywhere and let go to lob.\nFurther back goes further.\nPick a sign to start.');
      }
    },
  });

  function onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'lob':
        playSound('launch');
        break;
      case 'burst':
        playSound('pop');
        break;
      case 'dig':
        playSound('stone');
        break;
      case 'bang':
        playSound(event.size > 20 ? 'boom' : 'crack');
        break;
      case 'hurt':
        playSound('smash');
        break;
      case 'won':
        celebrate(event);
        break;
      case 'over':
        shell.over();
        break;
    }
    shell.showStanding();
  }

  function celebrate(event: { readonly side: number; readonly bonus: number }): void {
    if (state.twoPlayers) {
      const winner = event.side === 0 ? 'Blue' : 'Red';
      shell.cleared(`${winner} farm wins!`, 'Shake hands, and swap who goes first.', 'Another duel');
      return;
    }
    shell.cleared('Best of the crop!', `Bonus ${event.bonus}.\nA night's rest mends 50 health.\nThe next farmer is a better shot.`, 'Next round');
  }

  function choose(twoPlayers: boolean): void {
    if (state.phase === 'ready') {
      shell.hint('');
      start(state, twoPlayers);
      playSound('bat');
      shell.showStanding();
    }
  }

  function send(): void {
    for (const event of fire(state)) {
      scene?.react(event);
      onEvent(event);
    }
  }

  const stage = element('stage');
  function place(event: PointerEvent): { x: number; y: number } {
    const box = stage.getBoundingClientRect();
    const scale = WORLD.width / box.width;
    return { x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale };
  }

  let finger: number | null = null;
  let from = { x: 0, y: 0 };
  let pulled = false;

  window.addEventListener('pointerdown', (event) => {
    const onButton = event.target instanceof Element && event.target.closest('button, a') !== null;
    if (onButton || finger !== null || !shell.running()) {
      return;
    }
    finger = event.pointerId;
    from = place(event);
    pulled = false;
  });

  window.addEventListener('pointermove', (event) => {
    if (event.pointerId !== finger || !shell.running() || state.phase !== 'aim') {
      return;
    }
    const at = place(event);
    // Like a real catapult: pull away from where it should go.
    let across = from.x - at.x;
    if (state.turn === 1) {
      across = -across;
    }
    const up = at.y - from.y;
    const far = Math.hypot(across, up);
    pulled = far > PULL.least;
    if (pulled) {
      aim(state, Math.atan2(up, across), (far - PULL.least) / (PULL.most - PULL.least));
    }
  });

  window.addEventListener('pointerup', (event) => {
    if (event.pointerId !== finger) {
      return;
    }
    finger = null;
    if (!shell.running()) {
      return;
    }
    if (pulled) {
      pulled = false;
      send();
    } else {
      tap(place(event));
    }
  });

  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === finger) {
      finger = null;
      pulled = false;
    }
  });

  function tap({ x, y }: { x: number; y: number }): void {
    if (state.phase === 'ready') {
      const sign = SIGNS.findIndex((each) => Math.abs(x - each.x) < each.width / 2 + 6 && Math.abs(y - each.y) < each.height / 2 + 6);
      if (sign >= 0) {
        choose(sign === 1);
      }
    } else if (y > TRAY.top) {
      const kind = VEGETABLES[Math.min(VEGETABLES.length - 1, Math.max(0, Math.floor(x / TRAY.each)))];
      if (pick(state, kind)) {
        playSound('bat');
      }
    }
  }

  const held = new Set<string>();
  window.addEventListener('keydown', (event) => {
    if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      held.add(event.key);
      return;
    }
    if (event.repeat) {
      return;
    }
    if (event.key === 'Escape' || event.key === 'p') {
      shell.togglePause();
      return;
    }
    const onButton = event.target instanceof Element && event.target.closest('button, a') !== null;
    if (!shell.running() || onButton) {
      return;
    }
    const digit = Number(event.key);
    if (event.key === ' ') {
      event.preventDefault();
      if (state.phase === 'ready') {
        choose(false);
      } else {
        send();
      }
    } else if (state.phase === 'ready' && (digit === 1 || digit === 2)) {
      choose(digit === 2);
    } else if (digit >= 1 && digit <= VEGETABLES.length) {
      pick(state, VEGETABLES[digit - 1]);
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.key));
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Up and down for how hard, left and right to tip the aim that way. */
  function followKeys(seconds: number): void {
    const across = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'));
    const up = Number(held.has('ArrowUp')) - Number(held.has('ArrowDown'));
    if (state.phase !== 'aim' || (across === 0 && up === 0)) {
      return;
    }
    const { angle, power } = state.farmers[state.turn];
    const way = state.turn === 0 ? 1 : -1;
    aim(state, angle - across * way * KEY_TURN * seconds, power + up * KEY_POWER * seconds);
  }

  shell.launch(WORLD, '#17162b', (pixels) => {
    scene = new TurnipsScene(
      {
        state: () => state,
        running: () => shell.running(),
        beforeFrame: (seconds) => {
          followKeys(seconds);
          const [left, right] = state.farmers;
          feelMusic(1 - Math.min(left.health, right.health) / 100, Math.min(8, state.round));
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
