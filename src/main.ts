import './styles.css';
import { element, number } from './shared/page';
import { qrSvg, SHARE_ADDRESS, SHARE_URL } from './shared/share';
import { bestScore } from './shared/store';

// Each game has its own address (such as #panes) and starts on a fresh page, so nothing of one game is left running
// in another, and the phone's Back button goes from a game to the picker.
const GAMES: Readonly<Record<string, () => Promise<void>>> = {
  panes: async () => (await import('./games/panes/game')).startPanes(),
  bales: async () => (await import('./games/bales/game')).startBales(),
  shoo: async () => (await import('./games/shoo/game')).startShoo(),
  slugs: async () => (await import('./games/slugs/game')).startSlugs(),
  chicken: async () => (await import('./games/chicken/game')).startChicken(),
};

const chosen = GAMES[location.hash.slice(1)];
if (chosen) {
  void chosen();
} else if (location.hash === '#share') {
  showShare();
} else {
  showPicker();
}
window.addEventListener('hashchange', () => location.reload());

function showPicker(): void {
  for (const id of Object.keys(GAMES)) {
    const best = bestScore(id);
    if (best > 0) {
      element(`best-${id}`).textContent = `Best ${number(best)}`;
    }
  }
  element('version').textContent = `Version ${__APP_VERSION__}`;
  element('picker').hidden = false;
}

function showShare(): void {
  document.title = 'Share · Arcade Shed';
  element('share-code').innerHTML = qrSvg();
  element('share-address').textContent = SHARE_ADDRESS;
  const send = element('share-send');
  // Only where the device has a share menu.
  send.hidden = !('share' in navigator);
  send.addEventListener('click', () => void sendLink());
  element('share').hidden = false;
}

async function sendLink(): Promise<void> {
  try {
    await navigator.share({ title: 'Arcade Shed', url: SHARE_URL });
  } catch {
    // Closing the share menu without choosing anything counts as an error; there is nothing to do.
  }
}
