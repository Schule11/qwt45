// Berechnet die Auswertung eines Jahres oder Monats – genutzt vom Bildschirm
// "Auswertung", vom CSV- und vom PDF-Export. So stimmen alle drei immer überein.

import { state, categoryById, sumBookings } from './data.js';
import { todayISO } from './format.js';

/** Buchungen eines Zeitraums ("JJJJ" oder "JJJJ-MM"), chronologisch */
function bookingsIn(period) {
  return state.bookings
    .filter((b) => b.date.startsWith(period))
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.createdAt < b.createdAt ? -1 : 1)));
}

/** Summen je Kategorie: { income: [...], expense: [...] } je { id, name, type, count, cents } */
function byCategory(bookings) {
  const byCat = new Map();
  for (const b of bookings) {
    const cat = categoryById(b.categoryId);
    const key = cat ? cat.id : `unknown-${b.type}`;
    if (!byCat.has(key)) {
      byCat.set(key, { id: cat?.id || null, name: cat?.name || 'Ohne Kategorie', type: b.type, count: 0, cents: 0 });
    }
    const entry = byCat.get(key);
    entry.count += 1;
    entry.cents += b.amountCents;
  }
  // Größte Posten zuerst – so sieht man sofort, wohin das Geld geht
  const cats = [...byCat.values()].sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name, 'de'));
  return {
    income: cats.filter((c) => c.type === 'income'),
    expense: cats.filter((c) => c.type === 'expense'),
  };
}

/**
 * Ergebnis:
 * {
 *   year, bookings (chronologisch), totals: {income, expense, balance},
 *   categories: { income: [...], expense: [...] },
 *   months: [12 × {income, expense, balance, count}]
 * }
 */
export function yearReport(year) {
  year = Number(year);
  const bookings = bookingsIn(String(year));
  const months = Array.from({ length: 12 }, () => ({ income: 0, expense: 0, balance: 0, count: 0 }));
  for (const b of bookings) {
    const m = months[Number(b.date.slice(5, 7)) - 1];
    if (b.type === 'income') m.income += b.amountCents;
    else m.expense += b.amountCents;
    m.count += 1;
  }
  for (const m of months) m.balance = m.income - m.expense;
  return { year, bookings, totals: sumBookings(bookings), categories: byCategory(bookings), months, avgMonths: averageMonths(year) };
}

/**
 * Feste Farbe je Kategorie (für die Ringe "Wohin ging das Geld?" / "Woher kam das Geld?"): Die über die ganze
 * Zeit größten Kategorien bekommen die Farbplätze 1 bis max, alle anderen zählen
 * zu "Weitere". So behält eine Kategorie ihre Farbe, egal welcher Monat gezeigt wird.
 * Ergebnis: Map(categoryId → Platz 1…max)
 */
export function categorySlots(type = 'expense', max = 6) {
  const sums = new Map();
  for (const b of state.bookings) {
    if (b.type === type) sums.set(b.categoryId, (sums.get(b.categoryId) || 0) + b.amountCents);
  }
  const ranked = [...sums.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, max);
  return new Map(ranked.map(([id], i) => [id, i + 1]));
}

const monthIndex = (ym) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;

/**
 * Über wie viele Monate im Jahr gemittelt wird („Ø pro Monat“):
 * ab dem ersten Monat mit Buchungen überhaupt (frühestens Januar) bis Dezember –
 * im laufenden Jahr nur bis zum aktuellen Monat (oder bis zur letzten Buchung, falls die später liegt).
 * Beispiel: App seit September 2025 → 2025 zählt 4 Monate; im Dezember 2026 zählt 2026 12 Monate.
 */
export function averageMonths(year, today = todayISO()) {
  year = Number(year);
  const used = state.bookings.map((b) => b.date.slice(0, 7));
  if (!used.length) return 1;
  const first = used.reduce((m, x) => (x < m ? x : m));
  const lastInYear = used.filter((m) => m.startsWith(String(year))).reduce((m, x) => (x > m ? x : m), `${year}-01`);
  const current = today.slice(0, 7);
  const thisYear = Number(current.slice(0, 4));
  const start = first > `${year}-01` ? first : `${year}-01`;
  let end;
  if (year < thisYear) end = `${year}-12`;
  else if (year === thisYear) end = current > lastInYear ? current : lastInYear;
  else end = lastInYear;
  return Math.max(1, monthIndex(end) - monthIndex(start) + 1);
}

/** Wie yearReport, aber für einen Monat ("JJJJ-MM") – ohne Monatsaufteilung */
export function monthReport(ym) {
  const bookings = bookingsIn(ym);
  return { month: ym, bookings, totals: sumBookings(bookings), categories: byCategory(bookings) };
}
