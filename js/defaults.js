// Vorbelegte Kategorien und Einstellungen.
//
// Die vorbelegten Kategorien haben feste IDs ("cat-<key>"). Dadurch entstehen
// beim Zusammenführen von Backups zweier Geräte keine doppelten Kategorien.
// `icon` ist das Standard-Symbol (js/views/catIcons.js), `color` die Standard-Farbe (js/catColors.js);
// gespeichert wird beides erst, wenn man es selbst auswählt. Innerhalb der Einnahmen und innerhalb der
// Ausgaben kommt jede Farbe nur einmal vor; Geschenke und Sonstiges sehen in beiden gleich aus.

// Sehr alter Zeitstempel für vorbelegte Daten: Jede echte Änderung ist
// "neuer" und gewinnt beim Zusammenführen.
export const EPOCH = '1970-01-01T00:00:00.000Z';

export const DEFAULT_CATEGORIES = [
  // Einnahmen
  { key: 'gehalt', type: 'income', name: 'Gehalt', icon: 'briefcase', color: 'smaragd' },
  { key: 'nebeneinkuenfte', type: 'income', name: 'Nebeneinkünfte', icon: 'coins', color: 'gold' },
  { key: 'erstattungen', type: 'income', name: 'Erstattungen', icon: 'refund', color: 'indigo' },
  { key: 'geschenke-einnahmen', type: 'income', name: 'Geschenke', icon: 'gift', color: 'rosa' },
  { key: 'zinsen', type: 'income', name: 'Zinsen & Erträge', icon: 'trend', color: 'oliv' },
  { key: 'verkaeufe', type: 'income', name: 'Verkäufe', icon: 'tag', color: 'beere' },
  { key: 'sonstiges-einnahmen', type: 'income', name: 'Sonstiges', icon: 'more', color: 'grau' },
  // Ausgaben
  { key: 'lebensmittel', type: 'expense', name: 'Lebensmittel', icon: 'cart', color: 'gruen' },
  { key: 'wohnen', type: 'expense', name: 'Miete & Wohnen', icon: 'house', color: 'blau' },
  { key: 'nebenkosten', type: 'expense', name: 'Strom & Nebenkosten', icon: 'bolt', color: 'gelb' },
  { key: 'versicherungen', type: 'expense', name: 'Versicherungen', icon: 'shield', color: 'marine' },
  { key: 'mobilitaet', type: 'expense', name: 'Auto & Mobilität', icon: 'car', color: 'petrol' },
  { key: 'telefon', type: 'expense', name: 'Telefon & Internet', icon: 'phone', color: 'himmel' },
  { key: 'abos', type: 'expense', name: 'Abos & Mitgliedschaften', icon: 'play', color: 'lila' },
  { key: 'gesundheit', type: 'expense', name: 'Gesundheit & Pflege', icon: 'health', color: 'rot' },
  { key: 'kleidung', type: 'expense', name: 'Kleidung', icon: 'shirt', color: 'magenta' },
  { key: 'freizeit', type: 'expense', name: 'Freizeit & Hobby', icon: 'ticket', color: 'limette' },
  { key: 'essen-gehen', type: 'expense', name: 'Essen gehen', icon: 'cutlery', color: 'orange' },
  { key: 'urlaub', type: 'expense', name: 'Urlaub & Reisen', icon: 'plane', color: 'tuerkis' },
  { key: 'geschenke-ausgaben', type: 'expense', name: 'Geschenke & Spenden', icon: 'gift', color: 'rosa' },
  { key: 'haushalt', type: 'expense', name: 'Haushalt & Einrichtung', icon: 'sofa', color: 'braun' },
  { key: 'sonstiges-ausgaben', type: 'expense', name: 'Sonstiges', icon: 'more', color: 'grau' },
];

export function defaultCategoryRecords() {
  return DEFAULT_CATEGORIES.map((c, i) => ({
    id: `cat-${c.key}`,
    key: c.key,
    type: c.type,
    name: c.name,
    order: i,
    updatedAt: EPOCH,
  }));
}

// Alle Geldbeträge in Cent (ganze Zahlen).
export const DEFAULT_SETTINGS = {
  backupReminderDays: 30, // 0 = keine Erinnerung
  hoursStartSec: 0,       // Überstunden-Übertrag vor dem ersten erfassten Monat (Sekunden, auch negativ)
  overviewHidden: [],     // ausgeblendete Kästen der Übersicht (Schlüssel aus OVERVIEW_CARDS)
  updatedAt: EPOCH,
};

// Kästen der Übersicht, in dieser Reihenfolge; in den Einstellungen einzeln ein- und ausblendbar.
// Gespeichert werden nur die ausgeblendeten – neue Kästen sind also von selbst sichtbar.
export const OVERVIEW_CARDS = [
  { key: 'month', label: 'Aktueller Monat', sub: 'Einnahmen, Ausgaben und Saldo' },
  { key: 'year', label: 'Aktuelles Jahr', sub: 'Einnahmen, Ausgaben und Saldo' },
  { key: 'hours', label: 'Überstunden', sub: 'Stand und fehlende Monate' },
  { key: 'recent', label: 'Zuletzt erfasst', sub: 'Die letzten drei Buchungen' },
];
