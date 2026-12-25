// Bildschirm "Einstellungen" im Stil der iPhone-Einstellungen: eine kurze Liste,
// jede Zeile zeigt den aktuellen Wert und öffnet eine eigene Seite.
//
// Eingaben werden beim Verlassen des Feldes gespeichert (auch beim Zurück-Tippen).

import {
  h, mount, icon, toast, choiceDialog, confirmDialog, alertDialog, getTheme, setTheme, getDesign, setDesign, openSheet, ACCENTS, getAccent, setAccent,
} from '../ui.js';
import { state, storageIsPersistent, updateSettings, categoriesFor, hiddenOverviewCards } from '../data.js';
import { OVERVIEW_CARDS } from '../defaults.js';
import { formatDateTime, formatSize } from '../format.js';
import { APP_VERSION, APP_STAGE } from '../config.js';
import { createBackupFile, markBackupDone, readBackupFile, applyBackup } from '../backup.js';
import { changesSinceBackup, describeChanges } from '../notices.js';
import { saveFile, prefersShare } from '../files.js';
import { formatHours, hoursToInput, parseHours } from '../hours.js';
import { openCategoryList } from './categories.js';
import { openRecurringList } from './recurringList.js';
import { nextDate } from '../recurring.js';
import { pageHeader, settingField, invalid, navRow, cardHead } from './components.js';

// ---------- Unterseite Überstunden ----------

/** Übertrag der Überstunden (Stand vor dem ersten erfassten Monat) */
export function openHoursSettings(onClose) {
  const { body } = openSheet({ title: 'Überstunden', onClose });
  mount(body, h('section', { class: 'card', id: 'hours-start-card' }, cardHead(null, 'Übertrag'), settingField({
    id: 'set-hours-start',
    label: 'Stand vor dem ersten erfassten Monat',
    unit: 'Std.',
    inputmode: 'text', // mit Minuszeichen für Minusstunden
    value: hoursToInput(state.settings.hoursStartSec || 0),
    hint: 'Hattest du schon Überstunden, bevor du hier Monate erfasst? Dann trag den Stand als Kommazahl ein, z. B. 12,5. '
      + 'Minusstunden mit Minus davor, z. B. -4,25.',
    onSave: async (v) => {
      const seconds = v ? parseHours(v, { allowSign: true }) : 0;
      if (seconds == null || Math.abs(seconds) > 10000 * 3600) {
        return invalid('Bitte eine Stundenzahl mit höchstens zwei Nachkommastellen eingeben, z. B. 12,5 oder -4,25.');
      }
      await updateSettings({ hoursStartSec: seconds }, { silent: true });
      return hoursToInput(seconds);
    },
  })));
}

// ---------- Kästen der Übersicht ----------

let scrollToOverview = false;

/** Einstellungen öffnen und gleich zum Kasten „Übersicht“ scrollen (z. B. wenn dort alles ausgeblendet ist) */
export function showOverviewSettings() {
  scrollToOverview = true;
  location.hash = '#/einstellungen';
}

/** Je Kasten der Übersicht ein Schalter: an = wird angezeigt */
function overviewToggles() {
  const hidden = hiddenOverviewCards();
  return OVERVIEW_CARDS.map(({ key, label, sub }) => {
    const box = h('input', {
      type: 'checkbox',
      id: `ov-show-${key}`,
      checked: !hidden.has(key),
      onchange: async () => {
        const now = hiddenOverviewCards();
        if (box.checked) now.delete(key); else now.add(key);
        // in der Reihenfolge der Übersicht speichern
        await updateSettings({ overviewHidden: OVERVIEW_CARDS.map((c) => c.key).filter((k) => now.has(k)) }, { silent: true });
      },
    });
    return h('label', { class: 'row toggle-row', for: box.id },
      h('div', { class: 'row-main' },
        h('div', { class: 'row-title' }, label),
        h('div', { class: 'row-sub' }, sub)),
      box);
  });
}

// ---------- Hauptseite ----------

export function render(root) {
  const s = state.settings;
  const refresh = () => { const y = window.scrollY; root.replaceChildren(); render(root); window.scrollTo(0, y); };

  // --- Datensicherung ---
  const lastBackup = state.local.lastBackupAt;
  const changes = changesSinceBackup(); // null, solange es kein Backup gibt
  const exportBtn = h('button', { type: 'button', class: 'btn primary block', onclick: () => doExport(exportBtn) },
    icon('download'), 'Backup erstellen');
  const importInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    hidden: true,
    onchange: () => {
      const file = importInput.files?.[0];
      importInput.value = '';
      if (file) doImport(file);
    },
  });
  const importBtn = h('button', { type: 'button', class: 'btn block', onclick: () => importInput.click() },
    icon('upload'), 'Backup einspielen');
  const reminder = h('select', {
    class: 'field', id: 'backup-reminder',
    onchange: async (e) => { await updateSettings({ backupReminderDays: Number(e.target.value) }, { silent: true }); toast('Gespeichert'); },
  },
  [[14, 'alle 14 Tage'], [30, 'alle 30 Tage'], [60, 'alle 60 Tage'], [90, 'alle 90 Tage'], [0, 'nie']]
    .map(([v, l]) => h('option', { value: String(v) }, l)));
  reminder.value = String(s.backupReminderDays ?? 30);

  // --- Darstellung ---
  const themeButtons = [['system', 'Wie Handy'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(getTheme() === v),
      onclick: (e) => {
        setTheme(v);
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      },
    }, l));

  const designButtons = [['flach', 'Flach'], ['tief', 'Tief']].map(([v, l]) =>
    h('button', {
      type: 'button',
      'aria-pressed': String(getDesign() === v),
      onclick: (e) => {
        const btn = e.currentTarget;
        const top = btn.getBoundingClientRect().top;
        setDesign(v);
        for (const b of btn.parentElement.children) b.setAttribute('aria-pressed', String(b === btn));
        // Die Abstände darüber ändern sich leicht: Der Knopf soll unter dem Finger bleiben
        window.scrollBy(0, btn.getBoundingClientRect().top - top);
      },
    }, l));

  // Akzentfarbe: Kreis mit dem Verlauf, gewählte mit ✓ und Ring
  const accentButtons = ACCENTS.map(([key, name]) => h('button', {
    type: 'button',
    class: 'accent-opt',
    'data-accent': key,
    'aria-pressed': String(getAccent() === key),
    onclick: (e) => {
      setAccent(key);
      for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    },
  },
  h('span', { class: 'accent-dot', style: `background: var(--fill-${key})` }, icon('check', 22)),
  h('span', { class: 'accent-name' }, name)));

  const storageInfo = h('span', null, '…');
  // Nicht dauerhaft (oder unbekannt)? Dann kurz sagen, was das heißt – und warum Backups wichtig sind
  const storageHint = h('p', { class: 'hint', id: 'storage-hint', hidden: true },
    'Wird der Speicher auf dem Gerät knapp, darf das System die Daten der App löschen. Regelmäßige Backups schützen davor.');
  storageIsPersistent().then((p) => {
    storageInfo.textContent = p === true ? 'dauerhaft' : p === false ? 'nicht garantiert' : 'unbekannt';
    storageHint.hidden = p === true;
  });
  const activeRec = state.recurring.filter((r) => nextDate(r)).length;

  mount(root,
    pageHeader('Einstellungen', { active: true }),

    // Jeder Bereich ist ein Kasten mit Symbol und Titel (wie in Übersicht, Finanzen und Stunden)
    h('section', { class: 'card list-card' },
      cardHead(null, 'Kategorien'),
      h('div', { class: 'rows' },
        navRow('Einnahmen', String(categoriesFor('income').length), () => openCategoryList('income', refresh), { id: 'nav-cat-income' }),
        navRow('Ausgaben', String(categoriesFor('expense').length), () => openCategoryList('expense', refresh), { id: 'nav-cat-expense' }))),

    // Daueraufträge auch hier (sonst nur über ⟲ oben in Finanzen)
    h('section', { class: 'card list-card' },
      cardHead(null, 'Daueraufträge'),
      h('div', { class: 'rows' },
        navRow('Alle Aufträge', activeRec ? `${activeRec} aktiv` : 'keine', () => openRecurringList(refresh), { id: 'nav-recurring' }))),

    h('section', { class: 'card list-card' },
      cardHead(null, 'Überstunden'),
      h('div', { class: 'rows' },
        navRow('Übertrag', formatHours(s.hoursStartSec || 0, { signed: true }), () => openHoursSettings(refresh), { id: 'nav-hours' }))),

    h('section', { class: 'card' },
      cardHead(null, 'Datensicherung'),
      h('p', { class: 'setting-text' },
        'Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig – am besten in iCloud Drive.'),
      h('div', { class: 'kv' },
        h('span', null, 'Letztes Backup'),
        h('span', null, lastBackup ? formatDateTime(lastBackup) : 'noch keins')),
      // Alles, was im nächsten Backup neu wäre: Buchungen, Überstunden, Daueraufträge, Kategorien, Einstellungen
      changes ? h('div', { class: 'kv', id: 'backup-changes' }, h('span', null, 'Seitdem'), h('span', null, describeChanges(changes))) : null,
      h('div', { class: 'btn-row', style: 'margin-top: 14px' }, exportBtn, importBtn),
      importInput,
      h('label', { class: 'lbl', for: 'backup-reminder' }, 'An Backup erinnern'),
      reminder),

    h('section', { class: 'card' },
      cardHead(null, 'Darstellung'),
      h('div', { class: 'segmented segmented-3', role: 'group', 'aria-label': 'Hell oder dunkel' }, themeButtons),
      h('div', { class: 'lbl', id: 'design-label' }, 'Design'),
      h('div', { class: 'segmented segmented-2', role: 'group', 'aria-labelledby': 'design-label' }, designButtons),
      h('div', { class: 'lbl', id: 'accent-label' }, 'Akzentfarbe'),
      h('div', { class: 'accent-grid', role: 'group', 'aria-labelledby': 'accent-label' }, accentButtons)),

    h('section', { class: 'card list-card', id: 'overview-card' },
      cardHead(null, 'Übersicht'),
      h('p', { class: 'setting-text' }, 'Wähle, welche Kästen auf der Übersicht erscheinen.'),
      h('div', { class: 'rows' }, overviewToggles())),

    h('section', { class: 'card', id: 'app-card' },
      cardHead(null, 'App'),
      h('div', { class: 'kv' }, h('span', null, 'Version'), h('span', null, APP_STAGE ? `${APP_VERSION} (${APP_STAGE})` : APP_VERSION)),
      h('div', { class: 'kv' }, h('span', null, 'Gespeicherte Buchungen'), h('span', null, String(state.bookings.length))),
      h('div', { class: 'kv' }, h('span', null, 'Erfasste Monate (Überstunden)'), h('span', null, String(state.hours.length))),
      h('div', { class: 'kv' }, h('span', null, 'Speicher'), storageInfo),
      storageHint),
    h('p', { class: 'credit' }, 'Pichouuu❤️'),
  );

  // Von der Übersicht hierher geschickt: nach dem Aufbau (die App scrollt erst nach oben) zum Kasten
  if (scrollToOverview) {
    scrollToOverview = false;
    requestAnimationFrame(() => root.querySelector('#overview-card')?.scrollIntoView({ block: 'start' }));
  }
}

// ---------- Backup erstellen ----------

export async function doExport(btn) {
  btn.disabled = true;
  try {
    const { file, counts } = await createBackupFile();
    const share = prefersShare(file);
    const text = h('div', null,
      h('p', null, `${contents(counts)} – dazu deine Einstellungen`
        + `${counts.receipts ? ` (und ${counts.receipts} Belegfotos aus früheren Versionen)` : ''} · ${formatSize(file.size)}`),
      h('p', null, share
        ? 'Tippe auf „Sichern“ und wähle dann „In Dateien sichern“ → iCloud Drive. So liegt das Backup nicht nur auf dem Handy.'
        : 'Die Datei wird in deinen Download-Ordner geladen. Bewahre sie an einem sicheren Ort auf.'));

    await choiceDialog({
      title: 'Backup ist bereit',
      text,
      buttons: [
        {
          label: share ? 'Sichern …' : 'Herunterladen',
          kind: 'primary',
          // Muss direkt im Tipp passieren, sonst blockiert das iPhone das Teilen
          onClick: () => saveFile(file, (ok) => {
            if (!ok) return;
            markBackupDone();
            toast(share ? 'Backup gesichert' : 'Backup heruntergeladen');
          }),
        },
        { label: 'Abbrechen' },
      ],
    });
  } catch (err) {
    console.error(err);
    alertDialog({ title: 'Backup fehlgeschlagen', text: err.message || String(err) });
  } finally {
    btn.disabled = false;
  }
}

/** "287 Buchungen, 22 Monate Überstunden, 5 Daueraufträge und 22 Kategorien" (Einzahl, wo nötig) */
function contents({ bookings, hours, recurring = null, categories = null }) {
  const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  const parts = [n(bookings, 'Buchung', 'Buchungen'), `${n(hours, 'Monat', 'Monate')} Überstunden`];
  if (recurring != null) parts.push(n(recurring, 'Dauerauftrag', 'Daueraufträge'));
  if (categories != null) parts.push(n(categories, 'Kategorie', 'Kategorien'));
  return `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

// ---------- Backup einspielen ----------

async function doImport(file) {
  let backup;
  try {
    backup = await readBackupFile(file);
  } catch (err) {
    alertDialog({ title: 'Backup nicht lesbar', text: err.message });
    return;
  }

  const date = backup.exportedAt ? formatDateTime(backup.exportedAt) : 'unbekannt';
  const mode = await choiceDialog({
    title: 'Backup einspielen',
    text: h('div', null,
      h('p', null, `Backup vom ${date}: ${contents({
        bookings: backup.bookings.length,
        hours: backup.hours.length,
        recurring: backup.hasRecurring ? backup.recurring.length : null, // ältere Backups ohne Daueraufträge
        categories: backup.categories.length,
      })}${backup.receipts.length ? `, dazu ${backup.receipts.length} Belegfotos aus früheren Versionen` : ''}.`),
      h('p', null, h('strong', null, 'Zusammenführen: '), 'Buchungen und Monate aus dem Backup kommen dazu, nichts wird doppelt. Das jeweils Neuere gilt.'),
      h('p', null, h('strong', null, 'Ersetzen: '), 'Alle Daten auf diesem Gerät werden gelöscht und durch das Backup ersetzt.')),
    buttons: [
      { label: 'Zusammenführen (empfohlen)', value: 'merge', kind: 'primary' },
      { label: 'Alles ersetzen', value: 'replace' },
      { label: 'Abbrechen' },
    ],
  });
  if (!mode) return;

  if (mode === 'replace' && (state.bookings.length || state.hours.length)) {
    const ok = await confirmDialog({
      title: 'Wirklich ersetzen?',
      text: `Alle Daten auf diesem Gerät (${contents({
        bookings: state.bookings.length,
        hours: state.hours.length,
        recurring: state.recurring.length,
        categories: state.categories.length,
      })}) werden gelöscht und durch das Backup ersetzt.`,
      confirmLabel: 'Ja, ersetzen',
      danger: true,
    });
    if (!ok) return;
  }

  try {
    const r = await applyBackup(backup, mode);
    const lines = mode === 'replace'
      ? [`${r.added} Buchungen und ${r.hours} Monate Überstunden übernommen.`]
      : [`Buchungen: ${r.added} neu, ${r.updated} aktualisiert, ${r.removed} entfernt.`,
        `Überstunden: ${r.hours} ${r.hours === 1 ? 'Monat' : 'Monate'} neu oder aktualisiert.`,
        `Jetzt gespeichert: ${state.bookings.length} Buchungen, ${state.hours.length} Monate Überstunden.`];
    if (r.skipped) lines.push(`${r.skipped} fehlerhafte Einträge wurden übersprungen.`);
    alertDialog({ title: 'Backup eingespielt', text: h('div', null, lines.map((l) => h('p', null, l))) });
  } catch (err) {
    console.error(err);
    alertDialog({ title: 'Einspielen fehlgeschlagen', text: `Es wurde nichts verändert. (${err.message || err})` });
  }
}
