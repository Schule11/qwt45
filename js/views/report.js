// Auswertung (Teil von "Finanzen"): Einnahmen, Ausgaben und Saldo für einen Monat
// oder ein Jahr – mit Blättern (‹ ›), Ring "Wohin ging das Geld?", Kategorien,
// Diagrammen und Export (CSV, PDF).

import { h, mount, icon, toast, alertDialog, choiceDialog } from '../ui.js';
import { state, bookingYears, categoryById } from '../data.js';
import {
  formatMoney, formatSigned, formatBalance, formatMoneyWhole, formatBalanceWhole, monthLabel, todayISO, MONTHS,
} from '../format.js';
import { yearReport, monthReport, categorySlots } from '../yearReport.js';
import { bookingsCsv, summaryCsv, reportPdf } from '../exports.js';
import { saveFile, prefersShare } from '../files.js';
import { shiftMonth } from '../hours.js';
import { statBlock, cardHead } from './components.js';
import { showBookings } from './bookings.js';
import { monthlyChart, ringChart } from './charts.js';
import { catTile } from './catIcons.js';

// Auswahl bleibt erhalten, solange die App offen ist
const view = {
  month: todayISO().slice(0, 7),
  year: new Date().getFullYear(),
  allCats: { expense: false, income: false }, // „Alle anzeigen“ aufgeklappt?
};

// Lange Kategorienlisten: die größten fünf zeigen, der Rest hinter „Alle … anzeigen“.
// Erst ab sieben Kategorien – eine einzelne versteckte Zeile lohnt den Knopf nicht.
const CAT_SHOW = 5;

/** Zeilen einer Kategorienliste, bei Bedarf gekürzt; kind: 'expense' | 'income' */
function catList(rows, kind) {
  const box = h('div', { class: 'cat-list' });
  const render = () => {
    const long = rows.length > CAT_SHOW + 1;
    const short = long && !view.allCats[kind];
    const more = long
      ? h('button', {
        type: 'button',
        class: 'btn-text more-btn',
        'aria-expanded': String(!short),
        onclick: () => { view.allCats[kind] = short; render(); },
      }, short ? `Alle ${rows.length} Kategorien anzeigen` : 'Weniger anzeigen')
      : null;
    box.replaceChildren(...(short ? rows.slice(0, CAT_SHOW) : rows), ...(more ? [more] : []));
  };
  render();
  return box;
}

/** Finanzen → Monat mit diesem Monat ("JJJJ-MM") öffnen, z. B. von der Übersicht */
export function showMonth(ym) {
  view.month = ym;
  location.hash = '#/finanzen/monat';
}

/** Finanzen → Jahr mit diesem Jahr öffnen */
export function showYear(year) {
  view.year = Number(year);
  location.hash = '#/finanzen/jahr';
}

// ---------- Bausteine ----------

/**
 * Kopf zum Blättern: ‹ [Auswahl] ›. options: [[Wert, Text], …] in Reihenfolge alt → neu.
 * Die Mitte ist eine Klappliste (zum Springen), die Pfeile blättern um eins.
 */
function periodNav({ options, value, label, onChange }) {
  const i = options.findIndex(([v]) => String(v) === String(value));
  // Blättern nur mit ‹ und › – der Monat bzw. das Jahr in der Mitte ist reiner Text
  const arrow = (dir, aria, disabled) => h('button', {
    type: 'button', class: 'round-btn nav-arrow', 'aria-label': aria, disabled,
    onclick: () => onChange(options[i + dir][0]),
  }, icon(dir < 0 ? 'back' : 'forward', 20));
  return h('div', { class: 'period-nav' },
    arrow(-1, label === 'Monat' ? 'Vorheriger Monat' : 'Vorheriges Jahr', i <= 0),
    h('div', { class: 'period-label', 'data-value': String(value), 'aria-live': 'polite' }, options[i]?.[1] ?? String(value)),
    arrow(1, label === 'Monat' ? 'Nächster Monat' : 'Nächstes Jahr', i >= options.length - 1));
}

const CATEGORY_CARD = {
  expense: { title: 'Wohin ging das Geld?', caption: 'Ausgaben', className: 'expense-card' },
  income: { title: 'Woher kam das Geld?', caption: 'Einnahmen', className: 'income-card' },
};

/**
 * Ring mit Liste der Kategorien – „Wohin ging das Geld?“ (Ausgaben) bzw. „Woher kam das Geld?“ (Einnahmen).
 * Die Farbe der Symbol-Kachel ist zugleich die Farbe des Ringteils (Legende).
 */
function categoryCard(r, filter, type) {
  const list = r.categories[type];
  if (!list.length) return null;
  const avgMonths = r.avgMonths || null; // nur im Jahr: Ø pro Monat je Kategorie
  const { title, caption, className } = CATEGORY_CARD[type];
  const slots = categorySlots(type);
  const parts = list.map((c) => ({ id: c.id || 'none', name: c.name, cents: c.cents, slot: slots.get(c.id) || 0 }));
  return h('section', { class: `card card-list ring-card ${className}` },
    cardHead(null, title),
    ringChart(parts, { caption }),
    catList(list.map((c, i) => categoryRow(c, r.totals[type], filter, { slot: parts[i].slot, avgMonths })), type));
}

/** Zeile einer Kategorie (antippen = Buchungen dieser Kategorie zeigen); avgMonths: darunter „Ø … / Monat“ */
function categoryRow(c, total, filter, { slot = null, avgMonths = null } = {}) {
  const pct = total > 0 ? Math.round((c.cents / total) * 100) : 0;
  return h('button', {
    type: 'button',
    class: 'report-row report-link',
    onclick: () => showBookings({ ...filter, category: c.id || 'all' }),
  },
  catTile(categoryById(c.id), { slot }),
  h('div', { class: 'report-main' },
    h('div', { class: 'report-name' }, c.name),
    h('div', { class: 'report-sub' }, `${c.count}\u00a0${c.count === 1 ? 'Buchung' : 'Buchungen'} · ${pct}\u00a0%`)),
  h('div', { class: 'report-amts' },
    h('div', { class: `report-amt ${c.type === 'income' ? 'pos' : 'neg'}` }, formatSigned(c.cents, c.type)),
    // kurz und in ganzen Euro, damit Name und Unterzeile links Platz behalten
    avgMonths ? h('div', { class: 'report-avg', title: 'Durchschnitt pro Monat' }, `Ø ${formatMoneyWhole(c.cents / avgMonths)} mtl.`) : null));
}

// ---------- Monat ----------

/** Alle Monate vom ersten mit Buchungen bis zum aktuellen (bzw. letzten mit Buchungen), alt → neu */
function monthRange() {
  const cur = todayISO().slice(0, 7);
  const used = state.bookings.map((b) => b.date.slice(0, 7));
  const first = used.reduce((m, x) => (x < m ? x : m), cur);
  const last = used.reduce((m, x) => (x > m ? x : m), cur);
  const list = [];
  for (let ym = first; ym <= last; ym = shiftMonth(ym, 1)) list.push(ym);
  return list;
}

/** Auswertung eines Monats; rerender baut den ganzen Bildschirm neu auf */
export function renderMonth(root, rerender) {
  const months = monthRange();
  if (!months.includes(view.month)) view.month = todayISO().slice(0, 7);
  const r = monthReport(view.month);
  const go = (ym) => { view.month = ym; rerender(); };

  const head = h('section', { class: 'card' },
    periodNav({ options: months.map((m) => [m, monthLabel(m)]), value: view.month, label: 'Monat', onChange: go }),
    statBlock(r.totals, { key: 'report' }));

  if (!r.bookings.length) {
    mount(root, head, h('div', { class: 'empty' },
      h('strong', null, `Keine Buchungen im ${monthLabel(view.month)}`),
      'Sobald du Einnahmen oder Ausgaben erfasst hast, siehst du hier, wohin das Geld geht.'));
    return;
  }

  const filter = { month: view.month };
  mount(root,
    head,
    categoryCard(r, filter, 'expense'),
    categoryCard(r, filter, 'income'),
    h('p', { style: 'text-align:center; margin: 8px 0 0' },
      h('button', { type: 'button', class: 'btn-text', onclick: () => showBookings({ month: view.month }) },
        `Alle ${r.bookings.length} Buchungen im ${monthLabel(view.month)}`)),
  );
}

// ---------- Jahr ----------

/** Export als Auswahl: PDF oder CSV. Die Datei entsteht direkt im Tipp (wichtig fürs iPhone). */
function openExport(year) {
  const run = (make) => {
    let file;
    try {
      file = make(year);
    } catch (err) {
      console.error(err);
      alertDialog({ title: 'Export fehlgeschlagen', text: err.message || String(err) });
      return;
    }
    const share = prefersShare(file);
    saveFile(file, (ok) => { if (ok && !share) toast(`${file.name} heruntergeladen`); });
  };
  choiceDialog({
    title: `Export ${year}`,
    text: 'PDF: Jahresübersicht mit allen Buchungen – zum Ablegen oder Ausdrucken. CSV: für Excel oder Numbers.',
    buttons: [
      { label: 'PDF-Jahresübersicht', kind: 'primary', onClick: () => run(reportPdf) },
      { label: 'Buchungen als CSV', onClick: () => run(bookingsCsv) },
      { label: 'Summen als CSV', onClick: () => run(summaryCsv) },
      { label: 'Abbrechen' },
    ],
  });
}

/** Auswertung eines Jahres */
export function renderYear(root, rerender) {
  const years = bookingYears(); // neu → alt
  if (!years.includes(view.year)) view.year = years[0];
  const r = yearReport(view.year);
  const allYears = [];
  for (let y = years[years.length - 1]; y <= years[0]; y += 1) allYears.push([y, String(y)]);

  const head = h('section', { class: 'card' },
    periodNav({ options: allYears, value: view.year, label: 'Jahr', onChange: (v) => { view.year = Number(v); rerender(); } }),
    statBlock(r.totals, { key: 'report' }),
    // Durchschnitt: Saldo je Monat und über wie viele Monate gemittelt wird
    r.bookings.length
      ? h('div', { class: 'stat avg' },
        h('span', { class: 'stat-label' }, `Ø pro Monat (${r.avgMonths} ${r.avgMonths === 1 ? 'Monat' : 'Monate'})`),
        h('span', { class: 'stat-value', 'data-k': 'report-avg' }, formatBalanceWhole(r.totals.balance / r.avgMonths)))
      : null,
    r.bookings.length
      ? h('div', { class: 'card-foot' },
        h('button', { type: 'button', class: 'btn-text export-btn', onclick: () => openExport(view.year) }, icon('download', 20), 'Exportieren'))
      : null);

  if (!r.bookings.length) {
    mount(root, head, h('div', { class: 'empty' },
      h('strong', null, `Keine Buchungen in ${view.year}`),
      'Sobald du Einnahmen oder Ausgaben erfasst hast, siehst du hier die Summen des Jahres.'));
    return;
  }

  // --- Monate als Liste: nur der Saldo (grün/rot); antippen = Auswertung dieses Monats ---
  const monthRows = r.months
    .map((m, i) => ({ ...m, i }))
    .filter((m) => m.count)
    .reverse()
    .map((m) => h('button', {
      type: 'button',
      class: 'row month-row',
      'aria-label': `${MONTHS[m.i]} ${view.year}: Saldo ${formatBalance(m.balance)}. Auswertung öffnen`,
      onclick: () => showMonth(`${view.year}-${String(m.i + 1).padStart(2, '0')}`),
    },
    h('div', { class: 'row-main' }, h('div', { class: 'row-title' }, MONTHS[m.i])),
    h('div', { class: `amt ${m.balance > 0 ? 'pos' : m.balance < 0 ? 'neg' : ''}`.trim() }, formatBalance(m.balance)),
    h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›')));

  const filter = { year: String(view.year) };
  mount(root,
    head,
    h('section', { class: 'card' },
      cardHead(null, 'Einnahmen & Ausgaben'),
      monthlyChart(r.months, {
        year: view.year,
        onOpen: (i) => showMonth(`${view.year}-${String(i + 1).padStart(2, '0')}`),
      })),
    h('section', { class: 'card list-card' },
      cardHead(null, 'Monate'),
      h('div', { class: 'rows' }, monthRows)),
    categoryCard(r, filter, 'expense'),
    categoryCard(r, filter, 'income'),
  );
}
