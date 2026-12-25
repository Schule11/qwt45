// Übersicht: Nach dem Eintragen, Ändern oder Löschen einer Buchung rollen die Ziffern des Saldos in den
// Kästen Monat und Jahr vom alten zum neuen Wert (roll). Je größer die Änderung, desto länger (countMs).
// Einnahmen und Ausgaben darüber zeigen gleich den neuen Betrag.
//
// Ablauf: Das Formular ruft vor dem Speichern rememberSaldo() auf. Die Übersicht zeigt danach noch den
// alten Saldo und beginnt zu rollen, sobald das Formular zu und der Saldo im Bild ist. Buchungen, die
// unter Finanzen eingetragen wurden, rollen beim nächsten Besuch der Übersicht. Beim Öffnen der App, beim
// Wechseln der Reiter und bei von selbst gebuchten Daueraufträgen bewegt sich nichts.

import { h } from '../ui.js';
import { state, sumBookings } from '../data.js';
import { todayISO, formatBalance, saldoClass } from '../format.js';
import { isFormOpen, onFormClosed } from './formState.js';
import { sheetsGone } from '../motion.js';

/**
 * Wie lange die Ziffern rollen (ms), je nach Änderung in Cent: jede Zehnerstufe eine Sekunde länger –
 * bis 1 € 1 s, 10 € 2 s, 100 € 3 s, ab 1.000 € 4 s (dazwischen fließend, z. B. 35 € rund 2,5 s).
 */
export function countMs(cents) {
  const seconds = 1 + Math.log10(Math.max(1, Math.abs(cents) / 100));
  return Math.round(Math.min(4, seconds) * 1000);
}

/** Zeitraum der beiden Kästen: aktueller Monat und aktuelles Jahr */
const PERIODS = { month: () => todayISO().slice(0, 7), year: () => todayISO().slice(0, 4) };

// Zuletzt auf der Übersicht gezeigter Saldo, der noch nicht zum neuen gerollt ist: { period, balance }
const waiting = { month: null, year: null };
let cards = []; // vorbereitete Kästen der gerade gezeigten Übersicht

const balanceOf = (period) => sumBookings(state.bookings.filter((b) => b.date.startsWith(period))).balance;

/** Vor dem Speichern oder Löschen: Saldo merken (mehrere Buchungen nacheinander rollen zusammen) */
export function rememberSaldo() {
  for (const key of Object.keys(PERIODS)) {
    const period = PERIODS[key]();
    if (waiting[key]?.period !== period) waiting[key] = { period, balance: balanceOf(period) };
  }
}

/** Nach dem Aufbau der Übersicht: geänderte Kästen vorbereiten und rollen lassen */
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
    show(el, c.from);
    cards.push(c);
  }
  if (!isFormOpen()) start();
}

onFormClosed(start);

/** Jeden Saldo rollen lassen, sobald er zu sehen ist (nicht hinter der Menüleiste) */
function start() {
  for (const c of cards) {
    if (typeof IntersectionObserver === 'undefined') { play(c); continue; }
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      sheetsGone().then(() => play(c)); // sonst liefe der Anfang noch hinter dem Formular
    }, { threshold: 0.6, rootMargin: '0px 0px -90px 0px' });
    io.observe(c.el);
  }
  cards = [];
}

function play(c) {
  if (!c.el.closest('#view')) return; // inzwischen neu aufgebaut – der neue Kasten rollt
  waiting[c.key] = null;
  // „Bewegung reduzieren“ am iPhone: gleich den neuen Saldo zeigen
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) show(c.el, c.to);
  else roll(c.el, c.from, c.to);
}

/** Saldo als normaler Text */
function show(el, cents) {
  el.textContent = formatBalance(cents);
  el.className = `stat-value ${saldoClass(cents)}`.trim();
}

const soft = (p) => 1 - (1 - p ** 1.6) ** 3; // sanft anlaufen, lange und weich auslaufen
const PITCH = 1.15; // Abstand der Ziffern auf der Rolle (em)

/**
 * Jede geänderte Ziffer rollt zu ihrem neuen Wert, die linken kommen zuerst zur Ruhe. Mehr Geld rollt nach
 * oben, weniger nach unten. Ziffern links der ersten geänderten bleiben stehen. Danach steht wieder normaler Text da.
 */
function roll(el, from, to) {
  const ms = countMs(to - from);
  const places = Math.max(3, String(Math.max(Math.abs(from), Math.abs(to))).length); // Stellen einschließlich Cent
  const digits = (cents) => Array.from({ length: places }, (_, k) => Math.floor(Math.abs(cents) / 10 ** k) % 10);
  const old = digits(from);
  const next = digits(to);
  const dir = Math.sign(to - from); // 1 = nach oben
  const up = Math.abs(to) >= Math.abs(from) ? 1 : -1; // Ziffern werden größer oder kleiner (im Minus umgekehrt)
  const mod10 = (n) => ((n % 10) + 10) % 10;
  let top = 0; // höchste geänderte Stelle
  old.forEach((d, k) => { if (d !== next[k]) top = k; });

  const drum = buildDrum(el, places);
  // Je Stelle: so viele Ziffern weiter (rechts bis zu zwei Umdrehungen mehr) und wann sie ankommt
  const plan = old.map((d, k) => {
    if (k > top) return { steps: 0, end: 1 };
    const right = top - k;
    const turns = right ? Math.min(ms > 2300 ? 2 : 1, right) : 0;
    return { steps: mod10((next[k] - d) * up) + 10 * turns, end: ms * (top ? 0.55 + 0.45 * (right / top) : 1) };
  });
  const draw = (at) => {
    plan.forEach(({ steps, end }, k) => {
      const pos = steps * soft(Math.min(1, at / end));
      const n = Math.min(steps, Math.floor(pos + 1e-6));
      drum.digit(k, mod10(old[k] + up * n), mod10(old[k] + up * (n + 1)), Math.max(0, pos - n), dir);
    });
    const p = Math.min(1, at / ms);
    drum.frame(Math.round(from + (to - from) * soft(p)), p < 0.3 ? from : to);
  };

  // Für VoiceOver steht gleich der neue Saldo da
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', formatBalance(to));
  draw(0);
  let t0 = null;
  const step = (t) => {
    if (!el.isConnected) return;
    t0 ??= t;
    if (t - t0 < ms) { draw(t - t0); requestAnimationFrame(step); return; }
    el.removeAttribute('role');
    el.removeAttribute('aria-label');
    show(el, to);
  };
  requestAnimationFrame(step);
}

/** Rollen statt Text: Vorzeichen, je Stelle eine Rolle mit zwei Ziffern, Punkte, Komma und € (Stelle 0 = letzter Cent) */
function buildDrum(el, places) {
  const cols = [];
  const dots = {};
  const sign = h('span');
  const parts = [sign];
  for (let k = places - 1; k >= 0; k -= 1) {
    cols[k] = h('span', { class: 'col' }, h('i'), h('i'));
    parts.push(cols[k]);
    if (k === 2) parts.push(h('span', null, ','));
    else if (k > 2 && (k - 2) % 3 === 0) parts.push(dots[k] = h('span', { class: 'dot' }, '.'));
  }
  el.replaceChildren(...parts, h('span', null, '\u00a0€'));
  return {
    /** Stelle k: Ziffer a, um frac (0…1) auf dem Weg zu b */
    digit(k, a, b, frac, dir) {
      const [x, y] = cols[k].children;
      x.textContent = a;
      y.textContent = b;
      x.style.transform = `translateY(${-dir * frac * PITCH}em)`;
      y.style.transform = `translateY(${dir * (1 - frac) * PITCH}em)`;
      y.style.visibility = frac < 0.002 ? 'hidden' : 'visible';
    },
    /** Vorzeichen und Farbe passend zum Betrag; führende Stellen nur, soweit widest sie braucht */
    frame(cents, widest) {
      sign.textContent = cents > 0 ? '+' : cents < 0 ? '−' : '\u200b'; // unsichtbar, hält aber die Grundlinie
      el.className = `stat-value roll ${saldoClass(cents)}`.trim();
      for (let k = 3; k < places; k += 1) {
        const off = Math.abs(widest) < 10 ** k;
        cols[k].classList.toggle('off', off);
        dots[k]?.classList.toggle('off', off);
      }
    },
  };
}
