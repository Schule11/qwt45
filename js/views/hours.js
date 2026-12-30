// Bildschirm "Stunden" (Überstunden): aktueller Stand mit Export, Monate eines Jahres, Diagramm,
// Erklärung (eingeklappt) – und das Formular, mit dem ein Monat erfasst wird.

import { h, mount, icon, toast, confirmDialog, alertDialog, choiceDialog } from '../ui.js';
import { state, saveHours, deleteHours } from '../data.js';
import { MONTHS, monthLabel, todayISO } from '../format.js';
import {
  formatHours, hoursSign, hoursToInput, parseHours, parseHM, splitHM, hoursFor, hoursBalance, hoursYear, hoursYears,
  missingMonths, suggestedMonth, previousRecord, balanceWith, startBalance,
} from '../hours.js';
import { hoursCsv, hoursPdf } from '../exports.js';
import { saveFile, prefersShare } from '../files.js';
import { pageHeader, periodNav, cardHead, tapCard } from './components.js';
import { hoursChart } from './charts.js';
import { registerForm } from './formState.js';
import { swap, resize, showSheet, hideSheet } from '../motion.js';

const MAX_SEC = 744 * 3600; // mehr als 31 × 24 Stunden hat kein Monat

// Selbst gewähltes Jahr (‹ ›); null = Jahr des zuletzt erfassten Monats (siehe defaultYear)
let pickedYear = null;

/**
 * Jahr, das der Reiter zeigt, solange man nicht selbst blättert: das des zuletzt erfassten Monats.
 * Im Januar bleibt so das Vorjahr sichtbar, bis der erste Monat des neuen Jahres erfasst ist.
 */
function defaultYear() {
  const months = state.hours.map((x) => x.month).sort();
  return months.length ? Number(months[months.length - 1].slice(0, 4)) : new Date().getFullYear();
}

const signedHours = (m) => formatHours(m, { signed: true });
const currentMonth = () => todayISO().slice(0, 7);

// ---------- Bausteine (auch für die Übersicht) ----------

/**
 * Karte mit dem aktuellen Stand; onClick macht sie antippbar (Übersicht), foot steht unten rechts
 * (im Reiter Stunden: „Exportieren“ – wie unter Finanzen → Jahr).
 */
export function balanceCard({ onClick = null, title = null, foot = null } = {}) {
  const b = hoursBalance();
  // Zwei kurze Zeilen: wonach der Stand gilt – und wie viel erfasst ist (mit Übertrag)
  const count = `${b.count} ${b.count === 1 ? 'Monat' : 'Monate'} erfasst`;
  const lines = b.lastMonth
    ? [`Stand nach ${monthLabel(b.lastMonth)}`, startBalance() ? `${count} · inkl. Übertrag ${signedHours(startBalance())}` : count]
    : ['Noch kein Monat erfasst'];
  return tapCard({ onClick, className: 'hours-card', id: 'ov-hours', label: 'Aktueller Stand' },
    // Symbol nur auf der Übersicht (dort ist der Kasten antippbar)
    cardHead(onClick ? 'clock' : null, title || (hoursSign(b.seconds) < 0 ? 'Minusstunden' : 'Überstunden'), { chevron: !!onClick }),
    h('span', { class: `hours-big${hoursSign(b.seconds) < 0 ? ' neg' : ''}`, 'data-k': 'hours-balance' }, signedHours(b.seconds)),
    lines.map((t) => h('span', { class: 'hours-sub' }, t)),
    foot ? h('div', { class: 'card-foot' }, foot) : null);
}

/** Hinweiszeile, wenn zwischen zwei erfassten Monaten einer fehlt; null, wenn es keine Lücke gibt */
export function missingHint() {
  const missing = missingMonths();
  if (!missing.length) return null;
  const text = missing.length === 1
    ? `${monthLabel(missing[0])} noch nicht erfasst`
    : `${missing.length} Monate noch nicht erfasst (ab ${monthLabel(missing[0])})`;
  return h('button', { type: 'button', class: 'hint-row', id: 'hours-missing', onclick: () => openHoursForm({ month: missing[0] }) },
    icon('clock', 20), h('span', null, text), h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›'));
}

// ---------- Bildschirm ----------

export function render(root) {
  const years = hoursYears(); // neu → alt, mit dem aktuellen Jahr
  // Blättern über alle Jahre vom ersten bis zum neuesten, lückenlos (alt → neu)
  const yearOptions = [];
  for (let yy = years[years.length - 1]; yy <= years[0]; yy += 1) yearOptions.push([yy, String(yy)]);
  if (pickedYear != null && !yearOptions.some(([yy]) => yy === pickedYear)) pickedYear = null;
  const selectedYear = pickedYear ?? defaultYear();
  // dir: beim Blättern -1 (‹) oder 1 (›) – die Werte gleiten dann in diese Richtung
  const rerender = (dir = 0) => {
    const y = window.scrollY;
    swap(root, dir ? { kind: 'page', dir } : null, () => {
      root.replaceChildren();
      render(root);
      window.scrollTo(0, y);
    });
  };
  const y = hoursYear(selectedYear);
  const fmt = (m, signed = false) => formatHours(m, { signed });

  mount(root,
    pageHeader('Stunden'),
    balanceCard({
      title: 'Aktueller Stand',
      foot: state.hours.length
        ? h('button', { type: 'button', class: 'btn-text export-btn', id: 'hours-export', onclick: openHoursExport }, icon('download', 20), 'Exportieren')
        : null,
    }),
    missingHint(),
    h('button', { type: 'button', class: 'btn primary block', id: 'hours-add', onclick: () => openHoursForm() },
      icon('clock'), 'Monat erfassen'));

  if (!state.hours.length) {
    mount(root, h('section', { class: 'card explain-card', style: 'margin-top: var(--gap)' },
      cardHead(null, 'So funktioniert’s'),
      h('div', { class: 'explain' }, explainText())));
    return;
  }

  // Jahr: Summen und Monate – blättern mit ‹ › wie unter Finanzen → Jahr
  const head = h('section', { class: 'card', id: 'hours-year-card' },
    periodNav({ options: yearOptions, value: selectedYear, label: 'Jahr', onChange: (v) => { pickedYear = Number(v); rerender(Math.sign(pickedYear - selectedYear)); } }),
    statRow('Gearbeitet', fmt(y.worked)),
    statRow('Ausbezahlt', fmt(y.paid)),
    statRow('Überstunden im Jahr', fmt(y.diff, true), hoursSign(y.diff) < 0 ? 'neg' : ''),
    y.azk ? statRow('Vom AZK ausbezahlt', fmt(-y.azk, true), 'neg') : null,
    h('div', { class: 'stat total' },
      // „bisher“, solange danach noch nichts erfasst ist (auch im Januar für das Vorjahr)
      h('span', { class: 'stat-label' }, selectedYear >= defaultYear() ? 'Stand bisher' : `Stand Ende ${selectedYear}`),
      h('span', { class: `stat-value${hoursSign(y.endOfYear) < 0 ? ' neg' : ''}` }, fmt(y.endOfYear, true))),
    y.rows.length && y.startOfYear
      ? h('p', { class: 'hint', style: 'margin-bottom: 0' }, `Stand zu Jahresbeginn: ${fmt(y.startOfYear, true)}`)
      : null);

  mount(root,
    head,
    y.rows.length
      ? h('section', { class: 'card' }, cardHead(null, 'Überstunden je Monat'), hoursChart(y.rows, { year: selectedYear, fmt }))
      : null,
    h('section', { class: 'card list-card' }, cardHead(null, 'Monate'), monthList(y)),
    explainCard(),
  );
}

// „So rechnet die App“: eingeklappt (man braucht es selten) – ein Tipp auf die Überschrift klappt auf
let explainOpen = false;

function explainCard() {
  const body = h('div', { class: 'explain', id: 'hours-explain', hidden: !explainOpen }, explainText());
  const toggle = h('button', {
    type: 'button',
    class: 'ov-head plain explain-toggle',
    'aria-expanded': String(explainOpen),
    'aria-controls': 'hours-explain',
    onclick: () => {
      const was = body.hidden ? 0 : body.offsetHeight;
      explainOpen = !explainOpen;
      body.hidden = false;
      resize(body, was, { close: !explainOpen, then: () => { body.hidden = !explainOpen; } });
      toggle.setAttribute('aria-expanded', String(explainOpen));
    },
  }, h('span', { class: 'ov-title' }, 'So rechnet die App'), h('span', { class: 'explain-chev', 'aria-hidden': 'true' }, icon('chevronDown', 22)));
  return h('section', { class: 'card explain-card', id: 'hours-explain-card' }, toggle, body);
}

/** Export als Auswahl: PDF oder CSV – wie unter Finanzen → Jahr. Die Datei entsteht direkt im Tipp (iPhone). */
function openHoursExport() {
  const run = (make) => {
    let file;
    try {
      file = make();
    } catch (err) {
      console.error(err);
      alertDialog({ title: 'Export fehlgeschlagen', text: err.message || String(err) });
      return;
    }
    const share = prefersShare(file);
    saveFile(file, (ok) => { if (ok && !share) toast(`${file.name} heruntergeladen`); });
  };
  choiceDialog({
    title: 'Export Überstunden',
    text: 'Alle erfassten Monate mit Überstunden, AZK-Auszahlung und Stand – z. B. für ein Gespräch mit dem Arbeitgeber. '
      + 'PDF zum Ablegen oder Ausdrucken, CSV für Excel oder Numbers.',
    buttons: [
      { label: 'PDF-Übersicht', kind: 'primary', onClick: () => run(hoursPdf) },
      { label: 'Monate als CSV', onClick: () => run(hoursCsv) },
      { label: 'Abbrechen' },
    ],
  });
}

function statRow(label, value, cls = '') {
  return h('div', { class: 'stat' },
    h('span', { class: 'stat-label' }, label),
    h('span', { class: `stat-value ${cls}` }, value));
}

/** Erklärung (alle Absätze gleich gesetzt); die Details aus dem Formular stehen hier */
function explainText() {
  return [
    h('p', null, 'Trag jeden Monat ein: die Stunden, die du tatsächlich gearbeitet hast, '
      + 'die ausbezahlten Stunden und – falls es welche gab – die Stunden, die vom Arbeitszeitkonto (AZK) ausbezahlt wurden. '
      + 'Alles steht auf der Lohnabrechnung.'),
    h('p', null, h('strong', null, 'Überstunden des Monats'), ' = gearbeitet − ausbezahlt. ',
      h('strong', null, 'Stand'), ' = Übertrag + alle Überstunden − alle AZK-Auszahlungen.'),
    h('p', null, 'Überstunden abgebaut (Freizeitausgleich)? Dann hast du weniger gearbeitet als ausbezahlt – der Stand sinkt von selbst. '
      + 'Vom AZK ausbezahlte Stunden gehören ins eigene Feld „Vom AZK ausbezahlt“ (nicht zu „Ausbezahlt“) – auch sie senken den Stand.'),
    h('p', null, 'Gearbeitet trägst du als Stunden und Minuten ein (z. B. 172:47), ausbezahlt und AZK als '
      + 'Kommazahl wie auf der Abrechnung (z. B. 172,78). Angezeigt wird alles als Kommazahl mit zwei Nachkommastellen. '
      + 'Überstunden von vorher: Einstellungen → Überstunden → Übertrag.'),
  ];
}

/** Monate des Jahres, neueste zuerst – Lücken zwischen erfassten Monaten zum Nachtragen */
function monthList(y) {
  const missing = new Set(missingMonths().filter((m) => m.startsWith(String(y.year))));
  const items = [...y.rows.map((r) => ({ month: r.month, row: r })), ...[...missing].map((m) => ({ month: m, row: null }))]
    .sort((a, b) => (a.month < b.month ? 1 : -1));
  if (!items.length) {
    return h('div', { class: 'empty' }, h('strong', null, `Keine Monate in ${y.year}`), 'Tippe auf „Monat erfassen“.');
  }
  // Unterzeile je Monat kurz: „163,68 − 160,00“ – was die Zahlen bedeuten, steht einmal oben
  return [h('p', { class: 'setting-text', id: 'hours-legend' }, 'Gearbeitet − ausbezahlt = Überstunden'),
    h('div', { class: 'rows', id: 'hours-list' }, items.map(({ month, row }) => {
    if (!row) {
      return h('button', { type: 'button', class: 'row hours-row missing', onclick: () => openHoursForm({ month }) },
        h('div', { class: 'row-main' },
          h('div', { class: 'row-title' }, monthLabel(month)),
          h('div', { class: 'row-sub' }, 'nicht erfasst – antippen zum Nachtragen')),
        h('span', { class: 'amt muted' }, '+'));
    }
    const n = (m) => formatHours(m, { unit: false });
    const sub = `${n(row.rec.workedSec)} − ${n(row.rec.paidSec)}`;
    const azkText = row.azk ? `, vom AZK ausbezahlt ${formatHours(row.azk)}` : '';
    return h('button', {
      type: 'button',
      class: 'row hours-row',
      'aria-label': `${monthLabel(month)}: gearbeitet ${formatHours(row.rec.workedSec)}, ausbezahlt ${formatHours(row.rec.paidSec)}, `
        + `Überstunden ${signedHours(row.diff)}${azkText}, Stand ${signedHours(row.balance)}. Bearbeiten`,
      onclick: () => openHoursForm({ month }),
    },
    h('div', { class: 'row-main' },
      h('div', { class: 'row-title' }, monthLabel(month)),
      h('div', { class: 'row-sub' }, sub),
      row.rec.note ? h('div', { class: 'row-sub' }, row.rec.note) : null),
    h('div', { class: 'hours-amts' },
      h('span', { class: `amt ${['expense', '', 'income'][hoursSign(row.diff) + 1]}` }, signedHours(row.diff)),
      row.azk ? h('span', { class: 'hours-azk' }, `AZK ${signedHours(-row.azk)}`) : null,
      h('span', { class: 'hours-balance' }, `Stand ${signedHours(row.balance)}`)));
  }))];
}

// ---------- Formular: Monat erfassen ----------

/**
 * Öffnet das Formular für einen Monat ("JJJJ-MM"). Ohne Monat wird der Monat nach dem zuletzt
 * erfassten vorgeschlagen (eine Lücke öffnet der Hinweis „… noch nicht erfasst“). Gibt es den Monat schon,
 * wird er bearbeitet. Muss direkt im Klick-Handler aufgerufen werden (Tastatur am iPhone).
 */
export function openHoursForm({ month = null } = {}) {
  const done = registerForm();
  if (!done) return;

  const st = { month: month || suggestedMonth(currentMonth()), existing: null, dirty: false, saving: false };
  const lockMonth = !!(month && hoursFor(month)); // vorhandenen Monat bearbeiten: Monat fest

  const title = h('h1', { class: 'sheet-title', id: 'sheet-title' });

  // Monat und Jahr als zwei Klapplisten (funktioniert in allen Browsers gleich)
  const nowYear = new Date().getFullYear();
  const yearsWithData = state.hours.map((x) => Number(x.month.slice(0, 4)));
  const firstYear = Math.min(nowYear - 3, ...yearsWithData, Number(st.month.slice(0, 4)));
  const lastYear = Math.max(nowYear + 1, ...yearsWithData);
  const monthSel = h('select', { class: 'field', id: 'hours-month', 'aria-label': 'Monat', disabled: lockMonth, onchange: onMonthChange },
    MONTHS.map((name, i) => h('option', { value: String(i + 1).padStart(2, '0') }, name)));
  const yearSel = h('select', { class: 'field', id: 'hours-year', 'aria-label': 'Jahr', disabled: lockMonth, onchange: onMonthChange },
    Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i).map((yy) => h('option', { value: String(yy) }, String(yy))));

  const changed = () => { st.dirty = true; clearError(); updatePreview(); };

  // Gearbeitet: Stunden und Minuten in zwei Feldern (Zahlentastatur, kein Doppelpunkt nötig)
  const workedH = h('input', {
    class: 'field hours-input', id: 'hours-worked', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    maxlength: 4, placeholder: '172', 'aria-label': 'Tatsächlich gearbeitet: Stunden',
    oninput: () => {
      // "172:47" eingefügt oder am Laptop getippt? Dann auf beide Felder verteilen
      const m = /^(\d{0,4}):(\d{0,2})$/.exec(workedH.value.trim());
      if (m) { workedH.value = m[1]; workedM.value = m[2]; workedM.focus(); }
      changed();
    },
  });
  const workedM = h('input', {
    class: 'field hours-input', id: 'hours-worked-min', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    maxlength: 2, placeholder: '00', 'aria-label': 'Tatsächlich gearbeitet: Minuten',
    oninput: changed,
  });
  const workedEq = h('p', { class: 'hint worked-eq' });

  // Ausbezahlt und AZK: Kommazahl wie auf der Lohnabrechnung
  const decimalInput = (id, label, placeholder) => h('input', {
    class: 'field hours-input', id, type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next',
    placeholder, 'aria-label': label, oninput: changed,
  });
  const paidInput = decimalInput('hours-paid', 'Ausbezahlt in Stunden', 'z. B. 172,78');
  const paidHint = h('p', { class: 'hint', hidden: true });
  const azkInput = decimalInput('hours-azk', 'Vom Arbeitszeitkonto ausbezahlt in Stunden', '0');
  const noteInput = h('input', {
    class: 'field', id: 'hours-note', type: 'text', maxlength: 200, autocomplete: 'off', autocapitalize: 'sentences',
    enterkeyhint: 'done', placeholder: 'z. B. 3 Tage Urlaub',
    oninput: () => { st.dirty = true; },
  });
  const preview = h('div', { class: 'hours-preview', 'aria-live': 'polite' });
  const errorBox = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const saveBtn = h('button', { type: 'submit', class: 'btn primary block' }, 'Speichern');
  const saveBtnTop = h('button', { type: 'submit', class: 'round-btn confirm', 'aria-label': 'Speichern' }, icon('check', 24));
  const deleteBtn = h('button', { type: 'button', class: 'btn-text danger', onclick: remove }, 'Monat löschen');

  const form = h('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); save(); } },
    h('header', { class: 'sheet-bar' },
      h('button', { type: 'button', class: 'round-btn', 'aria-label': 'Abbrechen', onclick: cancel }, icon('close', 22)),
      title,
      saveBtnTop),
    h('div', { class: 'sheet-body' },
      h('div', { class: 'lbl', style: 'margin-top: 4px' }, 'Monat'),
      h('div', { class: 'month-pick' }, monthSel, yearSel),
      lockMonth ? h('p', { class: 'hint' }, 'Falscher Monat? Diesen Eintrag löschen und den richtigen neu erfassen.') : null,

      h('label', { class: 'lbl', for: 'hours-worked' }, 'Tatsächlich gearbeitet'),
      h('div', { class: 'hm-field' },
        workedH, h('span', { class: 'unit' }, 'Std.'),
        workedM, h('span', { class: 'unit' }, 'Min.')),
      workedEq,

      h('label', { class: 'lbl', for: 'hours-paid' }, 'Ausbezahlt'),
      h('div', { class: 'unit-field' }, paidInput, h('span', { class: 'unit' }, 'Std.')),
      paidHint,
      h('p', { class: 'hint' }, 'Ohne die Auszahlung vom Arbeitszeitkonto – die kommt ins Feld darunter.'),

      h('label', { class: 'lbl', for: 'hours-azk' }, 'Vom AZK ausbezahlt'),
      h('div', { class: 'unit-field' }, azkInput, h('span', { class: 'unit' }, 'Std.')),
      h('p', { class: 'hint' }, 'Leer lassen, wenn nichts vom Arbeitszeitkonto ausbezahlt wurde.'),

      preview,

      h('label', { class: 'lbl', for: 'hours-note' }, 'Notiz'),
      noteInput,

      errorBox,
      h('div', { class: 'form-actions' }, saveBtn, deleteBtn)));

  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' }, form);

  // ---------- Anzeige ----------

  /** Werte des gewählten Monats laden (vorhanden: bearbeiten, sonst neu mit Vorschlag) */
  function loadMonth() {
    const rec = hoursFor(st.month);
    const hadExisting = !!st.existing;
    st.existing = rec;
    monthSel.value = st.month.slice(5);
    yearSel.value = st.month.slice(0, 4);
    if (rec) {
      ({ h: workedH.value, m: workedM.value } = splitHM(rec.workedSec));
      paidInput.value = hoursToInput(rec.paidSec);
      azkInput.value = rec.azkSec ? hoursToInput(rec.azkSec) : '';
      noteInput.value = rec.note || '';
      paidHint.hidden = true;
    } else {
      if (hadExisting) { workedH.value = ''; workedM.value = ''; azkInput.value = ''; noteInput.value = ''; }
      // Ausbezahlte Stunden sind meist jeden Monat gleich: vom letzten Monat übernehmen
      const prev = previousRecord(st.month);
      if (prev && (!paidInput.value || hadExisting)) {
        paidInput.value = hoursToInput(prev.paidSec);
        paidHint.textContent = `Von ${monthLabel(prev.month)} übernommen – bitte mit der Abrechnung vergleichen.`;
        paidHint.hidden = false;
      } else if (!prev) {
        paidHint.hidden = true;
      }
    }
    title.textContent = rec ? `${monthLabel(st.month)} bearbeiten` : 'Monat erfassen';
    deleteBtn.hidden = !rec;
    updatePreview();
  }

  function onMonthChange() {
    st.month = `${yearSel.value}-${monthSel.value}`;
    st.dirty = true;
    clearError();
    loadMonth();
  }

  /** AZK-Feld lesen: leer = 0, ungültig = null */
  function azkValue() {
    return azkInput.value.trim() ? parseHours(azkInput.value) : 0;
  }

  /** Vorschau: Überstunden dieses Monats, AZK-Auszahlung und Stand danach */
  function updatePreview() {
    const worked = parseHM(workedH.value, workedM.value);
    const paid = parseHours(paidInput.value);
    const azk = azkValue();
    // Gearbeitete Zeit gleich als Kommazahl zeigen – zum Vergleich mit der Abrechnung
    const mStr = workedM.value.trim();
    workedEq.textContent = worked != null ? `= ${formatHours(worked)}`
      : (mStr && Number(mStr) > 59 ? 'Minuten bitte von 0 bis 59.' : 'Stunden und Minuten, z. B. 172 Std. 47 Min.');
    workedEq.classList.toggle('worked-eq-value', worked != null);
    if (worked == null || paid == null) {
      preview.replaceChildren(h('span', { class: 'muted' }, 'Überstunden und Stand erscheinen hier, sobald gearbeitete und ausbezahlte Stunden eingetragen sind.'));
      return;
    }
    if (azk == null) {
      preview.replaceChildren(h('span', { class: 'muted' }, 'Bitte beim AZK eine Kommazahl eingeben (z. B. 10,5) oder das Feld leer lassen.'));
      return;
    }
    const diff = worked - paid;
    const after = balanceWith(st.month, worked, paid, azk);
    const later = state.hours.some((x) => x.month > st.month);
    preview.replaceChildren();
    mount(preview,
      h('div', { class: 'kv' }, h('span', null, `Überstunden ${MONTHS[Number(st.month.slice(5)) - 1]}`),
        h('strong', { class: ['neg', '', 'pos'][hoursSign(diff) + 1] }, signedHours(diff))),
      azk ? h('div', { class: 'kv' }, h('span', null, 'Vom AZK ausbezahlt'), h('strong', { class: 'neg' }, signedHours(-azk))) : null,
      h('div', { class: 'kv' }, h('span', null, `Stand Ende ${monthLabel(st.month)}`),
        h('strong', { class: hoursSign(after) < 0 ? 'neg' : '' }, signedHours(after))),
      later ? h('p', { class: 'hint', style: 'margin: 4px 0 0' }, 'Spätere Monate verschieben sich entsprechend mit.') : null);
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
    errorBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function clearError() { errorBox.hidden = true; }

  // ---------- Speichern / Löschen / Schließen ----------

  async function save() {
    if (st.saving) return;
    const worked = parseHM(workedH.value, workedM.value);
    const paid = parseHours(paidInput.value);
    if (worked == null) {
      const typed = workedH.value.trim() || workedM.value.trim();
      showError(typed ? 'Bitte die gearbeitete Zeit als Stunden und Minuten eingeben (Minuten von 0 bis 59), z. B. 172 Std. 47 Min.'
        : 'Bitte die gearbeiteten Stunden eingeben.');
      return;
    }
    if (paid == null) {
      showError(paidInput.value.trim() ? 'Bitte die ausbezahlten Stunden als Kommazahl mit höchstens zwei Nachkommastellen eingeben, z. B. 172,78.'
        : 'Bitte die ausbezahlten Stunden eingeben.');
      return;
    }
    const azk = azkValue();
    if (azk == null) {
      showError('Bitte beim AZK die ausbezahlten Stunden als Kommazahl eingeben, z. B. 10,5 – oder das Feld leer lassen.');
      return;
    }
    if (worked > MAX_SEC || paid > MAX_SEC || azk > MAX_SEC) { showError('So viele Stunden hat ein Monat nicht. Bitte prüfen.'); return; }
    if (!st.existing && hoursFor(st.month)) { loadMonth(); return; } // inzwischen anderswo angelegt

    st.saving = true;
    saveBtn.disabled = true;
    saveBtnTop.disabled = true;
    try {
      const isNew = !st.existing;
      await saveHours(st.month, { workedSec: worked, paidSec: paid, azkSec: azk, note: noteInput.value });
      close();
      toast(`${monthLabel(st.month)} ${isNew ? 'erfasst' : 'gespeichert'} · Stand ${signedHours(hoursBalance().seconds)}`);
    } catch (err) {
      console.error(err);
      showError(`Speichern hat nicht geklappt: ${err.message || err}`);
      st.saving = false;
      saveBtn.disabled = false;
      saveBtnTop.disabled = false;
    }
  }

  async function remove() {
    if (!st.existing) return;
    const ok = await confirmDialog({
      title: `${monthLabel(st.month)} löschen?`,
      text: 'Die Stunden dieses Monats werden gelöscht, der Stand wird neu berechnet.',
      confirmLabel: 'Löschen',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteHours(st.month);
      close();
      toast(`${monthLabel(st.month)} gelöscht`);
    } catch (err) {
      showError(`Löschen hat nicht geklappt: ${err.message || err}`);
    }
  }

  async function cancel() {
    if (st.dirty && !st.saving) {
      const ok = await confirmDialog({
        title: 'Änderungen verwerfen?',
        text: 'Die Eingaben werden nicht gespeichert.',
        confirmLabel: 'Verwerfen',
        cancelLabel: 'Weiter bearbeiten',
        danger: true,
      });
      if (!ok) return;
    }
    close();
  }

  function onKey(e) {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]')) cancel();
  }

  function close() {
    document.removeEventListener('keydown', onKey);
    hideSheet(sheet);
    document.body.classList.remove('sheet-open');
    done();
  }

  // Enter im Feld "gearbeitet" springt weiter zu "ausbezahlt"
  workedH.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); workedM.focus(); } });
  workedM.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); paidInput.focus(); } });
  paidInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); azkInput.focus(); } });

  // ---------- Start ----------

  loadMonth();
  showSheet(sheet, 'below');
  document.body.classList.add('sheet-open');
  document.addEventListener('keydown', onKey);
  // Neuer Monat: gleich die gearbeiteten Stunden eintippen
  if (!st.existing) workedH.focus({ preventScroll: true });
}
