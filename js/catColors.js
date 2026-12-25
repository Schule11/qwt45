// Farben der Kategorien. Jede Kategorie hat eine feste Farbe – überall dieselbe:
// Symbol in Listen und Formularen, Ringteil in Finanzen. Gespeichert wird nur der Name der Farbe
// (`color`); die Farbwerte für hell und dunkel stehen in css/kategorien.css.
//
// Woher die Farbe kommt (wie beim Symbol): selbst gewählt → vorbelegt (js/defaults.js).
// Eigene Kategorien bekommen beim Anlegen von selbst eine, die in ihrer Art noch frei ist.

import { DEFAULT_CATEGORIES } from './defaults.js';

/** Alle Farben in der Reihenfolge der Auswahl (einmal um den Farbkreis, zum Schluss Grau) */
export const COLORS = [
  ['rot', 'Rot'], ['orange', 'Orange'], ['gelb', 'Gelb'], ['gold', 'Ocker'], ['braun', 'Braun'],
  ['oliv', 'Oliv'], ['limette', 'Hellgrün'], ['gruen', 'Grün'], ['smaragd', 'Smaragd'], ['tuerkis', 'Türkis'],
  ['petrol', 'Petrol'], ['himmel', 'Hellblau'], ['blau', 'Blau'], ['marine', 'Dunkelblau'], ['indigo', 'Indigo'],
  ['lila', 'Lila'], ['magenta', 'Pink'], ['beere', 'Beere'], ['rosa', 'Rosa'], ['grau', 'Grau'],
];

/** Farbe für „Sonstiges“, „Ohne Kategorie“ und unbekannte Farbnamen */
export const FALLBACK_COLOR = 'grau';

const NAMES = new Map(COLORS);
const DEFAULT_COLOR_BY_KEY = new Map(DEFAULT_CATEGORIES.map((c) => [c.key, c.color]));

export const isColorKey = (key) => NAMES.has(key);
export const colorName = (key) => NAMES.get(key) || NAMES.get(FALLBACK_COLOR);

/** Farbe einer Kategorie: gewählt → vorbelegt → Grau */
export function categoryColorKey(cat) {
  if (!cat) return FALLBACK_COLOR;
  if (isColorKey(cat.color)) return cat.color;
  return DEFAULT_COLOR_BY_KEY.get(cat.key) || FALLBACK_COLOR;
}

/** Eigene Kategorie, die noch keine Farbe hat (angelegt vor 1.22.0 oder aus einem älteren Backup)? */
export const needsColor = (cat) => !cat.color && !DEFAULT_COLOR_BY_KEY.has(cat.key);

// ---------- Vorschlag für eigene Kategorien ----------

// Passende Farbe zum Symbol; die Symbole der vorbelegten Kategorien stehen schon in defaults.js
const COLOR_BY_ICON = new Map([
  ...DEFAULT_CATEGORIES.map((c) => [c.icon, c.color]),
  ...Object.entries({
    banknote: 'smaragd', wallet: 'indigo', card: 'marine', piggy: 'rosa', bank: 'marine', percent: 'orange',
    document: 'petrol', building: 'blau', laptop: 'indigo', key: 'gold', flame: 'orange', drop: 'himmel', wifi: 'himmel',
    tv: 'lila', wrench: 'gold', plant: 'gruen', bag: 'beere', fuel: 'petrol', parking: 'blau', train: 'rot', bike: 'limette',
    globe: 'tuerkis', sun: 'gelb', coffee: 'braun', glass: 'beere', cake: 'rosa', music: 'magenta', gamepad: 'indigo',
    palette: 'magenta', camera: 'petrol', book: 'gold', dumbbell: 'limette', star: 'gelb', pill: 'rot', tooth: 'himmel',
    glasses: 'indigo', sparkles: 'rosa', scissors: 'beere', heart: 'rot', paw: 'braun', stroller: 'himmel', people: 'orange',
    graduation: 'marine', umbrella: 'indigo', calendar: 'rot',
  }),
]);

// Ist die passende Farbe schon vergeben: ähnliche Töne
const SIMILAR = {
  rot: ['beere'], orange: ['gold', 'gelb'], gelb: ['gold'], gold: ['gelb', 'braun'], braun: ['gold', 'oliv'],
  oliv: ['limette', 'gruen'], limette: ['oliv', 'smaragd'], gruen: ['smaragd', 'oliv'], smaragd: ['gruen', 'tuerkis'],
  tuerkis: ['smaragd', 'petrol'], petrol: ['tuerkis', 'smaragd', 'indigo'], himmel: ['blau', 'indigo'], blau: ['indigo', 'himmel'],
  marine: ['indigo', 'blau'], indigo: ['lila', 'blau'], lila: ['indigo', 'beere'], magenta: ['beere', 'rosa'],
  beere: ['magenta', 'rosa'], rosa: ['beere', 'magenta'],
};

// Danach: möglichst verschiedene Töne nacheinander (Grau bleibt „Sonstiges“)
const REST = ['indigo', 'beere', 'smaragd', 'gold', 'oliv', 'blau', 'orange', 'tuerkis', 'lila', 'rot', 'himmel', 'limette',
  'magenta', 'gelb', 'petrol', 'gruen', 'marine', 'braun', 'rosa'];

/**
 * Farbe für eine neue Kategorie: passend zum Symbol und noch frei. `others` sind die Kategorien derselben Art.
 * Sind alle vergeben, kommt die am seltensten benutzte.
 */
export function suggestColor(iconKey, others) {
  const used = new Map();
  for (const c of others) used.set(categoryColorKey(c), (used.get(categoryColorKey(c)) || 0) + 1);
  const fit = COLOR_BY_ICON.get(iconKey);
  const wish = [fit, ...(SIMILAR[fit] || []), ...REST].filter((k) => k && k !== FALLBACK_COLOR);
  return wish.reduce((best, k) => ((used.get(k) || 0) < (used.get(best) || 0) ? k : best));
}
