// Übersicht: Nach dem Eintragen, Ändern oder Löschen einer Buchung zählen die Beträge in den
// Kästen Monat und Jahr vom alten zum neuen Wert, und neben „Saldo“ steht kurz die Differenz
// (▲ grün = mehr, ▼ rot = weniger).
//
// Ablauf: Das Formular ruft vor dem Speichern rememberSaldo() auf. Die Übersicht zeigt danach noch die
// alten Beträge und beginnt zu zählen, sobald das Formular zu und der Saldo im Bild ist. Buchungen, die
// unter Finanzen eingetragen wurden, zählen beim nächsten Besuch der Übersicht. Beim Öffnen der App, beim
// Wechseln der Reiter und bei von selbst gebuchten Daueraufträgen bewegt sich nichts.

import { h } from '../ui.js';
import { state, sumBookings } from '../data.js';
import { todayISO, formatSigned, formatSignedWhole, formatBalance, saldoClass } from '../format.js';
import { isFormOpen, onFormClosed } from './formState.js';

const COUNT_MS = 3200; // so lange zählen die Beträge
const DIFF_MS = 10000; // so lange steht die Differenz da (ab Beginn des Zählens)
const FADE_MS = 1000;  // Ausblenden, wie in css/app.css (.saldo-diff)

/** Zeitraum der beiden Kästen: aktueller Monat und aktuelles Jahr */
const PERIODS = { month: () => todayISO().slice(0, 7), year: () => todayISO().slice(0, 4) };

// Zuletzt auf der Übersicht gezeigte Summen, die noch nicht zum neuen Stand gezählt haben: { period, sums }
const waiting = { month: null, year: null };
let cards = []; // vorbereitete Kästen der gerade gezeigten Übersicht

const sumsFor = (period) => sumBookings(state.bookings.filter((b) => b.date.startsWith(period)));

/** Vor dem Speichern oder Löschen: Summen merken (mehrere Buchungen nacheinander zählen zusammen) */
export function rememberSaldo() {
  for (const key of Object.keys(PERIODS)) {
    const period = PERIODS[key]();
    if (waiting[key]?.period !== period) waiting[key] = { period, sums: sumsFor(period) };
  }
}

/** Nach dem Aufbau der Übersicht: geänderte Kästen vorbereiten und zählen lassen */
export function animateSaldo(root) {
  cards = [];
  for (const key of Object.keys(PERIODS)) {
    const from = waiting[key];
    if (!from) continue;
    const period = PERIODS[key]();
    const to = sumsFor(period);
    const card = root.querySelector(`#ov-${key}`);
    const changed = ['income', 'expense', 'balance'].some((k) => from.sums[k] !== to[k]);
    // Kasten ausgeblendet, neuer Monat oder nichts geändert: nichts zu zeigen
    if (!card || from.period !== period || !changed) { waiting[key] = null; continue; }
    const c = { key, card, from: from.sums, to };
    showAt(c, 0);
    cards.push(c);
  }
  if (!isFormOpen()) start();
}

onFormClosed(start);

/** Jeden Kasten zählen lassen, sobald seine Saldo-Zeile zu sehen ist (nicht hinter der Menüleiste) */
function start() {
  for (const c of cards) {
    const row = c.card.querySelector('.stat.total');
    if (typeof IntersectionObserver === 'undefined') { play(c); continue; }
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      play(c);
    }, { threshold: 0.6, rootMargin: '0px 0px -90px 0px' });
    io.observe(row);
  }
  cards = [];
}

function play(c) {
  if (!c.card.isConnected) return; // inzwischen neu aufgebaut – der neue Kasten zählt
  waiting[c.key] = null;
  showDiff(c);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { showAt(c, 1); return; }
  let t0 = null;
  const step = (t) => {
    t0 ??= t;
    const p = Math.min(1, (t - t0) / COUNT_MS);
    showAt(c, 1 - (1 - p ** 1.6) ** 3); // sanft anlaufen, lange und weich auslaufen
    if (p < 1 && c.card.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Beträge auf dem Weg vom alten (0) zum neuen Stand (1) */
function showAt({ key, card, from, to }, p) {
  const at = (k) => Math.round(from[k] + (to[k] - from[k]) * p);
  const el = (k) => card.querySelector(`[data-k="${key}-${k}"]`);
  el('income').textContent = formatSigned(at('income'), 'income');
  el('expense').textContent = formatSigned(at('expense'), 'expense');
  const balance = el('balance');
  balance.textContent = formatBalance(at('balance'));
  balance.className = `stat-value ${saldoClass(at('balance'))}`.trim();
}

/** Differenz neben „Saldo“ einblenden und nach kurzer Zeit wieder ausblenden */
function showDiff({ key, card, from, to }) {
  const diff = to.balance - from.balance;
  if (!diff) return;
  const row = card.querySelector('.stat.total');
  const value = card.querySelector(`[data-k="${key}-balance"]`);
  const type = diff > 0 ? 'income' : 'expense';
  const arrow = diff > 0 ? '▲' : '▼';
  const el = h('span', { class: `saldo-diff ${saldoClass(diff)}`, 'aria-hidden': 'true' });
  value.before(el);
  // Auf den Cent genau. Reicht der Platz bei großen Beträgen nicht: ganze Euro, und auf schmalen Handys
  // steht die Differenz solange anstelle des Worts „Saldo“
  const now = value.textContent;
  const longest = [from, to].map((s) => formatBalance(s.balance)).sort((a, b) => b.length - a.length)[0];
  value.textContent = longest;
  const label = row.querySelector('.stat-label');
  const exact = `${arrow} ${formatSigned(diff, type)}`;
  const whole = `${arrow} ${formatSignedWhole(diff, type)}`;
  for (const [text, hideLabel] of [[exact, false], [whole, false], [exact, true], [whole, true], [arrow, true]]) {
    el.textContent = text;
    label.hidden = hideLabel;
    if (row.scrollWidth <= row.clientWidth) break;
  }
  value.textContent = now;
  setTimeout(() => el.classList.add('out'), DIFF_MS - FADE_MS);
  setTimeout(() => { el.remove(); label.hidden = false; }, DIFF_MS);
}
