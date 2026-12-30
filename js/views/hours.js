// Bildschirm "Stunden" (Überstunden): aktueller Stand mit Export, Monate eines Jahres, Diagramm,
// Erklärung (eingeklappt) – und das Formular, mit dem ein Monat erfasst wird.

import { h, mount, icon, toast, confirmDialog, alertDialog, choiceDialog } from '../ui.js';
import { state, saveHours, deleteHours } from '../data.js';
import { MONTHS, monthLabel, todayISO } from '../format.js';
import {
  formatHours, hoursSign, hoursToInput, parseHours, parseHM, splitHM, hoursFor, hoursBalance, hoursYear, hoursYears,
  missingMonths, suggestedMonth, balanceWith, startBalance,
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
  // Wonach der Stand gilt – und der Übertrag, falls es einen gibt
  const lines = [b.lastMonth ? `Stand nach ${monthLabel(b.lastMonth)}` : 'Noch kein Monat erfasst'];
  if (b.lastMonth && startBalance()) lines.push(`inkl. Übertrag ${signedHours(startBalance())}`);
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
  const text = missing.length === 1 ? `${monthLabel(missing[0])} fehlt noch` : `${missing.length} Monate fehlen noch`;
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
      h('div', { class: 'explain' }, h('p', null, 'Trag jeden Monat die Zahlen aus deiner Lohnabrechnung ein.'), explainText())));
    return;
  }

  // Jahr: Summen und Monate – blättern mit ‹ › wie unter Finanzen → Jahr
  const head = h('section', { class: 'card', id: 'hours-year-card' },
    periodNav({ options: yearOptions, value: selectedYear, label: 'Jahr', onChange: (v) => { pickedYear = Number(v); rerender(Math.sign(pickedYear - selectedYear)); } }),
    statRow('Gearbeitet', fmt(y.worked)),
    statRow('Ausbezahlt', fmt(y.paid)),
    statRow('Überstunden im Jahr', fmt(y.diff, true)),
    y.azk ? statRow('Vom AZK ausbezahlt', fmt(-y.azk, true)) : null,
    // Stand am Jahresanfang: Überstunden − AZK + Übertrag = Stand
    y.startOfYear ? statRow(`Übertrag aus ${selectedYear - 1}`, fmt(y.startOfYear, true)) : null,
    h('div', { class: 'stat total' },
      // „bisher“, solange danach noch nichts erfasst ist (auch im Januar für das Vorjahr)
      h('span', { class: 'stat-label' }, selectedYear >= defaultYear() ? 'Stand bisher' : `Stand Ende ${selectedYear}`),
      h('span', { class: `stat-value${hoursSign(y.endOfYear) < 0 ? ' neg' : ''}` }, fmt(y.endOfYear, true))));

  mount(root,
    head,
    y.rows.length
      ? h('section', { class: 'card' }, cardHead(null, 'Überstunden je Monat'), hoursChart(y.rows, { year: selectedYear, fmt }))
      : null,
    h('section', { class: 'card list-card' }, cardHead(null, `Monate ${selectedYear}`), monthList(y)),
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

function statRow(label, value) {
  return h('div', { class: 'stat' },
    h('span', { class: 'stat-label' }, label),
    h('span', { class: 'stat-value' }, value));
}

/** Erklärung (alle Absätze gleich gesetzt); die Details aus dem Formular stehen hier */
function explainText() {
  return [
    h('p', null, h('strong', null, 'Überstunden'), ' = gearbeitet − ausbezahlt'),
    h('p', null, h('strong', null, 'Stand'), ' = Übertrag + Überstunden − AZK'),
    h('p', null, h('strong', null, 'Überstunden abgefeiert?'), ' Dann hast du weniger gearbeitet als ausbezahlt – der Stand sinkt von selbst.'),
    h('p', null, h('strong', null, 'Vom Arbeitszeitkonto (AZK) ausbezahlt?'), ' Diese Stunden gehören nur in das eigene Feld, nicht zu „Ausbezahlt“.'),
    h('p', null, h('strong', null, 'Überstunden von früher?'), ' Trag sie in den Einstellungen als Übertrag ein.'),
  ];
}

/** Monate des Jahres (das Jahr steht in der Überschrift), neueste zuerst – Lücken zwischen erfassten Monaten zum Nachtragen */
function monthList(y) {
  const missing = new Set(missingMonths().filter((m) => m.startsWith(String(y.year))));
  const items = [...y.rows.map((r) => ({ month: r.month, row: r })), ...[...missing].map((m) => ({ month: m, row: null }))]
    .sort((a, b) => (a.month < b.month ? 1 : -1));
  if (!items.length) {
    return h('div', { class: 'empty' }, h('strong', null, `Keine Monate in ${y.year}`), 'Tippe auf „Monat erfassen“.');
  }
  // Unterzeile je Monat kurz: „163,68 − 160,00“ (gearbeitet − ausbezahlt)
  return h('div', { class: 'rows', id: 'hours-list' }, items.map(({ month, row }) => {
    const name = MONTHS[Number(month.slice(5)) - 1];
    if (!row) {
      return h('button', { type: 'button', class: 'row hours-row missing', 'aria-label': `${monthLabel(month)}: nicht erfasst – nachtragen`, onclick: () => openHoursForm({ month }) },
        h('div', { class: 'row-main' },
          h('div', { class: 'row-title' }, name),
          h('div', { class: 'row-sub' }, 'nicht erfasst')),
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
      h('div', { class: 'row-title' }, name),
      h('div', { class: 'row-sub' }, sub)),
    h('div', { class: 'hours-amts' },
      h('span', { class: `amt ${['expense', '', 'income'][hoursSign(row.diff) + 1]}` }, signedHours(row.diff)),
      row.azk ? h('span', { class: 'hours-azk' }, `AZK ${signedHours(-row.azk)}`) : null,
      h('span', { class: 'hours-balance' }, `Stand ${signedHours(row.balance)}`)));
  }));
}

// ---------- Formular: Monat erfassen ----------

/**
 * Öffnet das Formular für einen Monat ("JJJJ-MM"). Ohne Monat wird der Monat nach dem zuletzt
 * erfassten vorgeschlagen (eine Lücke öffnet der Hinweis „… fehlt noch“). Gibt es den Monat schon,
 * wird er bearbeitet. Muss direkt im Klick-Handler aufgerufen werden (Tastatur am iPhone).
 */
export function openHoursForm({ month = null } = {}) {
  const done = registerForm();
  if (!done) return;

  const st = { month: month || suggestedMonth(currentMonth()), existing: null, typed: [], loaded: [], saving: false };
  const lockMonth = !!(month && hoursFor(month)); // vorhandenen Monat bearbeiten: Monat fest

  const title = h('h1', { class: 'sheet-title', id: 'sheet-title' });

  // Monat und Jahr als zwei Klapplisten (funktioniert in allen Browsers gleich)
  const nowYear = new Date().getFullYear();
  const yearsWithData = state.hours.map((x) => Number(x.month.slice(0, 4)));
  const firstYear = Math.min(nowYear - 3, ...yearsWithData, Number(st.month.slice(0, 4)));
  const lastYear = Math.max(nowYear, ...yearsWithData, Number(st.month.slice(0, 4)));
  const monthSel = h('select', { class: 'field', id: 'hours-month', 'aria-label': 'Monat', onchange: onMonthChange },
    MONTHS.map((name, i) => h('option', { value: String(i + 1).padStart(2, '0') }, name)));
  const yearSel = h('select', { class: 'field', id: 'hours-year', 'aria-label': 'Jahr', onchange: onMonthChange },
    Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i).map((yy) => h('option', { value: String(yy) }, String(yy))));

  const changed = () => { clearError(); updatePreview(); };

  // Gearbeitet: Stunden und Minuten in zwei Feldern (Zahlentastatur, kein Doppelpunkt nötig)
  const workedH = h('input', {
    class: 'field hours-input', id: 'hours-worked', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    maxlength: 4, placeholder: '0', 'aria-label': 'Gearbeitet: Stunden',
    oninput: () => {
      // "172:47" eingefügt oder am Laptop getippt? Dann auf beide Felder verteilen
      const m = /^(\d{0,4}):(\d{0,2})$/.exec(workedH.value.trim());
      if (m) { workedH.value = m[1]; workedM.value = m[2]; workedM.focus(); }
      changed();
    },
  });
  const workedM = h('input', {
    class: 'field hours-input', id: 'hours-worked-min', type: 'text', inputmode: 'numeric', autocomplete: 'off',
    maxlength: 2, placeholder: '00', 'aria-label': 'Gearbeitet: Minuten',
    oninput: changed,
  });
  // Rechts neben jeder Beschriftung: bei „Gearbeitet“ die Kommazahl, sonst ein kurzer Hinweis, wenn eine Eingabe
  // nicht passt – so springt beim Tippen nichts
  const side = () => h('span', { class: 'lbl-side', 'aria-live': 'polite' });
  const [workedEq, paidSide, azkSide] = [side(), side(), side()];
  workedEq.classList.add('worked-eq');

  // Ausbezahlt und AZK: Kommazahl wie auf der Lohnabrechnung
  const decimalInput = (id, label, placeholder, enterkeyhint) => h('input', {
    class: 'field hours-input', id, type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint,
    placeholder, 'aria-label': label, oninput: changed,
  });
  const paidInput = decimalInput('hours-paid', 'Ausbezahlt in Stunden', '0,00', 'next');
  const azkInput = decimalInput('hours-azk', 'Vom Arbeitszeitkonto ausbezahlt in Stunden', '0,00', 'done');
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
      // Beim Bearbeiten steht der Monat schon in der Überschrift
      lockMonth ? null : h('div', { class: 'lbl' }, 'Monat'),
      lockMonth ? null : h('div', { class: 'month-pick' }, monthSel, yearSel),

      h('div', { class: 'lbl-row' }, h('label', { class: 'lbl', for: 'hours-worked' }, 'Gearbeitet'), workedEq),
      h('div', { class: 'hm-field' },
        workedH, h('span', { class: 'unit' }, 'Std.'),
        workedM, h('span', { class: 'unit' }, 'Min.')),

      h('div', { class: 'lbl-row' }, h('label', { class: 'lbl', for: 'hours-paid' }, 'Ausbezahlt'), paidSide),
      h('div', { class: 'unit-field' }, paidInput, h('span', { class: 'unit' }, 'Std.')),

      h('div', { class: 'lbl-row' }, h('label', { class: 'lbl', for: 'hours-azk' }, 'Vom AZK ausbezahlt'), azkSide),
      h('div', { class: 'unit-field' }, azkInput, h('span', { class: 'unit' }, 'Std.')),

      preview,

      errorBox,
      h('div', { class: 'form-actions' }, saveBtn, deleteBtn)));

  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' }, form);

  // ---------- Anzeige ----------

  const inputs = [workedH, workedM, paidInput, azkInput];

  /**
   * Werte des gewählten Monats laden: vorhanden → bearbeiten, sonst neu. Schon Getipptes bleibt stehen und kommt
   * auch zurück, wenn man zwischendurch einen schon erfassten Monat gewählt hatte.
   */
  function loadMonth() {
    const rec = hoursFor(st.month);
    const hadExisting = !!st.existing;
    if (!hadExisting) st.typed = inputs.map((el) => el.value);
    st.existing = rec;
    monthSel.value = st.month.slice(5);
    yearSel.value = st.month.slice(0, 4);
    if (rec) {
      ({ h: workedH.value, m: workedM.value } = splitHM(rec.workedSec));
      paidInput.value = hoursToInput(rec.paidSec);
      azkInput.value = rec.azkSec ? hoursToInput(rec.azkSec) : '';
    } else if (hadExisting) {
      inputs.forEach((el, i) => { el.value = st.typed[i]; });
    }
    // Ausgangswerte: Nur was davon abweicht, muss beim Abbrechen bestätigt werden
    st.loaded = rec ? inputs.map((el) => el.value) : inputs.map(() => '');
    title.textContent = rec ? `${monthLabel(st.month)} bearbeiten` : 'Monat erfassen';
    deleteBtn.hidden = !rec;
    updatePreview();
  }

  function onMonthChange() {
    st.month = `${yearSel.value}-${monthSel.value}`;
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
      : (mStr && Number(mStr) > 59 ? 'Minuten: 0–59' : '');
    // „41,“ ist nur noch nicht fertig getippt – kein Hinweis
    const wrong = (input, value) => (input.value.trim() && value == null && !/^\d+[.,]$/.test(input.value.trim()) ? 'z. B. 12,50' : '');
    paidSide.textContent = wrong(paidInput, paid);
    azkSide.textContent = wrong(azkInput, azk);
    // Die Zeilen stehen von Anfang an da; solange Stunden fehlen, mit „–“
    const ready = worked != null && paid != null && azk != null;
    const diff = ready ? worked - paid : 0;
    const after = ready ? balanceWith(st.month, worked, paid, azk) : 0;
    const row = (label, sec, cls) => h('div', { class: 'kv' }, h('span', null, label),
      h('strong', { class: ready ? cls : 'muted' }, ready ? signedHours(sec) : '–'));
    preview.replaceChildren();
    mount(preview,
      row('Überstunden', diff, ['neg', '', 'pos'][hoursSign(diff) + 1]),
      azk ? row('Vom AZK ausbezahlt', -azk, '') : null,
      row('Stand danach', after, hoursSign(after) < 0 ? 'neg' : ''));
  }

  /**
   * Fehler zeigen und das Feld, um das es geht, gleich auswählen. Auf dem Handy verdeckt dann die Tastatur womöglich
   * die Meldung unten – darum steht bei einem leeren Feld auch neben der Beschriftung „fehlt noch“ (side).
   */
  function showError(msg, field = null, side = null) {
    errorBox.textContent = msg;
    errorBox.hidden = false;
    if (side) side.textContent = 'fehlt noch';
    if (field) field.focus();
    else errorBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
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
        : 'Bitte die gearbeiteten Stunden eingeben.', Number(workedM.value) > 59 ? workedM : workedH, typed ? null : workedEq);
      return;
    }
    if (paid == null) {
      showError(paidInput.value.trim() ? 'Bitte die ausbezahlten Stunden als Kommazahl mit höchstens zwei Nachkommastellen eingeben, z. B. 172,78.'
        : 'Bitte die ausbezahlten Stunden eingeben.', paidInput, paidInput.value.trim() ? null : paidSide);
      return;
    }
    const azk = azkValue();
    if (azk == null) {
      showError('Bitte beim AZK die ausbezahlten Stunden als Kommazahl eingeben, z. B. 10,5 – oder das Feld leer lassen.', azkInput);
      return;
    }
    if (worked > MAX_SEC || paid > MAX_SEC || azk > MAX_SEC) { showError('So viele Stunden hat ein Monat nicht. Bitte prüfen.'); return; }
    if (!st.existing && hoursFor(st.month)) { loadMonth(); return; } // inzwischen anderswo angelegt

    st.saving = true;
    saveBtn.disabled = true;
    saveBtnTop.disabled = true;
    try {
      const isNew = !st.existing;
      pickedYear = Number(st.month.slice(0, 4)); // danach das Jahr zeigen, in dem der Monat steht
      await saveHours(st.month, { workedSec: worked, paidSec: paid, azkSec: azk });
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
    const typed = inputs.some((el, i) => el.value !== st.loaded[i]) || (st.existing && st.typed.some(Boolean));
    if (typed && !st.saving) {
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
