import { app, go, screenVisit, shownScreen } from '../app/app';
import { hasTexts, t } from '../i18n/i18n';
import { button, h, modal } from './dom';

/** Said before any text is there, so no language is known to have loaded: Slovak and English together. */
const NO_TEXTS = {
  failed: ['Nepodarilo sa načítať hru. Skontroluj internet a skús to znova.', 'The game did not load. Check the internet and try again.'],
  retry: 'Skúsiť znova / Try again',
};

/**
 * The calm panel of a file that did not load: try again reloads the page; inside the game Esc, the
 * round X and "World map" go to the map (elsewhere to the start). At start, with no texts, only trying again.
 */
export function loadFailed(): void {
  if (document.querySelector('.load-failed')) return;
  const texts = hasTexts();
  const visit = screenVisit();
  const inGame = texts && !!app.profile && shownScreen() !== 'map' && shownScreen() !== 'start';
  const lines = texts ? [t('load.failed')] : NO_TEXTS.failed;
  modal(h('div', { class: 'confirm' },
    ...lines.map((line) => h('p', {}, line)),
    h('div', { class: 'row center' },
      button(texts ? t('load.retry') : NO_TEXTS.retry, () => location.reload(), 'btn primary', 'replay'),
      inGame ? button(t('end.toMap'), () => go('map'), 'btn', 'map') : null)), {
    cls: 'confirm-modal load-failed',
    closable: texts,
    // A new screen closes the panel too: only the player's own closing leads away.
    onClose: () => { if (visit === screenVisit() && shownScreen() !== 'start') go(inGame ? 'map' : 'start'); },
  });
}
