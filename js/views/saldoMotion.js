// Übersicht: Nach dem Eintragen, Ändern oder Löschen einer Buchung zählt der Saldo in den Kästen
// Monat und Jahr vom alten zum neuen Wert. Je größer die Änderung, desto länger zählt er (countMs).
// Einnahmen und Ausgaben darüber zeigen gleich den neuen Betrag.
//
// Ablauf: Das Formular ruft vor dem Speichern rememberSaldo() auf. Die Übersicht zeigt danach noch den
// alten Saldo und beginnt zu zählen, sobald das Formular zu und der Saldo im Bild ist. Buchungen, die
// unter Finanzen eingetragen wurden, zählen beim nächsten Besuch der Übersicht. Beim Öffnen der App, beim
// Wechseln der Reiter und bei von selbst gebuchten Daueraufträgen bewegt sich nichts.

import { state, sumBookings } from '../data.js';
import { todayISO, formatBalance, saldoClass } from '../format.js';
import { isFormOpen, onFormClosed } from './formState.js';

/**
 * Wie lange gezählt wird (ms), je nach Änderung in Cent: jede Zehnerstufe eine Sekunde länger –
 * bis 1 € 1 s, 10 € 2 s, 100 € 3 s, ab 1.000 € 4 s (dazwischen fließend, z. B. 35 € rund 2,5 s).
 */
export function countMs(cents) {
  const seconds = 1 + Math.log10(Math.max(1, Math.abs(cents) / 100));
  return Math.round(Math.min(4, seconds) * 1000);
}

/** Zeitraum der beiden Kästen: aktueller Monat und aktuelles Jahr */
const PERIODS = { month: () => todayISO().slice(0, 7), year: () => todayISO().slice(0, 4) };

// Zuletzt auf der Übersicht gezeigter Saldo, der noch nicht zum neuen gezählt hat: { period, balance }
const waiting = { month: null, year: null };
let cards = []; // vorbereitete Kästen der gerade gezeigten Übersicht

const balanceOf = (period) => sumBookings(state.bookings.filter((b) => b.date.startsWith(period))).balance;

/** Vor dem Speichern oder Löschen: Saldo merken (mehrere Buchungen nacheinander zählen zusammen) */
export function rememberSaldo() {
  for (const key of Object.keys(PERIODS)) {
    const period = PERIODS[key]();
    if (waiting[key]?.period !== period) waiting[key] = { period, balance: balanceOf(period) };
  }
}

/** Nach dem Aufbau der Übersicht: geänderte Kästen vorbereiten und zählen lassen */
export function animateSaldo(root) {
  cards = [];
  for (const key of Object.keys(PERIODS)) {
    const before = waiting[key];
    if (!before) continue;
    const period = PERIODS[key]();
    const to = balanceOf(period);
    const el = root.querySelector(`#ov-${key} [data-k="${key}-balance"]`);
    // Kasten ausgeblendet, neuer Monat oder Saldo gleich geblieben: nichts zu zeigen
    if (!el || before.period !== period || before.balance === to) { waiting[key] = null; continue; }
    const c = { key, el, from: before.balance, to };
    showAt(c, 0);
    cards.push(c);
  }
  if (!isFormOpen()) start();
}

onFormClosed(start);

/** Jeden Saldo zählen lassen, sobald er zu sehen ist (nicht hinter der Menüleiste) */
function start() {
  for (const c of cards) {
    if (typeof IntersectionObserver === 'undefined') { play(c); continue; }
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      play(c);
    }, { threshold: 0.6, rootMargin: '0px 0px -90px 0px' });
    io.observe(c.el);
  }
  cards = [];
}

function play(c) {
  if (!c.el.isConnected) return; // inzwischen neu aufgebaut – der neue Kasten zählt
  waiting[c.key] = null;
  // „Bewegung reduzieren“ am iPhone: gleich den neuen Saldo zeigen
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { showAt(c, 1); return; }
  const duration = countMs(c.to - c.from);
  let t0 = null;
  const step = (t) => {
    t0 ??= t;
    const p = Math.min(1, (t - t0) / duration);
    showAt(c, 1 - (1 - p ** 1.6) ** 3); // sanft anlaufen, lange und weich auslaufen
    if (p < 1 && c.el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Saldo auf dem Weg vom alten (0) zum neuen Wert (1) */
function showAt({ el, from, to }, p) {
  const cents = Math.round(from + (to - from) * p);
  el.textContent = formatBalance(cents);
  el.className = `stat-value ${saldoClass(cents)}`.trim();
}
