// Wiederverwendbare Bausteine für mehrere Bildschirme.

import { h, icon, toast, alertDialog } from '../ui.js';
import { categoryById } from '../data.js';
import { formatDate, formatDateShort, formatSigned, formatMoney, formatBalance, saldoClass } from '../format.js';
import { openBookingForm } from './form.js';
import { catTile } from './catIcons.js';

/** Seitenkopf: großer Titel links, oben rechts optionale Knöpfe (actions) und Einstellungen (Zahnrad) */
export function pageHeader(title, { active = false, actions = [] } = {}) {
  return h('div', { class: 'page-head' },
    h('h1', { class: 'page-title' }, title),
    h('div', { class: 'head-actions' },
      actions,
      h('a', {
        href: '#/einstellungen',
        class: 'round-btn settings-btn',
        'data-route': 'einstellungen',
        'aria-label': 'Einstellungen',
        'aria-current': active ? 'page' : null,
      }, icon('gear', 23))));
}

/**
 * Eine Zeile in der Buchungsliste – Tippen öffnet die Buchung zum Bearbeiten.
 * Datum kurz mit Wochentag ("Di., 15.12."); withYear hängt das Jahr an (z. B. „Zuletzt erfasst“ mit Vorjahr).
 * icons: false = nur Text, ohne Kategorie- und ⟲-Symbol (Übersicht: dort steht ein Symbol nur neben der Überschrift).
 */
export function bookingRow(b, { withYear = false, icons = true } = {}) {
  const category = categoryById(b.categoryId);
  const cat = category?.name || 'Ohne Kategorie';
  const title = b.description || cat;
  const sub = [formatDateShort(b.date, { withYear })];
  if (title !== cat) sub.push(cat);
  const kind = b.type === 'income' ? 'Einnahme' : 'Ausgabe';
  return h('button', {
    type: 'button',
    class: 'row',
    'aria-label': `${kind} ${formatMoney(b.amountCents)}, ${title}, ${formatDate(b.date)}. Bearbeiten`,
    onclick: () => openBookingForm(b),
  },
  icons ? catTile(category) : null,
  h('div', { class: 'row-main' },
    h('div', { class: 'row-title' }, title),
    h('div', { class: 'row-sub' }, h('span', { class: 'ell' }, sub.join(' · ')),
      icons && b.recurringId ? h('span', { class: 'rec-mark', title: 'Aus Dauerauftrag' }, icon('repeat', 15)) : null)),
  h('div', { class: `amt ${b.type}` }, formatSigned(b.amountCents, b.type)));
}

/** Einnahmen / Ausgaben / Saldo als Block; key (z. B. "month") kennzeichnet die Werte (data-k). 0,00 € ist überall ohne Farbe */
export function statBlock(sums, { key = null } = {}) {
  const k = (name) => (key ? `${key}-${name}` : null);
  return [
    h('div', { class: 'stat' },
      h('span', { class: 'stat-label' }, 'Einnahmen'),
      h('span', { class: `stat-value${sums.income ? ' pos' : ''}`, 'data-k': k('income') }, formatSigned(sums.income, 'income'))),
    h('div', { class: 'stat' },
      h('span', { class: 'stat-label' }, 'Ausgaben'),
      h('span', { class: `stat-value${sums.expense ? ' neg' : ''}`, 'data-k': k('expense') }, formatSigned(sums.expense, 'expense'))),
    h('div', { class: 'stat total' },
      h('span', { class: 'stat-label' }, 'Saldo'),
      h('span', { class: `stat-value ${saldoClass(sums.balance)}`.trim(), 'data-k': k('balance') }, formatBalance(sums.balance))),
  ];
}

/**
 * Kopf eines Kastens: Titel – so beginnt jeder Kasten. Rechts optional › (ganzer Kasten antippbar)
 * oder ein eigenes Element (aside, z. B. Saldo oder Jahresauswahl).
 * Symbol (iconName) nur auf der Übersicht: dort führen die Kästen in verschiedene Bereiche und das
 * Symbol hilft beim schnellen Erkennen. Auf allen anderen Seiten iconName = null (nur Text).
 */
export function cardHead(iconName, title, { chevron = false, aside = null, href = null } = {}) {
  const cls = `${iconName ? 'ov-head' : 'ov-head plain'}${href ? ' head-link' : ''}`;
  // href: nur der Kopf ist ein Link mit › (z. B. „Zuletzt erfasst“, dessen Zeilen selbst antippbar sind)
  if (href) chevron = true;
  return h(href ? 'a' : 'div', { class: cls, href },
    iconName ? h('span', { class: 'ov-icon' }, icon(iconName, 22)) : null,
    // In einem antippbaren Kasten (Knopf) ist keine Überschrift erlaubt – dort reicht ein span
    h(chevron ? 'span' : 'h2', { class: 'ov-title' }, title),
    aside,
    chevron ? h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›') : null);
}

/** Kasten; mit onClick ist er als Ganzes antippbar (z. B. auf der Übersicht) */
export function tapCard({ onClick = null, className = '', id = null, label = null }, ...children) {
  const cls = `card ${className}`.trim();
  if (!onClick) return h('section', { class: cls, id, 'aria-label': label }, children);
  return h('button', { type: 'button', class: `${cls} tap-card`, id, onclick: onClick }, children);
}

/** Auswahl als Klappliste; options: [[Wert, Text], …] */
export function selectField(options, value, onChange, { label }) {
  const select = h('select', { class: 'field', 'aria-label': label, onchange: (e) => onChange(e.target.value) },
    options.map(([v, text]) => h('option', { value: String(v) }, text)));
  select.value = String(value);
  return select;
}

/**
 * Blättern: ‹ November 2026 › (Finanzen → Monat/Jahr, Stunden → Jahr).
 * options: [[Wert, Text], …] in Reihenfolge alt → neu; die Pfeile blättern um eins,
 * die Mitte ist reiner Text. label: 'Monat' oder 'Jahr' (für die Beschriftung der Pfeile).
 */
export function periodNav({ options, value, label, onChange }) {
  const i = options.findIndex(([v]) => String(v) === String(value));
  const arrow = (dir, aria, disabled) => h('button', {
    type: 'button', class: 'round-btn nav-arrow', 'aria-label': aria, disabled,
    onclick: () => onChange(options[i + dir][0]),
  }, icon(dir < 0 ? 'back' : 'forward', 20));
  return h('div', { class: 'period-nav' },
    arrow(-1, label === 'Monat' ? 'Vorheriger Monat' : 'Vorheriges Jahr', i <= 0),
    h('div', { class: 'period-label', 'data-value': String(value), 'aria-live': 'polite' }, options[i]?.[1] ?? String(value)),
    arrow(1, label === 'Monat' ? 'Nächster Monat' : 'Nächstes Jahr', i >= options.length - 1));
}

/** Eingabefeld, das beim Verlassen prüft und speichert */
export function settingField({ id, label, value, unit, inputmode = 'text', placeholder = '', hint = null, onSave }) {
  const input = h('input', {
    class: 'field', id, type: 'text', inputmode, autocomplete: 'off', value, placeholder,
    enterkeyhint: 'done',
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } },
    onchange: async () => {
      const result = await onSave(input.value.trim());
      if (result === false) { input.value = value; return; } // ungültig → alter Wert
      if (typeof result === 'string') input.value = result;   // schön formatiert
      value = input.value;
      toast('Gespeichert');
    },
  });
  return [
    h('label', { class: 'lbl', for: id }, label),
    unit ? h('div', { class: 'unit-field' }, input, h('span', { class: 'unit' }, unit)) : input,
    hint ? h('p', { class: 'hint' }, hint) : null,
  ];
}

export function invalid(msg) {
  alertDialog({ title: 'Ungültige Eingabe', text: msg });
  return false;
}

/** Zeile wie in den iPhone-Einstellungen: Titel links, Wert rechts, Pfeil */
export function navRow(label, value, onClick, { id = null } = {}) {
  return h('button', { type: 'button', class: 'row nav-row', id, onclick: onClick },
    h('span', { class: 'nav-label' }, label),
    value != null ? h('span', { class: 'nav-value' }, value) : null,
    h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'));
}
