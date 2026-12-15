// Liste "Daueraufträge": alle wiederkehrenden Zahlungen mit Rhythmus und nächster Zahlung.
// Antippen öffnet den Dauerauftrag zum Ändern, Beenden oder Löschen.

import { h, mount, icon, openSheet } from '../ui.js';
import { onChange, categoryName, categoryById } from '../data.js';
import { formatSigned } from '../format.js';
import { recurringSorted, nextDate, describeRhythm, describeStatus } from '../recurring.js';
import { openBookingForm } from './form.js';
import { catTile } from './catIcons.js';
import { cardHead } from './components.js';

export function openRecurringList(onClose = null) {
  const list = h('div');
  let unsubscribe = null;
  const { body } = openSheet({
    title: 'Daueraufträge',
    onClose: () => { unsubscribe?.(); onClose?.(); },
  });

  const row = (r) => {
    const ended = !nextDate(r);
    return h('button', {
      type: 'button',
      class: `row rec-row${ended ? ' ended' : ''}`,
      onclick: () => openBookingForm(null, { recurring: r }),
    },
    catTile(categoryById(r.categoryId)),
    h('div', { class: 'row-main' },
      // Titel und Betrag in einer Zeile, darunter Rhythmus und Status in voller Breite
      h('div', { class: 'rec-head' },
        h('span', { class: 'row-title' }, r.description || categoryName(r.categoryId)),
        h('span', { class: `amt ${r.type}` }, formatSigned(r.amountCents, r.type))),
      h('div', { class: 'row-sub' }, `${describeRhythm(r)} · ${categoryName(r.categoryId)}`),
      h('div', { class: 'row-sub' }, describeStatus(r))));
  };

  function render() {
    const all = recurringSorted();
    const active = all.filter((r) => nextDate(r));
    const ended = all.filter((r) => !nextDate(r));
    list.replaceChildren();
    if (!all.length) {
      mount(list, h('div', { class: 'empty' },
        h('strong', null, 'Noch keine Daueraufträge'),
        'Lege wiederkehrende Zahlungen wie Miete, Versicherung oder Abos einmal an – die App bucht sie dann von selbst.'));
      return;
    }
    // Wie überall: Überschrift mit Symbol im Kasten
    mount(list,
      active.length
        ? h('section', { class: 'card list-card', id: 'rec-active' }, cardHead('repeat', 'Aktiv'), h('div', { class: 'rows' }, active.map(row)))
        : null,
      ended.length
        ? h('section', { class: 'card list-card', id: 'rec-ended' }, cardHead('check', 'Beendet'), h('div', { class: 'rows' }, ended.map(row)))
        : null);
  }

  mount(body,
    h('p', { class: 'hint', style: 'margin: 0 2px 4px' },
      'Die App bucht fällige Zahlungen automatisch, sobald du sie öffnest – auch Termine, an denen sie nicht offen war.'),
    h('div', { style: 'margin: 14px 0 16px' },
      h('button', { type: 'button', class: 'btn primary block', id: 'rec-add', onclick: () => openBookingForm(null, { repeat: true }) },
        icon('repeat'), 'Neuer Dauerauftrag')),
    list);
  render();
  unsubscribe = onChange(render);
}
