// Keeps this tab in step with what other tabs save; the start page and the map show it at once.
import { audio } from '../audio/audio';
import { STORE_KEY } from '../storage/store';
import { app, applyProfileLook, loadPlayerWords, openRoute, screenVisit, shownScreen, useLanguage } from './app';

/** The screens drawn from the stored players. A level in play goes on and its result lands on the fresh data. */
const REDRAWN = ['start', 'taskImport', 'map'];

/** Runs `fn` once no dialog is open: a redraw would close the one the player is in. */
function afterDialogs(fn: () => void): void {
  const open = () => !!document.querySelector('.modal-back');
  if (!open()) return fn();
  new MutationObserver((_, watch) => {
    if (open()) return;
    watch.disconnect();
    fn();
  }).observe(document.body, { childList: true });
}

async function takeOver(): Promise<void> {
  if (!app.store.takeOver() || !REDRAWN.includes(shownScreen() ?? '')) return;
  const visit = screenVisit();
  // The player on the map may have another language or look by now. Not `selectProfile`: it saves, and two tabs would write in turns.
  const p = shownScreen() === 'map' ? app.profile : null;
  if (p) {
    await Promise.all([useLanguage(p.language), loadPlayerWords(p).catch(() => undefined)]);
    applyProfileLook(p);
    audio.setLevel(p.settings.sound);
  }
  // Its address opens the screen again, or the start page when the other tab removed the player.
  afterDialogs(() => {
    if (visit === screenVisit()) void openRoute(location.hash);
  });
}

export function watchOtherTabs(): void {
  window.addEventListener('storage', (e) => {
    if (e.key === STORE_KEY) void takeOver();
  });
  // A frozen or restored tab may have missed the event.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void takeOver();
  });
}
