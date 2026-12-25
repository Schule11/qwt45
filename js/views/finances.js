// Bildschirm "Finanzen": Buchungen und Auswertung in einem Reiter.
// Oben ein Umschalter Buchungen | Monat | Jahr; die gewählte Ansicht steht in
// der Adresse (#/finanzen/buchungen, …/monat, …/jahr). So springen z. B. ein Tipp
// auf eine Kategorie in die gefilterte Liste und ein Monat der Jahrestabelle in
// die Monatsansicht.

import { h, mount, icon } from '../ui.js';
import { pageHeader } from './components.js';
import { renderList } from './bookings.js';
import { renderMonth, renderYear } from './report.js';
import { openRecurringList } from './recurringList.js';
import { swap } from '../motion.js';

const MODES = [
  ['buchungen', 'Buchungen'],
  ['monat', 'Monat'],
  ['jahr', 'Jahr'],
];

// Zuletzt gewählte Ansicht (gilt, wenn nur "#/finanzen" aufgerufen wird, z. B. über den Reiter)
let last = 'buchungen';

/** Ansicht zu einer Adresse („monat“ …); ohne Angabe die zuletzt gewählte */
export const modeFor = (sub) => (MODES.some(([key]) => key === sub) ? sub : last);

export function render(root, sub = null) {
  const mode = modeFor(sub);
  last = mode;
  // dir: beim Blättern -1 (‹) oder 1 (›) – die Werte gleiten dann in diese Richtung
  const rerender = (dir = 0) => {
    const y = window.scrollY;
    swap(root, dir ? { kind: 'page', dir } : null, () => {
      root.replaceChildren();
      render(root, mode);
      window.scrollTo(0, y);
    });
  };

  const switcher = h('div', { class: 'view-switch period-switch', role: 'group', 'aria-label': 'Ansicht' },
    MODES.map(([key, label]) => h('button', {
      type: 'button',
      'data-mode': key,
      'aria-pressed': String(key === mode),
      onclick: () => { if (key !== mode) location.hash = `#/finanzen/${key}`; },
    }, label)));

  // Daueraufträge: kleiner Knopf oben rechts (neben den Einstellungen)
  const recBtn = h('button', {
    type: 'button', class: 'round-btn', id: 'rec-open', 'aria-label': 'Daueraufträge', title: 'Daueraufträge',
    onclick: () => openRecurringList(),
  }, icon('repeat', 22));

  mount(root, pageHeader('Finanzen', { actions: [recBtn] }), switcher);
  if (mode === 'buchungen') renderList(root);
  else if (mode === 'monat') renderMonth(root, rerender);
  else renderYear(root, rerender);
}
