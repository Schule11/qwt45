// Formatierung von Beträgen und Datumsangaben (deutsch).
// Beträge werden überall als ganze Cent (Integer) gespeichert.

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/** 123456 → "1.234,56 €" */
export function formatMoney(cents) {
  return eur.format((cents || 0) / 100);
}

const eurWhole = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, minimumFractionDigits: 0 });

/** Ganze Euro, z. B. für Durchschnitte: 15750 → "158 €" (kaufmännisch gerundet) */
export function formatMoneyWhole(cents) {
  return eurWhole.format(Math.round((cents || 0) / 100));
}

/** Saldo in ganzen Euro: "+826 €", "−12 €" bzw. "0 €" */
export function formatBalanceWhole(cents) {
  const euros = Math.round((cents || 0) / 100);
  if (!euros) return eurWhole.format(0);
  return (euros > 0 ? '+' : '−') + eurWhole.format(Math.abs(euros));
}

/** Mit Vorzeichen je nach Typ: Einnahme "+12,00 €", Ausgabe "−12,00 €" bzw. "0,00 €" */
export function formatSigned(cents, type) {
  if (!cents) return formatMoney(0);
  return (type === 'income' ? '+' : '−') + formatMoney(Math.abs(cents));
}

/** Wie formatSigned, aber in ganzen Euro: "−13.195 €" (Jahressummen je Kategorie, passend zum Ø) */
export function formatSignedWhole(cents, type) {
  return (type === 'income' ? '+' : '−') + formatMoneyWhole(Math.abs(cents));
}
/** Saldo (Einnahmen minus Ausgaben): "+12,00 €", "−12,00 €" bzw. "0,00 €" */
export function formatBalance(cents) {
  if (!cents) return formatMoney(0);
  return (cents > 0 ? '+' : '−') + formatMoney(Math.abs(cents));
}

/** CSS-Klasse für einen Saldo: positiv grün ("pos"), negativ rot ("neg"), null ohne Farbe – überall gleich */
export function saldoClass(cents) {
  return cents > 0 ? 'pos' : cents < 0 ? 'neg' : '';
}
/** 4550 → "45,50" (für Eingabefelder) */
export function centsToInput(cents) {
  if (cents == null) return '';
  const abs = Math.abs(cents);
  return `${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Liest eine Betragseingabe und gibt Cent zurück (oder null, wenn ungültig).
 * Erlaubt: "12", "12,5", "12,50", "1.234,56", "12.50", "1.234", "€ 12,50"
 */
export function parseAmount(input) {
  if (input == null) return null;
  let s = String(input).replace(/[\s  €]/g, '');
  if (!s) return null;
  const dots = (s.match(/\./g) || []).length;
  if (s.includes(',')) {
    // Deutsch: Punkt = Tausendertrennzeichen, Komma = Dezimaltrennzeichen
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (dots > 1 || /^\d{1,3}\.\d{3}$/.test(s)) {
    // "1.234" oder "1.234.567" → Tausenderpunkte
    s = s.replace(/\./g, '');
  }
  if (!/^\d*(\.\d{0,2})?$/.test(s) || !/\d/.test(s)) return null;
  const [intPart, frac = ''] = s.split('.');
  const cents = parseInt(intPart || '0', 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
  return Number.isSafeInteger(cents) ? cents : null;
}

const pad = (n) => String(n).padStart(2, '0');

/** Heutiges Datum als "JJJJ-MM-TT" (lokale Zeit) */
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2026-11-17" → "17.11.2026" */
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

const WEEKDAYS = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
/**
 * Kurz mit Wochentag für Listen: "2026-12-15" → "Di., 15.12." (mit withYear: "Di., 15.12.2026").
 * In Listen nach Monaten steht das Jahr schon in der Überschrift – so bleibt Platz für die Kategorie.
 */
export function formatDateShort(iso, { withYear = false } = {}) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  const weekday = WEEKDAYS[new Date(Number(y), Number(m) - 1, Number(d)).getDay()];
  return `${weekday}, ${d}.${m}.${withYear ? y : ''}`;
}
/** ISO-Zeitstempel → "17.11.2026, 14:05" */
export function formatDateTime(isoTimestamp) {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

/** "2026-11" → "November 2026" */
export function monthLabel(ym) {
  const [y, m] = ym.split('-');
  return `${MONTHS[parseInt(m, 10) - 1]} ${y}`;
}

/** Dateigröße lesbar: 1536000 → "1,5 MB" */
export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

/** Für die Suche: Kleinbuchstaben, Umlaute bleiben */
export function normalizeText(s) {
  return String(s || '').toLocaleLowerCase('de-DE').trim();
}
