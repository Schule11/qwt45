// Bildschirm "Übersicht": je ein Kasten für den aktuellen Monat, das aktuelle Jahr
// und die Überstunden; darunter Hinweise und die zuletzt erfassten Buchungen.
// Ein Tipp auf einen Kasten öffnet die passende Auswertung.
// Welche Kästen erscheinen, lässt sich unter Einstellungen → Übersicht festlegen.

import { h, mount } from '../ui.js';
import { isIOS, isStandalone } from '../ui.js';
import { state, sumBookings, updateLocal, hiddenOverviewCards } from '../data.js';
import { monthLabel, todayISO } from '../format.js';
import { OVERVIEW_CARDS } from '../defaults.js';
import { backupDue, snoozeUntil } from '../notices.js';
import { doExport, showOverviewSettings } from './settings.js';
import { bookingRow, pageHeader, statBlock, cardHead, tapCard } from './components.js';
import { balanceCard, missingHint } from './hours.js';
import { showMonth, showYear } from './report.js';
import { animateSaldo } from './saldoMotion.js';

export function render(root) {
  const ym = todayISO().slice(0, 7);
  const year = ym.slice(0, 4);
  const hidden = hiddenOverviewCards();
  const shows = (key) => !hidden.has(key);

  mount(root,
    pageHeader('Übersicht'),
    installHint(),

    // 1. Aktueller Monat
    shows('month') ? tapCard({ onClick: () => showMonth(ym), id: 'ov-month' },
      cardHead('calendar', monthLabel(ym), { chevron: true }),
      statBlock(sumBookings(state.bookings.filter((b) => b.date.startsWith(ym))), { key: 'month' })) : null,

    // 2. Aktuelles Jahr
    shows('year') ? tapCard({ onClick: () => showYear(year), id: 'ov-year' },
      cardHead('chart', `Jahr ${year}`, { chevron: true }),
      statBlock(sumBookings(state.bookings.filter((b) => b.date.startsWith(year))), { key: 'year' })) : null,

    // 3. Überstunden: aktueller Stand, Lücken (der Hinweis gehört zum Kasten)
    shows('hours') ? balanceCard({ onClick: () => { location.hash = '#/stunden'; } }) : null,
    shows('hours') ? missingHint() : null,

    backupNotice(),

    // 4. Zuletzt erfasst
    shows('recent') ? recentCard() : null,

    // Alles ausgeblendet: Weg zurück zeigen
    OVERVIEW_CARDS.every((c) => hidden.has(c.key)) ? allHiddenCard() : null,
  );

  // Seit dem letzten Blick eine Buchung eingetragen, geändert oder gelöscht? Dann zählt der Saldo zum neuen Wert
  animateSaldo(root);
}

/** Die drei zuletzt erfassten Buchungen */
function recentCard() {
  const recent = [...state.bookings]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 3);
  return h('section', { class: 'card list-card', id: 'ov-recent' },
    // Kopf mit › wie bei den anderen Kästen; führt zu allen Buchungen
    cardHead('history', 'Zuletzt erfasst', { href: '#/finanzen/buchungen' }),
    recent.length
      ? h('div', { class: 'rows' },
        recent.map((b) => bookingRow(b, { withYear: b.date.slice(0, 4) !== todayISO().slice(0, 4), icons: false })),
        h('a', { href: '#/finanzen/buchungen', class: 'btn-text more-btn' }, 'Alle Buchungen'))
      : h('div', { class: 'empty' },
        h('strong', null, 'Noch nichts erfasst'),
        'Tippe unten rechts auf +, um die erste Einnahme oder Ausgabe einzutragen.'));
}

/** Hinweis, wenn in den Einstellungen alle Kästen ausgeblendet sind */
function allHiddenCard() {
  return h('section', { class: 'card', id: 'ov-all-hidden' },
    h('div', { class: 'empty' },
      h('strong', null, 'Alle Kästen ausgeblendet'),
      'Unter Einstellungen → Übersicht wählst du, welche Kästen hier erscheinen.'),
    h('button', { type: 'button', class: 'btn primary block', onclick: showOverviewSettings }, 'Kästen auswählen'));
}

/** Erinnerung an ein Backup */
function backupNotice() {
  const due = backupDue();
  if (!due) return null;
  const btn = h('button', { type: 'button', class: 'btn primary', onclick: () => doExport(btn) }, 'Backup erstellen');
  return h('div', { class: 'notice' },
    h('strong', null, 'Zeit für ein Backup'),
    h('p', null, due.last
      ? `Dein letztes Backup ist ${due.ageDays} Tage alt und seitdem hat sich etwas geändert.`
      : 'Du hast noch kein Backup gemacht. Sichere deine Daten, damit nichts verloren geht.'),
    h('div', { class: 'notice-actions' },
      btn,
      h('button', { type: 'button', class: 'btn-text', onclick: () => updateLocal({ backupSnoozeUntil: snoozeUntil(3) }) }, 'Später')));
}

/** Auf dem iPhone im Safari-Tab: Hinweis, die App zum Home-Bildschirm hinzuzufügen. */
function installHint() {
  if (!isIOS() || isStandalone() || state.local.installHintDismissed) return null;
  return h('div', { class: 'notice' },
    h('strong', null, 'Als App installieren'),
    h('p', null, 'Tippe in Safari auf das Teilen-Symbol (Quadrat mit Pfeil, ggf. erst auf „•••“) und dann auf „Zum Home-Bildschirm“.'),
    h('p', null, 'Wichtig: Die installierte App hat ihren eigenen Speicher. Trage deine Daten nur dort ein – nicht hier im Safari-Tab.'),
    h('button', { type: 'button', class: 'btn-text', onclick: () => updateLocal({ installHintDismissed: true }) }, 'Verstanden'));
}
